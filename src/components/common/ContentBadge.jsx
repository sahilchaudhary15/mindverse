import { BookOpenCheck, FlaskConical, Sparkles, Star, Users } from 'lucide-react';
import Badge from '../ui/Badge.jsx';
import { CONTENT_TYPES, SOURCE_KINDS } from '../../lib/constants.js';

const ICONS = { fact: BookOpenCheck, hypothesis: FlaskConical, fiction: Sparkles };

/** Fact / hypothesis / fiction label. Shown wherever scenario or theory content appears. */
export function ContentBadge({ type }) {
  const meta = CONTENT_TYPES[type];
  if (!meta) return null;
  return (
    <Badge tone={meta.tone} icon={ICONS[type]}>
      {meta.label}
    </Badge>
  );
}

/** Where an answer came from: curated by MINDVERSE, community, or an Official Discovery. */
export function SourceBadge({ kind }) {
  if (!kind || !SOURCE_KINDS[kind]) return null;
  if (kind === 'official') {
    return (
      <Badge tone="amber" icon={Star}>
        {SOURCE_KINDS[kind]}
      </Badge>
    );
  }
  return (
    <Badge tone={kind === 'community' ? 'neutral' : 'purple'} icon={kind === 'community' ? Users : undefined}>
      {SOURCE_KINDS[kind]}
    </Badge>
  );
}

export function LabelLegend() {
  return (
    <p className="text-xs mv-muted">
      Labels show how solid each statement is: <b>scientific fact</b> is established, <b>hypothesis</b> is a reasoned
      possibility, <b>fiction</b> is imagination only.
    </p>
  );
}
