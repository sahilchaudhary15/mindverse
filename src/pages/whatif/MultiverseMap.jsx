import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Map as MapIcon, Orbit, RotateCcw, Undo2 } from 'lucide-react';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import Badge from '../../components/ui/Badge.jsx';
import LoadState from '../../components/common/LoadState.jsx';
import { ContentBadge } from '../../components/common/ContentBadge.jsx';
import { categoryName } from '../../components/whatif/ScenarioCard.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { WHATIF_CATEGORIES } from '../../lib/constants.js';
import { CX, CY, H, W, computeLayout } from '../../lib/mapLayout.js';
import { fetchMapData, getScenarioById } from '../../services/whatIfService.js';

const COLORS = {
  space: '#7c5cff',
  science: '#22c55e',
  humans: '#f472b6',
  history: '#f59e0b',
  future: '#38bdf8',
  earth: '#14b8a6',
  impossible: '#e879f9',
};

function Panel({ focusId, neighbors, onGo, onReturn, canReturn, onOverview }) {
  const detail = useAsync(() => getScenarioById(focusId), [focusId], { enabled: !!focusId });
  const s = detail.data;
  return (
    <Card className="animate-fade-up">
      {!focusId ? (
        <p className="text-sm mv-muted">
          Select a scenario on the map to focus on it. Connected scenarios share related ideas, so you can travel from one
          universe to the next.
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-1.5 mb-2">
            {s && <Badge tone="blue">{categoryName(s.category)}</Badge>}
            {s && <ContentBadge type={s.content_type} />}
          </div>
          <h2 className="text-lg font-bold mb-1">{s?.title || 'Loading…'}</h2>
          {s && <p className="text-sm mv-muted line-clamp-3 mb-3">{s.intro}</p>}
          <div className="flex flex-wrap gap-2 mb-4">
            {s && (
              <Button as={Link} to={`/what-if/${s.slug}`} size="sm" icon={ArrowRight}>
                Open scenario
              </Button>
            )}
            <Button variant="secondary" size="sm" icon={Undo2} onClick={onReturn} disabled={!canReturn}>
              Return
            </Button>
            <Button variant="ghost" size="sm" icon={RotateCcw} onClick={onOverview}>
              Overview
            </Button>
          </div>
          <h3 className="text-sm font-semibold mb-2">Connected scenarios</h3>
          {neighbors.length ? (
            <ul className="flex flex-wrap gap-2">
              {neighbors.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => onGo(n.id)}
                    className="mv-surface rounded-full px-3 py-1 text-sm hover:border-brand-purple inline-flex items-center gap-1.5"
                  >
                    <span className="w-2 h-2 rounded-full" style={{ background: COLORS[n.category] }} aria-hidden="true" />
                    {n.title}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm mv-muted">This scenario has no connections yet.</p>
          )}
        </>
      )}
    </Card>
  );
}

