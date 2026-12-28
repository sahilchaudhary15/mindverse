import { useEffect, useRef } from 'react';

const COLORS = ['#ff8a3d', '#1fb5a8', '#ffd23f', '#ef5da8', '#6c8cff', '#7bd88f'];

/** Full-screen confetti burst. Triggered with celebrate() from lib/feedback.js. */
export default function Confetti() {
  const ref = useRef(null);
  useEffect(() => {
    let raf = 0;
    let stop = 0;
    const run = () => {
      const canvas = ref.current;
      if (!canvas) return;
      cancelAnimationFrame(raf);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = window.innerWidth;
      const h = window.innerHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      const c = canvas.getContext('2d');
      c.scale(dpr, dpr);
      const parts = Array.from({ length: 110 }, () => ({
        x: w / 2 + (Math.random() - 0.5) * w * 0.3,
        y: h * 0.35,
        vx: (Math.random() - 0.5) * 11,
        vy: -Math.random() * 11 - 3,
        s: 5 + Math.random() * 6,
        r: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.3,
        col: COLORS[Math.floor(Math.random() * COLORS.length)],
      }));
      const start = performance.now();
      const frame = (now) => {
        const t = now - start;
        c.clearRect(0, 0, w, h);
        for (const p of parts) {
          p.vy += 0.28;
          p.vx *= 0.992;
          p.x += p.vx;
          p.y += p.vy;
          p.r += p.vr;
          c.save();
          c.globalAlpha = Math.max(0, 1 - t / 2200);
          c.translate(p.x, p.y);
          c.rotate(p.r);
          c.fillStyle = p.col;
          c.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
          c.restore();
        }
        if (t < 2200) raf = requestAnimationFrame(frame);
        else c.clearRect(0, 0, w, h);
      };
      raf = requestAnimationFrame(frame);
    };
    window.addEventListener('mv:confetti', run);
    return () => {
      window.removeEventListener('mv:confetti', run);
      cancelAnimationFrame(raf);
      clearTimeout(stop);
    };
  }, []);
  return <canvas ref={ref} aria-hidden="true" className="fixed inset-0 w-full h-full pointer-events-none z-[120]" />;
}
