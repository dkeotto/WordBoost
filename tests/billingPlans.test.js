const test = require("node:test");
const assert = require("node:assert/strict");
const {
  parseBillingPlansFromEnv,
  findPlan,
} = require("../src/lib/billingPlans");

function withEnv(raw, fn) {
  const prev = process.env.PADDLE_PRICE_IDS;
  if (raw === undefined) delete process.env.PADDLE_PRICE_IDS;
  else process.env.PADDLE_PRICE_IDS = raw;
  try {
    return fn();
  } finally {
    if (prev === undefined) delete process.env.PADDLE_PRICE_IDS;
    else process.env.PADDLE_PRICE_IDS = prev;
  }
}

test("PADDLE_PRICE_IDS yoksa hata", () => {
  withEnv(undefined, () => {
    const r = parseBillingPlansFromEnv();
    assert.equal(r.ok, false);
  });
});

test("geçersiz JSON hata", () => {
  withEnv("{bozuk", () => {
    assert.equal(parseBillingPlansFromEnv().ok, false);
  });
});

test("geçerli planlar parse edilir", () => {
  withEnv(
    JSON.stringify({
      premium: { priceId: "pri_123", label: "Premium", features: ["a"] },
      aiPlus: { priceId: "pri_456" },
    }),
    () => {
      const r = parseBillingPlansFromEnv();
      assert.equal(r.ok, true);
      assert.equal(r.plans.length, 2);
      const premium = findPlan(r.plans, "premium");
      assert.equal(premium.priceId, "pri_123");
      assert.deepEqual(premium.features, ["a"]);
    }
  );
});

test("pri_ ile başlamayan priceId reddedilir", () => {
  withEnv(JSON.stringify({ premium: { priceId: "abc" } }), () => {
    assert.equal(parseBillingPlansFromEnv().ok, false);
  });
});

test("findPlan bulunamazsa null", () => {
  assert.equal(findPlan([], "yok"), null);
});
