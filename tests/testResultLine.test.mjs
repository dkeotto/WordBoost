import { test } from "node:test";
import assert from "node:assert/strict";
import { resultLine, testSummary } from "../ydt-kelime-pratigi/src/utils/testSession.js";

const run = (correct, total) =>
  testSummary(Array.from({ length: total }, (_, i) => ({ correct: i < correct })));

test("%50 (1/2) 'yarıdan fazlası' demez", () => {
  const sum = run(1, 2);
  assert.equal(sum.percent, 50);
  assert.equal(resultLine(sum).title, "Yarısı tamam");
});

test("%49 yarının altında kalır", () => {
  const sum = run(49, 100);
  assert.equal(sum.percent, 49);
  assert.equal(resultLine(sum).title, "İyi bir başlangıç");
});

test("%51 yarıdan fazladır", () => {
  const sum = run(51, 100);
  assert.equal(sum.percent, 51);
  assert.equal(resultLine(sum).title, "Yarıdan fazlası tamam");
});

test("%50'ye yuvarlanan ama yarıdan az sonuç 'yarısı' demez", () => {
  const sum = run(99, 199);
  assert.equal(sum.percent, 50);
  assert.notEqual(resultLine(sum).title, "Yarıdan fazlası tamam");
  assert.notEqual(resultLine(sum).title, "Yarısı tamam");
});

test("üst eşikler aynen çalışır", () => {
  assert.equal(resultLine(run(7, 10)).title, "Çok iyi gidiyorsun");
  assert.equal(resultLine(run(9, 10)).title, "Harika iş");
  assert.equal(resultLine(run(0, 0)).title, "İyi bir başlangıç");
});
