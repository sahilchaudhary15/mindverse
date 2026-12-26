import { STICKERS } from '../../lib/stickers.js';
import Sticker from './Sticker.jsx';

/** Grid of stickers. Tapping one calls onPick(sticker). */
export default function StickerPicker({ onPick, className = '' }) {
  return (
    <div className={`mv-surface rounded-2xl p-2 ${className}`} role="group" aria-label="Stickers">
      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-56 overflow-y-auto">
        {STICKERS.map((s) => (
          <button key={s.id} type="button" onClick={() => onPick(s)} aria-label={s.label} className="rounded-xl p-1.5 hover:bg-brand-purple/15 active:scale-95 transition">
            <Sticker sticker={s} size={84} />
          </button>
        ))}
      </div>
    </div>
  );
}
