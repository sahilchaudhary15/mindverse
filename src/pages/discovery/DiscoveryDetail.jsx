import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, BookOpen, Search } from 'lucide-react';
import Badge from '../../components/ui/Badge.jsx';
import Card from '../../components/ui/Card.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import BookmarkButton from '../../components/common/BookmarkButton.jsx';
import LikeButton from '../../components/common/LikeButton.jsx';
import LoadState from '../../components/common/LoadState.jsx';
import ShareButton from '../../components/common/ShareButton.jsx';
import DiscoveryCard from '../../components/discovery/DiscoveryCard.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { categoryLabel, getDiscovery, listRelatedDiscoveries } from '../../services/discoveryService.js';

function Detail({ d }) {
  const related = useAsync(() => listRelatedDiscoveries(d), [d.id]);
  return (
    <article className="max-w-3xl">
      <Link to="/discovery" className="inline-flex items-center gap-1 text-sm mv-muted hover:text-brand-purple mb-4">
        <ArrowLeft className="w-4 h-4" /> Discovery
      </Link>
      <header className="mb-6 animate-fade-up">
        <div className="flex flex-wrap gap-1.5 mb-3">
          <Badge tone="blue">{categoryLabel(d.category)}</Badge>
          {d.tags?.map((t) => (
            <Badge key={t} tone="neutral">
              #{t}
            </Badge>
          ))}
        </div>
        <h1 className="text-3xl md:text-4xl font-bold mb-3">{d.title}</h1>
        <p className="text-lg mv-muted">{d.summary}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <LikeButton type="discovery" id={d.id} />
          <BookmarkButton type="discovery" id={d.id} label />
          <ShareButton title={d.title} text={d.summary} path={`/discovery/${d.slug}`} label />
        </div>
      </header>
      {d.body && <p className="whitespace-pre-wrap leading-relaxed mb-6">{d.body}</p>}
      {d.source_note && (
        <Card className="mb-8 flex gap-3 text-sm">
          <BookOpen className="w-5 h-5 text-brand-purple shrink-0" />
          <p>
            <b>Source:</b> {d.source_note}
          </p>
        </Card>
      )}
      <section aria-labelledby="rel-d">
        <h2 id="rel-d" className="text-xl font-bold mb-3">
          Related discoveries
        </h2>
        <LoadState
          state={related}
          rows={1}
          isEmpty={(r) => r.length === 0}
          empty={{ icon: Search, title: 'Nothing related yet' }}
        >
          {(rows) => (
            <div className="grid gap-4 sm:grid-cols-2">
              {rows.map((r) => (
                <DiscoveryCard key={r.id} item={r} />
              ))}
            </div>
          )}
        </LoadState>
      </section>
    </article>
  );
}

export default function DiscoveryDetail() {
  const { slug } = useParams();
  const q = useAsync(() => getDiscovery(slug), [slug]);
  if (q.loading && !q.data) {
    return (
      <div className="max-w-3xl space-y-3">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-40" />
      </div>
    );
  }
  if (q.error) return <LoadState state={q}>{() => null}</LoadState>;
  if (!q.data) {
    return (
      <EmptyState
        icon={Search}
        title="Discovery not found"
        action={
          <Link to="/discovery" className="text-brand-purple text-sm font-medium">
            Back to Discovery
          </Link>
        }
      />
    );
  }
  return <Detail d={q.data} />;
}
