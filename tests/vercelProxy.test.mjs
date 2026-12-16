import { test, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import zlib from "node:zlib";
import proxy from "../ydt-kelime-pratigi/lib/vercelApiProxy.mjs";

const servers = [];
function listen(handler) {
  return new Promise((resolve) => {
    const s = http.createServer(handler).listen(0, "127.0.0.1", () => resolve(s));
    servers.push(s);
  });
}
after(() => servers.forEach((s) => s.close()));

const payload = JSON.stringify({ users: Array.from({ length: 200 }, (_, i) => ({ i, name: "user" + i })) });

async function setup(backendHandler) {
  const seen = {};
  const backend = await listen((req, res) => {
    seen.acceptEncoding = req.headers["accept-encoding"];
    backendHandler(req, res);
  });
  process.env.BACKEND_URL = `http://127.0.0.1:${backend.address().port}`;
  const front = await listen(proxy);
  return { seen, base: `http://127.0.0.1:${front.address().port}` };
}

function rawGet(url, headers) {
  return new Promise((resolve, reject) => {
    http.get(url, { headers }, (res) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => resolve({ headers: res.headers, body: Buffer.concat(chunks) }));
    }).on("error", reject);
  });
}

test("proxy asks the backend for an uncompressed body", async () => {
  const { seen, base } = await setup((req, res) => {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(payload);
  });
  const r = await rawGet(`${base}/api/admin/summary`, { "accept-encoding": "gzip, deflate, br" });
  assert.equal(seen.acceptEncoding, "identity");
  assert.equal(r.headers["content-encoding"], undefined);
  assert.deepEqual(JSON.parse(r.body.toString()), JSON.parse(payload));
});

test("proxy hands back plain JSON even if the backend compresses anyway", async () => {
  const { base } = await setup((req, res) => {
    const gz = zlib.gzipSync(payload);
    res.writeHead(200, { "Content-Type": "application/json", "Content-Encoding": "gzip", "Content-Length": gz.length });
    res.end(gz);
  });
  const r = await rawGet(`${base}/api/admin/insights?days=30`, { "accept-encoding": "gzip" });
  assert.equal(r.headers["content-encoding"], undefined);
  assert.equal(r.headers["content-length"], undefined);
  assert.deepEqual(JSON.parse(r.body.toString()), JSON.parse(payload));
});
