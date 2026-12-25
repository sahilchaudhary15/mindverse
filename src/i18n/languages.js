export const LANGUAGES = [
  { code: 'en', label: 'English (simple)', native: 'English (Simple)' },
  { code: 'hinglish', label: 'Hinglish', native: 'Hinglish' },
  { code: 'hi', label: 'Hindi', native: 'हिन्दी' },
  { code: 'ta', label: 'Tamil', native: 'தமிழ்' },
  { code: 'bn', label: 'Bengali', native: 'বাংলা' },
  { code: 'mr', label: 'Marathi', native: 'मराठी' },
];

export const HTML_LANG = { en: 'en', hinglish: 'hi-Latn', hi: 'hi', ta: 'ta', bn: 'bn', mr: 'mr' };
export const STORAGE_KEY = 'mv_lang';

const loaders = {
  en: () => import('./dict/en.json'),
  hinglish: () => import('./dict/hinglish.json'),
  hi: () => import('./dict/hi.json'),
  ta: () => import('./dict/ta.json'),
  bn: () => import('./dict/bn.json'),
  mr: () => import('./dict/mr.json'),
};

export async function loadDictionary(code) {
  const load = loaders[code] || loaders.en;
  const mod = await load();
  return mod.default || mod;
}
