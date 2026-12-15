import { Link } from 'react-router-dom';
import { Lock, Users } from 'lucide-react';
import Card from '../ui/Card.jsx';
import Badge from '../ui/Badge.jsx';
import Avatar from '../ui/Avatar.jsx';
import { compact } from '../../lib/utils.js';
import { categoryLabel } from '../../services/communityService.js';

export default function CommunityCard({ c }) {
  return (
    <Card as={Link} to={`/communities/${c.slug}`} hover className="!p-0 overflow-hidden block animate-fade-up">
      <div
        className="h-20 bg-brand-gradient"
        style={c.cover_url ? { backgroundImage: `url(${c.cover_url})`, backgroundSize: 'cover', backgroundPosition: 'center' } : undefined}
        aria-hidden="true"
      />
      <div className="p-4 -mt-8">
        <Avatar name={c.name} src={c.avatar_url} size="lg" className="ring-4 ring-[var(--surface-solid,transparent)] !w-14 !h-14 !text-xl" />
        <div className="flex items-center gap-2 mt-2">
          <h3 className="font-semibold truncate">{c.name}</h3>
          {c.visibility === 'private' && <Lock className="w-3.5 h-3.5 mv-muted shrink-0" aria-label="Private community" />}
        </div>
        <p className="text-sm mv-muted line-clamp-2 min-h-[2.5rem]">{c.description || 'No description yet.'}</p>
        <div className="flex items-center justify-between mt-3">
          <Badge tone="sky">{categoryLabel(c.category)}</Badge>
          <span className="text-xs mv-muted inline-flex items-center gap-1">
            <Users className="w-3.5 h-3.5" />
            {compact(c.member_count)} {c.member_count === 1 ? 'member' : 'members'}
          </span>
        </div>
        {c.myRole && c.myRole !== 'member' && <Badge tone="amber" className="mt-2">{c.myRole}</Badge>}
        {c.myStatus === 'pending' && <Badge tone="neutral" className="mt-2">Request pending</Badge>}
      </div>
    </Card>
  );
}
