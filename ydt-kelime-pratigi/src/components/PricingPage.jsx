import React, { useEffect, useMemo, useState } from "react";
import Icon from "./Icon";
import { SecHeader } from "./sections/SecParts";
import "./sections/sections.css";
import "./sections/screens.css";
import { isBillingManual } from "../utils/billingMode";
import { readResponseJson } from "../utils/httpJson";
import { apiUrl } from "../utils/apiUrl";
import {
  getSalesEmail,
  mergePlansWithFallback,
  plansForManualMode,
  resolveDisplayPriceForPlan,
} from "../utils/planPresentation";
import { formatPremiumUntilTr, isUserAdFree, isUserPremium } from "../utils/premiumDisplay";

const PLAN_ICON = { adFree: "shield", premium: "crown", aiPlus: "sparkle", classroom: "school" };

/** Özellik satırının başındaki emoji ve işaretleri atar. */
const cleanFeature = (f) => String(f || "").replace(/^[^\p{L}\p{N}]+/u, "");

function PlanCard({ plan, user, onGoPremium, showCta, active }) {
  const price = resolveDisplayPriceForPlan(plan);
  const featured = plan.tier === "premium";
  return (
    <article className={`price-card${featured ? " is-featured" : ""}`}>
      <div className="price-card-top">
        <span className="price-icon"><Icon name={PLAN_ICON[plan.tier] || "star"} size={20} /></span>
        {featured && <span className="sec-tag price-flag">En kapsamlı</span>}
        {active && <span className="sec-tag price-flag is-on"><Icon name="check" size={12} /> Hesabında açık</span>}
      </div>
      <h2>{plan.label}</h2>
      <p className={`price-amount${price.length > 14 ? " is-long" : ""}`} role="status">{price}</p>
      {plan.description ? <p className="price-desc">{plan.description}</p> : null}
      {Array.isArray(plan.features) && plan.features.length > 0 ? (
        <ul className="price-features">
          {plan.features.map((f, k) => (
            <li key={k}><Icon name="check" size={15} /> <span>{cleanFeature(f)}</span></li>
          ))}
        </ul>
      ) : null}
      {showCta && user?.token && typeof onGoPremium === "function" ? (
        <button type="button" className={`sec-btn sec-btn--block${featured ? " sec-btn--primary" : ""}`} onClick={onGoPremium}>
          Satın al / yükselt
        </button>
      ) : null}
      {showCta && !user?.token ? <p className="sec-muted price-note">Satın almak için giriş yap.</p> : null}
    </article>
  );
}

/**
 * Paddle doğrulaması ve kullanıcılar için genel fiyatlandırma sayfası.
 * Manuel modda Paddle çağrısı yapılmaz.
 */
