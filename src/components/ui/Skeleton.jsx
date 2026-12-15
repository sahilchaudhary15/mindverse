import { cn } from '../../lib/utils.js';

export default function Skeleton({ className }) {
  return <div className={cn('mv-surface-2 rounded-xl animate-pulse', className)} />;
}
