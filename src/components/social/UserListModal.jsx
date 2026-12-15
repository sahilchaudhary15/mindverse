import { Link } from 'react-router-dom';
import Modal from '../ui/Modal.jsx';
import Avatar from '../ui/Avatar.jsx';
import Badge from '../ui/Badge.jsx';
import Button from '../ui/Button.jsx';
import Skeleton from '../ui/Skeleton.jsx';
import FollowButton from './FollowButton.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';

/**
 * A list of people. Each row shows a "Mutual" badge when I follow them and they follow the
 * list's owner side, plus a follow button. Pass `onRemove` to show a "Remove" action (own follower list).
 */
export default function UserListModal({ open, onClose, title, loader, deps, onRemove, emptyText = 'Nobody here yet.' }) {
  const { user } = useAuth();
  const { data, loading, error, reload } = useAsync(loader, deps, { enabled: open });
  return (
    <Modal open={open} onClose={onClose} title={title}>
      {loading && !data && (
        <div className="space-y-2">
          <Skeleton className="h-12" />
          <Skeleton className="h-12" />
        </div>
      )}
      {error && <p className="text-sm text-rose-500">{error}</p>}
      {data && data.length === 0 && <p className="text-sm mv-muted">{emptyText}</p>}
      {data && data.length > 0 && (
        <ul className="space-y-1">
          {data.map((p) => (
            <li key={p.id} className="flex items-center gap-2 rounded-xl p-2 hover:bg-brand-purple/10">
              <Link to={`/u/${p.username}`} onClick={onClose} className="flex items-center gap-3 min-w-0 flex-1">
                <Avatar name={p.username} src={p.avatar_url} size="sm" />
                <span className="text-sm font-medium truncate">@{p.username}</span>
                {p.iFollow && p.id !== user?.id && <Badge tone="emerald">Following</Badge>}
              </Link>
              {onRemove && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={async () => {
                    await onRemove(p);
                    reload();
                  }}
                >
                  Remove
                </Button>
              )}
              {!onRemove && user && p.id !== user.id && <FollowButton userId={p.id} size="sm" />}
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
