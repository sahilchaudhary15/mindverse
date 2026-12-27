import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Flame, Orbit, Search, Sparkles, Star } from 'lucide-react';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Tabs from '../../components/ui/Tabs.jsx';
import LoadState from '../../components/common/LoadState.jsx';
import DiscoveryCard from '../../components/discovery/DiscoveryCard.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { DISCOVERY_CATS, listDiscoveries, trendingDiscoveries } from '../../services/discoveryService.js';
import { getBookmarkState } from '../../services/socialService.js';

function Grid({ items, saved }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {items.map((d) => (
        <DiscoveryCard key={d.id} item={d} saved={saved ? saved.has(d.id) : undefined} />
      ))}
    </div>
  );
}

export default function Discovery() {
  const { isAuthed, user } = useAuth();
  const [params, setParams] = useSearchParams();
  const initialCat = DISCOVERY_CATS.some((c) => c.id === params.get('category')) ? params.get('category') : '';
  const [category, setCategoryState] = useState(initialCat);
  const setCategory = (c) => {
    setCategoryState(c);
    setParams(c ? { category: c } : {}, { replace: true });
  };
  const [text, setText] = useState('');
  const [term, setTerm] = useState('');

  // Search as you type, after a short pause.
  useEffect(() => {
    const t = setTimeout(() => setTerm(text), 300);
    return () => clearTimeout(t);
  }, [text]);

  const browsing = !category && !term;
  const list = useAsync(() => listDiscoveries({ category, search: term }), [category, term]);
  const featured = useAsync(() => listDiscoveries({ featuredOnly: true, limit: 3 }), [], { enabled: browsing });
  const trending = useAsync(() => trendingDiscoveries(3), [], { enabled: browsing });
  const ids = [...(list.data || []), ...(featured.data || []), ...(trending.data || [])].map((d) => d.id);
  const saved = useAsync(() => getBookmarkState('discovery', [...new Set(ids)]), [ids.join(',')], {
    enabled: isAuthed && ids.length > 0,
  });
  void user;

  return (
    <div>
      <PageHeader icon={Search} title="Discovery" subtitle="Search and explore knowledge across eight fields." />
      <form role="search" onSubmit={(e) => e.preventDefault()} className="relative mb-4">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 mv-muted" />
        <input
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Search discoveries…"
          aria-label="Search discoveries"
          className="w-full rounded-xl mv-surface pl-10 pr-4 py-2.5 text-sm"
        />
      </form>
      <Tabs
        className="mb-6"
        value={category}
        onChange={setCategory}
        tabs={[{ id: '', label: 'All' }, ...DISCOVERY_CATS]}
      />

      <Link to="/what-if" className="mv-surface rounded-2xl p-4 mb-6 flex items-center gap-3 hover:border-brand-purple">
        <span className="rounded-xl bg-brand-gradient p-2 text-white"><Orbit className="w-5 h-5" /></span>
        <span className="min-w-0">
          <span className="block font-semibold">Featured What Ifs</span>
          <span className="block text-sm mv-muted">Read "what if" scenarios and follow the different paths.</span>
        </span>
      </Link>

      {browsing && featured.data?.length > 0 && (
        <section className="mb-8" aria-label="Featured discoveries">
          <h2 className="font-semibold mb-3 flex items-center gap-2">
            <Star className="w-4 h-4 text-amber-500" /> Featured
          </h2>
          <Grid items={featured.data} saved={saved.data} />
        </section>
      )}
      {browsing && trending.data?.length > 0 && (
        <section className="mb-8" aria-label="Trending discoveries">
          <h2 className="font-semibold mb-3 flex items-center gap-2">
            <Flame className="w-4 h-4 text-rose-500" /> Trending this week
          </h2>
          <Grid items={trending.data} saved={saved.data} />
        </section>
      )}

      <section aria-label="All discoveries">
        {browsing && (
          <h2 className="font-semibold mb-3 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-brand-purple" /> Everything
          </h2>
        )}
        <LoadState
          state={list}
          rows={3}
          isEmpty={(d) => d.length === 0}
          empty={{
            icon: Search,
            title: 'Nothing found',
            text: term ? `No results for “${term}”. Try a shorter search.` : 'No discoveries in this category yet.',
          }}
        >
          {(items) => <Grid items={items} saved={saved.data} />}
        </LoadState>
      </section>
    </div>
  );
}
