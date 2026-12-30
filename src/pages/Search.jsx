import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Clock, FileText, Orbit, Puzzle, Search as SearchIcon, Sparkles, UserRound, Users, X } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader.jsx';
import Tabs from '../components/ui/Tabs.jsx';
import Card from '../components/ui/Card.jsx';
import Badge from '../components/ui/Badge.jsx';
import Avatar from '../components/ui/Avatar.jsx';
import Button from '../components/ui/Button.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import Skeleton from '../components/ui/Skeleton.jsx';
import { Select } from '../components/ui/Input.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useAsync } from '../hooks/useAsync.js';
import FollowButton from '../components/social/FollowButton.jsx';
import { getNewPeople } from '../services/followService.js';
import { COMMUNITY_CATEGORIES } from '../services/communityService.js';
import {
  KIND_LABEL, SEARCH_SCOPES, clearRecentSearches, globalSearch, listRecentSearches, recordSearch, removeRecentSearch, resultLink,
} from '../services/searchService.js';

const ICON = { user: UserRound, community: Users, post: FileText, whatif: Orbit, mystery: Puzzle, discovery: Sparkles };
const TONE = { user: 'blue', community: 'sky', post: 'purple', whatif: 'fuchsia', mystery: 'amber', discovery: 'emerald' };
const CATEGORY_SCOPES = ['community', 'post', 'whatif', 'discovery'];

