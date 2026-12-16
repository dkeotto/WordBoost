import test from 'node:test';
import assert from 'node:assert';
import { profileSummary, avatarKind } from '../ydt-kelime-pratigi/src/utils/profileStats.js';

test('profil özeti: sayılar, başarı oranı ve katılım tarihi', () => {
  const s = profileSummary({
    stats: { studied: 240, known: 180, unknown: 60 }, streak: 5,
    badges: ['newbie', 'streak_3', 'bilinmeyen_rozet'], createdAt: '2026-03-04T10:00:00Z',
  });
  assert.strictEqual(s.studied, 240);
  assert.strictEqual(s.known, 180);
  assert.strictEqual(s.unknown, 60);
  assert.strictEqual(s.streak, 5);
  assert.strictEqual(s.successRate, 75);
  assert.strictEqual(s.joinedLabel, 'Mart 2026');
  assert.deepStrictEqual(s.earned.map((b) => b.id), ['newbie', 'streak_3', 'bilinmeyen_rozet']);
  assert.ok(!s.locked.some((b) => s.earned.some((e) => e.id === b.id)));
  assert.strictEqual(s.earned.length + s.locked.length, 12); // 11 tanımlı + 1 bilinmeyen
});

test('sıradaki hedefler: kelime ve seri', () => {
  const s = profileSummary({ stats: { known: 180, studied: 200 }, streak: 5 });
  assert.deepStrictEqual(s.nextKnown, { target: 500, remaining: 320, pct: 36, badgeId: 'known_500' });
  assert.deepStrictEqual(s.nextStreak, { target: 7, remaining: 2, pct: 71, badgeId: 'streak_7' });
  const max = profileSummary({ stats: { known: 1200 }, streak: 40 });
  assert.strictEqual(max.nextKnown, null);
  assert.strictEqual(max.nextStreak, null);
});

test('eksik veya bozuk veri çökmez', () => {
  const s = profileSummary({});
  assert.strictEqual(s.successRate, 0);
  assert.strictEqual(s.joinedLabel, null);
  assert.deepStrictEqual(s.earned, []);
  assert.strictEqual(s.nextKnown.target, 100);
  assert.strictEqual(profileSummary({ stats: { known: 9, studied: 3 } }).successRate, 100);
  assert.strictEqual(profileSummary({ createdAt: 'yok' }).joinedLabel, null);
  assert.strictEqual(profileSummary(null).studied, 0);
});

test('avatar türü: resim adresi mi, harf mi', () => {
  assert.strictEqual(avatarKind('https://api.dicebear.com/7.x/x.svg'), 'image');
  assert.strictEqual(avatarKind('data:image/png;base64,AAA'), 'image');
  assert.strictEqual(avatarKind('👤'), 'initial');
  assert.strictEqual(avatarKind(''), 'initial');
  assert.strictEqual(avatarKind('javascript:alert(1)'), 'initial');
});
