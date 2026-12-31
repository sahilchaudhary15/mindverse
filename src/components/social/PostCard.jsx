import { useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageCircle, Pencil, Trash2, Users } from 'lucide-react';
import Card from '../ui/Card.jsx';
import Avatar from '../ui/Avatar.jsx';
import Badge from '../ui/Badge.jsx';
import BookmarkButton from '../common/BookmarkButton.jsx';
import LikeButton from '../common/LikeButton.jsx';
import ShareButton from '../common/ShareButton.jsx';
import SendToChatButton from './SendToChatButton.jsx';
import PollView from './PollView.jsx';
import ReactionBar from './ReactionBar.jsx';
import ReportButton from '../common/ReportButton.jsx';
import ImageViewer from '../common/ImageViewer.jsx';
import Sticker from '../common/Sticker.jsx';
import { splitSticker } from '../../lib/stickers.js';
import RichText from '../common/RichText.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { timeAgo } from '../../lib/utils.js';

const TONE = { discovery: 'blue', poll: 'amber', theory: 'fuchsia', post: 'purple' };

/**
 * A community post. `preview` renders it exactly as it will look but with no live actions.
 * `detail` shows the full body and skips the link to the detail page.
 */
export default function PostCard({ post, canDelete = false, canEdit = false, onDelete, onEdit, preview = false, detail = false }) {
  const [viewer, setViewer] = useState('');
  const bodyParts = splitSticker(post.body);
  const { user, isStaff } = useAuth();
  const anon = !!post.is_anonymous;
  const mineAnon = anon && user?.id === post.author_id;
  const author = anon ? null : post.author;
  const titleEl = <h3 className="text-lg font-bold mb-1 leading-snug">{post.title}</h3>;
  return (
    <Card className="animate-fade-up !rounded-[28px] !p-4">
      <div className="flex items-center gap-3 mb-3">
        {anon ? (
          <span className="w-11 h-11 rounded-full mv-surface-2 grid place-items-center text-xl shrink-0" aria-hidden="true">🕶️</span>
        ) : (
          <Avatar name={author?.username || '?'} src={author?.avatar_url} size="md" />
        )}
        <div className="min-w-0 flex-1">
          {anon ? (
            <span className="text-base font-bold">Anonymous</span>
          ) : preview ? (
            <span className="text-base font-bold">@{author?.username}</span>
          ) : (
            <Link to={`/u/${author?.username}`} className="text-base font-bold hover:text-brand-purple">
              @{author?.username}
            </Link>
          )}
          <p className="text-xs mv-muted">
            {preview ? 'Preview' : timeAgo(post.created_at)}
            {mineAnon && ' · only you know this is yours'}
            {anon && isStaff && !mineAnon && post.author?.username && ` · by @${post.author.username} (staff only)`}
          </p>
        </div>
        {post.community_id && !preview && (
          <Link to={`/communities/id/${post.community_id}`} aria-label="Community post">
            <Badge tone="sky" icon={Users}>community</Badge>
          </Link>
        )}
        <Badge tone={TONE[post.type] || 'purple'}>{post.type}</Badge>
        {canEdit && !preview && (
          <button onClick={() => onEdit?.(post)} aria-label="Edit post" className="mv-muted hover:text-brand-purple">
            <Pencil className="w-4 h-4" />
          </button>
        )}
        {canDelete && !preview && (
          <button onClick={() => onDelete(post)} aria-label="Delete post" className="mv-muted hover:text-rose-500">
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>
      {preview || detail ? titleEl : <Link to={`/post/${post.id}`}>{titleEl}</Link>}
      {bodyParts.text && (
        <p className={`text-sm mv-muted whitespace-pre-wrap break-words ${detail || preview ? '' : 'line-clamp-6'}`}>
          <RichText text={bodyParts.text} />
        </p>
      )}
      {bodyParts.sticker && <Sticker sticker={bodyParts.sticker} size={150} className="mt-2" />}
      {post.image_url && (
        <button type="button" onClick={() => setViewer(post.image_url)} aria-label="Open photo" className="block w-full mt-3">
          <img src={post.image_url} alt="" loading="lazy" draggable={false} onContextMenu={(e) => e.preventDefault()} style={{ WebkitTouchCallout: 'none' }} className="rounded-2xl max-h-[28rem] w-full object-cover" />
        </button>
      )}
      <ImageViewer src={viewer} onClose={() => setViewer('')} />
      {post.type === 'poll' && (preview ? <PollView previewOptions={post.poll_options || []} /> : <PollView postId={post.id} />)}
      {post.category && <p className="text-xs mv-muted mt-3">#{post.category}</p>}
      {!preview && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <LikeButton type="post" id={post.id} />
          {!detail && (
            <Link
              to={`/post/${post.id}`}
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm mv-surface mv-muted hover:border-brand-purple"
              aria-label="Open comments"
            >
              <MessageCircle className="w-4 h-4" /> Comments
            </Link>
          )}
          <BookmarkButton type="post" id={post.id} />
          <ShareButton title={post.title} text="Check this out on MINDVERSE" path={`/post/${post.id}`} label />
          <SendToChatButton title={post.title} path={`/post/${post.id}`} label />
          {user?.id !== post.author_id && <ReportButton targetType="post" targetId={post.id} className="ml-auto" />}
        </div>
      )}
      {!preview && (
        <div className="mt-3">
          <ReactionBar postId={post.id} />
        </div>
      )}
    </Card>
  );
}
