import { stickerUrl } from '../../lib/stickers.js';

const OUTLINE =
  'drop-shadow(2px 0 0 #fff) drop-shadow(-2px 0 0 #fff) drop-shadow(0 2px 0 #fff) drop-shadow(0 -2px 0 #fff) drop-shadow(0 2px 3px rgba(0,0,0,.3))';

/** Shows one sticker as a sticker-style image. */
export default function Sticker({ sticker, size = 128, className = '' }) {
  return (
    <img
      src={stickerUrl(sticker)}
      alt={sticker.label}
      width={size}
      height={Math.round(size * 1.15)}
      loading="lazy"
      draggable={false}
      className={className}
      style={{ filter: OUTLINE, width: size, height: 'auto' }}
    />
  );
}
