import { useEffect, useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Compass, Footprints, GitFork, ListChecks, Zap } from 'lucide-react';
import Badge from '../../components/ui/Badge.jsx';
import Card from '../../components/ui/Card.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import LoadState from '../../components/common/LoadState.jsx';
import ShareButton from '../../components/common/ShareButton.jsx';
import { ContentBadge, LabelLegend } from '../../components/common/ContentBadge.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { getScenario, listBranches, recordExploration } from '../../services/whatIfService.js';

/** One exploration path or decision point, with the decisions it leads to. */
export default function PathPage() {
  const { slug, branchId } = useParams();
  const { isAuthed } = useAuth();
  const scenario = useAsync(() => getScenario(slug), [slug]);
  const branches = useAsync(() => listBranches(scenario.data.id), [scenario.data?.id], { enabled: !!scenario.data });

  const view = useMemo(() => {
    const all = branches.data || [];
    const byId = new Map(all.map((b) => [b.id, b]));
    const current = byId.get(branchId);
    if (!current) return null;
    const trail = [];
    for (let b = current; b; b = byId.get(b.parent_branch_id)) trail.unshift(b);
    return {
      current,
      trail,
      children: all.filter((b) => b.parent_branch_id === current.id),
      siblings: all.filter((b) => b.parent_branch_id === current.parent_branch_id && b.id !== current.id),
    };
  }, [branches.data, branchId]);

  useEffect(() => {
    if (isAuthed && scenario.data && view) recordExploration(scenario.data.id, view.current.id);
  }, [isAuthed, scenario.data?.id, view?.current.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if ((scenario.loading || branches.loading) && !view) {
    return (
      <div className="max-w-3xl space-y-3">
        <Skeleton className="h-6 w-1/3" />
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="h-40" />
      </div>
    );
  }
  if (scenario.error || branches.error) return <LoadState state={scenario.error ? scenario : branches}>{() => null}</LoadState>;
  if (!scenario.data || !view) {
    return (
      <EmptyState
        icon={Compass}
        title="Path not found"
        text="This path does not exist or is no longer available."
        action={
          <Link to={`/what-if/${slug}`} className="text-brand-purple text-sm font-medium">
            Back to scenario
          </Link>
        }
      />
    );
  }

  const { current, trail, children, siblings } = view;
  const parent = trail.length > 1 ? trail[trail.length - 2] : null;
  const backTo = parent ? `/what-if/${slug}/path/${parent.id}` : `/what-if/${slug}`;

  return (
    <article className="max-w-3xl">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-sm mv-muted mb-4">
        <Link to="/what-if" className="hover:text-brand-purple">
          What If
        </Link>
        <span>/</span>
        <Link to={`/what-if/${slug}`} className="hover:text-brand-purple">
          {scenario.data.title}
        </Link>
        {trail.map((b, i) => (
          <span key={b.id} className="inline-flex items-center gap-1">
            <span>/</span>
            {i === trail.length - 1 ? (
              <span className="text-[color:var(--text)]" aria-current="page">
                {b.choice_label}
              </span>
            ) : (
              <Link to={`/what-if/${slug}/path/${b.id}`} className="hover:text-brand-purple">
                {b.choice_label}
              </Link>
            )}
          </span>
        ))}
      </nav>

      <header className="mb-6 animate-fade-up">
        <div className="flex flex-wrap gap-1.5 mb-3">
          <ContentBadge type={current.plausibility} />
          {current.is_unexpected && (
            <Badge tone="amber" icon={Zap}>
              Unexpected possibility
            </Badge>
          )}
          <Badge tone="neutral" icon={Footprints}>
            Step {trail.length}
          </Badge>
        </div>
        <h1 className="text-3xl font-bold mb-3">{current.choice_label}</h1>
        <p className="text-lg mv-muted whitespace-pre-wrap">{current.outcome}</p>
        <div className="mt-4 flex gap-2">
          <ShareButton title={current.choice_label} text={scenario.data.title} path={`/what-if/${slug}/path/${current.id}`} label />
        </div>
      </header>

      {current.detail && (
        <section className="mb-6">
          <h2 className="text-xl font-bold mb-2">In depth</h2>
          <p className="whitespace-pre-wrap leading-relaxed">{current.detail}</p>
        </section>
      )}

      {current.consequences?.length > 0 && (
        <section className="mb-6">
          <h2 className="text-xl font-bold mb-3 flex items-center gap-2">
            <ListChecks className="w-5 h-5 text-brand-purple" /> Consequences
          </h2>
          <ul className="space-y-2">
            {current.consequences.map((c, i) => (
              <li key={i} className="mv-surface rounded-xl px-4 py-3 text-sm">
                {c}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mb-6" aria-labelledby="dec-h">
        <h2 id="dec-h" className="text-xl font-bold mb-1 flex items-center gap-2">
          <GitFork className="w-5 h-5 text-brand-purple" /> What happens next?
        </h2>
        {children.length > 0 ? (
          <>
            <p className="text-sm mv-muted mb-3">Make a decision to continue down this path.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {children.map((c) => (
                <Card key={c.id} as={Link} to={`/what-if/${slug}/path/${c.id}`} hover className="block">
                  <div className="mb-2">
                    <ContentBadge type={c.plausibility} />
                  </div>
                  <p className="font-semibold">{c.choice_label}</p>
                </Card>
              ))}
            </div>
          </>
        ) : (
          <p className="text-sm mv-muted">This is where this path ends. Try another one below.</p>
        )}
        <div className="mt-3">
          <LabelLegend />
        </div>
      </section>

      {siblings.length > 0 && (
        <section className="mb-6" aria-labelledby="sib-h">
          <h2 id="sib-h" className="text-xl font-bold mb-3">
            {parent ? 'Other choices at this point' : 'Other exploration paths'}
          </h2>
          <div className="flex flex-wrap gap-2">
            {siblings.map((s) => (
              <Link
                key={s.id}
                to={`/what-if/${slug}/path/${s.id}`}
                className="mv-surface rounded-full px-4 py-1.5 text-sm hover:border-brand-purple"
              >
                {s.choice_label}
              </Link>
            ))}
          </div>
        </section>
      )}

      <Link to={backTo} className="inline-flex items-center gap-1 text-sm text-brand-purple">
        <ArrowLeft className="w-4 h-4" /> {parent ? `Back to “${parent.choice_label}”` : 'Back to scenario'}
      </Link>
    </article>
  );
}
