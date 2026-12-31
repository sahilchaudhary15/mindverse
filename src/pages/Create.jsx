import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, ImagePlus, Plus, PlusSquare, Smile, X } from 'lucide-react';
import Sticker from '../components/common/Sticker.jsx';
import StickerPicker from '../components/common/StickerPicker.jsx';
import { splitSticker, stickerToken } from '../lib/stickers.js';
import PageHeader from '../components/ui/PageHeader.jsx';
import Card from '../components/ui/Card.jsx';
import Button from '../components/ui/Button.jsx';
import Badge from '../components/ui/Badge.jsx';
import Skeleton from '../components/ui/Skeleton.jsx';
import Tabs from '../components/ui/Tabs.jsx';
import { Input, Select, Textarea } from '../components/ui/Input.jsx';
import PostCard from '../components/social/PostCard.jsx';
import { ContentBadge } from '../components/common/ContentBadge.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { friendlyError } from '../lib/api.js';
import { DISCOVERY_CATEGORIES } from '../lib/constants.js';
import { createPoll, createPost, getPost, updatePost } from '../services/postService.js';
import { validateImage } from '../services/storageService.js';
import { addTheory, listScenarios } from '../services/whatIfService.js';
import { createQuestion } from '../services/askService.js';
import { ASK_CATEGORIES, askCategoryName } from '../lib/askCategories.js';
import { getCommunityPreview, getMyMembership } from '../services/communityService.js';

const TYPES = [
  { id: 'post', label: 'Post' },
  { id: 'poll', label: 'Poll' },
  { id: 'question', label: 'Just Ask' },
  { id: 'theory', label: 'Theory' },
  { id: 'discovery', label: 'Discovery' },
];
const HELP = {
  post: 'Share a thought or an image with the community.',
  poll: 'Ask a question and let people vote (2 to 6 options).',
  question: 'Ask anything. People from the community will answer, and you pick the best answer.',
  theory: 'Add your own explanation to an existing scenario. Theories are always labelled as unverified.',
  discovery: 'Share something interesting you learned. Say where it comes from.',
};

const EMPTY = { title: '', body: '', category: '', options: ['', ''], scenarioId: '', theoryType: 'hypothesis', whatIfCategory: 'general' };

