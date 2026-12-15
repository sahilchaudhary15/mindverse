import { useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { Crown, Eye, EyeOff, Lock, Pencil, PlusSquare, Shield, ShieldAlert, Trash2, UserMinus, Users } from 'lucide-react';
import Avatar from '../../components/ui/Avatar.jsx';
import Badge from '../../components/ui/Badge.jsx';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import Tabs from '../../components/ui/Tabs.jsx';
import LoadState from '../../components/common/LoadState.jsx';
import ReportButton from '../../components/common/ReportButton.jsx';
import ShareButton from '../../components/common/ShareButton.jsx';
import useRequireAuth from '../../components/common/useRequireAuth.js';
import CommunityForm from '../../components/community/CommunityForm.jsx';
import PostCard from '../../components/social/PostCard.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { friendlyError } from '../../lib/api.js';
import { compact, timeAgo } from '../../lib/utils.js';
import {
  categoryLabel, deleteCommunity, getCommunity, getCommunityPreview, getMyMembership, joinCommunity, leaveCommunity,
  listCommunityPosts, listMembers, moderatePost, removeMember, respondToJoin, setMemberRole, transferOwnership,
} from '../../services/communityService.js';
import { unwrap } from '../../lib/api.js';
import { supabase } from '../../lib/supabaseClient.js';

const ROLE_TONE = { owner: 'amber', moderator: 'purple', member: 'neutral' };

/** /communities/id/:id: older links and post badges carry the id; send them to the slug page. */
export function CommunityRedirect() {
  const { id } = useParams();
  const state = useAsync(() => unwrap(supabase.from('communities').select('slug').eq('id', id).maybeSingle()), [id]);
  if (state.data?.slug) return <Navigate to={`/communities/${state.data.slug}`} replace />;
  if (state.loading) return <Skeleton className="h-40" />;
  return <EmptyState icon={Lock} title="Community not available" text="It may be private or removed." action={<Link to="/communities"><Button>Browse communities</Button></Link>} />;
}

function Members({ community, role, me, reload }) {
  const toast = useToast();
  const state = useAsync(() => listMembers(community.id), [community.id]);
  const isOwner = role === 'owner';
  const canMod = role === 'owner' || role === 'moderator';
  const run = async (fn, msg) => {
    try {
      await fn();
      if (msg) toast(msg, 'success');
      await state.reload();
      reload();
    } catch (err) {
      toast(friendlyError(err), 'error');
    }
  };
  return (
    <LoadState state={state} rows={3} skeletonClass="h-14" isEmpty={(d) => d.length === 0} empty={{ icon: Users, title: 'No members yet' }}>
      {(rows) => (
        <ul className="space-y-2">
          {rows.map((m) => (
            <li key={m.id} className="mv-surface rounded-xl px-4 py-3 flex flex-wrap items-center gap-3">
              <Link to={`/u/${m.username}`} className="flex items-center gap-3 min-w-0 flex-1">
                <Avatar name={m.username} src={m.avatar_url} size="sm" />
                <span className="text-sm font-medium truncate">@{m.username}</span>
                <Badge tone={ROLE_TONE[m.role]} icon={m.role === 'owner' ? Crown : m.role === 'moderator' ? Shield : undefined}>
                  {m.role}
                </Badge>
              </Link>
              {m.id !== me && m.role !== 'owner' && (
                <div className="flex gap-1.5">
                  {isOwner && (
                    <Button size="sm" variant="secondary" onClick={() => run(() => setMemberRole(community.id, m.id, m.role === 'moderator' ? 'member' : 'moderator'), m.role === 'moderator' ? 'Moderator role removed' : 'Made a moderator')}>
                      {m.role === 'moderator' ? 'Remove moderator' : 'Make moderator'}
                    </Button>
                  )}
                  {isOwner && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => window.confirm(`Transfer ownership to @${m.username}? You will become a moderator.`) && run(() => transferOwnership(community.id, m.id), 'Ownership transferred')}
                    >
                      <Crown className="w-4 h-4" /> Transfer
                    </Button>
                  )}
                  {canMod && !(role === 'moderator' && m.role === 'moderator') && (
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Remove ${m.username}`}
                      onClick={() => {
                        const reason = window.prompt(`Why remove @${m.username}?`, 'Broke the community rules');
                        if (reason) run(() => removeMember(community.id, m.id, reason), 'Member removed');
                      }}
                    >
                      <UserMinus className="w-4 h-4" />
                    </Button>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </LoadState>
  );
}

function Requests({ community, reload }) {
  const toast = useToast();
  const state = useAsync(() => listMembers(community.id, 'pending'), [community.id]);
  const act = async (m, accept) => {
    try {
      await respondToJoin(community.id, m.id, accept);
      toast(accept ? `@${m.username} joined` : 'Request declined', 'success');
      await state.reload();
      reload();
    } catch (err) {
      toast(friendlyError(err), 'error');
    }
  };
  return (
    <LoadState state={state} rows={2} skeletonClass="h-14" isEmpty={(d) => d.length === 0} empty={{ icon: Users, title: 'No pending requests' }}>
      {(rows) => (
        <ul className="space-y-2">
          {rows.map((m) => (
            <li key={m.id} className="mv-surface rounded-xl px-4 py-3 flex items-center gap-3">
              <Avatar name={m.username} src={m.avatar_url} size="sm" />
              <Link to={`/u/${m.username}`} className="flex-1 text-sm font-medium truncate">@{m.username}</Link>
              <Button size="sm" onClick={() => act(m, true)}>Approve</Button>
              <Button size="sm" variant="secondary" onClick={() => act(m, false)}>Decline</Button>
            </li>
          ))}
        </ul>
      )}
    </LoadState>
  );
}

function Posts({ community, role, me, canPost }) {
  const toast = useToast();
  const navigate = useNavigate();
  const posts = useAsync(() => listCommunityPosts(community.id), [community.id]);
  const canMod = role === 'owner' || role === 'moderator';
  const moderate = async (p, action) => {
    const reason = window.prompt(action === 'remove' ? 'Reason for removing this post (recorded in the moderation log):' : 'Reason for restoring this post:', action === 'remove' ? 'Off topic or against the rules' : 'Reviewed and allowed');
    if (!reason) return;
    try {
      await moderatePost(p.id, action, reason);
      toast(action === 'remove' ? 'Post removed' : 'Post restored', 'success');
      posts.reload();
    } catch (err) {
      toast(friendlyError(err), 'error');
    }
  };
  return (
    <div className="space-y-4">
      {canPost && (
        <Button as={Link} to={`/create?community=${community.slug}`} icon={PlusSquare}>
          Post in {community.name}
        </Button>
      )}
      <LoadState
        state={posts}
        rows={2}
        isEmpty={(d) => d.length === 0}
        empty={{ icon: Users, title: 'No posts yet', text: canPost ? 'Start the first discussion.' : 'Join to start posting.' }}
      >
        {(rows) =>
          rows.map((p) => (
            <div key={p.id} className="space-y-1.5">
              {p.is_hidden && <Badge tone="rose" icon={EyeOff}>Removed by a moderator (only moderators and the author see this)</Badge>}
              <PostCard post={p} canDelete={p.author_id === me} canEdit={p.author_id === me} onEdit={(x) => navigate(`/create?edit=${x.id}`)} onDelete={async (x) => {
                if (!window.confirm('Delete this post?')) return;
                try {
                  await unwrap(supabase.from('posts').delete().eq('id', x.id));
                  posts.reload();
                } catch (err) {
                  toast(friendlyError(err), 'error');
                }
              }} />
              {canMod && (
                <div className="text-right">
                  <button type="button" onClick={() => moderate(p, p.is_hidden ? 'restore' : 'remove')} className="text-xs mv-muted hover:text-brand-purple inline-flex items-center gap-1">
                    {p.is_hidden ? <Eye className="w-3.5 h-3.5" /> : <ShieldAlert className="w-3.5 h-3.5" />}
                    {p.is_hidden ? 'Restore post' : 'Remove post (moderator)'}
                  </button>
                </div>
              )}
            </div>
          ))
        }
      </LoadState>
    </div>
  );
}

export default function CommunityDetail() {
  const { slug } = useParams();
  const { user, isAuthed, isAdmin } = useAuth();
  const guard = useRequireAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [tab, setTab] = useState('posts');
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);

  const preview = useAsync(() => getCommunityPreview(slug), [slug, user?.id]);
  const id = preview.data?.id;
  const full = useAsync(() => getCommunity(id), [id, user?.id], { enabled: !!id });
  const mem = useAsync(() => getMyMembership(id, user.id), [id, user?.id], { enabled: !!id && isAuthed });
  const reloadAll = () => Promise.all([preview.reload(), full.reload(), mem.reload()]);

  if (preview.loading && !preview.data) return <div className="space-y-4"><Skeleton className="h-48" /><Skeleton className="h-24" /></div>;
  if (preview.error) return <EmptyState icon={Users} title="Could not load this community" text={preview.error} action={<Button onClick={preview.reload}>Try again</Button>} />;
  const c = preview.data;
  if (!c) return <EmptyState icon={Users} title="Community not found" text="It may have been removed." action={<Link to="/communities"><Button>Browse communities</Button></Link>} />;

  const myStatus = mem.data?.status || null;
  const role = myStatus === 'active' ? mem.data.role : null;
  const isMember = myStatus === 'active';
  const canMod = role === 'owner' || role === 'moderator';
  const readable = !!full.data; // RLS only returns the full row to people allowed to see inside
  const rules = (full.data?.rules || '').split('\n').map((r) => r.trim()).filter(Boolean);

  const act = async (fn, msg) => {
    setBusy(true);
    try {
      const res = await fn();
      if (msg) toast(typeof msg === 'function' ? msg(res) : msg, 'success');
      await reloadAll();
    } catch (err) {
      toast(friendlyError(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const tabs = [
    { id: 'posts', label: 'Posts' },
    { id: 'about', label: 'About & rules' },
    { id: 'members', label: `Members (${compact(c.member_count)})` },
    ...(canMod && c.visibility === 'private' ? [{ id: 'requests', label: 'Requests' }] : []),
    ...(role === 'owner' || isAdmin ? [{ id: 'manage', label: 'Manage' }] : []),
  ];

  return (
    <div className="space-y-5">
      <Card className="!p-0 overflow-hidden animate-fade-up">
        <div className="h-32 sm:h-44 bg-brand-gradient" style={c.cover_url ? { backgroundImage: `url(${c.cover_url})`, backgroundSize: 'cover', backgroundPosition: 'center' } : undefined} />
        <div className="p-5 -mt-10 flex flex-col sm:flex-row sm:items-end gap-4">
          <Avatar name={c.name} src={c.avatar_url} size="lg" className="ring-4 ring-[var(--bg)] !w-20 !h-20" />
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold truncate">{c.name}</h1>
              {c.visibility === 'private' ? <Badge tone="neutral" icon={Lock}>Private</Badge> : <Badge tone="emerald">Public</Badge>}
              <Badge tone="sky">{categoryLabel(c.category)}</Badge>
              {role && <Badge tone={ROLE_TONE[role]}>{role}</Badge>}
            </div>
            <p className="text-sm mv-muted mt-1 break-words">{c.description || 'No description yet.'}</p>
            <p className="text-xs mv-muted mt-1">{compact(c.member_count)} {c.member_count === 1 ? 'member' : 'members'}{full.data ? ` · created ${timeAgo(full.data.created_at)}` : ''}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!isAuthed && <Button as={Link} to="/login" state={{ from: `/communities/${slug}` }}>Sign in to join</Button>}
            {isAuthed && !isMember && myStatus !== 'pending' && (
              <Button disabled={busy} onClick={() => guard('join communities') && act(() => joinCommunity(c.id), (r) => (r === 'joined' ? 'Welcome to the community!' : 'Request sent. A moderator will review it.'))}>
                {c.visibility === 'private' ? 'Request to join' : 'Join'}
              </Button>
            )}
            {myStatus === 'pending' && (
              <Button variant="secondary" disabled={busy} onClick={() => act(() => leaveCommunity(c.id), 'Request cancelled')}>
                Cancel request
              </Button>
            )}
            {isMember && role !== 'owner' && (
              <Button variant="secondary" disabled={busy} onClick={() => window.confirm('Leave this community?') && act(() => leaveCommunity(c.id), 'You left the community')}>
                Leave
              </Button>
            )}
            <ShareButton title={c.name} path={`/communities/${c.slug}`} />
            {isAuthed && role !== 'owner' && <ReportButton targetType="community" targetId={c.id} />}
          </div>
        </div>
      </Card>

      {preview.data?.status === 'suspended' && (
        <Card className="!p-4 border-rose-500/50 text-sm">This community is suspended by MINDVERSE moderators and is hidden from the public.</Card>
      )}

      {!readable && !full.loading ? (
        <EmptyState
          icon={Lock}
          title="This community is private"
          text={myStatus === 'pending' ? 'Your request is waiting for a moderator.' : 'Request to join to see its posts and members.'}
        />
      ) : (
        <>
          <Tabs tabs={tabs} value={tab} onChange={setTab} />
          {tab === 'posts' && <Posts community={c} role={role} me={user?.id} canPost={isMember} />}
          {tab === 'about' && (
            <Card>
              <h2 className="font-semibold mb-2">Community rules</h2>
              {rules.length ? (
                <ol className="list-decimal pl-5 space-y-1 text-sm">{rules.map((r, i) => <li key={i}>{r}</li>)}</ol>
              ) : (
                <p className="text-sm mv-muted">The owner has not added rules yet. MINDVERSE <Link to="/guidelines" className="text-brand-purple">community guidelines</Link> always apply.</p>
              )}
            </Card>
          )}
          {tab === 'members' && <Members community={c} role={role} me={user?.id} reload={reloadAll} />}
          {tab === 'requests' && canMod && <Requests community={c} reload={reloadAll} />}
          {tab === 'manage' && (role === 'owner' || isAdmin) && (
            <Card className="space-y-3">
              <h2 className="font-semibold">Manage community</h2>
              {role === 'owner' && <Button variant="secondary" icon={Pencil} onClick={() => setEditing(true)}>Edit details, images and rules</Button>}
              <div>
                <Button
                  variant="danger"
                  icon={Trash2}
                  onClick={() => {
                    if (window.prompt(`This permanently deletes the community and all its posts. Type "${c.slug}" to confirm.`) === c.slug) {
                      act(() => deleteCommunity(c.id), 'Community deleted').then(() => navigate('/communities'));
                    }
                  }}
                >
                  Delete community
                </Button>
              </div>
            </Card>
          )}
        </>
      )}
      {full.data && (
        <CommunityForm
          open={editing}
          onClose={() => setEditing(false)}
          community={full.data}
          onSaved={() => {
            setEditing(false);
            toast('Community updated', 'success');
            reloadAll();
          }}
        />
      )}
    </div>
  );
}
