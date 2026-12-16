import { test } from "node:test";
import assert from "node:assert/strict";
import { dashboardStats, heatLevel, xpInfo } from "../ydt-kelime-pratigi/src/utils/dashboardStats.js";

const now = new Date(2026, 11, 16, 15, 0, 0); // 16 Aralık 2026, Çarşamba
const at = (daysAgo, hour = 10) => {
  const d = new Date(2026, 11, 16 - daysAgo, hour, 0, 0);
  return d.toISOString();
};
const words = [
  { term: "abate", meaning: "azalmak", level: "C1", ydt: true },
  { term: "brisk", meaning: "canlı", level: "B2", ydt: true },
  { term: "cat", meaning: "kedi", level: "A1" },
  { term: "dwell", meaning: "oturmak", level: "B2", ydt: true },
];

test("empty history gives zeros and no crash", () => {
  const s = dashboardStats({ history: [], words, now });
  assert.equal(s.hasData, false);
  assert.equal(s.today.studied, 0);
  assert.equal(s.streak.current, 0);
  assert.equal(s.heatmap.length, 26);
  assert.ok(s.heatmap.every((c) => c.length === 7));
  assert.equal(s.pace.etaDays, null);
  assert.equal(s.busiest, null);
});

test("streak, today, week and best day", () => {
  const history = [
    { term: "abate", known: true, date: at(0) },
    { term: "brisk", known: false, date: at(0) },
    { term: "cat", known: true, date: at(1) },
    { term: "dwell", known: true, date: at(2) },
    { term: "dwell", known: true, date: at(2) },
    { term: "dwell", known: false, date: at(2) },
    { term: "cat", known: true, date: at(10) },
  ];
  const s = dashboardStats({ history, words, goal: 4, now });
  assert.equal(s.today.studied, 2);
  assert.equal(s.today.pct, 50);
  assert.equal(s.today.left, 2);
  assert.equal(s.streak.current, 3);
  assert.equal(s.streak.best, 3);
  assert.equal(s.week.studied, 6);
  assert.equal(s.prevWeek.studied, 1);
  assert.equal(s.totals.bestDay.studied, 3);
  assert.equal(s.totals.activeDays, 4);
});

test("streak still counts when today is not studied yet", () => {
  const history = [
    { term: "cat", known: true, date: at(1) },
    { term: "cat", known: true, date: at(2) },
  ];
  assert.equal(dashboardStats({ history, words, now }).streak.current, 2);
});

test("mastery uses the latest answer per word and level coverage", () => {
  const history = [
    { term: "brisk", known: false, date: at(0, 12) }, // en yeni: bilinmiyor
    { term: "brisk", known: true, date: at(1) },
    { term: "dwell", known: true, date: at(1) },
    { term: "abate", known: true, date: at(2) },
  ];
  const s = dashboardStats({ history, words, now });
  assert.equal(s.totals.mastered, 2);
  const b2 = s.levels.find((l) => l.level === "B2");
  assert.deepEqual([b2.mastered, b2.total, b2.pct], [1, 2, 50]);
  assert.equal(s.pace.ydtTotal, 3);
  assert.equal(s.pace.ydtMastered, 2);
  assert.equal(s.pace.ydtLeft, 1);
  assert.equal(s.pace.newLast14, 3);
  assert.ok(s.pace.etaDays >= 1);
});

test("recent is newest first and distinct; hardest sorted by misses", () => {
  const history = [
    { term: "dwell", known: false, date: at(0, 14) },
    { term: "brisk", known: false, date: at(0, 13) },
    { term: "dwell", known: false, date: at(0, 12) },
    { term: "abate", known: true, date: at(0, 11) },
  ];
  const s = dashboardStats({ history, words, now });
  assert.deepEqual(s.recent.map((r) => r.term), ["dwell", "brisk", "abate"]);
  assert.equal(s.recent[0].meaning, "oturmak");
  assert.deepEqual(s.hardest.map((h) => [h.term, h.count]), [["dwell", 2], ["brisk", 1]]);
});

test("unsorted history and bad rows are handled", () => {
  const history = [
    { term: "cat", known: true, date: at(3) },
    null,
    { term: "abate", known: true, date: "not-a-date" },
    { term: "dwell", known: false, date: at(0) },
  ];
  const s = dashboardStats({ history, words, now });
  assert.equal(s.totals.answers, 2);
  assert.equal(s.recent[0].term, "dwell");
});

test("hour buckets and modules", () => {
  const history = [
    { term: "cat", known: true, date: at(0, 8) },
    { term: "cat", known: false, date: at(0, 20) },
    { term: "cat", known: true, date: at(0, 21) },
  ];
  const s = dashboardStats({ history, words, now, moduleStats: { synonyms: { attempted: 4, correct: 3 } } });
  assert.equal(s.busiest.id, "evening");
  assert.equal(s.hours.find((h) => h.id === "evening").accuracy, 50);
  assert.equal(s.modules.synonyms.accuracy, 75);
  assert.equal(s.modules.synonyms.wrong, 1);
  assert.equal(s.xp.xp, 2 * 10 + 3 * 15);
});

test("xp levels and heat levels", () => {
  assert.equal(xpInfo(0).label, "Başlangıç");
  assert.equal(xpInfo(300).label, "Öğrenci");
  assert.equal(xpInfo(550).pct, 50);
  assert.equal(xpInfo(9000).nextMin, null);
  assert.equal(heatLevel(0, 10), 0);
  assert.equal(heatLevel(1, 1), 1);
  assert.equal(heatLevel(10, 10), 4);
});
