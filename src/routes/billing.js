const express = require('express');
const jwt = require('jsonwebtoken');
const { User, Subscription } = require('../models');
const { requireAuth } = require('../middleware/auth');
const { verifyPaddleWebhookSignature } = require('../lib/paddleSignature');
const { parseBillingPlansFromEnv, findPlan } = require('../lib/billingPlans');
const { paddleRequest } = require('../lib/paddleApi');
const { isPremiumUser } = require('../lib/premium');
const { getAuthTokenFromHeader } = require('../lib/authToken');
const { JWT_SECRET } = require('../config');
const { pushAdminError } = require('../state');
const { parsePaddleEvent } = require('../lib/paddleEvents');

const router = express.Router();

// Not: Render/Railway gibi ortamlarda webhook endpointi public olmalı.
// Raw body ile signature doğrulaması yapıldığı için bu route express.json'dan önce "raw" ile parse edilir.
router.post('/paddle/webhook', express.raw({ type: '*/*', limit: '2mb' }), async (req, res) => {
  try {
    const rawBody = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : String(req.body || '');
    const sigHeader = req.headers["paddle-signature"] || req.headers["paddle_signature"] || req.headers["paddle-signature-v1"];
    const v = verifyPaddleWebhookSignature(rawBody, sigHeader);
    if (!v.ok) return res.status(401).json({ error: v.error });

    let parsedJson = {};
    try {
      parsedJson = rawBody ? JSON.parse(rawBody) : {};
    } catch {
      parsedJson = {};
    }

    // parsePaddleEvent JSON bekler
    req.body = parsedJson;
    const { eventType, data, raw } = parsePaddleEvent(req);
    // Beklenen eşleme: data.custom_data.userId (veya user_id) ile User'a bağla.
    const custom = data?.custom_data || data?.customData || {};
    const userId = String(custom.userId || custom.user_id || data?.userId || "").trim();
    const tier = String(custom.tier || custom.plan || "").trim();
    const subscriptionId = String(
      data?.subscription_id ||
        data?.subscriptionId ||
        (typeof data?.subscription === "object" && data?.subscription?.id ? data.subscription.id : "") ||
        data?.id ||
        ""
    ).trim();
    const status = String(data?.status || data?.state || "active").trim();
    const planId = String(data?.items?.[0]?.price?.id || data?.plan_id || data?.planId || "").trim();

    if (!userId) {
      pushAdminError("Paddle webhook missing userId", { path: "billing/paddle/webhook", eventType });
      return res.status(400).json({ error: "Eksik userId" });
    }

    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ error: "User not found" });

    // Tek seferlik AI+ (subscription yok): transaction.* tamamlanınca entitlements.aiPlus
    const stLower = String(data?.status || "").toLowerCase();
    const txnOk =
      tier === "aiPlus" &&
      /transaction\.(completed|paid|billed|created)/i.test(String(eventType || "")) &&
      (!stLower || ["completed", "paid", "billed", "ready"].includes(stLower));
    if (txnOk) {
      const planCfg = (() => {
        const parsed = parseBillingPlansFromEnv();
        if (!parsed.ok) return null;
        return findPlan(parsed.plans, tier);
      })();
      const ent =
        planCfg?.entitlements && typeof planCfg.entitlements === "object" ? planCfg.entitlements : { aiPlus: true };
      user.entitlements = { ...(user.entitlements || {}), ...ent };
      await user.save();
      return res.json({ ok: true });
    }

    if (!subscriptionId) {
      pushAdminError("Paddle webhook missing subscriptionId", { path: "billing/paddle/webhook", eventType });
      return res.status(400).json({ error: "Eksik subscriptionId" });
    }

    // dönem sonu / next bill date benzeri alanlar
    const periodEndRaw =
      data?.current_billing_period?.ends_at ||
      data?.currentBillingPeriod?.endsAt ||
      data?.next_billed_at ||
      data?.nextBilledAt ||
      data?.current_period_end ||
      null;
    const periodEnd = periodEndRaw ? new Date(periodEndRaw) : null;
    const periodEndValid = periodEnd && !Number.isNaN(periodEnd.getTime()) ? periodEnd : null;

    await Subscription.findOneAndUpdate(
      { subscriptionId },
      {
        $set: {
          provider: "paddle",
          subscriptionId,
          userId: user._id,
          status,
          planId,
          currentPeriodEnd: periodEndValid,
          raw
        }
      },
      { upsert: true, new: true }
    );

    // Entitlements + premium
    const activeLike = ["active", "trialing", "past_due"].includes(status);
    const until = activeLike ? (periodEndValid || new Date(Date.now() + 32 * 86400000)) : null;

    // Default: subscription active => premium true (backwards compatible)
    let ent = {};
    const planCfg = (() => {
      const parsed = parseBillingPlansFromEnv();
      if (!parsed.ok) return null;
      return findPlan(parsed.plans, tier);
    })();
    if (planCfg?.entitlements && typeof planCfg.entitlements === "object") {
      ent = planCfg.entitlements;
    } else if (tier) {
      // minimum: tier stringini sakla
      ent = { tier };
    }

    user.entitlements = activeLike ? { ...(user.entitlements || {}), ...ent } : {};
    if (activeLike) user.premiumUntil = until;
    else user.premiumUntil = null;
    await user.save();

    res.json({ ok: true });
  } catch (e) {
    pushAdminError(e.message, { path: "billing/paddle/webhook" });
    res.status(500).json({ error: e.message });
  }
});

