import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bookmark } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader.jsx';
import Tabs from '../components/ui/Tabs.jsx';
import Card from '../components/ui/Card.jsx';
import Badge from '../components/ui/Badge.jsx';
import LoadState from '../components/common/LoadState.jsx';
import BookmarkButton from '../components/common/BookmarkButton.jsx';
import PostCard from '../components/social/PostCard.jsx';
import { categoryName } from '../components/whatif/ScenarioCard.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { categoryLabel } from '../services/discoveryService.js';
import { listSaved } from '../services/socialService.js';

function Row({ to, badge, title, text, type, id }) {
  return (
    <Card className="flex items-start gap-3">
      <Link to={to} className="min-w-0 flex-1">
        <Badge tone="blue" className="mb-1.5">
          {badge}
        </Badge>
        <h3 className="font-semibold">{title}</h3>
        {text && <p className="text-sm mv-muted line-clamp-2">{text}</p>}
      </Link>
      <BookmarkButton type={type} id={id} initial />
    </Card>
  );
}

export default function Saved() {
  const { user } = useAuth();
  const [tab, setTab] = useState('discoveries');
  const state = useAsync(() => listSaved(user.id), [user?.id]);
  return (
    <div className="max-w-3xl">
      <PageHeader icon={Bookmark} title="Saved" subtitle="Everything you saved to come back to." />
      <Tabs
        className="mb-5"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'discoveries', label: 'Discoveries' },
          { id: 'scenarios', label: 'What If' },
          { id: 'mysteries', label: 'Mysteries' },
          { id: 'posts', label: 'Posts' },
        ]}
      />
      <LoadState state={state} rows={3}>
        {(d) => {
          const list = d[tab];
          if (!list.length) {
            return (
              <Card className="text-center text-sm mv-muted">
                Nothing saved here yet. Use the bookmark button on any item to keep it.
              </Card>
            );
          }
          return (
            <div className="space-y-3">
              {tab === 'discoveries' &&
                list.map((x) => <Row key={x.id} to={`/discovery/${x.slug}`} badge={categoryLabel(x.category)} title={x.title} text={x.summary} type="discovery" id={x.id} />)}
              {tab === 'scenarios' &&
                list.map((x) => <Row key={x.id} to={`/what-if/${x.slug}`} badge={categoryName(x.category)} title={x.title} text={x.intro} type="scenario" id={x.id} />)}
              {tab === 'mysteries' &&
                list.map((x) => <Row key={x.id} to={`/mysteries/${x.id}`} badge={x.difficulty} title={x.title} type="mystery" id={x.id} />)}
              {tab === 'posts' && list.map((p) => <PostCard key={p.id} post={p} />)}
            </div>
          );
        }}
      </LoadState>
    </div>
  );
}
