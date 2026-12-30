import { Target } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader.jsx';
import DailyMissions from '../components/brain/DailyMissions.jsx';

export default function Missions() {
  return (
    <div className="max-w-2xl">
      <PageHeader icon={Target} title="Daily missions" subtitle="Finish missions to earn extra XP every day." />
      <DailyMissions />
    </div>
  );
}
