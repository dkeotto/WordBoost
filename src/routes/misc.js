const express = require('express');
const mongoose = require('mongoose');
const { parseBillingPlansFromEnv } = require('../lib/billingPlans');
const { getMailStatus } = require('../mail');

const router = express.Router();

router.get('/health', (req, res) => {
  const dbConnected = mongoose.connection.readyState === 1;
  res.json({
    status: dbConnected ? 'OK' : 'DEGRADED',
    db: dbConnected ? 'Connected' : 'Disconnected',
    mail: getMailStatus(),
    uptime: process.uptime(),
    requestId: req.id,
    timestamp: new Date(),
  });
});

// Readiness: bağımlılıklar hazır değilse 503 (orchestrator/healthcheck için)
router.get('/health/ready', (req, res) => {
  const dbConnected = mongoose.connection.readyState === 1;
  const mail = getMailStatus();
  const ready = dbConnected && mail.configured;
  res.status(ready ? 200 : 503).json({ ready, db: dbConnected, mail });
});

router.get('/billing/plans', (req, res) => {
  const parsed = parseBillingPlansFromEnv();
  if (!parsed.ok) return res.status(500).json({ error: parsed.error });
  // client'a sadece gerekli alanları ver
  const items = parsed.plans.map((p) => ({
    tier: p.tier,
    label: p.label,
    description: p.description,
    displayPrice: p.displayPrice || "",
    features: p.features || [],
    allowQuantity: Boolean(p.allowQuantity),
    defaultQuantity: p.defaultQuantity || 1
  }));
  res.json({ ok: true, items });
});

module.exports = router;
