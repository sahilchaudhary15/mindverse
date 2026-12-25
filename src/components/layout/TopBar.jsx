import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, MessageSquare, PlusSquare, Search } from 'lucide-react';
import Logo from './Logo.jsx';
import ThemeToggle from './ThemeToggle.jsx';
import LanguagePicker from '../common/LanguagePicker.jsx';
import Avatar from '../ui/Avatar.jsx';
import UnreadDot from './UnreadDot.jsx';
import { useAuth } from '../../context/AuthContext.jsx';

export default function TopBar() {
  const { profile, isAuthed } = useAuth();
  const navigate = useNavigate();
  const [q, setQ] = useState('');

  const onSearch = (e) => {
    e.preventDefault();
    const term = q.trim();
    if (term) navigate(`/search?q=${encodeURIComponent(term)}`);
  };

  return (
    <header className="sticky top-0 z-30 backdrop-blur-xl border-b mv-border" style={{ background: 'color-mix(in srgb, var(--bg) 80%, transparent)' }}>
      <div className="flex items-center gap-2 sm:gap-3 px-3 sm:px-4 md:px-8 h-16 max-w-full overflow-hidden">
        <div className="lg:hidden">
          <Logo />
        </div>
        <form onSubmit={onSearch} className="flex-1 max-w-xl relative hidden sm:block" role="search">
          <Search className="w-4 h-4 mv-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search people, communities, posts, what-ifs…"
            aria-label="Search"
            className="w-full mv-surface rounded-xl pl-10 pr-4 py-2 text-sm focus:border-brand-purple"
          />
        </form>
        <div className="flex items-center gap-1.5 sm:gap-2 ml-auto shrink-0">
          <Link to="/search" aria-label="Search" className="sm:hidden mv-surface rounded-xl p-2.5">
            <Search className="w-4 h-4" />
          </Link>
          <Link to="/create" aria-label="Create" className="hidden sm:block mv-surface rounded-xl p-2.5 hover:border-brand-purple">
            <PlusSquare className="w-4 h-4" />
          </Link>
          {isAuthed && (
            <Link to="/messages" aria-label="Messages" className="hidden sm:block relative mv-surface rounded-xl p-2.5 hover:border-brand-purple">
              <MessageSquare className="w-4 h-4" />
              <UnreadDot kind="messages" className="absolute -top-1.5 -right-1.5" />
            </Link>
          )}
          <Link to="/notifications" aria-label="Notifications" className="relative mv-surface rounded-xl p-2.5 hover:border-brand-purple">
            <Bell className="w-4 h-4" />
            <UnreadDot kind="notifications" className="absolute -top-1.5 -right-1.5" />
          </Link>
          <LanguagePicker compact className="hidden sm:inline-flex" />
          <ThemeToggle />
          {isAuthed ? (
            <Link to="/profile" aria-label="Profile">
              <Avatar name={profile?.username || '?'} src={profile?.avatar_url} size="sm" />
            </Link>
          ) : (
            <Link to="/login" className="rounded-xl bg-brand-gradient text-white px-3.5 py-2 text-sm font-medium shadow-glow">
              Sign in
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