export default function Create() {
  const { user, profile, isBanned } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const editId = params.get('edit');
  const fileRef = useRef(null);

  const communitySlug = params.get('community');
  const communityState = useAsync(
    async () => {
      const c = await getCommunityPreview(communitySlug);
      const m = c ? await getMyMembership(c.id, user.id) : null;
      return c ? { ...c, canPost: m?.status === 'active' && c.status !== 'suspended' } : null;
    },
    [communitySlug, user?.id],
    { enabled: !!communitySlug }
  );
  const community = communityState.data;
  const inCommunity = !!communitySlug;
  const typeList = inCommunity ? TYPES.filter((t) => ['post', 'poll', 'theory'].includes(t.id)) : TYPES;

  const initialType = TYPES.some((t) => t.id === params.get('type')) ? params.get('type') : 'post';
  const [type, setType] = useState(initialType);
  const [form, setForm] = useState(EMPTY);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [dropImage, setDropImage] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const editing = useAsync(() => getPost(editId), [editId], { enabled: !!editId });
  const original = editing.data;
  const notYours = !!editId && original && original.author_id !== user?.id;
  const [sticker, setSticker] = useState(null);
  const [showStickers, setShowStickers] = useState(false);
  const [anonymous, setAnonymous] = useState(false);
  const withSticker = (text) => (sticker && (type === 'post' || type === 'discovery') ? `${text.trimEnd()}\n${stickerToken(sticker.id)}`.trim() : text);
  const scenarios = useAsync(() => listScenarios({ limit: 100 }), [], { enabled: type === 'theory' });

  useEffect(() => {
    if (!original || original.author_id !== user?.id) return;
    setType(original.type === 'theory' ? 'post' : original.type);
    const parts = splitSticker(original.body);
    setSticker(parts.sticker);
    setForm({
      ...EMPTY,
      title: original.title,
      body: parts.text,
      category: original.category || '',
      options: original.poll_options || ['', ''],
    });
  }, [original, user?.id]);

  useEffect(() => {
    if (!file) return undefined;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const setOption = (i, v) => setForm((f) => ({ ...f, options: f.options.map((o, k) => (k === i ? v : o)) }));
  const hasImageType = type === 'post' || type === 'discovery' || (inCommunity && type === 'theory');
  const imageShown = dropImage ? '' : preview || (editId && original?.image_url) || '';

  const pickFile = (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      validateImage(f, 'post-images');
      setError('');
      setFile(f);
      setDropImage(false);
    } catch (err) {
      setError(friendlyError(err));
      e.target.value = '';
    }
  };
  const clearFile = () => {
    setFile(null);
    setPreview('');
    setDropImage(true);
    if (fileRef.current) fileRef.current.value = '';
  };

  /** Returns an error message, or '' when the form is valid for the chosen type. */
  const validate = () => {
    const title = form.title.trim();
    const body = form.body.trim();
    if (type === 'question') {
      if (title.length < 10) return 'Write your question in at least 10 characters.';
      return '';
    }
    if (type === 'theory' && !inCommunity) {
      if (!form.scenarioId) return 'Choose which scenario your theory is about.';
      if (body.length < 10) return 'A theory needs at least 10 characters.';
      return '';
    }
    if (title.length < 3) return 'Title must be at least 3 characters.';
    if (type === 'poll') {
      const opts = form.options.map((o) => o.trim()).filter(Boolean);
      if (opts.length < 2) return 'A poll needs at least 2 options.';
      if (new Set(opts.map((o) => o.toLowerCase())).size !== opts.length) return 'Poll options must be different.';
    }
    if ((type === 'post' || type === 'discovery') && !body && !file && !imageShown && !sticker) return 'Add some text or an image.';
    return '';
  };

  const previewPost = useMemo(
    () => ({
      id: 'preview',
      type: type === 'poll' ? 'poll' : type === 'discovery' ? 'discovery' : 'post',
      title: form.title.trim() || 'Your title',
      body: withSticker(form.body),
      category: form.category,
      image_url: imageShown || null,
      poll_options: form.options.map((o) => o.trim()).filter(Boolean),
      author: { username: profile?.username, avatar_url: profile?.avatar_url },
    }),
    [type, form, imageShown, profile, sticker]
  );

  const togglePreview = () => {
    const msg = validate();
    if (msg && !showPreview) {
      setError(msg);
      return;
    }
    setError('');
    setShowPreview((s) => !s);
  };

  const submit = async (e) => {
    e.preventDefault();
    const msg = validate();
    if (msg) return setError(msg);
    setError('');
    setBusy(true);
    try {
      if (editId && original) {
        await updatePost(original, {
          title: form.title,
          body: withSticker(form.body),
          category: form.category,
          imageFile: file,
          removeImage: dropImage && !file,
        });
        toast('Changes saved', 'success');
        navigate(`/post/${original.id}`);
      } else if (inCommunity && !community?.canPost) {
        throw new Error('You need to be a member of this community to post.');
      } else if (type === 'question') {
        const q = await createQuestion(user.id, { title: form.title, body: form.body, category: form.whatIfCategory });
        toast('Question posted', 'success');
        navigate(`/ask/${q.id}`);
      } else if (type === 'theory' && !inCommunity) {
        await addTheory(user.id, form.scenarioId, { body: form.body, content_type: form.theoryType });
        const s = scenarios.data?.find((x) => x.id === form.scenarioId);
        toast('Theory shared', 'success');
        navigate(s ? `/what-if/${s.slug}` : '/what-if');
      } else if (type === 'poll') {
        const p = await createPoll(user.id, { title: form.title, body: form.body, options: form.options, category: form.category, communityId: community?.id || null, anonymous });
        toast('Poll published', 'success');
        navigate(`/post/${p.id}`);
      } else {
        const p = await createPost(user.id, { type, title: form.title, body: withSticker(form.body), category: form.category, imageFile: file, communityId: community?.id || null, anonymous });
        toast('Published', 'success');
        navigate(`/post/${p.id}`);
      }
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  if (editId && editing.loading) return <Skeleton className="h-64 max-w-2xl" />;
  if (editId && (editing.error || !original || notYours)) {
    return (
      <Card className="max-w-xl text-center">
        <p className="mb-3">{notYours ? 'You can only edit your own posts.' : editing.error || 'That post could not be found.'}</p>
        <Link to="/create" className="text-brand-purple text-sm font-medium">
          Create something new
        </Link>
      </Card>
    );
  }

  const optionsLocked = !!editId; // options cannot change after publishing

  return (
    <div className="max-w-2xl">
      <PageHeader
        icon={PlusSquare}
        title={editId ? 'Edit post' : 'Create'}
        subtitle={editId ? 'Update your post.' : 'Share posts, polls, questions, theories and discoveries.'}
      />
      {isBanned && <p className="text-sm text-rose-500 mb-4">Your account is restricted and cannot publish.</p>}
      {!editId && (
        <Tabs
          className="mb-2"
          value={type}
          onChange={(t) => {
            setType(t);
            setError('');
            setShowPreview(false);
            setParams(t === 'post' ? {} : { type: t }, { replace: true });
          }}
          tabs={typeList}
        />
      )}
      {inCommunity && (
        <p className="text-sm mb-2">
          Posting in{' '}
          <Link to={`/communities/${communitySlug}`} className="font-semibold text-brand-purple">
            {community?.name || communitySlug}
          </Link>
          {communityState.data && !community.canPost && <span className="text-rose-500"> — join the community first to post here.</span>}
          {communityState.error && <span className="text-rose-500"> — {communityState.error}</span>}
        </p>
      )}
      <p className="text-sm mv-muted mb-4">{inCommunity && type === 'theory' ? 'Share a theory with this community. It is shown as a theory, not as a verified fact.' : HELP[type]}</p>

      <Card>
        <form onSubmit={submit} className="space-y-4" noValidate>
          {type === 'theory' && !inCommunity && (
            <>
              {scenarios.loading ? (
                <Skeleton className="h-10" />
              ) : (
                <Select
                  label="Scenario"
                  name="scenario"
                  value={form.scenarioId}
                  onChange={set('scenarioId')}
                  options={[{ value: '', label: 'Choose a scenario…' }, ...(scenarios.data || []).map((s) => ({ value: s.id, label: s.title }))]}
                />
              )}
              {scenarios.error && <p className="text-sm text-rose-500">{scenarios.error}</p>}
              <Textarea label="Your theory" name="body" value={form.body} onChange={set('body')} maxLength={3000} rows={6} />
              <Select
                label="Label it honestly"
                name="theoryType"
                value={form.theoryType}
                onChange={set('theoryType')}
                options={[
                  { value: 'hypothesis', label: 'Hypothesis: a reasoned possibility' },
                  { value: 'fiction', label: 'Fiction: pure imagination' },
                ]}
              />
            </>
          )}

          {(type !== 'theory' || inCommunity) && (
            <Input
              label={type === 'question' ? 'Your question' : type === 'poll' ? 'Poll question' : 'Title'}
              name="title"
              value={form.title}
              onChange={set('title')}
              maxLength={type === 'question' ? 300 : 150}
              placeholder={type === 'question' ? 'Ask anything…' : undefined}
            />
          )}
          {(type !== 'theory' || inCommunity) && (
            <Textarea
              label={type === 'question' ? 'Details (optional)' : type === 'discovery' ? 'What did you discover, and where is it from?' : 'Body'}
              name="body"
              value={form.body}
              onChange={set('body')}
              maxLength={type === 'question' ? 2000 : 5000}
              rows={6}
            />
          )}
          {(type === 'post' || type === 'discovery') && (
            <div className="space-y-2">
              <div className="flex items-center gap-3 flex-wrap">
                <Button type="button" variant="secondary" size="sm" icon={Smile} onClick={() => setShowStickers((v) => !v)} aria-expanded={showStickers}>
                  {sticker ? 'Change sticker' : 'Add sticker'}
                </Button>
                {sticker && (
                  <span className="inline-flex items-center gap-2">
                    <Sticker sticker={sticker} size={64} />
                    <button type="button" onClick={() => setSticker(null)} aria-label="Remove sticker" className="mv-muted hover:text-rose-500">
                      <X className="w-4 h-4" />
                    </button>
                  </span>
                )}
              </div>
              {showStickers && <StickerPicker onPick={(s) => { setSticker(s); setShowStickers(false); }} />}
            </div>
          )}

          {type === 'poll' && (
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium mb-1">Options</legend>
              {form.options.map((o, i) => (
                <div key={i} className="flex gap-2">
                  <div className="flex-1">
                    <Input
                      name={`opt${i}`}
                      aria-label={`Option ${i + 1}`}
                      value={o}
                      disabled={optionsLocked}
                      maxLength={80}
                      onChange={(e) => setOption(i, e.target.value)}
                      placeholder={`Option ${i + 1}`}
                    />
                  </div>
                  {!optionsLocked && form.options.length > 2 && (
                    <Button type="button" variant="ghost" aria-label={`Remove option ${i + 1}`} onClick={() => setForm((f) => ({ ...f, options: f.options.filter((_, k) => k !== i) }))}>
                      <X className="w-4 h-4" />
                    </Button>
                  )}
                </div>
              ))}
              {!optionsLocked && form.options.length < 6 && (
                <Button type="button" variant="secondary" size="sm" icon={Plus} onClick={() => setForm((f) => ({ ...f, options: [...f.options, ''] }))}>
                  Add option
                </Button>
              )}
              {optionsLocked && <p className="text-xs mv-muted">Poll options cannot be changed after publishing.</p>}
            </fieldset>
          )}

          {type === 'question' ? (
            <Select
              label="Category"
              name="whatIfCategory"
              value={form.whatIfCategory}
              onChange={set('whatIfCategory')}
              options={ASK_CATEGORIES.map((c) => ({ value: c.id, label: c.label }))}
            />
          ) : (
            (type !== 'theory' || inCommunity) && (
              <Select label="Category" name="category" value={form.category} onChange={set('category')} options={[{ value: '', label: 'None' }, ...DISCOVERY_CATEGORIES]} />
            )
          )}

          {hasImageType && (
            <div>
              <span className="block text-sm font-medium mb-1.5">Image (optional, up to 5 MB)</span>
              {imageShown ? (
                <div className="relative inline-block">
                  <img src={imageShown} alt="Selected" className="rounded-xl max-h-56" />
                  <button type="button" onClick={clearFile} aria-label="Remove image" className="absolute top-2 right-2 rounded-full bg-black/70 p-1.5 text-white">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <Button type="button" variant="secondary" icon={ImagePlus} onClick={() => fileRef.current?.click()}>
                  Add image
                </Button>
              )}
              <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" onChange={pickFile} />
            </div>
          )}

          {error && (
            <p role="alert" className="text-sm text-rose-500">
              {error}
            </p>
          )}

          {showPreview && (
            <div aria-label="Preview">
              <p className="text-xs mv-muted mb-2 uppercase tracking-wide">Preview</p>
              {type === 'question' ? (
                <Card className="mv-surface-2">
                  <div className="flex gap-1.5 mb-2">
                    <Badge tone="blue">{askCategoryName(form.whatIfCategory)}</Badge>
                  </div>
                  <p className="font-semibold">{form.title}</p>
                  {form.body && <p className="text-sm mv-muted mt-1 whitespace-pre-wrap">{form.body}</p>}
                </Card>
              ) : type === 'theory' ? (
                <Card className="mv-surface-2">
                  <div className="mb-2">
                    <ContentBadge type={form.theoryType} />
                  </div>
                  <p className="text-sm whitespace-pre-wrap">{form.body}</p>
                </Card>
              ) : (
                <PostCard post={previewPost} preview />
              )}
            </div>
          )}

          {!editId && (type === 'post' || type === 'poll' || type === 'discovery') && (
            <label className="mv-surface rounded-2xl px-4 py-3 flex items-center gap-3 cursor-pointer">
              <input type="checkbox" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} className="w-5 h-5 accent-[rgb(var(--brand-1))]" />
              <span className="min-w-0">
                <span className="block text-sm font-semibold">Post anonymously</span>
                <span className="block text-xs mv-muted">{anonymous ? 'Others will see "Anonymous" instead of your name. You can still delete it.' : 'Your name and photo are shown on this post.'}</span>
              </span>
            </label>
          )}

          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="secondary" icon={showPreview ? EyeOff : Eye} onClick={togglePreview}>
              {showPreview ? 'Hide preview' : 'Preview'}
            </Button>
            <Button type="submit" size="lg" disabled={busy || isBanned}>
              {busy ? 'Saving…' : editId ? 'Save changes' : type === 'question' ? 'Post question' : 'Publish'}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
