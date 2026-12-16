import { Link } from 'react-router-dom';
import { Sparkles } from 'lucide-react';

export default function Logo({ showTagline = false }) {
  return (
    <Link to="/" className="flex items-center gap-2.5">
      <span className="rounded-xl bg-brand-gradient p-2 text-white shadow-glow">
        <Sparkles className="w-5 h-5" />
      </span>
      <span className="max-[339px]:hidden">
        <span className="block font-display text-lg font-bold tracking-wide text-gradient leading-none">
          MINDVERSE
        </span>
        {showTagline && <span className="block text-[10px] mv-muted mt-1">Think Beyond. Explore Everything.</span>}
      </span>
    </Link>
  );
}
