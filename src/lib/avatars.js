// Ready-made profile pictures: an animal on a coloured background.
// A preset is stored in profiles.avatar_url as "preset:<animal>-<colour>", so no upload is needed.
export const ANIMALS = ['🦊', '🐼', '🦉', '🐯', '🦦', '🐺', '🐨', '🦅', '🐬', '🦋', '🐙', '🦄',
  // More characters. New ones are only ever added at the end so saved avatars keep their look.
  '🐱', '🐶', '🐰', '🐻', '🦁', '🐸', '🐵', '🐧', '🦖', '🐲', '🦈', '🐢', '🦜', '🐝', '🦔', '🐹', '🦥', '🦩', '🐳', '🦝', '🐮', '🐷', '🐔', '🦇', '👽', '🤖', '👻', '🧙', '🥷', '🧛', '🚀', '⚡'];
export const COLORS = [
  ['#e8883a', '#5f7c8a'],
  ['#ec4899', '#f97316'],
  ['#06b6d4', '#2563eb'],
  ['#10b981', '#0ea5e9'],
  ['#f59e0b', '#ef4444'],
  ['#8b5cf6', '#ec4899'],
  ['#14b8a6', '#84cc16'],
  ['#6366f1', '#06b6d4'],
  ['#f43f5e', '#fb923c'],
  ['#0ea5e9', '#a855f7'],
  ['#22c55e', '#eab308'],
  ['#1e293b', '#6366f1'],
  ['#d946ef', '#3b82f6'],
  ['#f97316', '#facc15'],
];

const PREFIX = 'preset:';
export const isPreset = (v) => typeof v === 'string' && v.startsWith(PREFIX);

export function presetCode(animal, color) {
  return `${PREFIX}${animal}-${color}`;
}

export function randomPreset() {
  return presetCode(Math.floor(Math.random() * ANIMALS.length), Math.floor(Math.random() * COLORS.length));
}

// The same name always gets the same picture, so people without a photo still look distinct.
export function presetForName(name = '') {
  let h = 0;
  for (let i = 0; i < name.length; i += 1) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return presetCode(h % ANIMALS.length, Math.floor(h / ANIMALS.length) % COLORS.length);
}

export function parsePreset(code) {
  const m = /^preset:(\d+)-(\d+)$/.exec(code || '');
  const a = m ? Number(m[1]) % ANIMALS.length : 0;
  const c = m ? Number(m[2]) % COLORS.length : 0;
  return { emoji: ANIMALS[a], background: `linear-gradient(135deg, ${COLORS[c][0]}, ${COLORS[c][1]})` };
}
