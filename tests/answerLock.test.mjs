import test from "node:test";
import assert from "node:assert/strict";
import { answersToday, lockedAnswer, addToHistory, nextOpenIndex, claimGuestItem } from "../ydt-kelime-pratigi/src/utils/answerLock.js";
import { countToday } from "../ydt-kelime-pratigi/src/utils/answerFeedback.js";

const now = new Date(2026, 2, 10, 12, 0);
const at = (h, day = 10) => new Date(2026, 2, day, h).toISOString();

test("cevaplanan kelime gün boyu kilitlidir, ertesi gün açılır", () => {
  const history = [{ term: "Infect", known: false, date: at(9) }, { term: "abandon", known: true, date: at(23, 9) }];
  const a = answersToday(history, now);
  assert.equal(lockedAnswer(a, "infect").known, false);
  assert.equal(lockedAnswer(a, "abandon"), null);
  assert.equal(lockedAnswer(answersToday(history, new Date(2026, 2, 11, 1)), "infect"), null);
});

test("tekrar destesinde kelime bir kez daha cevaplanır, sonra yine kilitlenir", () => {
  const start = new Date(2026, 2, 10, 11).getTime();
  let history = [{ term: "infect", known: false, date: at(9) }];
  assert.equal(lockedAnswer(answersToday(history, now), "infect", start), null);
  history = addToHistory(history, "infect", true, now);
  assert.equal(lockedAnswer(answersToday(history, now), "infect", start).known, true);
  assert.equal(countToday(history, now), 1);
});

test("ilerlerken cevaplanmış kelimeler atlanır", () => {
  const deck = ["a", "b", "a", "c"].map((term) => ({ term }));
  const a = answersToday([{ term: "b", known: true, date: at(9) }], now);
  assert.equal(nextOpenIndex(deck, 0, a), 3);
  assert.equal(nextOpenIndex(deck, 3, a), -1);
});

test("misafirin oyun sorusu günde bir kez sayılır", () => {
  const data = {};
  const storage = { getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = v; } };
  assert.equal(claimGuestItem("synonyms", "x", storage, now), true);
  assert.equal(claimGuestItem("synonyms", "X", storage, now), false);
  assert.equal(claimGuestItem("phrasal", "x", storage, now), true);
  assert.equal(claimGuestItem("synonyms", "x", storage, new Date(2026, 2, 11)), true);
});
