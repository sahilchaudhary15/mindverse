import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Compass, Lightbulb, Link2, Map as MapIcon, Microscope, Zap } from 'lucide-react';
import Badge from '../../components/ui/Badge.jsx';
import Card from '../../components/ui/Card.jsx';
import Button from '../../components/ui/Button.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import BookmarkButton from '../../components/common/BookmarkButton.jsx';
import Discussion from '../../components/common/Discussion.jsx';
import LikeButton from '../../components/common/LikeButton.jsx';
import LoadState from '../../components/common/LoadState.jsx';
import ShareButton from '../../components/common/ShareButton.jsx';
import { ContentBadge, LabelLegend, SourceBadge } from '../../components/common/ContentBadge.jsx';
import ScenarioCard, { categoryName } from '../../components/whatif/ScenarioCard.jsx';
import Theories from '../../components/whatif/Theories.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { getScenario, listBranches, listRelated, recordExploration } from '../../services/whatIfService.js';

export function PathCard({ slug, branch }) {
  return (
    <Card as={Link} to={`/what-if/${slug}/path/${branch.id}`} hover className="block group">
      <div className="flex flex-wrap gap-1.5 mb-2">
        <ContentBadge type={branch.plausibility} />
        {branch.is_unexpected && (
          <Badge tone="amber" icon={Zap}>
            Unexpected
          </Badge>
        )}
      </div>
      <h3 className="font-semibold mb-1">{branch.choice_label}</h3>
      <p className="text-sm mv-muted line-clamp-3">{branch.outcome}</p>
      <span className="mt-3 inline-flex items-center gap-1 text-sm text-brand-purple">
        Follow this path <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
      </span>
    </Card>
  );
}

function Detail({ scenario }) {
  const { isAuthed } = useAuth();
  const branches = useAsync(() => listBranches(scenario.id), [scenario.id]);
  const related = useAsync(() => listRelated(scenario.related_ids), [scenario.id]);

  useEffect(() => {
    if (isAuthed) recordExploration(scenario.id);
  }, [scenario.id, isAuthed]);

  const top = (branches.data || []).filter((b) => !b.parent_branch_id);
  const regular = top.filter((b) => !b.is_unexpected);
  const unexpected = top.filter((b) => b.is_unexpected);

  return (
    <article className="max-w-3xl">
      <Link to="/what-if" className="inline-flex items-center gap-1 text-sm mv-muted hover:text-brand-purple mb-4">
        <ArrowLeft className="w-4 h-4" /> All scenarios
      </Link>

      <header className="mb-6 animate-fade-up">
        <div className="flex flex-wrap gap-1.5 mb-3">
          <Badge tone="blue">{categoryName(scenario.category)}</Badge>
          <ContentBadge type={scenario.content_type} />
          <SourceBadge kind={scenario.source_kind} />
        </div>
        <h1 className="text-3xl md:text-4xl font-bold mb-4">{scenario.title}</h1>
        <p className="text-lg mv-muted whitespace-pre-wrap">{scenario.intro}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <LikeButton type="scenario" id={scenario.id} />
          <BookmarkButton type="scenario" id={scenario.id} label />
          <ShareButton title={scenario.title} text={scenario.intro.slice(0, 120)} path={`/what-if/${scenario.slug}`} label />
          <Button as={Link} to={`/what-if/map?focus=${scenario.id}`} variant="secondary" size="sm" icon={MapIcon}>
            Show on map
          </Button>
        </div>
      </header>

      {scenario.background && (
        <section className="mb-8">
          <h2 className="text-xl font-bold mb-2">Background</h2>
          <p className="whitespace-pre-wrap leading-relaxed">{scenario.background}</p>
        </section>
      )}

      {scenario.facts?.length > 0 && (
        <section className="mb-8">
          <h2 className="text-xl font-bold mb-3 flex items-center gap-2">
            <Microscope className="w-5 h-5 text-brand-purple" /> Scientific facts
          </h2>
          <ul className="space-y-2">
            {scenario.facts.map((f, i) => (
              <li key={i} className="mv-surface rounded-xl px-4 py-3 text-sm flex gap-3">
                <span className="mt-0.5 text-emerald-500" aria-hidden="true">
                  ●
                </span>
                <span>{f}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {scenario.scientific_explanation && (
        <section className="mb-8">
          <h2 className="text-xl font-bold mb-2">The science</h2>
          <p className="whitespace-pre-wrap leading-relaxed">{scenario.scientific_explanation}</p>
        </section>
      )}

      <section className="mb-8" aria-labelledby="paths-h">
        <h2 id="paths-h" className="text-xl font-bold mb-1 flex items-center gap-2">
          <Compass className="w-5 h-5 text-brand-purple" /> Exploration paths
        </h2>
        <p className="text-sm mv-muted mb-3">Choose a path to see its outcome, consequences and the decisions it opens up.</p>
        <div className="mb-3">
          <LabelLegend />
        </div>
        <LoadState
          state={branches}
          rows={3}
          isEmpty={() => top.length === 0}
          empty={{ icon: Compass, title: 'No paths yet', text: 'This scenario has no exploration paths.' }}
        >
          {() => (
            <div className="grid gap-4 sm:grid-cols-2">
              {regular.map((b) => (
                <PathCard key={b.id} slug={scenario.slug} branch={b} />
              ))}
            </div>
          )}
        </LoadState>
      </section>

      {unexpected.length > 0 && (
        <section className="mb-8" aria-labelledby="unexp-h">
          <h2 id="unexp-h" className="text-xl font-bold mb-3 flex items-center gap-2">
            <Zap className="w-5 h-5 text-amber-500" /> Unexpected possibilities
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {unexpected.map((b) => (
              <PathCard key={b.id} slug={scenario.slug} branch={b} />
            ))}
          </div>
        </section>
      )}

      {related.data?.length > 0 && (
        <section className="mb-8" aria-labelledby="rel-h">
          <h2 id="rel-h" className="text-xl font-bold mb-3 flex items-center gap-2">
            <Link2 className="w-5 h-5 text-brand-purple" /> Related scenarios
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {related.data.map((s) => (
              <ScenarioCard key={s.id} scenario={s} />
            ))}
          </div>
        </section>
      )}

      <div className="mb-8">
        <Theories scenarioId={scenario.id} />
      </div>
      <Discussion targetType="scenario" targetId={scenario.id} title="Community discussion" />
    </article>
  );
}

export default function ScenarioDetail() {
  const { slug } = useParams();
  const state = useAsync(() => getScenario(slug), [slug]);
  if (state.loading && !state.data) {
    return (
      <div className="max-w-3xl space-y-3">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-32" />
        <Skeleton className="h-48" />
      </div>
    );
  }
  if (state.error) return <LoadState state={state}>{() => null}</LoadState>;
  if (!state.data) {
    return (
      <EmptyState
        icon={Lightbulb}
        title="Scenario not found"
        text="It may have been unpublished or the link is wrong."
        action={
          <Link to="/what-if" className="text-brand-purple text-sm font-medium">
            Back to What If Universe
          </Link>
        }
      />
    );
  }
  return <Detail scenario={state.data} />;
}
