const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("crypto");
const {
  verifyPaddleWebhookSignature,
  timingSafeEqualHex,
} = require("../src/lib/paddleSignature");

const SECRET = "test_webhook_secret_123";

function withSecret(secret, fn) {
  const prev = process.env.PADDLE_WEBHOOK_SECRET;
  if (secret === undefined) delete process.env.PADDLE_WEBHOOK_SECRET;
  else process.env.PADDLE_WEBHOOK_SECRET = secret;
  try {
    return fn();
  } finally {
    if (prev === undefined) delete process.env.PADDLE_WEBHOOK_SECRET;
    else process.env.PADDLE_WEBHOOK_SECRET = prev;
  }
}

function hmac(secret, ts, body) {
  return crypto
    .createHmac("sha256", secret)
    .update(`${ts}:${body}`, "utf8")
    .digest("hex");
}

test("geçerli imza kabul edilir", () => {
  withSecret(SECRET, () => {
    const body = JSON.stringify({ event_type: "subscription.created" });
    const h1 = hmac(SECRET, "1700000000", body);
    assert.deepEqual(
      verifyPaddleWebhookSignature(body, `ts=1700000000;h1=${h1}`),
      { ok: true }
    );
  });
});

test("yanlış imza reddedilir", () => {
  withSecret(SECRET, () => {
    const res = verifyPaddleWebhookSignature(
      "body",
      `ts=1700000000;h1=${"a".repeat(64)}`
    );
    assert.equal(res.ok, false);
  });
});

test("secret eksikse reddedilir", () => {
  withSecret(undefined, () => {
    const res = verifyPaddleWebhookSignature("body", "ts=1;h1=abc");
    assert.equal(res.ok, false);
  });
});

test("boş / biçimsiz header reddedilir", () => {
  withSecret(SECRET, () => {
    assert.equal(verifyPaddleWebhookSignature("body", "").ok, false);
    assert.equal(verifyPaddleWebhookSignature("body", "saçma").ok, false);
  });
});

test("timingSafeEqualHex eşit/farklı/boş", () => {
  assert.equal(timingSafeEqualHex("abcd", "abcd"), true);
  assert.equal(timingSafeEqualHex("ABCD", "abcd"), true);
  assert.equal(timingSafeEqualHex("abcd", "abce"), false);
  assert.equal(timingSafeEqualHex("", ""), false);
});
