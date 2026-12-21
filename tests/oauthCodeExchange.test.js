const test = require("node:test");
const assert = require("node:assert/strict");
const { createOAuthCodeStore, DEFAULT_TTL_MS } = require("../src/lib/oauthCodes");
const { createExchangeHandler } = require("../src/routes/auth");

function fakeRes() {
  return {
    statusCode: 200,
    body: undefined,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

function setup({ now } = {}) {
  const codes = createOAuthCodeStore(now ? { now } : {});
  const users = new Map([["u1", { _id: "u1", username: "ayse", nickname: "Ayşe", stats: { learned: 3 } }]]);
  const lookups = [];
  const handler = createExchangeHandler({
    codes,
    findUserById: async (id) => { lookups.push(id); return users.get(id) || null; },
    signToken: (user) => `jwt-for-${user._id}`,
  });
  const exchange = async (code) => {
    const res = fakeRes();
    await handler({ body: { code } }, res);
    return res;
  };
  return { codes, exchange, lookups };
}

test("kod üretilir: rastgele, URL-güvenli ve kullanıcıya bağlı", () => {
  const { codes } = setup();
  const a = codes.issue("u1");
  const b = codes.issue("u1");
  assert.notEqual(a, b);
  assert.match(a, /^[A-Za-z0-9_-]{40,}$/);
  assert.equal(codes.consume(a), "u1");
  assert.throws(() => codes.issue(""));
});

test("varsayılan süre yaklaşık 60 sn", () => {
  assert.equal(DEFAULT_TTL_MS, 60 * 1000);
});

test("geçerli kod token ve kullanıcı döndürür", async () => {
  const { codes, exchange } = setup();
  const res = await exchange(codes.issue("u1"));
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.token, "jwt-for-u1");
  assert.equal(res.body.user.username, "ayse");
  assert.equal(res.body.user.nickname, "Ayşe");
  assert.deepEqual(res.body.user.stats, { learned: 3 });
});

test("kod tek kullanımlık: ikinci deneme 400", async () => {
  const { codes, exchange } = setup();
  const code = codes.issue("u1");
  assert.equal((await exchange(code)).statusCode, 200);
  const again = await exchange(code);
  assert.equal(again.statusCode, 400);
  assert.equal(again.body.token, undefined);
  assert.equal(codes.size(), 0);
});

test("süresi dolan kod 400 ve silinir", async () => {
  let t = 1_000_000;
  const { codes, exchange, lookups } = setup({ now: () => t });
  const code = codes.issue("u1");
  t += DEFAULT_TTL_MS - 1;
  const fresh = codes.issue("u1");
  t += 1; // ilk kodun süresi tam doldu
  const res = await exchange(code);
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.error, "invalid_code");
  assert.deepEqual(lookups, []);
  assert.equal((await exchange(fresh)).statusCode, 200);
  assert.equal(codes.size(), 0);
});

test("süresi dolan kodlar yeni kod üretilirken temizlenir", () => {
  let t = 0;
  const codes = createOAuthCodeStore({ now: () => t, ttlMs: 10 });
  codes.issue("u1");
  codes.issue("u2");
  t = 10;
  codes.issue("u3");
  assert.equal(codes.size(), 1);
});

test("bilinmeyen, boş veya hatalı biçimli kod 400", async () => {
  const { exchange, lookups } = setup();
  for (const bad of ["yok-boyle-kod", "", undefined, 123, { $ne: null }]) {
    const res = await exchange(bad);
    assert.equal(res.statusCode, 400, `kod: ${JSON.stringify(bad)}`);
    assert.equal(res.body.error, "invalid_code");
  }
  assert.deepEqual(lookups, []);
});

test("kullanıcı silinmişse kod 400 döner ve yine tüketilir", async () => {
  const { codes, exchange } = setup();
  const code = codes.issue("silinmis");
  assert.equal((await exchange(code)).statusCode, 400);
  assert.equal(codes.size(), 0);
});
