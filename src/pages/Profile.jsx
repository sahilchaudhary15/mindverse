import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Award, Ban, Lock, MessageSquare, Pencil, UserPlus, UserX } from 'lucide-react';
import Avatar from '../components/ui/Avatar.jsx';
import Badge from '../components/ui/Badge.jsx';
import Button from '../components/ui/Button.jsx';
import Card from '../components/ui/Card.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import Skeleton from '../components/ui/Skeleton.jsx';
import Tabs from '../components/ui/Tabs.jsx';
import XPBar from '../components/brain/XPBar.jsx';
import InviteCard from '../components/social/InviteCard.jsx';
import SuggestedUsers from '../components/social/SuggestedUsers.jsx';
import AchievementsPanel from '../components/brain/AchievementsPanel.jsx';
import XpHistory from '../components/brain/XpHistory.jsx';
import PostCard from '../components/social/PostCard.jsx';
import EditProfileModal from '../components/social/EditProfileModal.jsx';
import UserListModal from '../components/social/UserListModal.jsx';
import FollowButton from '../components/social/FollowButton.jsx';
import ReportButton from '../components/common/ReportButton.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { friendlyError } from '../lib/api.js';
import { timeAgo } from '../lib/utils.js';
import {
  fetchAchievements,
  fetchAttempts,
  fetchCounts,
  fetchProfileByUsername,
  fetchXp,
  getGender,
} from '../services/profileService.js';
import { getFollowStatus, listFollowers, listFollowing, removeFollower } from '../services/followService.js';
import { blockUser, unblockUser } from '../services/safetyService.js';
import { deletePost, listPostsByAuthor } from '../services/postService.js';

function Stat({ label, value, onClick }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag onClick={onClick} className={`text-center ${onClick ? 'hover:text-brand-purple' : ''}`}>
      <span className="block text-lg font-bold font-display">{value ?? '–'}</span>
      <span className="text-xs mv-muted">{label}</span>
    </Tag>
  );
}

