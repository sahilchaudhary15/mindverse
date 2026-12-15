import { Link } from 'react-router-dom';
import { Star } from 'lucide-react';
import Badge from '../ui/Badge.jsx';
import Card from '../ui/Card.jsx';
import BookmarkButton from '../common/BookmarkButton.jsx';
import { categoryLabel } from '../../services/discoveryService.js';

export default function DiscoveryCard({ item, saved }) {
  return (
    <Card hover className="animate-fade-up flex flex-col">
      <Link to={`/discovery/${item.slug}`} className="block flex-1">
        <div className="flex flex-wrap gap-1.5 mb-2">
          <Badge tone="blue">{categoryLabel(item.category)}</Badge>
          {item.featured && (
            <Badge tone="amber" icon={Star}>
              Featured
            </Badge>
          )}
        </div>
        <h3 className="font-semibold mb-1">{item.title}</h3>
        <p className="text-sm mv-muted line-clamp-3">{item.summary}</p>
      </Link>
      <div className="mt-3 flex justify-end">
        <BookmarkButton type="discovery" id={item.id} initial={saved} />
      </div>
    </Card>
  );
}
