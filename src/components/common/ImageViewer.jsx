import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, ZoomIn, ZoomOut } from 'lucide-react';

const MIN = 1;
const MAX = 5;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/**
 * Full-screen photo viewer. Tap the photo to zoom in, tap again to go back. Pinch with two fingers to zoom, drag to move
 * around when zoomed, mouse wheel on a computer. Tap the dark area or X to close.
 */
export default function ImageViewer({ src, onClose }) {
  const [t, setT] = useState({ s: 1, x: 0, y: 0 });
  const tRef = useRef(t);
  const pts = useRef(new Map());
  const last = useRef({ dist: 0, cx: 0, cy: 0, tap: 0, moved: false });
  const box = useRef(null);

  const apply = (next) => { tRef.current = next; setT(next); };
  const reset = () => apply({ s: 1, x: 0, y: 0 });

  useEffect(() => { if (src) reset(); }, [src]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!src) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [src, onClose]);
  if (!src) return null;

  // Keep the photo from being dragged completely off screen.
  const bound = (s, x, y) => {
    const r = box.current?.getBoundingClientRect();
    if (!r || s <= 1) return { s, x: 0, y: 0 };
    const mx = (r.width * (s - 1)) / 2;
    const my = (r.height * (s - 1)) / 2;
    return { s, x: clamp(x, -mx, mx), y: clamp(y, -my, my) };
  };
  const zoomAt = (ns, px, py) => {
    const { s, x, y } = tRef.current;
    const r = box.current.getBoundingClientRect();
    const ox = px - (r.left + r.width / 2);
    const oy = py - (r.top + r.height / 2);
    const k = ns / s;
    apply(bound(ns, ox - (ox - x) * k, oy - (oy - y) * k));
  };

  const onDown = (e) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const l = last.current;
    l.moved = false;
    if (pts.current.size === 1) l.onImg = e.target.tagName === 'IMG';
    if (pts.current.size === 2) {
      const [a, b] = [...pts.current.values()];
      l.dist = Math.hypot(a.x - b.x, a.y - b.y);
    }
  };
  const onMove = (e) => {
    const p = pts.current.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    const l = last.current;
    if (Math.abs(dx) + Math.abs(dy) > 2) l.moved = true;
    if (pts.current.size === 2) {
      const [a, b] = [...pts.current.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (l.dist) zoomAt(clamp(tRef.current.s * (dist / l.dist), MIN, MAX), (a.x + b.x) / 2, (a.y + b.y) / 2);
      l.dist = dist;
    } else if (pts.current.size === 1 && tRef.current.s > 1) {
      const { s, x, y } = tRef.current;
      apply(bound(s, x + dx, y + dy));
    }
  };
  const onUp = (e) => {
    const wasPinch = pts.current.size > 1;
    pts.current.delete(e.pointerId);
    const l = last.current;
    if (pts.current.size < 2) l.dist = 0;
    if (wasPinch || l.moved || e.type === 'pointercancel') return;
    // One tap on the photo: zoom in. Tap again: back to normal. Tap on the dark area: close.
    if (l.onImg) {
      if (tRef.current.s > 1) reset(); else zoomAt(2.5, e.clientX, e.clientY);
    } else if (tRef.current.s === 1) {
      onClose?.();
    }
  };
  const onWheel = (e) => zoomAt(clamp(tRef.current.s * (e.deltaY < 0 ? 1.15 : 0.87), MIN, MAX), e.clientX, e.clientY);

  const step = (dir) => {
    const r = box.current.getBoundingClientRect();
    zoomAt(clamp(tRef.current.s + dir * 1, MIN, MAX), r.left + r.width / 2, r.top + r.height / 2);
  };

  // Portal: a parent with a CSS transform (like an animated card) would otherwise trap the fixed viewer inside it.
  return createPortal(
    <div className="fixed inset-0 z-[80] bg-black/95 flex flex-col" role="dialog" aria-modal="true" aria-label="Photo viewer">
      <div className="flex items-center justify-between gap-2 p-3 text-white">
        <span className="text-xs text-white/60">Tap or pinch to zoom</span>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => step(-1)} disabled={t.s <= MIN} aria-label="Zoom out" className="p-2 rounded-full bg-white/10 disabled:opacity-40">
            <ZoomOut className="w-5 h-5" />
          </button>
          <button type="button" onClick={() => step(1)} disabled={t.s >= MAX} aria-label="Zoom in" className="p-2 rounded-full bg-white/10 disabled:opacity-40">
            <ZoomIn className="w-5 h-5" />
          </button>
          <button type="button" onClick={onClose} aria-label="Close" className="p-2 rounded-full bg-white/10">
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>
      <div
        ref={box}
        className="flex-1 overflow-hidden grid place-items-center select-none"
        style={{ touchAction: 'none' }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onWheel={onWheel}
              >
        <img
          src={src}
          alt="Shared photo"
          draggable={false}
          onContextMenu={(e) => e.preventDefault()}
          className="max-w-full max-h-full object-contain"
          style={{ WebkitTouchCallout: 'none', transform: `translate(${t.x}px, ${t.y}px) scale(${t.s})`, transition: pts.current.size ? 'none' : 'transform .15s ease-out' }}
        />
      </div>
    </div>,
    document.body,
  );
}
