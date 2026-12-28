import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Lock, Sparkles, X } from 'lucide-react';
import Card from '../ui/Card.jsx';
import Avatar from '../ui/Avatar.jsx';
import LoadState from '../common/LoadState.jsx';
import FollowButton from './FollowButton.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { getPeopleYouMayLike } from '../../services/followService.js';

const HIDE_KEY = 'mv_sugg_hidden';
const readHidden = () => {
  try { return JSON.parse(localStorage.getItem(HIDE_KEY) || '[]'); } catch { return []; }
};

/** "People you may like": mutual follows, shared communities and similar quiz habits, with the reason shown. */
export default function SuggestedUsers({ limit = 5 }) {
  const { isAuthed, user } = useAuth();
  const [hidden, setHidden] = useState(readHidden);
  const state = useAsync(() => getPeopleYouMayLike(limit + 10), [user?.id, limit], { enabled: isAuthed });
  if (!isAuthed) return null;
  const hide = (id) => {
    const next = [...hidden, id].slice(-200);
    setHidden(next);
    try { localStorage.setItem(HIDE_KEY, JSON.stringify(next)); } catch { /* storage can be blocked */ }
  };
  return (
    <Card>
      <h2 className="font-semibold mb-3 flex items-center gap-2">
        <Sparkles className="w-4 h-4 text-brand-purple" /> People you may like
      </h2>
      <LoadState
        state={state}
        rows={2}
        skeletonClass="h-10"
        isEmpty={(d) => d.filter((p) => !hidden.includes(p.user_id)).length === 0}
        empty={{ title: 'No suggestions right now', text: 'Follow a few people or join a community and we will find others you may like.' }}
      >
        {(rows) => (
          <ul className="space-y-2">
            {rows.filter((p) => !hidden.includes(p.user_id)).slice(0, limit).map((p) => (
              <li key={p.user_id} className="flex items-center gap-2">
                <Link to={`/u/${p.username}`} className="flex items-center gap-2 min-w-0 flex-1">
                  <Avatar name={p.username} src={p.avatar_url} size="sm" />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium truncate">
                      @{p.username} {p.is_private && <Lock className="inline w-3 h-3 mv-muted" aria-label="Private" />}
                    </span>
                    <span className="block text-xs mv-muted truncate">{p.reason}</span>
                  </span>
                </Link>
                <FollowButton userId={p.user_id} size="sm" onChange={state.reload} />
                <button type="button" onClick={() => hide(p.user_id)} aria-label={`Hide @${p.username}`} className="mv-muted p-1 rounded-full hover:bg-brand-purple/10">
                  <X className="w-4 h-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </LoadState>
    </Card>
  );
}
