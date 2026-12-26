import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { Loader2 } from 'lucide-react';

export function FullPageLoader() {
  return (
    <div className="min-h-[50vh] flex items-center justify-center" role="status" aria-label="Loading">
      <Loader2 className="w-8 h-8 animate-spin text-brand-purple" />
    </div>
  );
}

export function ProtectedRoute({ children }) {
  const { isAuthed, loading } = useAuth();
  const location = useLocation();
  if (loading) return <FullPageLoader />;
  if (!isAuthed) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return children;
}

// UI guard only. The real admin check is Row Level Security (public.is_admin()).
export function AdminRoute({ children }) {
  const { isAuthed, isStaff, loading } = useAuth();
  if (loading) return <FullPageLoader />;
  if (!isAuthed) return <Navigate to="/login" replace state={{ from: '/admin' }} />;
  if (!isStaff) return <Navigate to="/" replace />;
  return children;
}
