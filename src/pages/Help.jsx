import { Link } from 'react-router-dom';
import { ChevronDown, CircleHelp } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader.jsx';
import Card from '../components/ui/Card.jsx';
import Button from '../components/ui/Button.jsx';
import { openTour } from '../components/common/WelcomeTour.jsx';
import { FAQ, GUIDE } from '../lib/helpContent.js';

function Fold({ title, children, defaultOpen = false }) {
  return (
    <details className="group" open={defaultOpen}>
      <summary className="flex items-center justify-between gap-2 cursor-pointer list-none font-semibold py-1">
        <span>{title}</span>
        <ChevronDown className="w-4 h-4 mv-muted transition group-open:rotate-180" />
      </summary>
      <div className="pt-2">{children}</div>
    </details>
  );
}

export default function Help() {
  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <PageHeader icon={CircleHelp} title="How MINDVERSE works" subtitle="A simple guide to every part of the app." />
      <Card className="flex items-center justify-between gap-3 flex-wrap">
        <p className="text-sm mv-muted flex-1 min-w-[200px]">New here? Take the quick tour to see the main parts in under a minute.</p>
        <Button onClick={openTour}>Show welcome tour</Button>
      </Card>
      <div className="space-y-3">
        {GUIDE.map((g, n) => (
          <Card key={g.id}>
            <Fold defaultOpen={n === 0} title={<span>{g.emoji} {g.title}</span>}>
              <p className="text-sm mb-2">{g.what}</p>
              <ul className="list-disc pl-5 space-y-1.5 text-sm mv-muted">
                {g.steps.map((s) => <li key={s}>{s}</li>)}
              </ul>
            </Fold>
          </Card>
        ))}
      </div>
      <h2 className="font-semibold pt-2">Common questions</h2>
      <Card className="space-y-3 divide-y divide-[rgb(var(--border))]">
        {FAQ.map(([q, a]) => (
          <div key={q} className="pt-3 first:pt-0">
            <Fold title={q}><p className="text-sm mv-muted">{a}</p></Fold>
          </div>
        ))}
      </Card>
      <p className="text-sm mv-muted">
        Still stuck? <Link to="/feedback" className="text-brand-purple font-medium">Send feedback</Link>. See also the{' '}
        <Link to="/guidelines" className="text-brand-purple font-medium">community guidelines</Link>.
      </p>
    </div>
  );
}
