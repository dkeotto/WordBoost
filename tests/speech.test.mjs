import test from 'node:test';
import assert from 'node:assert';
import { ACCENTS, RATES, voiceScore, voicesForAccent, pickVoice, normalizePrefs } from '../ydt-kelime-pratigi/src/utils/speech.js';

const v = (name, lang, extra = {}) => ({ name, lang, voiceURI: name, localService: true, ...extra });
const VOICES = [
  v('Microsoft David - English (United States)', 'en-US'),
  v('Microsoft Aria Online (Natural) - English (United States)', 'en-US', { localService: false }),
  v('Google US English', 'en-US', { localService: false }),
  v('Google UK English Female', 'en-GB', { localService: false }),
  v('Daniel', 'en_GB'),
  v('Karen', 'en-AU'),
  v('Microsoft Tolga - Turkish', 'tr-TR'),
  v('eSpeak English', 'en'),
];

test('aksanlar ve hızlar', () => {
  assert.deepStrictEqual(ACCENTS.map((a) => a.id), ['en-US', 'en-GB', 'en-AU']);
  assert.ok(RATES.some((r) => r.id === 'normal'));
});

test('doğal sesler robotik seslerin önüne geçer', () => {
  const aria = VOICES[1], david = VOICES[0], espeak = VOICES[7];
  assert.ok(voiceScore(aria, 'en-US') > voiceScore(VOICES[2], 'en-US'));
  assert.ok(voiceScore(VOICES[2], 'en-US') > voiceScore(david, 'en-US'));
  assert.ok(voiceScore(david, 'en-US') > voiceScore(espeak, 'en-US'));
});

test('aksana göre sesler: doğru dil, en iyisi önce, Türkçe ses yok', () => {
  assert.deepStrictEqual(voicesForAccent(VOICES, 'en-GB').map((x) => x.name), ['Google UK English Female', 'Daniel']);
  assert.strictEqual(voicesForAccent(VOICES, 'en-US')[0].name, VOICES[1].name);
  assert.ok(!voicesForAccent(VOICES, 'en-US').some((x) => x.lang.startsWith('tr')));
});

test('ses seçimi: kayıtlı ses, yoksa en iyisi, aksan yoksa en iyi İngilizce', () => {
  assert.strictEqual(pickVoice(VOICES, { accent: 'en-US', voiceURI: 'Google US English' }).name, 'Google US English');
  // Kayıtlı ses başka aksandaysa yok sayılır
  assert.strictEqual(pickVoice(VOICES, { accent: 'en-GB', voiceURI: 'Google US English' }).name, 'Google UK English Female');
  assert.strictEqual(pickVoice(VOICES, { accent: 'en-AU' }).name, 'Karen');
  const noAu = VOICES.filter((x) => x.lang !== 'en-AU');
  assert.ok(pickVoice(noAu, { accent: 'en-AU' }).lang.startsWith('en'));
  assert.strictEqual(pickVoice([], { accent: 'en-US' }), null);
  assert.strictEqual(pickVoice([VOICES[6]], { accent: 'en-US' }), null);
});

test('bozuk kayıtlı tercih varsayılana döner', () => {
  assert.deepStrictEqual(normalizePrefs(null), { accent: 'en-US', rate: 'normal', voiceURI: null });
  assert.deepStrictEqual(normalizePrefs({ accent: 'fr-FR', rate: 9, voiceURI: 5 }), { accent: 'en-US', rate: 'normal', voiceURI: null });
  assert.deepStrictEqual(normalizePrefs({ accent: 'en-GB', rate: 'slow', voiceURI: 'Daniel' }), { accent: 'en-GB', rate: 'slow', voiceURI: 'Daniel' });
});
