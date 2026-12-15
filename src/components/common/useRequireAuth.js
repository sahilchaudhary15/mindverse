import { useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';

/** Returns a guard: guard('like this') -> true when the user may act; otherwise nudges them to sign in. */
export default function useRequireAuth() {
  const { isAuthed, isBanned } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  return useCallback(
    (what = 'do that') => {
      if (!isAuthed) {
        toast(`Sign in to ${what}.`, 'info');
        navigate('/login', { state: { from: location.pathname + location.search } });
        return false;
      }
      if (isBanned) {
        toast('Your account is restricted.', 'error');
        return false;
      }
      return true;
    },
    [isAuthed, isBanned, toast, navigate, location]
  );
}
