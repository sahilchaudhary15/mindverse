import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Flame, Sparkles, UserPlus, Users } from 'lucide-react';
import Button from '../ui/Button.jsx';
import Tabs from '../ui/Tabs.jsx';
import LoadState from '../common/LoadState.jsx';
import PostCard from '../social/PostCard.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import Leaderboard from '../brain/Leaderboard.jsx';
import InterestPicker from './InterestPicker.jsx';
import { followingFeed, forYouFeed, listRecentPosts } from '../../services/postService.js';

const KEY = 'mv_feed_tab';
const TABS = [
  { id: 'foryou', label: 'For You' },
  { id: 'trending', label: 'Latest' },
  { id: 'following', label: 'Following' },
  { id: 'leaderboard', label: 'Leaderboard' },
];

// Newest posts first, so it is clear when each post was made.
function Latest() {
  const [count, setCount] = useState(10);
  const state = useAsync(() => listRecentPosts(count), [count]);
  const shown = state.data ? { ...state, loading: false } : state;
  return (
    <LoadState state={shown} rows={3} skeletonClass="h-48" isEmpty={(d) => d.length === 0}
      empty={{ icon: Flame, title: 'No posts yet', text: 'Be the first to share something.', action: <Link to="/create" className="text-brand-purple text-sm font-medium">Create a post</Link> }}>
      {(posts) => (
        <div className="space-y-5">
          {posts.map((p) => <PostCard key={p.id} post={p} />)}
          {posts.length >= count && (
            <div className="text-center">
              <Button variant="secondary" onClick={() => setCount((n) => n + 10)} disabled={state.loading}>Load more</Button>
            </div>
          )}
        </div>
      )}
    </LoadState>
  );
}

function Following() {
  const { user, isAuthed } = useAuth();
  const [count, setCount] = useState(10);
  const state = useAsync(() => followingFeed(user.id, count), [user?.id, count], { enabled: isAuthed });
  if (!isAuthed) {
    return (
      <div className="mv-surface rounded-2xl p-8 text-center">
        <Users className="w-10 h-10 mx-auto mb-3 text-brand-purple" />
        <h3 className="font-semibold mb-1">Posts from people you follow</h3>
        <p className="text-sm mv-muted mb-4">Log in to follow people and see their posts here.</p>
        <Button as={Link} to="/login">Log in</Button>
      </div>
    );
  }
  const shown = state.data ? { ...state, loading: false } : state;
  return (
    <LoadState state={shown} rows={3} skeletonClass="h-48" isEmpty={(d) => d.posts.length === 0}
      empty={{ icon: UserPlus, title: 'Nothing here yet', text: 'Follow people to see their posts here.', action: <Link to="/search" className="text-brand-purple text-sm font-medium">Find people</Link> }}>
      {({ posts }) => (
        <div className="space-y-5">
          {posts.map((p) => <PostCard key={p.id} post={p} />)}
          {posts.length >= count && (
            <div className="text-center">
              <Button variant="secondary" onClick={() => setCount((n) => n + 10)} disabled={state.loading}>Load more</Button>
            </div>
          )}
        </div>
      )}
    </LoadState>
  );
}

function ForYou() {
  const { isAuthed } = useAuth();
  const [count, setCount] = useState(10);
  const [pick, setPick] = useState(false);
  const state = useAsync(() => forYouFeed(count), [count, isAuthed], { enabled: isAuthed });
  if (!isAuthed) {
    return (
      <div className="mv-surface rounded-2xl p-8 text-center">
        <Sparkles className="w-10 h-10 mx-auto mb-3 text-brand-purple" />
        <h3 className="font-semibold mb-1">A feed made for you</h3>
        <p className="text-sm mv-muted mb-4">Log in to see posts picked for your interests.</p>
        <Button as={Link} to="/login">Log in</Button>
      </div>
    );
  }
  const shown = state.data ? { ...state, loading: false } : state;
  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button variant="secondary" onClick={() => setPick(true)}>Choose interests</Button>
      </div>
      <LoadState state={shown} rows={3} skeletonClass="h-48" isEmpty={(d) => d.length === 0}
        empty={{ icon: Sparkles, title: 'Nothing here yet', text: 'Choose your interests to get started.', action: <button type="button" onClick={() => setPick(true)} className="text-brand-purple text-sm font-medium">Choose interests</button> }}>
        {(posts) => (
          <div className="space-y-5">
            {posts.map((p) => <PostCard key={p.id} post={p} />)}
            {posts.length >= count && (
              <div className="text-center">
                <Button variant="secondary" onClick={() => setCount((n) => n + 10)} disabled={state.loading}>Load more</Button>
              </div>
            )}
          </div>
        )}
      </LoadState>
      <InterestPicker open={pick} onClose={() => setPick(false)} onSaved={() => state.reload?.()} />
    </div>
  );
}

/** Home feed with four buttons: Latest and Following. Just Ask has its own page. */
export default function FeedTabs() {
  const [tab, setTabState] = useState(() => {
    try {
      const v = sessionStorage.getItem(KEY);
      return TABS.some((t) => t.id === v) ? v : 'trending';
    } catch {
      return 'trending';
    }
  });
  const setTab = (t) => {
    setTabState(t);
    try { sessionStorage.setItem(KEY, t); } catch { /* storage can be unavailable */ }
  };
  return (
    <section aria-label="Feed" className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <Tabs tabs={TABS} value={tab} onChange={setTab} className="min-w-0" />
      </div>
      <div className="w-full max-w-3xl">
        {tab === 'foryou' && <ForYou />}
        {tab === 'trending' && <Latest />}
        {tab === 'following' && <Following />}
        {tab === 'leaderboard' && <Leaderboard limit={20} />}
      </div>
    </section>
  );
}
