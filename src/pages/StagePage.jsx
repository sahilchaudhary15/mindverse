import { Hammer } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader.jsx';
import Card from '../components/ui/Card.jsx';
import Badge from '../components/ui/Badge.jsx';

// Temporary shell for sections scheduled in later Phase 1 stages (1b to 1e).
// Each page using it is replaced by its real implementation in that stage.
export default function StagePage({ icon, title, subtitle, stage, planned = [] }) {
  return (
    <div>
      <PageHeader icon={icon} title={title} subtitle={subtitle} />
      <Card className="animate-fade-up">
        <div className="flex items-center gap-2 mb-3">
          <Hammer className="w-4 h-4 text-brand-purple" />
          <Badge tone="amber">Scheduled: stage {stage}</Badge>
        </div>
        <p className="text-sm mv-muted mb-3">This section is built in its own stage of the roadmap. It will include:</p>
        <ul className="grid sm:grid-cols-2 gap-x-6 gap-y-1.5 text-sm list-disc pl-5">
          {planned.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
