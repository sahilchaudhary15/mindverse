// Turns an English UI string into the chosen language.
// dict.d  : exact strings   { "Cancel": "रद्द करें" }
// dict.p  : patterns        [ ["Members ({0})", "सदस्य ({0})"] ]
// dict.w  : word swaps      [ ["scenario", "situation"] ] (simple English only)
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function makeTranslator(dict) {
  const d = (dict && dict.d) || {};
  const patterns = ((dict && dict.p) || []).map(([en, tr]) => {
    const source = escapeRe(en).replace(/\\\{(\d)\\\}/g, '(.+?)');
    return { re: new RegExp(`^${source}$`), tr };
  });
  const words = ((dict && dict.w) || []).map(([a, b]) => ({
    re: new RegExp(`\\b${escapeRe(a)}\\b`, 'g'),
    to: b,
  }));

  function core(text, depth) {
    if (!text) return text;
    if (Object.prototype.hasOwnProperty.call(d, text)) return d[text];
    for (const p of patterns) {
      const m = text.match(p.re);
      if (m) {
        const parts = m.slice(1).map((x) => (depth < 2 ? core(x, depth + 1) : x));
        return p.tr.replace(/\{(\d)\}/g, (_, i) => parts[Number(i)] ?? '');
      }
    }
    if (words.length) {
      let out = text;
      for (const w of words) out = out.replace(w.re, w.to);
      return out;
    }
    return text;
  }

  // Keeps spaces at the start and end of a text node.
  return function translate(raw) {
    if (typeof raw !== 'string') return raw;
    const trimmed = raw.trim();
    if (!trimmed) return raw;
    const start = raw.slice(0, raw.indexOf(trimmed));
    const end = raw.slice(start.length + trimmed.length);
    const out = core(trimmed, 0);
    return out === trimmed ? raw : start + out + end;
  };
}
