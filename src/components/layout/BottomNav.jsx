import { useState } from 'react';
import LanguagePicker from '../common/LanguagePicker.jsx';
import { NavLink, useLocation } from 'react-router-dom';
import { LogOut, MoreHorizontal, Shield } from 'lucide-react';
import { MOBILE_MORE, MOBILE_PRIMARY, ADMIN_NAV } from './nav.js';
import Modal from '../ui/Modal.jsx';
import UnreadDot from './UnreadDot.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useBadges } from '../../context/BadgeContext.jsx';
import { cn } from '../../lib/utils.js';

export default function BottomNav() {
  const [more, setMore] = useState(false);
  const { isStaff, isAuthed, signOut } = useAuth();
  const badges = useBadges();
  const { pathname } = useLocation();
  const moreActive = MOBILE_MORE.some((i) => pathname.startsWith(i.to)) || pathname.startsWith('/admin');
  const unread = badges.notifications || 0;
  const items = [...MOBILE_MORE, ...(isStaff ? [ADMIN_NAV] : [])];

  return (
    <>
      <nav
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 mv-surface border-x-0 border-b-0 backdrop-blur-xl flex justify-around px-1 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
        aria-label="Main"
      >
        {MOBILE_PRIMARY.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  'flex-1 min-w-0 flex flex-col items-center gap-0.5 rounded-xl px-1 py-1 text-[10px] font-medium transition-colors',
                  isActive ? 'text-brand-purple' : 'mv-muted'
                )
              }
            >
              <span className="relative">
                <Icon className="w-5 h-5" />
                {item.badge && isAuthed && <UnreadDot kind={item.badge} className="absolute -top-1.5 -right-2.5" />}
              </span>
              <span className="max-w-full truncate">{item.short || item.label}</span>
            </NavLink>
          );
        })}
        <button
          type="button"
          onClick={() => setMore(true)}
          aria-label="More"
          className={cn('relative flex-1 min-w-0 flex flex-col items-center gap-0.5 rounded-xl px-1 py-1 text-[10px] font-medium', moreActive ? 'text-brand-purple' : 'mv-muted')}
        >
          <MoreHorizontal className="w-5 h-5" />
          More
          {unread > 0 && <span className="absolute top-0 right-2 w-2 h-2 rounded-full bg-rose-500" />}
        </button>
      </nav>
      <Modal open={more} onClose={() => setMore(false)} title="More">
        <ul className="grid grid-cols-2 gap-2">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  onClick={() => setMore(false)}
                  className={({ isActive }) =>
                    cn('flex items-center gap-2 rounded-xl px-3 py-3 text-sm font-medium', isActive ? 'bg-brand-gradient text-white' : 'mv-surface')
                  }
                >
                  <Icon className="w-4 h-4" />
                  <span className="flex-1 truncate">{item.short || item.label}</span>
                  {item.badge && <UnreadDot kind={item.badge} />}
                </NavLink>
              </li>
            );
          })}
        </ul>
        <div className="mt-4 flex justify-center">
          <LanguagePicker />
        </div>
        {isAuthed && (
          <button
            type="button"
            onClick={() => {
              setMore(false);
              signOut();
            }}
            className="mt-4 w-full flex items-center justify-center gap-2 text-sm mv-muted hover:text-rose-500"
          >
            <LogOut className="w-4 h-4" /> Sign out
          </button>
        )}
      </Modal>
    </>
  );
}
