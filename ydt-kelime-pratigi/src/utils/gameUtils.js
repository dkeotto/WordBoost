let audioCtx;

/** Yumuşak, kısa bir nota: hızlı giriş, doğal sönüm. */
function tone(ctx, { freq, start, dur, gain = 0.12, type = "sine" }) {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(gain, start + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(g);
  g.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + dur + 0.02);
}

/**
 * Geri bildirim sesleri: correct (iki notalı çan), wrong (alçak, sakin tek nota),
 * milestone (yükselen üç nota).
 */
export const playSound = (type) => {
  try {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
    const t = audioCtx.currentTime + 0.01;
    if (type === 'correct') {
      tone(audioCtx, { freq: 659.25, start: t, dur: 0.22, gain: 0.1 });
      tone(audioCtx, { freq: 987.77, start: t + 0.07, dur: 0.32, gain: 0.08 });
    } else if (type === 'milestone') {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(audioCtx, { freq: f, start: t + i * 0.08, dur: 0.38, gain: 0.08 }));
    } else {
      tone(audioCtx, { freq: 293.66, start: t, dur: 0.28, gain: 0.09, type: 'triangle' });
      tone(audioCtx, { freq: 246.94, start: t + 0.09, dur: 0.3, gain: 0.06, type: 'triangle' });
    }
  } catch (e) {
    console.log('Ses çalınamadı:', e);
  }
};

export const generateOptions = (correctWord, allWords) => {
  const options = [correctWord];
  const otherWords = allWords.filter((w) => w.term !== correctWord.term);
  const usedIndices = new Set();

  while (options.length < 4 && usedIndices.size < otherWords.length) {
    const randomIndex = Math.floor(Math.random() * otherWords.length);
    if (!usedIndices.has(randomIndex)) {
      usedIndices.add(randomIndex);
      const wrongWord = otherWords[randomIndex];
      if (!(options || []).find((o) => o.term === wrongWord.term)) {
        options.push(wrongWord);
      }
    }
  }

  while (options.length < 4) {
    options.push(correctWord);
  }

  return options.sort(() => Math.random() - 0.5);
};
