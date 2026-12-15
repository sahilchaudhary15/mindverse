import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import Card from '../ui/Card.jsx';
import Badge from '../ui/Badge.jsx';
import { ContentBadge, SourceBadge } from '../common/ContentBadge.jsx';
import { WHATIF_CATEGORIES } from '../../lib/constants.js';

export const categoryName = (id) => WHATIF_CATEGORIES.find((c) => c.id === id)?.label || id;

export default function ScenarioCard({ scenario }) {
  return (
    <Card as={Link} to={`/what-if/${scenario.slug}`} hover className="block group animate-fade-up">
      <div className="flex flex-wrap gap-1.5 mb-3">
        <Badge tone="blue">{categoryName(scenario.category)}</Badge>
        <ContentBadge type={scenario.content_type} />
        {scenario.source_kind !== 'curated' && <SourceBadge kind={scenario.source_kind} />}
      </div>
      <h3 className="font-semibold text-lg mb-1">{scenario.title}</h3>
      <p className="text-sm mv-muted line-clamp-3">{scenario.intro}</p>
      <span className="mt-3 inline-flex items-center gap-1 text-sm text-brand-purple">
        Explore <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
      </span>
    </Card>
  );
}
