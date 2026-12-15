import { AlertTriangle } from 'lucide-react';
import Skeleton from '../ui/Skeleton.jsx';
import Button from '../ui/Button.jsx';
import EmptyState from '../ui/EmptyState.jsx';

/**
 * Standard loading / error / empty handling for any useAsync result.
 *   <LoadState state={q} empty={{ title, text }} isEmpty={(d) => !d.length}>{(data) => ...}</LoadState>
 */
export default function LoadState({ state, children, isEmpty, empty, rows = 3, skeletonClass = 'h-28' }) {
  const { data, loading, error, reload } = state;
  if (loading && data == null) {
    return (
      <div className="space-y-3" aria-busy="true" aria-live="polite">
        {Array.from({ length: rows }, (_, i) => (
          <Skeleton key={i} className={skeletonClass} />
        ))}
      </div>
    );
  }
  if (error) {
    return (
      <div role="alert" className="mv-surface rounded-2xl p-6 text-center">
        <AlertTriangle className="w-8 h-8 mx-auto mb-2 text-rose-500" />
        <p className="text-sm mb-3">{error}</p>
        <Button variant="secondary" size="sm" onClick={reload}>
          Try again
        </Button>
      </div>
    );
  }
  if (data == null) return null;
  if (isEmpty && isEmpty(data)) return <EmptyState {...empty} />;
  return children(data);
}
