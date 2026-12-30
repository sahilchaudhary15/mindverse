import { PACKS, STICKERS } from './stickerData.js';
import { NY_STICKERS } from './stickerDataNY.js';
import { isNewYearEvent } from './newYear.js';

// Every sticker ever sent stays readable; only the picker hides the New Year pack once the event is over.
const BY_ID = new Map([...STICKERS, ...NY_STICKERS].map((s) => [s.id, s]));
export { PACKS, STICKERS };

export const activePacks = () => (isNewYearEvent() ? [{ id: 'newyear', label: 'New Year 🎉' }, ...PACKS] : PACKS);
export const stickersInPack = (id) => (id === 'newyear' ? (isNewYearEvent() ? NY_STICKERS : []) : STICKERS.filter((s) => s.pack === id));

/** A sticker is sent as plain text like [[sticker:thappad]], so no database change is needed. */
export const stickerToken = (id) => `[[sticker:${id}]]`;

/** Returns the sticker if the whole text is a known sticker token, else null. */
export function parseSticker(text) {
  const m = /^\[\[sticker:([a-z0-9-]{1,30})\]\]$/.exec((text || '').trim());
  return m ? BY_ID.get(m[1]) || null : null;
}

/** Splits a post body into its text and an optional sticker kept on the last line. */
export function splitSticker(body) {
  const m = /(?:^|\n)\[\[sticker:([a-z0-9-]{1,30})\]\]\s*$/.exec(body || '');
  const sticker = m ? BY_ID.get(m[1]) : null;
  return sticker ? { text: body.slice(0, m.index).trimEnd(), sticker } : { text: body || '', sticker: null };
}

export const stickerUrl = (s) => `data:image/svg+xml;utf8,${encodeURIComponent(s.svg)}`;
