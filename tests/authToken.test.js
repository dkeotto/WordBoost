const test = require("node:test");
const assert = require("node:assert/strict");
const { getAuthTokenFromHeader } = require("../src/lib/authToken");

test("Bearer token ayrıştırılır", () => {
  assert.equal(
    getAuthTokenFromHeader({ headers: { authorization: "Bearer abc.def" } }),
    "abc.def"
  );
});

test("ham token kabul edilir", () => {
  assert.equal(
    getAuthTokenFromHeader({ headers: { authorization: "abc.def" } }),
    "abc.def"
  );
});

test("boş header boş string", () => {
  assert.equal(getAuthTokenFromHeader({ headers: {} }), "");
  assert.equal(getAuthTokenFromHeader({}), "");
  assert.equal(getAuthTokenFromHeader(null), "");
});

test("büyük/küçük harf Bearer", () => {
  assert.equal(
    getAuthTokenFromHeader({ headers: { authorization: "bearer xyz" } }),
    "xyz"
  );
});
