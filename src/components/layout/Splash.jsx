import { useEffect, useMemo, useState } from 'react';

const SEEN_KEY = 'mv_splash_seen';

// Fixed pseudo-random star field so the picture is the same on every launch.
function useStars(count) {
  return useMemo(() => {
    let s = 7;
    const rnd = () => {
      s = (s * 9301 + 49297) % 233280;
      return s / 233280;
    };
    return Array.from({ length: count }, (_, i) => ({
      id: i,
      x: rnd() * 100,
      y: rnd() * 78,
      size: 1 + rnd() * 1.8,
      delay: rnd() * 3,
      dim: 0.25 + rnd() * 0.6,
    }));
  }, [count]);
}

/** Opening screen: space, the MINDVERSE mark, the wordmark and a glowing planet horizon. Shown once per app launch. */
export default function Splash() {
  const [phase, setPhase] = useState(() => {
    try {
      return sessionStorage.getItem(SEEN_KEY) ? 'gone' : 'show';
    } catch {
      return 'show';
    }
  });
  const stars = useStars(46);

  useEffect(() => {
    if (phase === 'gone') return undefined;
    try {
      sessionStorage.setItem(SEEN_KEY, '1');
    } catch {
      /* ignore */
    }
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const t1 = setTimeout(() => setPhase('hide'), reduce ? 900 : 2300);
    const t2 = setTimeout(() => setPhase('gone'), reduce ? 1200 : 2900);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (phase === 'gone') return null;
  return (
    <div
      data-no-translate
      onClick={() => setPhase('hide')}
      aria-hidden="true"
      className="fixed inset-0 z-[200] overflow-hidden flex flex-col items-center"
      style={{
        background: 'radial-gradient(120% 70% at 50% 100%, #1a0f08 0%, #07080b 45%, #030405 100%)',
        opacity: phase === 'hide' ? 0 : 1,
        transition: 'opacity 600ms ease',
      }}
    >
      <style>{`
        @keyframes mvTwinkle { 0%,100% { opacity: var(--dim); } 50% { opacity: 1; } }
        @keyframes mvRise { 0% { opacity: 0; transform: translateY(14px) scale(.96); } 100% { opacity: 1; transform: none; } }
        @keyframes mvGlow { 0%,100% { opacity: .75; } 50% { opacity: 1; } }
        @media (prefers-reduced-motion: reduce) { .mv-sp * { animation: none !important; } }
      `}</style>

      <div className="mv-sp absolute inset-0">
        {stars.map((st) => (
          <span
            key={st.id}
            className="absolute rounded-full bg-white"
            style={{ left: `${st.x}%`, top: `${st.y}%`, width: st.size, height: st.size, '--dim': st.dim, opacity: st.dim, animation: `mvTwinkle 3s ease-in-out ${st.delay}s infinite` }}
          />
        ))}

        {/* planet horizon with an orange sunrise glow */}
        <div
          className="absolute left-1/2 rounded-full"
          style={{
            width: '170vw',
            height: '170vw',
            bottom: '-138vw',
            transform: 'translateX(-50%)',
            background: 'radial-gradient(ellipse 60% 14% at 50% 0%, rgba(255,170,90,.55), rgba(255,120,40,.18) 55%, transparent 100%), #020304',
            boxShadow: '0 -2px 18px 2px rgba(255,150,70,.65), 0 -14px 60px 12px rgba(255,110,40,.28), inset 0 3px 6px rgba(255,190,120,.9)',
            animation: 'mvGlow 4s ease-in-out infinite',
          }}
        />
      </div>

      <div className="mv-sp relative flex flex-col items-center pt-[18vh] px-6" style={{ animation: 'mvRise 900ms ease-out both' }}>
        <img
          src="/splash-mark.png"
          alt=""
          draggable="false"
          className="w-[52vw] max-w-[250px]"
          style={{ WebkitMaskImage: 'radial-gradient(closest-side, #000 72%, transparent 100%)', maskImage: 'radial-gradient(closest-side, #000 72%, transparent 100%)' }}
        />
        <img
          src="/splash-word.png"
          alt=""
          draggable="false"
          className="w-[78vw] max-w-[380px] -mt-2"
          style={{ WebkitMaskImage: 'radial-gradient(ellipse closest-side, #000 78%, transparent 100%)', maskImage: 'radial-gradient(ellipse closest-side, #000 78%, transparent 100%)' }}
        />
      </div>
    </div>
  );
}