router.get('/status', async (req, res) => {
  try {
    const token = req.headers.authorization;
    if (!token) return res.status(401).json({ error: "Token gerekli" });
    const decoded = jwt.verify(getAuthTokenFromHeader(req), JWT_SECRET);
    const user = await User.findById(decoded.id).select("premiumUntil entitlements");
    if (!user) return res.status(404).json({ error: "Kullanıcı bulunamadı" });
    res.json({
      ok: true,
      premiumUntil: user.premiumUntil || null,
      isPremium: isPremiumUser(user),
      hasAiPlus: Boolean(user.entitlements?.aiPlus)
    });
  } catch (e) {
    res.status(401).json({ error: "Auth error" });
  }
});

// --- Billing plans + checkout link (Paddle Billing) ---
router.post('/paddle/portal-link', async (req, res) => {
  const user = await requireAuth(req, res);
  if (!user) return;
  try {
    const { tier, quantity } = req.body || {};
    const parsed = parseBillingPlansFromEnv();
    if (!parsed.ok) return res.status(500).json({ error: parsed.error });
    const plan = findPlan(parsed.plans, tier);
    if (!plan) return res.status(400).json({ error: "invalid_tier" });

    const q = Math.max(1, Math.min(999, parseInt(quantity ?? plan.defaultQuantity ?? 1, 10) || 1));
    if (!plan.allowQuantity && q !== 1) return res.status(400).json({ error: "quantity_not_allowed" });

    const email = String(user.email || "").trim();
    if (!email) return res.status(400).json({ error: "email_required" });

    // Ensure Paddle customer
    if (!user.paddleCustomerId) {
      const created = await paddleRequest("/customers", {
        method: "POST",
        body: { email, name: user.nickname || user.username || null, custom_data: { userId: String(user._id) } }
      });
      const cid = created?.data?.id;
      if (!cid) return res.status(502).json({ error: "paddle_customer_create_failed" });
      user.paddleCustomerId = cid;
      await user.save();
    }

    const txn = await paddleRequest("/transactions", {
      method: "POST",
      body: {
        items: [{ price_id: plan.priceId, quantity: q }],
        customer_id: user.paddleCustomerId,
        collection_mode: "automatic",
        custom_data: { userId: String(user._id), tier: plan.tier }
      }
    });

    const checkoutUrl = txn?.data?.checkout?.url;
    if (!checkoutUrl) {
      pushAdminError("Paddle transaction missing checkout.url", { path: "billing/paddle/portal-link" });
      return res.status(502).json({ error: "paddle_checkout_url_missing" });
    }

    res.json({ ok: true, url: checkoutUrl });
  } catch (e) {
    pushAdminError(e.message, { path: "billing/paddle/portal-link" });
    res.status(500).json({ error: e.message });
  }
});

module.exports = router;
