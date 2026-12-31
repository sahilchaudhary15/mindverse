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
  const compact = !detail && !preview;
  const longBody = (bodyParts.text || '').length > 110 || (bodyParts.text || '').split('\n').length > 3;
  const titleEl = <h3 className={compact ? 'text-base font-bold mb-0.5 leading-snug' : 'text-lg font-bold mb-1 leading-snug'}>{post.title}</h3>;
  return (
    <Card className={compact ? 'animate-fade-up !rounded-[24px] !p-3' : 'animate-fade-up !rounded-[28px] !p-4'}>
      <div className={compact ? 'flex items-center gap-2.5 mb-2' : 'flex items-center gap-3 mb-3'}>
        {anon ? (
          <span className={compact ? 'w-9 h-9 rounded-full mv-surface-2 grid place-items-center text-lg shrink-0' : 'w-11 h-11 rounded-full mv-surface-2 grid place-items-center text-xl shrink-0'} aria-hidden="true">🕶️</span>
        ) : (
          <Avatar name={author?.username || '?'} src={author?.avatar_url} size={compact ? 'sm' : 'md'} />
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
        <p className={`text-sm mv-muted whitespace-pre-wrap break-words ${detail || preview ? '' : 'line-clamp-3'}`}>
          <RichText text={bodyParts.text} />
        </p>
      )}
      {compact && bodyParts.text && longBody && (
        <Link to={`/post/${post.id}`} className="inline-block mt-0.5 text-sm font-semibold text-brand-purple">See more</Link>
      )}
      {bodyParts.sticker && <Sticker sticker={bodyParts.sticker} size={compact ? 96 : 150} className="mt-1" />}
      {post.image_url && (
        <button type="button" onClick={() => setViewer(post.image_url)} aria-label="Open photo" className={compact ? 'block w-full mt-2' : 'block w-full mt-3'}>
          <img src={post.image_url} alt="" loading="lazy" draggable={false} onContextMenu={(e) => e.preventDefault()} style={{ WebkitTouchCallout: 'none' }} className={compact ? 'rounded-2xl max-h-52 w-full object-cover' : 'rounded-2xl max-h-[28rem] w-full object-cover'} />
        </button>
      )}
      <ImageViewer src={viewer} onClose={() => setViewer('')} />
      {post.type === 'poll' && (preview ? <PollView previewOptions={post.poll_options || []} /> : <PollView postId={post.id} />)}
      {post.category && <p className={compact ? 'text-[11px] mv-muted mt-1.5' : 'text-xs mv-muted mt-3'}>#{post.category}</p>}
      {!preview && (
        <div className={compact ? 'mt-2 flex flex-wrap items-center gap-1.5' : 'mt-3 flex flex-wrap items-center gap-2'}>
          <LikeButton type="post" id={post.id} />
          {!detail && (
            <Link
              to={`/post/${post.id}`}
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm mv-surface mv-muted hover:border-brand-purple"
              aria-label="Open comments"
            >
              <MessageCircle className="w-4 h-4" /> {compact ? <span className="sr-only">Comments</span> : 'Comments'}
            </Link>
          )}
          <BookmarkButton type="post" id={post.id} />
          <ShareButton title={post.title} text="Check this out on MINDVERSE" path={`/post/${post.id}`} label={!compact} />
          <SendToChatButton title={post.title} path={`/post/${post.id}`} label={!compact} />
          {user?.id !== post.author_id && <ReportButton targetType="post" targetId={post.id} className="ml-auto" />}
        </div>
      )}
      {!preview && (
        <div className={compact ? 'mt-2' : 'mt-3'}>
          <ReactionBar postId={post.id} compact={compact} />
        </div>
      )}
    </Card>
  );
}