function MapView({ nodes, edges }) {
  const [params, setParams] = useSearchParams();
  const initial = params.get('focus');
  const [focusId, setFocusId] = useState(nodes.some((n) => n.id === initial) ? initial : null);
  const [history, setHistory] = useState([]);

  const layout = useMemo(() => computeLayout(nodes, edges, focusId), [nodes, edges, focusId]);
  const byId = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const neighborIds = useMemo(() => {
    const s = new Set();
    for (const [a, b] of edges) {
      if (a === focusId) s.add(b);
      if (b === focusId) s.add(a);
    }
    return s;
  }, [edges, focusId]);
  const neighbors = nodes.filter((n) => neighborIds.has(n.id));

  const go = useCallback(
    (id) => {
      if (id === focusId) return;
      setHistory((h) => (focusId ? [...h, focusId] : h));
      setFocusId(id);
    },
    [focusId]
  );
  const back = () => {
    if (!history.length) return;
    setFocusId(history[history.length - 1]);
    setHistory(history.slice(0, -1));
  };
  const overview = () => {
    setFocusId(null);
    setHistory([]);
  };

  useEffect(() => {
    const next = new URLSearchParams(params);
    if (focusId) next.set('focus', focusId);
    else next.delete('focus');
    if (next.toString() !== params.toString()) setParams(next, { replace: true });
  }, [focusId]); // eslint-disable-line react-hooks/exhaustive-deps

  const used = [...new Set(nodes.map((n) => n.category))];
  const short = (t) => (t.length > 26 ? `${t.slice(0, 25)}…` : t);

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
      <div className="mv-surface rounded-2xl p-2 overflow-hidden">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="group"
          aria-label="Multiverse Map of What If scenarios"
          className="w-full h-auto select-none"
        >
          <g>
            {edges.map(([a, b]) => {
              const p = layout.get(a);
              const q = layout.get(b);
              if (!p || !q) return null;
              const hot = focusId && (a === focusId || b === focusId);
              return (
                <line
                  key={`${a}-${b}`}
                  x1={p.x}
                  y1={p.y}
                  x2={q.x}
                  y2={q.y}
                  stroke="currentColor"
                  strokeWidth={hot ? 2 : 1}
                  className={hot ? 'text-brand-purple' : 'mv-muted'}
                  opacity={hot ? 0.9 : focusId ? 0.12 : 0.35}
                  style={{ transition: 'all 500ms ease' }}
                />
              );
            })}
          </g>
          {nodes.map((n) => {
            const p = layout.get(n.id) || { x: CX, y: CY };
            const isFocus = n.id === focusId;
            const dim = focusId && !isFocus && !neighborIds.has(n.id);
            return (
              <g
                key={n.id}
                role="button"
                tabIndex={0}
                aria-label={`${n.title}, ${categoryName(n.category)}${isFocus ? ', focused' : ''}`}
                onClick={() => go(n.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    go(n.id);
                  }
                }}
                style={{
                  transform: `translate(${p.x}px, ${p.y}px)`,
                  transition: 'transform 600ms cubic-bezier(.2,.8,.2,1), opacity 400ms',
                  cursor: 'pointer',
                  opacity: dim ? 0.35 : 1,
                  outline: 'none',
                }}
                className="focus-visible:[&>circle:first-child]:stroke-white"
              >
                <circle r={isFocus ? 34 : 24} fill={COLORS[n.category]} opacity="0.18" />
                <circle r={isFocus ? 22 : 15} fill={COLORS[n.category]} stroke="rgba(255,255,255,.7)" strokeWidth={isFocus ? 3 : 1.5} />
                <text y={isFocus ? 48 : 36} textAnchor="middle" fontSize={isFocus ? 13 : 11} fill="currentColor" className="font-medium">
                  {short(n.title)}
                </text>
              </g>
            );
          })}
        </svg>
        <ul className="flex flex-wrap gap-3 px-3 pb-2 pt-1" aria-label="Legend">
          {used.map((c) => (
            <li key={c} className="inline-flex items-center gap-1.5 text-xs mv-muted">
              <span className="w-2.5 h-2.5 rounded-full" style={{ background: COLORS[c] }} aria-hidden="true" />
              {WHATIF_CATEGORIES.find((x) => x.id === c)?.label || c}
            </li>
          ))}
        </ul>
      </div>
      <Panel
        focusId={focusId && byId.has(focusId) ? focusId : null}
        neighbors={neighbors}
        onGo={go}
        onReturn={back}
        canReturn={history.length > 0}
        onOverview={overview}
      />
    </div>
  );
}

export default function MultiverseMap() {
  const state = useAsync(fetchMapData, []);
  return (
    <div>
      <Link to="/what-if" className="inline-flex items-center gap-1 text-sm mv-muted hover:text-brand-purple mb-4">
        <ArrowLeft className="w-4 h-4" /> What If Universe
      </Link>
      <PageHeader
        icon={MapIcon}
        title="Multiverse Map"
        subtitle="Every scenario is a universe. Lines connect universes that share ideas. Pick one to focus on it, travel to a neighbour, then return the way you came."
      />
      <LoadState
        state={state}
        rows={1}
        skeletonClass="h-96"
        isEmpty={(d) => d.nodes.length === 0}
        empty={{ icon: Orbit, title: 'The map is empty', text: 'Published scenarios will appear here.' }}
      >
        {(d) => <MapView nodes={d.nodes} edges={d.edges} />}
      </LoadState>
    </div>
  );
}
