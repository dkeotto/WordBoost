import { test, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import zlib from "node:zlib";
import { proxyApiToBackend } from "../ydt-kelime-pratigi/lib/vercelMiddlewareProxy.mjs";

const servers = [];
after(() => servers.forEach((s) => s.close()));

const payload = JSON.stringify({ words: Array.from({ length: 300 }, (_, i) => ({ i, word: "word" + i })) });

async function gzipBackend() {
  const s = await new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const body = zlib.gzipSync(payload);
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Encoding": "gzip",
        "Content-Length": String(body.length),
      });
      res.end(body);
    }).listen(0, "127.0.0.1", () => resolve(srv));
  });
  servers.push(s);
  process.env.BACKEND_URL = `http://127.0.0.1:${s.address().port}`;
}

test("middleware proxy does not claim gzip for a body fetch already decoded", async () => {
  await gzipBackend();
  const res = await proxyApiToBackend(
    new Request("https://wordboost.com.tr/api/words", { headers: { "accept-encoding": "gzip, br" } })
  );
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("content-encoding"), null);
  assert.equal(res.headers.get("content-length"), null);
  const text = await res.text();
  assert.equal(text, payload);
});
