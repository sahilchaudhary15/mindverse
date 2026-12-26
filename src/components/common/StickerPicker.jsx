import { useState } from 'react';
import { PACKS, STICKERS } from '../../lib/stickers.js';
import Sticker from './Sticker.jsx';
import { cn } from '../../lib/utils.js';

/** Grid of stickers with a tab per pack. Tapping one calls onPick(sticker). */
export default function StickerPicker({ onPick, className = '' }) {
  const [pack, setPack] = useState(PACKS[0].id);
  const items = STICKERS.filter((s) => s.pack === pack);
  return (
    <div className={`mv-surface rounded-2xl p-2 ${className}`} role="group" aria-label="Stickers">
      <div className="flex gap-1 mb-2" role="tablist">
        {PACKS.map((p) => (
          <button key={p.id} type="button" role="tab" aria-selected={pack === p.id} onClick={() => setPack(p.id)}
            className={cn('px-3 py-1 rounded-full text-xs font-medium', pack === p.id ? 'bg-brand-gradient text-white' : 'hover:bg-brand-purple/15')}>
            {p.label}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-56 overflow-y-auto">
        {items.map((s) => (
          <button key={s.id} type="button" onClick={() => onPick(s)} aria-label={s.label} className="rounded-xl p-1.5 hover:bg-brand-purple/15 active:scale-95 transition">
            <Sticker sticker={s} size={84} />
          </button>
        ))}
      </div>
    </div>
  );
}
