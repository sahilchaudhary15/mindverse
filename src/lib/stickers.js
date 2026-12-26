import { PACKS, STICKERS } from './stickerData.js';

const BY_ID = new Map(STICKERS.map((s) => [s.id, s]));
export { PACKS, STICKERS };

/** A sticker is sent as plain text like [[sticker:thappad]], so no database change is needed. */
export const stickerToken = (id) => `[[sticker:${id}]]`;

/** Returns the sticker if the whole text is a known sticker token, else null. */
export function parseSticker(text) {
  const m = /^\[\[sticker:([a-z0-9-]{1,30})\]\]$/.exec((text || '').trim());
  return m ? BY_ID.get(m[1]) || null : null;
}

export const stickerUrl = (s) => `data:image/svg+xml;utf8,${encodeURIComponent(s.svg)}`;
