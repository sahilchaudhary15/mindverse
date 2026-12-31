// Builds a share image in the browser (no server, no download) and hands it to the phone's share sheet.
export const APP_URL = 'https://mindverse-plum.vercel.app';

function wrap(ctx, text, maxWidth) {
  const words = String(text).split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = w; } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

/** @param {{emoji?:string, kicker?:string, big:string, title:string, sub?:string, from?:string, link?:string}} c */
export async function renderShareCard(c) {
  try { await Promise.all([document.fonts.load('800 80px "Bricolage Grotesque"'), document.fonts.load('600 40px Nunito')]); } catch { /* fonts optional */ }
  const W = 1080;
  const H = 1350;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const x = cv.getContext('2d');
  const g = x.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#2b1a2e'); g.addColorStop(0.55, '#4a1f3a'); g.addColorStop(1, '#c2410c');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  // soft glow
  const r = x.createRadialGradient(W * 0.8, H * 0.15, 0, W * 0.8, H * 0.15, 520);
  r.addColorStop(0, 'rgba(251,191,36,0.45)'); r.addColorStop(1, 'rgba(251,191,36,0)');
  x.fillStyle = r; x.fillRect(0, 0, W, H);
  // dots
  x.fillStyle = 'rgba(255,255,255,0.12)';
  for (let i = 0; i < 40; i++) { x.beginPath(); x.arc((i * 197) % W, (i * 331) % H, 3 + (i % 4), 0, 7); x.fill(); }

  x.textAlign = 'center';
  x.fillStyle = '#fff';
  x.font = '800 54px "Bricolage Grotesque", Nunito, sans-serif';
  x.fillText('MINDVERSE', W / 2, 130);
  x.font = '600 28px Nunito, sans-serif'; x.fillStyle = 'rgba(255,255,255,0.7)';
  x.fillText('Connect • Learn • Grow', W / 2, 176);

  // card
  x.fillStyle = 'rgba(255,255,255,0.10)';
  x.beginPath(); x.roundRect(90, 260, W - 180, 700, 56); x.fill();
  x.strokeStyle = 'rgba(255,255,255,0.25)'; x.lineWidth = 3; x.stroke();

  x.fillStyle = '#fff';
  if (c.emoji) { x.font = '150px "Apple Color Emoji","Noto Color Emoji",sans-serif'; x.fillText(c.emoji, W / 2, 440); }
  if (c.kicker) { x.font = '700 34px Nunito, sans-serif'; x.fillStyle = '#fcd34d'; x.fillText(c.kicker.toUpperCase(), W / 2, 520); }
  x.fillStyle = '#fff';
  let size = 190;
  x.font = `800 ${size}px "Bricolage Grotesque", Nunito, sans-serif`;
  while (x.measureText(c.big).width > W - 260 && size > 70) { size -= 10; x.font = `800 ${size}px "Bricolage Grotesque", Nunito, sans-serif`; }
  x.fillText(c.big, W / 2, 700);
  x.font = '800 54px "Bricolage Grotesque", Nunito, sans-serif';
  wrap(x, c.title, W - 260).slice(0, 2).forEach((l, i) => x.fillText(l, W / 2, 790 + i * 64));
  if (c.sub) { x.font = '600 34px Nunito, sans-serif'; x.fillStyle = 'rgba(255,255,255,0.8)'; wrap(x, c.sub, W - 280).slice(0, 2).forEach((l, i) => x.fillText(l, W / 2, 905 + i * 44)); }

  x.fillStyle = '#fff'; x.font = '800 48px "Bricolage Grotesque", Nunito, sans-serif';
  x.fillText(c.from ? `${c.from} invites you!` : 'Think, play and have fun!', W / 2, 1085);
  x.fillStyle = '#f59e0b';
  x.beginPath(); x.roundRect(W / 2 - 330, 1130, 660, 96, 48); x.fill();
  x.fillStyle = '#1d1916';
  const shown = (c.link || APP_URL).replace(/^https?:\/\//, '').replace(/\?ref=.*$/, '').replace(/\/$/, '');
  let fs = 36;
  x.font = `800 ${fs}px Nunito, sans-serif`;
  while (x.measureText(shown).width > 600 && fs > 20) { fs -= 2; x.font = `800 ${fs}px Nunito, sans-serif`; }
  x.fillText(shown, W / 2, 1192);
  return new Promise((res) => cv.toBlob((b) => res(b), 'image/png'));
}

/** Opens the phone's share sheet with the image. Returns 'shared', 'text' (link only) or 'none'. */
export async function shareCard(card, { text, url, blob: ready }) {
  const blob = ready || (await renderShareCard(card));
  const file = blob ? new File([blob], 'mindverse.png', { type: 'image/png' }) : null;
  try {
    if (file && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], text: `${text}\n${url}` });
      return 'shared';
    }
    if (navigator.share) {
      await navigator.share({ text, url });
      return 'text';
    }
  } catch (e) {
    if (e?.name === 'AbortError') return 'shared'; // the person closed the share sheet
  }
  try { await navigator.clipboard.writeText(`${text}\n${url}`); } catch { return 'none'; }
  return 'copied';
}