function Result({ r }) {
  const Icon = ICON[r.kind] || FileText;
  return (
    <li>
      <Link to={resultLink(r)} className="mv-surface rounded-xl px-4 py-3 flex items-center gap-3 hover:border-brand-purple transition-all">
        {r.kind === 'user' || r.kind === 'community' ? (
          <Avatar name={r.title} src={r.image_url} size="sm" />
        ) : (
          <span className="rounded-xl bg-brand-purple/15 p-2 text-brand-purple">
            <Icon className="w-4 h-4" />
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium truncate">{r.kind === 'user' ? `@${r.title}` : r.title}</span>
          {r.snippet && <span className="block text-xs mv-muted truncate">{r.snippet}</span>}
        </span>
        <Badge tone={TONE[r.kind]}>{KIND_LABEL[r.kind]}</Badge>
      </Link>
    </li>
  );
}

export default function Search() {
  const { user, isAuthed } = useAuth();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') || '';
  const scope = SEARCH_SCOPES.some((s) => s.id === params.get('scope')) ? params.get('scope') : 'all';
  const category = params.get('cat') || '';
  const [text, setText] = useState(q);
  const [suggest, setSuggest] = useState([]);
  const [showSuggest, setShowSuggest] = useState(false);
  const newPeople = useAsync(() => getNewPeople(), [user?.id], { enabled: isAuthed && scope === 'user' });

  useEffect(() => {
    setText(q);
  }, [q]);

  const results = useAsync(() => globalSearch(q, { scope, category, limit: scope === 'all' ? 6 : 20 }), [q, scope, category], {
    enabled: q.trim().length >= 2,
  });
  const recent = useAsync(listRecentSearches, [user?.id, q], { enabled: isAuthed });

  // Remember a search once it has actually run.
  useEffect(() => {
    if (isAuthed && q.trim().length >= 2) recordSearch(q).catch(() => {});
  }, [q, isAuthed]);

  // Suggestions while typing: a handful of the best matches across everything.
  useEffect(() => {
    if (text.trim().length < 2 || text.trim() === q) {
      setSuggest([]);
      return undefined;
    }
    let live = true;
    const t = setTimeout(() => {
      globalSearch(text, { limit: 2 })
        .then((r) => live && setSuggest(r.slice(0, 6)))
        .catch(() => live && setSuggest([]));
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [text, q]);

  const go = (term, next = {}) => {
    const out = { q: term.trim() };
    const s = next.scope ?? scope;
    const c = next.cat ?? category;
    if (s !== 'all') out.scope = s;
    if (c && CATEGORY_SCOPES.includes(s)) out.cat = c;
    setParams(out);
    setShowSuggest(false);
  };
  const submit = (e) => {
    e.preventDefault();
    if (text.trim().length >= 2) go(text);
  };

  const grouped = (results.data || []).reduce((m, r) => ({ ...m, [r.kind]: [...(m[r.kind] || []), r] }), {});

  return (
    <div className="max-w-3xl">
      <PageHeader icon={SearchIcon} title="Search" subtitle="People, communities, posts, What Ifs, mysteries and discoveries." />
      <form onSubmit={submit} role="search" className="relative mb-4">
        <SearchIcon className="w-4 h-4 mv-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setShowSuggest(true);
          }}
          onFocus={() => setShowSuggest(true)}
          autoFocus={!q}
          placeholder="Search MINDVERSE…"
          aria-label="Search"
          maxLength={80}
          className="w-full mv-surface rounded-xl pl-10 pr-24 py-3 text-sm focus:border-brand-purple"
        />
        <Button type="submit" size="sm" className="absolute right-2 top-1/2 -translate-y-1/2" disabled={text.trim().length < 2}>
          Search
        </Button>
        {showSuggest && suggest.length > 0 && (
          <ul className="absolute z-20 mt-1 w-full mv-surface rounded-xl p-1 shadow-xl" role="listbox" aria-label="Suggestions">
            {suggest.map((r) => (
              <li key={`${r.kind}-${r.id}`}>
                <Link to={resultLink(r)} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-brand-purple/10">
                  <Badge tone={TONE[r.kind]}>{KIND_LABEL[r.kind]}</Badge>
                  <span className="truncate">{r.kind === 'user' ? `@${r.title}` : r.title}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </form>

      <div className="flex flex-wrap items-center gap-3 mb-5">
        <Tabs tabs={SEARCH_SCOPES} value={scope} onChange={(s) => go(text || q, { scope: s, cat: '' })} className="flex-1" />
        {CATEGORY_SCOPES.includes(scope) && (
          <Select
            name="category"
            aria-label="Category filter"
            value={category}
            onChange={(e) => go(q, { cat: e.target.value })}
            options={[{ value: '', label: 'Any category' }, ...COMMUNITY_CATEGORIES, { value: 'humans', label: 'Humans' }, { value: 'earth', label: 'Earth' }, { value: 'impossible', label: 'Impossible' }]}
            className="!w-auto"
          />
        )}
      </div>

      {q.trim().length < 2 ? (
        <div className="space-y-5">
          {isAuthed && recent.data?.length > 0 && (
            <Card>
              <div className="flex items-center justify-between mb-2">
                <h2 className="font-semibold flex items-center gap-2">
                  <Clock className="w-4 h-4 text-brand-purple" /> Recent searches
                </h2>
                <button
                  type="button"
                  className="text-xs mv-muted hover:text-rose-500"
                  onClick={async () => {
                    await clearRecentSearches(user.id).catch(() => {});
                    recent.reload();
                  }}
                >
                  Clear all
                </button>
              </div>
              <ul className="flex flex-wrap gap-2">
                {recent.data.map((r) => (
                  <li key={r.id} className="mv-surface rounded-full pl-3 pr-1.5 py-1 text-sm flex items-center gap-1.5">
                    <button type="button" onClick={() => go(r.query)}>
                      {r.query}
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${r.query}`}
                      className="mv-muted hover:text-rose-500"
                      onClick={async () => {
                        await removeRecentSearch(r.id).catch(() => {});
                        recent.reload();
                      }}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {scope === 'user' && isAuthed && newPeople.data?.length > 0 && (
            <Card>
              <h2 className="font-semibold mb-3 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-brand-purple" /> New on MINDVERSE
              </h2>
              <ul className="space-y-2">
                {newPeople.data.map((p) => (
                  <li key={p.user_id} className="flex items-center gap-2">
                    <Link to={`/u/${p.username}`} className="flex items-center gap-2 min-w-0 flex-1">
                      <Avatar name={p.username} src={p.avatar_url} size="sm" />
                      <span className="text-sm font-medium truncate">@{p.username}</span>
                    </Link>
                    <FollowButton userId={p.user_id} size="sm" onChange={newPeople.reload} />
                  </li>
                ))}
              </ul>
            </Card>
          )}
          <EmptyState icon={SearchIcon} title="Start typing to search" text="Type at least 2 characters. Private profiles' posts and private communities never show up for people who cannot see them." />
        </div>
      ) : results.loading && !results.data ? (
        <div className="space-y-2" aria-busy="true">
          <Skeleton className="h-14" />
          <Skeleton className="h-14" />
          <Skeleton className="h-14" />
        </div>
      ) : results.error ? (
        <p role="alert" className="text-sm text-rose-500">{results.error}</p>
      ) : results.data?.length === 0 ? (
        <EmptyState icon={SearchIcon} title={`Nothing found for "${q}"`} text="Check the spelling, try a shorter word, or search a different category." />
      ) : scope === 'all' ? (
        <div className="space-y-6">
          {Object.entries(grouped).map(([kind, rows]) => (
            <section key={kind} aria-label={KIND_LABEL[kind]}>
              <div className="flex items-center justify-between mb-2">
                <h2 className="font-semibold">{KIND_LABEL[kind]}s</h2>
                <button type="button" className="text-xs text-brand-purple" onClick={() => go(q, { scope: kind, cat: '' })}>
                  See all
                </button>
              </div>
              <ul className="space-y-2">{rows.map((r) => <Result key={`${r.kind}-${r.id}`} r={r} />)}</ul>
            </section>
          ))}
        </div>
      ) : (
        <ul className="space-y-2">{results.data.map((r) => <Result key={`${r.kind}-${r.id}`} r={r} />)}</ul>
      )}
    </div>
  );
}
