import { NavLink } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import Logo from './Logo.jsx';
import Avatar from '../ui/Avatar.jsx';
import { MAIN_NAV, SECONDARY_NAV, ADMIN_NAV } from './nav.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { friendlyError } from '../../lib/api.js';
import UnreadDot from './UnreadDot.jsx';
import { cn } from '../../lib/utils.js';

function Item({ item }) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      end={item.end}
      className={({ isActive }) =>
        cn(
          'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all',
          isActive ? 'bg-brand-gradient text-white shadow-glow' : 'mv-muted hover:bg-brand-purple/10'
        )
      }
    >
      <Icon className="w-5 h-5" />
      <span className="flex-1">{item.label}</span>
      {item.badge && <UnreadDot kind={item.badge} />}
    </NavLink>
  );
}

export default function Sidebar() {
  const { profile, isAuthed, isStaff, signOut } = useAuth();
  const toast = useToast();
  const handleSignOut = async () => {
    try {
      await signOut();
    } catch (err) {
      toast(friendlyError(err), 'error');
    }
  };
  return (
    <aside className="hidden lg:flex flex-col w-64 shrink-0 h-screen sticky top-0 p-5 border-r mv-border overflow-y-auto">
      <div className="mb-6">
        <Logo showTagline />
      </div>
      <nav className="flex flex-col gap-1" aria-label="Main">
        {MAIN_NAV.map((i) => (
          <Item key={i.to} item={i} />
        ))}
        <div className="my-3 border-t mv-border" />
        {SECONDARY_NAV.map((i) => (
          <Item key={i.to} item={i} />
        ))}
        {isStaff && <Item item={ADMIN_NAV} />}
      </nav>
      <div className="mt-auto pt-4">
        {isAuthed ? (
          <div className="mv-surface rounded-xl p-3 flex items-center gap-3">
            <Avatar name={profile?.username || '?'} src={profile?.avatar_url} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold truncate">@{profile?.username || '…'}</p>
              <p className="text-xs mv-muted">{profile?.role || ''}</p>
            </div>
            <button onClick={handleSignOut} aria-label="Sign out" className="mv-muted hover:text-rose-500">
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <NavLink to="/login" className="block text-center rounded-xl bg-brand-gradient text-white py-2.5 text-sm font-medium shadow-glow">
            Sign in
          </NavLink>
        )}
      </div>
    </aside>
  );
}
