import { Bookmark, Brain, Briefcase, Compass, Crown, Flame, Lightbulb, Lock, Map as MapIcon, Megaphone, MessageSquare, CircleHelp, Orbit, Pen, Repeat, Search, Shield, Sparkles, Star, Target, Trophy, Award } from 'lucide-react';

const CLIP = {
  circle: null,
  hex: 'polygon(50% 0%, 93% 25%, 93% 75%, 50% 100%, 7% 75%, 7% 25%)',
  shield: 'polygon(50% 0%, 100% 14%, 100% 58%, 50% 100%, 0% 58%, 0% 14%)',
  diamond: 'polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)',
  star: 'polygon(50% 0%, 61% 35%, 98% 35%, 68% 57%, 79% 91%, 50% 70%, 21% 91%, 32% 57%, 2% 35%, 39% 35%)',
  octagon: 'polygon(30% 0%, 70% 0%, 100% 30%, 100% 70%, 70% 100%, 30% 100%, 0% 70%, 0% 30%)',
  squircle: null,
};

// One look per achievement: its own icon, colours and shape, so no two badges are mistaken for each other.
const LOOKS = {
  'first-steps': { icon: Compass, a: '#34d399', b: '#059669', shape: 'circle' },
  'path-finder': { icon: MapIcon, a: '#38bdf8', b: '#0369a1', shape: 'hex' },
  'multiverse-traveler': { icon: Orbit, a: '#a78bfa', b: '#5b21b6', shape: 'star' },
  'first-challenge': { icon: Brain, a: '#f472b6', b: '#be185d', shape: 'circle' },
  'quiz-regular': { icon: Repeat, a: '#fb923c', b: '#c2410c', shape: 'squircle' },
  'perfect-score': { icon: Target, a: '#f87171', b: '#b91c1c', shape: 'octagon' },
  'quiz-master': { icon: Trophy, a: '#fbbf24', b: '#b45309', shape: 'shield' },
  'triple-perfect': { icon: Star, a: '#facc15', b: '#a16207', shape: 'star' },
  'mystery-solver': { icon: Search, a: '#818cf8', b: '#3730a3', shape: 'circle' },
  'case-closer': { icon: Briefcase, a: '#94a3b8', b: '#334155', shape: 'squircle' },
  detective: { icon: Shield, a: '#2dd4bf', b: '#0f766e', shape: 'shield' },
  bookworm: { icon: Bookmark, a: '#fda4af', b: '#e11d48', shape: 'diamond' },
  conversationalist: { icon: MessageSquare, a: '#60a5fa', b: '#1d4ed8', shape: 'squircle' },
  'asked-why': { icon: CircleHelp, a: '#c084fc', b: '#7e22ce', shape: 'circle' },
  'first-post': { icon: Sparkles, a: '#fde047', b: '#ca8a04', shape: 'diamond' },
  storyteller: { icon: Pen, a: '#fb7185', b: '#9f1239', shape: 'hex' },
  'active-poster': { icon: Megaphone, a: '#f97316', b: '#9a3412', shape: 'octagon' },
  theorist: { icon: Lightbulb, a: '#fcd34d', b: '#d97706', shape: 'circle' },
  'week-warrior': { icon: Flame, a: '#fb923c', b: '#dc2626', shape: 'shield' },
  unstoppable: { icon: Crown, a: '#fbbf24', b: '#7c2d12', shape: 'star' },
};
const FALLBACK = { icon: Award, a: '#fbbf24', b: '#ea580c', shape: 'circle' };

/** A badge with its own icon, colour and shape. Locked badges keep their shape in grey with a small lock. */
export default function AchievementBadge({ slug, locked = false, size = 48 }) {
  const look = LOOKS[slug] || FALLBACK;
  const I = look.icon;
  const clip = CLIP[look.shape];
  const radius = look.shape === 'squircle' ? '28%' : look.shape === 'circle' ? '50%' : undefined;
  const bg = locked ? 'linear-gradient(135deg, #9ca3af, #6b7280)' : `linear-gradient(135deg, ${look.a}, ${look.b})`;
  return (
    <span className="relative inline-grid place-items-center shrink-0" style={{ width: size, height: size }} aria-hidden="true">
      <span
        className="absolute inset-0"
        style={{ background: bg, clipPath: clip || undefined, borderRadius: radius, opacity: locked ? 0.55 : 1, filter: locked ? 'none' : `drop-shadow(0 2px 4px ${look.b}66)` }}
      />
      {!locked && <span className="absolute inset-[7%] opacity-40" style={{ background: 'linear-gradient(160deg, #fff, transparent 55%)', clipPath: clip || undefined, borderRadius: radius }} />}
      <I className="relative text-white" style={{ width: size * 0.46, height: size * 0.46, opacity: locked ? 0.7 : 1 }} strokeWidth={2.2} />
      {locked && (
        <span className="absolute -bottom-1 -right-1 grid place-items-center rounded-full bg-slate-700 text-white" style={{ width: size * 0.34, height: size * 0.34 }}>
          <Lock style={{ width: size * 0.2, height: size * 0.2 }} />
        </span>
      )}
    </span>
  );
}
