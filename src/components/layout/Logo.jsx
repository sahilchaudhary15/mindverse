import { Link } from 'react-router-dom';

export default function Logo({ showTagline = false }) {
  return (
    <Link to="/" className="flex items-center gap-2.5">
      <img src="/icon-192.png" alt="" width="40" height="40" className="w-10 h-10 rounded-xl shadow-glow" />
      <span className="max-[339px]:hidden">
        <span className="block font-display text-lg font-bold tracking-[0.12em] leading-none text-gradient-warm">
          MINDVERSE
        </span>
        {showTagline && <span className="block text-[10px] mv-muted mt-1 tracking-[0.25em]">CONNECT · SHARE · EXPLORE</span>}
      </span>
    </Link>
  );
}
