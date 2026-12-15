import { Link } from 'react-router-dom';
import { Lock, UserPlus } from 'lucide-react';
import Card from '../ui/Card.jsx';
import Avatar from '../ui/Avatar.jsx';
import LoadState from '../common/LoadState.jsx';
import FollowButton from './FollowButton.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { getSuggestions } from '../../services/followService.js';

/** "People to follow": friends of people you already follow, with how many you share. */
export default function SuggestedUsers({ limit = 5 }) {
  const { isAuthed, user } = useAuth();
  const state = useAsync(() => getSuggestions(limit), [user?.id, limit], { enabled: isAuthed });
  if (!isAuthed) return null;
  return (
    <Card>
      <h2 className="font-semibold mb-3 flex items-center gap-2">
        <UserPlus className="w-4 h-4 text-brand-purple" /> People to follow
      </h2>
      <LoadState
        state={state}
        rows={2}
        skeletonClass="h-10"
        isEmpty={(d) => d.length === 0}
        empty={{ title: 'No suggestions yet', text: 'Follow a few people and we will find others you may know.' }}
      >
        {(rows) => (
          <ul className="space-y-2">
            {rows.map((p) => (
              <li key={p.user_id} className="flex items-center gap-2">
                <Link to={`/u/${p.username}`} className="flex items-center gap-2 min-w-0 flex-1">
                  <Avatar name={p.username} src={p.avatar_url} size="sm" />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium truncate">
                      @{p.username} {p.is_private && <Lock className="inline w-3 h-3 mv-muted" aria-label="Private" />}
                    </span>
                    <span className="block text-xs mv-muted">{p.mutual_count} mutual {Number(p.mutual_count) === 1 ? 'connection' : 'connections'}</span>
                  </span>
                </Link>
                <FollowButton userId={p.user_id} size="sm" onChange={state.reload} />
              </li>
            ))}
          </ul>
        )}
      </LoadState>
    </Card>
  );
}