export default function PricingPage({ user, onBack, onGoPremium }) {
  const manual = useMemo(() => isBillingManual(), []);
  const salesEmail = useMemo(() => getSalesEmail(), []);
  const [plans, setPlans] = useState([]);
  const [err, setErr] = useState("");
  const [billingStatus, setBillingStatus] = useState(null);
  const [billingLoading, setBillingLoading] = useState(false);

  useEffect(() => {
    if (!user?.token) {
      setBillingStatus(null);
      return;
    }
    setBillingLoading(true);
    fetch(apiUrl("/api/billing/status"), { headers: { Authorization: user.token } })
      .then(async (r) => readResponseJson(r))
      .then((d) => {
        if (d?.ok) {
          setBillingStatus({
            isPremium: Boolean(d.isPremium),
            premiumUntil: d.premiumUntil || null,
            hasAiPlus: Boolean(d.hasAiPlus),
            isAdFree: Boolean(d.isAdFree),
          });
        } else setBillingStatus(null);
      })
      .catch(() => setBillingStatus(null))
      .finally(() => setBillingLoading(false));
  }, [user?.token]);

  useEffect(() => {
    if (manual) return;
    fetch(apiUrl("/api/billing/plans"))
      .then(async (r) => readResponseJson(r))
      .then((d) => {
        if (d?.ok) setPlans(d.items || []);
        else setErr(d?.error || "Planlar yüklenemedi");
      })
      .catch(() => setErr("Planlar yüklenemedi"));
  }, [manual]);

  const displayPlans = useMemo(() => {
    if (manual) return plansForManualMode();
    if (plans.length > 0) return mergePlansWithFallback(plans);
    return plansForManualMode();
  }, [manual, plans]);

  const showPaddleCta = !manual;

  const premiumLive =
    billingStatus != null ? billingStatus.isPremium : isUserPremium(user);
  const premiumUntilLive =
    billingStatus != null ? billingStatus.premiumUntil : user?.premiumUntil || null;
  const aiPlusLive =
    billingStatus != null ? billingStatus.hasAiPlus : Boolean(user?.entitlements?.aiPlus);

  const adFreeLive = billingStatus != null ? billingStatus.isAdFree : isUserAdFree(user);

  const contactHref = `mailto:${salesEmail}?subject=${encodeURIComponent("WordBoost — paket / fiyat sorusu")}`;

  return (
    <div className="sec-page price-page">
      <SecHeader
        eyebrow="Planlar"
        icon="crown"
        title="Daha hızlı ilerlemek için"
        sub={manual
          ? "Paketler aşağıda. Satın almak ya da okulun için teklif almak istersen bize yaz."
          : "Ödeme Paddle üzerinden güvenle yapılır. Kurumsal ve özel durumlar için bize yazabilirsin."}
        actions={
          <button type="button" className="sec-btn sec-btn--ghost" onClick={onBack}>
            <Icon name="chevronLeft" size={16} /> Uygulamaya dön
          </button>
        }
      />

      {user?.token ? (
        <section className={`sec-card price-status${premiumLive ? " is-premium" : ""}`} aria-label="Hesap üyelik durumu">
          <span className="price-icon"><Icon name={premiumLive ? "crown" : "user"} size={20} /></span>
          {billingLoading && billingStatus == null ? (
            <p className="sec-muted">Üyelik bilgisi yükleniyor…</p>
          ) : (
            <div>
              <strong>{premiumLive ? "Premium üyeliğin aktif" : "Ücretsiz hesap"}</strong>
              <p className="sec-muted">
                {premiumLive
                  ? (premiumUntilLive ? <>Bitiş: <b>{formatPremiumUntilTr(premiumUntilLive)}</b></> : "Süresiz premium.")
                  : "Aşağıdaki paketlerden birini seçerek yükseltebilirsin."}
                {aiPlusLive ? <> · <b>AI+</b> erişimin açık.</> : null}
                {adFreeLive && !premiumLive ? <> · <b>Reklamsız</b> paketin açık.</> : null}
              </p>
            </div>
          )}
        </section>
      ) : null}

      {!manual && err && <div className="sec-verdict is-bad" role="alert"><p>{err}</p></div>}
      {!manual && plans.length === 0 && !err && <p className="sec-muted">Planlar yükleniyor…</p>}

      <div className="price-grid">
        {displayPlans.map((p) => (
          <PlanCard
            key={p.tier}
            plan={p}
            user={user}
            onGoPremium={onGoPremium}
            showCta={showPaddleCta}
            active={(p.tier === "premium" && premiumLive) || (p.tier === "adFree" && adFreeLive) || (p.tier === "aiPlus" && (aiPlusLive || premiumLive))}
          />
        ))}
      </div>

      <section className="sec-card price-contact" aria-labelledby="plan-contact-title">
        <span className="price-icon"><Icon name="chat" size={20} /></span>
        <div>
          <h3 id="plan-contact-title">Okul, fatura ya da toplu hesap mı lazım?</h3>
          <p className="sec-muted">Kurumsal teklif, e-Fatura, sınıf lisansı veya toplu hesap açma için yaz; birlikte uygun paketi çıkaralım.</p>
        </div>
        <a className="sec-btn sec-btn--primary" href={contactHref}>{salesEmail}</a>
      </section>

      <footer className="price-foot">
        <a href="/terms">Kullanım şartları</a>
        <span aria-hidden> · </span>
        <a href="/privacy">Gizlilik</a>
      </footer>
    </div>
  );
}
