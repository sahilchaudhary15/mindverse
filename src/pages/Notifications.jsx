import { useCallback, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AtSign, Bell, CheckCheck, Heart, Megaphone, MessageCircle, MessageSquare, Settings, Sparkles, Trophy, UserPlus, Users,
} from 'lucide-react';
import PageHeader from '../components/ui/PageHeader.jsx';
import Button from '../components/ui/Button.jsx';
import Avatar from '../components/ui/Avatar.jsx';
import Card from '../components/ui/Card.jsx';
import Badge from '../components/ui/Badge.jsx';
import Tabs from '../components/ui/Tabs.jsx';
import LoadState from '../components/common/LoadState.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useBadges, useLiveEvent } from '../context/BadgeContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { friendlyError } from '../lib/api.js';
import { timeAgo } from '../lib/utils.js';
import { listFollowRequests, respondToRequest } from '../services/followService.js';
import {
  describe, listAnnouncements, listNotifications, markAllRead, markRead, resolveLink,
} from '../services/notificationService.js';

const ICON = {
  follow: UserPlus,
  follow_request: UserPlus,
  follow_accept: UserPlus,
  like: Heart,
  comment: MessageCircle,
  reply: MessageCircle,
  mention: AtSign,
  message: MessageSquare,
  message_reaction: Heart,
  challenge: Trophy,
  community: Users,
  system: Sparkles,
  discovery: Sparkles,
  new_quiz: Trophy,
  new_mystery: Sparkles,
  post: Sparkles,
  question: Sparkles,
  theory: MessageCircle,
};
const LEVEL_TONE = { info: 'blue', important: 'purple', warning: 'amber' };

function Announcements() {
  const state = useAsync(() => listAnnouncements(3), []);
  if (!state.data?.length) return null;
  return (
    <section aria-label="Announcements" className="space-y-2 mb-6">
      {state.data.map((a) => (
        <Card key={a.id} className="!p-4 flex gap-3 border-brand-purple/40">
          <Megaphone className="w-5 h-5 text-brand-purple shrink-0 mt-0.5" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-semibold text-sm">{a.title}</h2>
              <Badge tone={LEVEL_TONE[a.level] || 'blue'}>{a.level}</Badge>
              <span className="text-xs mv-muted">{timeAgo(a.published_at)}</span>
            </div>
            {a.body && <p className="text-sm mv-muted whitespace-pre-wrap break-words mt-1">{a.body}</p>}
          </div>
        </Card>
      ))}
    </section>
  );
}

function Requests({ onChange }) {
  const { user } = useAuth();
  const toast = useToast();
  const state = useAsync(() => listFollowRequests(user.id), [user.id]);
  const act = async (p, accept) => {
    try {
      await respondToRequest(p.id, accept);
      toast(accept ? `@${p.username} can now follow you` : 'Request declined', 'success');
      await state.reload();
      onChange();
    } catch (err) {
      toast(friendlyError(err), 'error');
    }
  };
  return (
    <LoadState state={state} rows={2} skeletonClass="h-16" isEmpty={(d) => d.length === 0} empty={{ icon: UserPlus, title: 'No follow requests', text: 'When your account is private, people ask here before they can follow you.' }}>
      {(rows) => (
        <ul className="space-y-2">
          {rows.map((p) => (
            <li key={p.id} className="mv-surface rounded-xl px-4 py-3 flex items-center gap-3">
              <Avatar name={p.username} src={p.avatar_url} size="sm" />
              <Link to={`/u/${p.username}`} className="flex-1 min-w-0">
                <span className="block text-sm font-medium truncate">@{p.username}</span>
                <span className="block text-xs mv-muted">{timeAgo(p.requested_at)}</span>
              </Link>
              <Button size="sm" onClick={() => act(p, true)}>Accept</Button>
              <Button size="sm" variant="secondary" onClick={() => act(p, false)}>Decline</Button>
            </li>
          ))}
        </ul>
      )}
    </LoadState>
  );
}

export default function Notifications() {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = ['all', 'unread', 'requests'].includes(params.get('tab')) ? params.get('tab') : 'all';
  const { refresh } = useBadges();
  const state = useAsync(() => listNotifications(user.id), [user?.id]);
  const [busy, setBusy] = useState(false);

  // Realtime: the badge provider fires this when a notification arrives or changes.
  const reload = state.reload;
  useLiveEvent('notifications', useCallback(() => reload(), [reload]));

  const open = async (n) => {
    try {
      if (!n.read_at) {
        await markRead(n.id);
        refresh();
      }
      navigate(await resolveLink(n));
    } catch (err) {
      toast(friendlyError(err), 'error');
    }
  };
  const readAll = async () => {
    setBusy(true);
    try {
      await markAllRead(user.id);
      await state.reload();
      refresh();
    } catch (err) {
      toast(friendlyError(err), 'error');
    } finally {
      setBusy(false);
    }
  };
  const unread = (state.data || []).filter((n) => !n.read_at).length;

  return (
    <div className="max-w-2xl">
      <PageHeader
        icon={Bell}
        title="Notifications"
        subtitle="Follows, replies, mentions, messages and updates from MINDVERSE."
        action={
          <div className="flex gap-2">
            <Button as={Link} to="/settings#notifications" variant="ghost" icon={Settings} aria-label="Notification settings" />
            <Button variant="secondary" icon={CheckCheck} onClick={readAll} disabled={busy || unread === 0}>
              Mark all read
            </Button>
          </div>
        }
      />
      <Announcements />
      <Tabs
        className="mb-4"
        value={tab}
        onChange={(t) => setParams(t === 'all' ? {} : { tab: t })}
        tabs={[
          { id: 'all', label: 'All' },
          { id: 'unread', label: unread ? `Unread (${unread})` : 'Unread' },
          { id: 'requests', label: 'Follow requests' },
        ]}
      />
      {tab === 'requests' ? (
        <Requests onChange={refresh} />
      ) : (
        <LoadState
          state={state}
          rows={4}
          skeletonClass="h-16"
          isEmpty={(d) => (tab === 'unread' ? d.filter((n) => !n.read_at) : d).length === 0}
          empty={{ icon: Bell, title: tab === 'unread' ? 'You are all caught up' : 'All quiet', text: 'Likes, replies, mentions and follows will show up here.' }}
        >
          {(rows) => (
            <ul className="space-y-2">
              {(tab === 'unread' ? rows.filter((n) => !n.read_at) : rows).map((n) => {
                const Icon = ICON[n.kind] || Bell;
                return (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => open(n)}
                      className={`w-full text-left mv-surface rounded-xl px-4 py-3 flex items-center gap-3 hover:border-brand-purple transition-all ${n.read_at ? 'opacity-70' : ''}`}
                    >
                      {n.actor ? (
                        <Avatar name={n.actor.username} src={n.actor.avatar_url} size="sm" />
                      ) : (
                        <Icon className="w-5 h-5 text-brand-purple shrink-0" />
                      )}
                      <span className="flex-1 min-w-0">
                        <span className="block text-sm">{describe(n)}</span>
                        <span className="block text-xs mv-muted">{timeAgo(n.created_at)}</span>
                      </span>
                      <Icon className="w-4 h-4 mv-muted shrink-0" aria-hidden="true" />
                      {!n.read_at && <span className="w-2 h-2 rounded-full bg-brand-purple shrink-0" aria-label="Unread" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </LoadState>
      )}
    </div>
  );
}
