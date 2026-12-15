import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, FileX } from 'lucide-react';
import EmptyState from '../components/ui/EmptyState.jsx';
import Skeleton from '../components/ui/Skeleton.jsx';
import Discussion from '../components/common/Discussion.jsx';
import LoadState from '../components/common/LoadState.jsx';
import PostCard from '../components/social/PostCard.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { friendlyError } from '../lib/api.js';
import { deletePost, getPost } from '../services/postService.js';

export default function PostDetail() {
  const { id } = useParams();
  const { user, isAdmin } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const q = useAsync(() => getPost(id), [id]);

  if (q.loading && !q.data) return <Skeleton className="h-48 max-w-2xl" />;
  if (q.error) return <LoadState state={q}>{() => null}</LoadState>;
  const post = q.data;
  if (!post) {
    return (
      <EmptyState
        icon={FileX}
        title="Post not found"
        text="It may have been deleted."
        action={
          <Link to="/" className="text-brand-purple text-sm font-medium">
            Back to Home
          </Link>
        }
      />
    );
  }
  const mine = post.author_id === user?.id;
  const remove = async (p) => {
    if (!window.confirm('Delete this post? This cannot be undone.')) return;
    try {
      await deletePost(p);
      toast('Post deleted', 'success');
      navigate('/');
    } catch (err) {
      toast(friendlyError(err), 'error');
    }
  };
  return (
    <div className="max-w-2xl space-y-6">
      <button type="button" onClick={() => navigate(-1)} className="inline-flex items-center gap-1 text-sm mv-muted hover:text-brand-purple">
        <ArrowLeft className="w-4 h-4" /> Back
      </button>
      <PostCard
        post={post}
        detail
        canEdit={mine}
        canDelete={mine || isAdmin}
        onEdit={(p) => navigate(`/create?edit=${p.id}`)}
        onDelete={remove}
      />
      <Discussion targetType="post" targetId={post.id} title="Comments" />
    </div>
  );
}
