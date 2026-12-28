import { fx } from '../../lib/feedback.js';
import { useEffect, useState } from 'react';
import { Clock, UserMinus, UserPlus } from 'lucide-react';
import Button from '../ui/Button.jsx';
import useRequireAuth from '../common/useRequireAuth.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { friendlyError } from '../../lib/api.js';
import { followUser, getFollowStatus, unfollowUser } from '../../services/followService.js';

/**
 * Follow / Unfollow / Requested. Handles private accounts (a follow becomes a request).
 * `status` may be passed in by a parent that already loaded it; `onChange` fires after any change.
 */
export default function FollowButton({ userId, size = 'md', onChange }) {
  const { user } = useAuth();
  const guard = useRequireAuth();
  const toast = useToast();
  const [st, setSt] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    if (!user || user.id === userId) return undefined;
    getFollowStatus(userId)
      .then((s) => live && setSt(s))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [userId, user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (user?.id === userId) return null;

  const click = async () => {
    if (!guard('follow people')) return;
    setBusy(true);
    try {
      if (st?.following || st?.requested) {
        await unfollowUser(user.id, userId);
        setSt((s) => ({ ...s, following: false, requested: false }));
      } else {
        const res = await followUser(userId);
        fx.tap();
        setSt((s) => ({ ...s, following: res === 'following', requested: res === 'requested' }));
        if (res === 'requested') toast('Follow request sent', 'success');
      }
      onChange?.();
    } catch (err) {
      toast(friendlyError(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const blocked = st?.blocked || st?.blockedBy;
  const label = st?.following ? 'Following' : st?.requested ? 'Requested' : st?.followedBy ? 'Follow back' : 'Follow';
  const Icon = st?.following ? UserMinus : st?.requested ? Clock : UserPlus;
  return (
    <Button
      size={size}
      variant={st?.following || st?.requested ? 'secondary' : 'primary'}
      icon={Icon}
      onClick={click}
      disabled={busy || blocked}
      title={st?.following ? 'Click to unfollow' : st?.requested ? 'Click to cancel your request' : undefined}
    >
      {label}
    </Button>
  );
}
