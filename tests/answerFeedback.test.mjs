import test from 'node:test';
import assert from 'node:assert';
import { feedbackFor, countToday, COMBO_MILESTONES } from '../ydt-kelime-pratigi/src/utils/answerFeedback.js';

test('bilinen kelime: sakin, kısa bir onay ve +1', () => {
  const f = feedbackFor({ known: true, combo: 1, todayCount: 3, goal: 20, seed: 0 });
  assert.strictEqual(f.tone, 'known');
  assert.ok(f.title.length > 0 && !/[\u{1F300}-\u{1FAFF}]/u.test(f.title), 'emoji yok');
  assert.strictEqual(f.detail, '+1 bilinen kelime');
  assert.strictEqual(f.milestone, false);
  assert.match(feedbackFor({ known: true, combo: 3, todayCount: 3, goal: 20 }).detail, /3 doğru üst üste/);
});

test('bilinmeyen kelime: suçlamayan dil, tekrar listesine eklendi', () => {
  const f = feedbackFor({ known: false, combo: 0, todayCount: 4, goal: 20, seed: 1 });
  assert.strictEqual(f.tone, 'unknown');
  assert.strictEqual(f.title, 'Tekrar listesine eklendi');
  assert.ok(!/yanlış|hata|kötü/i.test(f.title + f.detail));
});

test('seri kilometre taşları', () => {
  assert.deepStrictEqual(COMBO_MILESTONES, [5, 10, 20, 30, 50, 100]);
  const f = feedbackFor({ known: true, combo: 10, todayCount: 12, goal: 50 });
  assert.strictEqual(f.tone, 'combo');
  assert.strictEqual(f.title, '10 doğru üst üste');
  assert.strictEqual(f.milestone, true);
  assert.strictEqual(feedbackFor({ known: true, combo: 11, todayCount: 13, goal: 50 }).milestone, false);
});

test('günlük hedef tam o anda kutlanır (her iki cevapta da), seriden önce gelir', () => {
  const g = feedbackFor({ known: true, combo: 10, todayCount: 20, goal: 20 });
  assert.strictEqual(g.tone, 'goal');
  assert.strictEqual(g.milestone, true);
  assert.match(g.title, /hedef/i);
  assert.strictEqual(feedbackFor({ known: false, combo: 0, todayCount: 20, goal: 20 }).tone, 'goal');
  assert.notStrictEqual(feedbackFor({ known: true, combo: 1, todayCount: 21, goal: 20 }).tone, 'goal');
});

test('bugünkü çalışma sayısı yerel güne göre', () => {
  const now = new Date(2026, 11, 16, 15, 0);
  const h = [
    { date: new Date(2026, 11, 16, 9, 0).toISOString() },
    { date: new Date(2026, 11, 16, 0, 5).toISOString() },
    { date: new Date(2026, 11, 15, 23, 59).toISOString() },
    { date: 'bozuk' },
    null,
  ];
  assert.strictEqual(countToday(h, now), 2);
  assert.strictEqual(countToday(undefined, now), 0);
});
