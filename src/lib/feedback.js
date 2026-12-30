// Small sounds, vibration and confetti for the app. Everything is generated in the browser
// (no audio files, no downloads) and every part can be turned off in Settings.
const KEY_SOUND = 'mv_fx_sound';
const KEY_HAPTIC = 'mv_fx_haptic';

const read = (k) => {
  try { return localStorage.getItem(k) !== '0'; } catch { return true; }
};
const write = (k, on) => {
  try { localStorage.setItem(k, on ? '1' : '0'); } catch { /* storage can be blocked */ }
};

export const fxSettings = {
  sound: () => read(KEY_SOUND),
  haptic: () => read(KEY_HAPTIC),
  setSound: (on) => write(KEY_SOUND, on),
  setHaptic: (on) => write(KEY_HAPTIC, on),
};

const reducedMotion = () => {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
};

export function vibrate(pattern) {
  if (!fxSettings.haptic()) return;
  try { navigator.vibrate?.(pattern); } catch { /* not supported */ }
}

let ctx = null;
function audio() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) ctx = new AC();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  } catch { return null; }
}

/** notes: [[frequencyHz, startSec, durationSec], ...] */
function tones(notes, { type = 'sine', gain = 0.06 } = {}) {
  if (!fxSettings.sound()) return;
  const ac = audio();
  if (!ac) return;
  const t0 = ac.currentTime;
  for (const [f, at, dur] of notes) {
    try {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = type;
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0 + at);
      g.gain.exponentialRampToValueAtTime(gain, t0 + at + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + dur);
      o.connect(g).connect(ac.destination);
      o.start(t0 + at);
      o.stop(t0 + at + dur + 0.02);
    } catch { /* ignore */ }
  }
}

export function celebrate() {
  if (reducedMotion()) return;
  try { window.dispatchEvent(new Event('mv:confetti')); } catch { /* ignore */ }
}

export const fx = {
  /** Firecracker pop: a short crackle and a buzz. */
  pop() {
    vibrate([12, 30, 10]);
    tones([[1200, 0, 0.03], [320, 0.02, 0.06], [900, 0.07, 0.03], [220, 0.09, 0.08]], { type: 'square', gain: 0.03 });
  },
  /** Light tap: like, follow, send. */
  tap() {
    vibrate(8);
    tones([[660, 0, 0.07]], { gain: 0.035 });
  },
  correct() {
    vibrate(18);
    tones([[660, 0, 0.12], [880, 0.1, 0.18]]);
  },
  wrong() {
    vibrate([40, 40, 40]);
    tones([[220, 0, 0.18], [170, 0.14, 0.24]], { type: 'triangle', gain: 0.07 });
  },
  success() {
    vibrate([15, 40, 25]);
    tones([[523, 0, 0.12], [659, 0.1, 0.12], [784, 0.2, 0.22]]);
  },
  levelUp() {
    vibrate([30, 50, 30, 50, 70]);
    tones([[523, 0, 0.13], [659, 0.12, 0.13], [784, 0.24, 0.13], [1047, 0.36, 0.4]]);
    celebrate();
  },
  perfect() {
    vibrate([25, 40, 25, 40, 60]);
    tones([[784, 0, 0.12], [988, 0.11, 0.12], [1175, 0.22, 0.34]]);
    celebrate();
  },
};