export default function Profile() {
  const { username: paramName } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { user, profile: me, isAuthed, isAdmin, setProfile } = useAuth();

  const target = paramName || me?.username;
  const { data: profile, loading, error, reload } = useAsync(() => fetchProfileByUsername(target), [target], {
    enabled: !!target,
  });

  const id = profile?.id;
  const isOwn = !!id && id === user?.id;
  const on = { enabled: !!id };
  const counts = useAsync(() => fetchCounts(id), [id], on);
  const genderQ = useAsync(() => getGender(id), [id], on);
  const xp = useAsync(() => fetchXp(id), [id], on);
  const badges = useAsync(() => fetchAchievements(id), [id], on);
  const posts = useAsync(() => listPostsByAuthor(id, 30, isOwn), [id, isOwn], on);
  const attempts = useAsync(() => fetchAttempts(id), [id], { enabled: isOwn });
  const rel = useAsync(() => getFollowStatus(id), [id, user?.id], { enabled: !!id && isAuthed && !isOwn });

  const [tab, setTab] = useState('posts');
  const [editing, setEditing] = useState(false);
  const [list, setList] = useState(null); // 'followers' | 'following' | null
  const [busy, setBusy] = useState(false);
  const isStaffViewer = isAdmin || me?.role === 'moderator';

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-40" />
        <Skeleton className="h-24" />
      </div>
    );
  }
  if (error) {
    return (
      <EmptyState
        icon={UserX}
        title="Could not load this profile"
        text={error}
        action={<Button onClick={reload}>Try again</Button>}
      />
    );
  }
  if (!profile) {
    return <EmptyState icon={UserX} title="Profile not found" text="No explorer goes by that name." action={<Link to="/"><Button>Back to Home</Button></Link>} />;
  }

  const toggleBlock = async () => {
    const blocked = rel.data?.blocked;
    if (!blocked && !window.confirm(`Block @${profile.username}? They will not be able to follow, message or interact with you.`)) return;
    setBusy(true);
    try {
      if (blocked) await unblockUser(user.id, id);
      else await blockUser(user.id, id);
      toast(blocked ? 'Unblocked' : `@${profile.username} blocked`, 'success');
      await Promise.all([rel.reload(), counts.reload(), posts.reload()]);
    } catch (err) {
      toast(friendlyError(err), 'error');
    } finally {
      setBusy(false);
    }
  };
  const isPrivateLocked = !!profile.is_private && !isOwn && !rel.data?.following && !isStaffViewer;

  const removePost = async (post) => {
    if (!window.confirm('Delete this post? This cannot be undone.')) return;
    try {
      await deletePost(post);
      toast('Post deleted', 'success');
      await Promise.all([posts.reload(), counts.reload()]);
    } catch (err) {
      toast(friendlyError(err), 'error');
    }
  };

  const onSaved = (updated) => {
    setProfile(updated);
    setEditing(false);
    toast('Profile updated', 'success');
    genderQ.reload();
    if (paramName && updated.username !== paramName) navigate(`/u/${updated.username}`, { replace: true });
    else reload();
  };

  const tabs = [
    { id: 'posts', label: 'Posts' },
    { id: 'badges', label: 'Achievements' },
    ...(isOwn ? [{ id: 'activity', label: 'Activity' }] : []),
  ];

  return (
    <div className="space-y-5">
      <Card className="animate-fade-up">
        <div className="flex flex-col sm:flex-row sm:items-center gap-5">
          <Avatar name={profile.username} src={profile.avatar_url} size="lg" />
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold truncate">@{profile.username}</h1>
              {profile.role !== 'user' && <Badge tone="amber">{profile.role}</Badge>}
              {profile.is_banned && <Badge tone="rose">suspended</Badge>}
              {profile.is_private && <Badge tone="neutral" icon={Lock}>private</Badge>}
              {genderQ.data?.gender && (isOwn || genderQ.data.show_public) && <Badge tone="neutral">{({ male: 'Male', female: 'Female', other: 'Other' })[genderQ.data.gender]}{isOwn && !genderQ.data.show_public ? ' (only you)' : ''}</Badge>}
              {rel.data?.followedBy && <Badge tone="blue">Follows you</Badge>}
              {rel.data?.following && rel.data?.followedBy && <Badge tone="emerald">Mutual</Badge>}
            </div>
            <p className="text-sm mv-muted mt-1 break-words">{profile.bio || 'No bio yet.'}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            {isOwn && (
              <Button variant="secondary" icon={Pencil} onClick={() => setEditing(true)}>
                Edit profile
              </Button>
            )}
            {!isOwn && isAuthed && (
              <>
                <FollowButton userId={id} onChange={() => { counts.reload(); rel.reload(); posts.reload(); }} />
                {!rel.data?.blocked && !rel.data?.blockedBy && (
                  <Button as={Link} to={`/messages?to=${profile.username}`} variant="secondary" icon={MessageSquare}>
                    Message
                  </Button>
                )}
                <Button variant="ghost" icon={Ban} onClick={toggleBlock} disabled={busy} aria-label={rel.data?.blocked ? 'Unblock' : 'Block'} title={rel.data?.blocked ? 'Unblock' : 'Block'} />
                <ReportButton targetType="profile" targetId={id} className="self-center" />
              </>
            )}
            {!isAuthed && (
              <Link to="/login" state={{ from: `/u/${profile.username}` }}>
                <Button icon={UserPlus}>Sign in to follow</Button>
              </Link>
            )}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 mt-5 pt-5 border-t mv-border">
          <Stat label="Posts" value={counts.data?.posts} />
          <Stat label="Followers" value={counts.data?.followers} onClick={() => setList('followers')} />
          <Stat label="Following" value={counts.data?.following} onClick={() => setList('following')} />
        </div>
        <div className="mt-5">
          <XPBar xp={xp.data?.total_xp ?? 0} />
        </div>
      </Card>
      {isOwn && <InviteCard />}
      {isOwn && <SuggestedUsers />}

      <Tabs tabs={tabs} value={tab} onChange={setTab} />

      {tab === 'posts' && (
        <section className="space-y-4" aria-label="Posts">
          {posts.loading && <Skeleton className="h-32" />}
          {posts.error && <p className="text-sm text-rose-500">{posts.error}</p>}
          {isPrivateLocked && (
            <EmptyState icon={Lock} title="This account is private" text="Follow this explorer to see their posts. They will get your request." />
          )}
          {!isPrivateLocked && posts.data?.length === 0 && (
            <EmptyState
              title="No posts yet"
              text={isOwn ? 'Share your first post with the community.' : 'This explorer has not posted yet.'}
              action={isOwn ? <Link to="/create"><Button>Create a post</Button></Link> : null}
            />
          )}
          {posts.data?.map((p) => (
            <PostCard key={p.id} post={p} canDelete={isOwn} canEdit={isOwn} onEdit={(x) => navigate(`/create?edit=${x.id}`)} onDelete={removePost} />
          ))}
        </section>
      )}

      {tab === 'badges' && (
        <section aria-label="Achievements">
          {isOwn && <AchievementsPanel userId={id} />}
          {!isOwn && badges.loading && <Skeleton className="h-24" />}
          {!isOwn && badges.error && <p className="text-sm text-rose-500">{badges.error}</p>}
          {!isOwn && badges.data?.length === 0 && <EmptyState icon={Award} title="No achievements yet" text="Complete challenges and share posts to earn badges." />}
          <div className={isOwn ? 'hidden' : 'grid sm:grid-cols-2 gap-3'}>
            {badges.data?.map(({ achievement: a, earned_at }) => (
              <Card key={a.id} className="flex items-center gap-3">
                <span className="rounded-xl bg-brand-gradient p-2.5 text-white shadow-glow">
                  <Award className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <p className="font-semibold">{a.name}</p>
                  <p className="text-xs mv-muted">{a.description}</p>
                  <p className="text-[11px] mv-muted mt-0.5">Earned {timeAgo(earned_at)}</p>
                </div>
              </Card>
            ))}
          </div>
        </section>
      )}

      {tab === 'activity' && isOwn && (
        <section aria-label="Challenge history" className="space-y-2">
          <h2 className="font-semibold">XP history</h2>
          <XpHistory userId={id} />
          <h2 className="font-semibold pt-4">Quiz history</h2>
          {attempts.loading && <Skeleton className="h-24" />}
          {attempts.error && <p className="text-sm text-rose-500">{attempts.error}</p>}
          {attempts.data?.length === 0 && <EmptyState title="No challenges completed" text="Your Brain Arena history will appear here." />}
          {attempts.data?.map((a) => (
            <Card key={a.id} className="flex items-center justify-between py-3">
              <div>
                <p className="text-sm font-medium">{a.quiz?.title || 'Quiz'}</p>
                <p className="text-xs mv-muted">{timeAgo(a.completed_at)}</p>
              </div>
              <div className="text-right text-sm">
                <p className="font-semibold">
                  {a.score}/{a.total}
                </p>
                <p className="text-xs text-brand-purple">+{a.xp_earned} XP</p>
              </div>
            </Card>
          ))}
        </section>
      )}

      {isOwn && <EditProfileModal open={editing} onClose={() => setEditing(false)} profile={profile} onSaved={onSaved} />}
      <UserListModal
        open={list === 'followers'}
        onClose={() => setList(null)}
        title="Followers"
        loader={() => listFollowers(id, user?.id)}
        deps={[id, list]}
        onRemove={isOwn ? (p) => removeFollower(user.id, p.id).then(() => counts.reload()) : undefined}
        emptyText={profile.is_private && !isOwn ? 'Followers of private accounts are only visible to their followers.' : 'Nobody here yet.'}
      />
      <UserListModal
        open={list === 'following'}
        onClose={() => setList(null)}
        title="Following"
        loader={() => listFollowing(id, user?.id)}
        deps={[id, list]}
      />
    </div>
  );
}
