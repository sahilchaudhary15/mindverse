import { Link } from 'react-router-dom';
import { Zap } from 'lucide-react';
import Button from '../components/ui/Button.jsx';
import NewYearBanner from '../components/home/NewYearBanner.jsx';
import FeedTabs from '../components/home/FeedTabs.jsx';
import TodayChallenge from '../components/home/TodayChallenge.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { levelFromXp, xpForLevel } from '../lib/constants.js';
import ShareCardButton from '../components/common/ShareCardButton.jsx';
import { fetchXp } from '../services/profileService.js';

const HEX = 'polygon(50% 0%, 93% 25%, 93% 75%, 50% 100%, 7% 75%, 7% 25%)';

function Hero() {
  const { user, profile, isAuthed } = useAuth();
  const xpState = useAsync(() => fetchXp(user.id), [user?.id], { enabled: isAuthed });
  const xp = xpState.data?.total_xp ?? 0;
  const level = levelFromXp(xp);
  const floor = xpForLevel(level);
  const next = xpForLevel(level + 1);
  const pct = Math.min(100, Math.round(((xp - floor) / Math.max(1, next - floor)) * 100));
  return (
    <section
      className="animate-fade-up relative overflow-hidden rounded-[28px] p-6 text-white shadow-lg"
      style={{ background: 'linear-gradient(135deg, #2b1a2e 0%, #3a1c17 55%, #5a2a14 100%)' }}
    >
      <div className="pointer-events-none absolute -right-10 -top-10 w-56 h-56 rounded-full opacity-40 blur-3xl" style={{ background: '#ff7a1a' }} aria-hidden="true" />
      {isAuthed ? (
        <div className="relative">
          <h1 className="text-2xl font-bold leading-tight">Welcome back,</h1>
          <p className="text-2xl font-bold text-gradient break-all">@{profile?.username}</p>
          <p className="text-sm text-white/70 mt-1 mb-5">What will you play today?</p>
          <div className="flex items-center gap-4 mb-3">
            <div className="relative w-16 h-[72px] shrink-0 grid place-items-center" aria-label={`Level ${level}`}>
              <div className="absolute inset-0 bg-amber-400" style={{ clipPath: HEX }} />
              <div className="absolute inset-[3px] bg-[#7a2c10]" style={{ clipPath: HEX }} />
              <span className="relative font-display font-extrabold text-3xl">{level}</span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xl font-bold">Level {level}</p>
              <p className="text-sm text-white/75 inline-flex items-center gap-1"><Zap className="w-4 h-4 text-amber-300" /> {xp.toLocaleString()} XP total</p>
            </div>
            <span className="rounded-full bg-orange-500/80 px-3 py-1 text-sm font-bold tabular-nums">{pct}%</span>
          </div>
          <div className="h-3 rounded-full bg-white/20 overflow-hidden" role="progressbar" aria-label="Progress to next level" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-gradient-to-r from-orange-500 to-amber-400 transition-all duration-500" style={{ width: `${Math.max(pct, 4)}%` }} />
          </div>
          <div className="mt-3 flex justify-end">
            <ShareCardButton label="Share my level" size="sm" variant="ghost" className="!bg-white/15 !text-white border border-white/30 hover:!bg-white/25" card={{ emoji: '⚡', kicker: `${xp.toLocaleString()} XP`, big: `Level ${level}`, title: 'I am levelling up on MINDVERSE', sub: 'Quizzes, mysteries and friends.' }} text={`I am Level ${level} on MINDVERSE with ${xp.toLocaleString()} XP!`} />
          </div>
          <div className="flex justify-between mt-1.5 text-xs text-white/70 tabular-nums">
            <span>{floor} XP</span>
            <span className="font-semibold">{Math.max(0, next - xp)} XP to Level {level + 1}</span>
            <span>{next} XP</span>
          </div>
        </div>
      ) : (
        <div className="relative">
          <h1 className="text-3xl font-bold mb-2">Think, play and have fun.</h1>
          <p className="text-white/75 mb-4 max-w-xl">Games, mysteries, questions and quick polls, with friends to chat with. Jump in and play!</p>
          <div className="flex gap-2">
            <Button as={Link} to="/signup">Join MINDVERSE</Button>
            <Button as={Link} to="/ask" variant="ghost" className="!bg-white/15 !text-white border border-white/30 hover:!bg-white/25">Start exploring</Button>
          </div>
        </div>
      )}
    </section>
  );
}

export default function Home() {
  return (
    <div className="space-y-6">
      <NewYearBanner />
      <Hero />
      <TodayChallenge />
      <FeedTabs />
    </div>
  );
}
