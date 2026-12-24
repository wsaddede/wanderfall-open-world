// Wanderfall sound: everything is synthesized with WebAudio, so the
// game ships no audio files and makes no network requests. Sounds
// start only after the first user gesture, per browser rules.

let ctx = null;
let master = null;
let engineNodes = null;

export function ensureAudio() {
  // audio must never break the game: any failure just means silence
  try {
    if (ctx) {
      if (ctx.state === "suspended") {
        const resumed = ctx.resume();
        if (resumed && resumed.catch) resumed.catch(() => {});
      }
      return ctx;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    return ctx;
  } catch (e) {
    ctx = null; master = null;
    return null;
  }
}

function tone(freq, dur, type = "sine", vol = 0.18, slideTo = null, delay = 0) {
  if (!ctx || !master) return;
  try { toneInner(freq, dur, type, vol, slideTo, delay); } catch (e) { /* silence */ }
}

function toneInner(freq, dur, type, vol, slideTo, delay) {
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noiseBurst(dur, vol, filterFreq) {
  if (!ctx || !master) return;
  try { noiseInner(dur, vol, filterFreq); } catch (e) { /* silence */ }
}

function noiseInner(dur, vol, filterFreq) {
  const len = Math.floor(ctx.sampleRate * dur);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = filterFreq;
  const gain = ctx.createGain();
  gain.gain.value = vol;
  src.connect(filter).connect(gain).connect(master);
  src.start();
}

export const sfx = {
  step() { noiseBurst(0.05, 0.05, 700); },
  pickup() { tone(880, 0.12, "sine", 0.16, 1320); },
  shard() { tone(1180, 0.22, "triangle", 0.2, 1760); tone(1760, 0.3, "sine", 0.12, null, 0.08); },
  coin() { tone(1320, 0.09, "square", 0.07); tone(1760, 0.16, "square", 0.07, null, 0.07); },
  talk() { tone(520, 0.09, "triangle", 0.12, 620); },
  accept() { tone(587, 0.14, "triangle", 0.16); tone(880, 0.2, "triangle", 0.16, null, 0.1); },
  deliver() {
    [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.26, "triangle", 0.18, null, i * 0.1));
  },
  denied() { tone(220, 0.18, "sawtooth", 0.08, 180); },
  splash() { noiseBurst(0.22, 0.12, 1200); },
  hurt() { tone(300, 0.16, "sawtooth", 0.1, 190); },
  save() { tone(784, 0.14, "sine", 0.14); tone(1047, 0.22, "sine", 0.14, null, 0.09); },
  win() {
    [392, 523, 659, 784, 1047, 1319].forEach((f, i) =>
      tone(f, 0.5, "triangle", 0.18, null, i * 0.16));
  },
  thunder() { noiseBurst(0.7, 0.16, 240); },
  neigh() { tone(640, 0.32, "sawtooth", 0.05, 420); },
  horn() { tone(392, 0.22, "square", 0.08); tone(494, 0.22, "square", 0.06); },
};

// A soft engine / hoof / water loop while riding, pitched by speed.
export function setEngine(kind, speedRatio) {
  if (!ctx || !master) return;
  try { setEngineInner(kind, speedRatio); } catch (e) { engineNodes = null; }
}

function setEngineInner(kind, speedRatio) {
  if (!kind) {
    if (engineNodes) {
      try { engineNodes.osc.stop(); } catch (e) { /* already stopped */ }
      engineNodes = null;
    }
    return;
  }
  if (!engineNodes || engineNodes.kind !== kind) {
    setEngine(null);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = kind === "car" ? "sawtooth" : "triangle";
    gain.gain.value = 0.0;
    osc.connect(gain).connect(master);
    osc.start();
    engineNodes = { osc, gain, kind };
  }
  const base = kind === "car" ? 62 : kind === "horse" ? 90 : 48;
  engineNodes.osc.frequency.value = base + speedRatio * (kind === "car" ? 95 : 40);
  engineNodes.gain.gain.value = 0.015 + speedRatio * 0.05;
}
