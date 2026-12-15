import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Search, Users } from 'lucide-react';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Button from '../../components/ui/Button.jsx';
import Tabs from '../../components/ui/Tabs.jsx';
import { Select } from '../../components/ui/Input.jsx';
import LoadState from '../../components/common/LoadState.jsx';
import useRequireAuth from '../../components/common/useRequireAuth.js';
import CommunityCard from '../../components/community/CommunityCard.jsx';
import CommunityForm from '../../components/community/CommunityForm.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { COMMUNITY_CATEGORIES, listCommunities, listMyCommunities } from '../../services/communityService.js';

export default function Communities() {
  const { user, isAuthed } = useAuth();
  const guard = useRequireAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [tab, setTab] = useState('discover');
  const [q, setQ] = useState('');
  const [term, setTerm] = useState('');
  const [category, setCategory] = useState('');
  const [sort, setSort] = useState('popular');
  const [creating, setCreating] = useState(false);

  const discover = useAsync(() => listCommunities({ category, q: term, sort }), [category, term, sort], { enabled: tab === 'discover' });
  const mine = useAsync(() => listMyCommunities(user.id), [user?.id, tab], { enabled: isAuthed && tab === 'mine' });

  return (
    <div>
      <PageHeader
        icon={Users}
        title="Communities"
        subtitle="Find people who care about the same questions. Join a community, post, debate theories and vote in polls."
        action={
          <Button icon={Plus} onClick={() => guard('create a community') && setCreating(true)}>
            Create community
          </Button>
        }
      />
      <Tabs
        className="mb-4"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'discover', label: 'Discover' },
          ...(isAuthed ? [{ id: 'mine', label: 'My communities' }] : []),
        ]}
      />
      {tab === 'discover' ? (
        <>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setTerm(q);
            }}
            className="flex flex-wrap gap-2 mb-5"
            role="search"
          >
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 mv-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search communities…"
                aria-label="Search communities"
                className="w-full mv-surface rounded-xl pl-10 pr-4 py-2.5 text-sm focus:border-brand-purple"
              />
            </div>
            <Select
              name="category"
              aria-label="Category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              options={[{ value: '', label: 'All categories' }, ...COMMUNITY_CATEGORIES]}
              className="!w-auto"
            />
            <Select
              name="sort"
              aria-label="Sort"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              options={[{ value: 'popular', label: 'Most members' }, { value: 'new', label: 'Newest' }]}
              className="!w-auto"
            />
          </form>
          <LoadState
            state={discover}
            rows={3}
            isEmpty={(d) => d.length === 0}
            empty={{ icon: Users, title: 'No communities found', text: 'Try a different search, or start the first one.' }}
          >
            {(rows) => (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {rows.map((c) => (
                  <CommunityCard key={c.id} c={c} />
                ))}
              </div>
            )}
          </LoadState>
        </>
      ) : (
        <LoadState
          state={mine}
          rows={2}
          isEmpty={(d) => d.length === 0}
          empty={{ icon: Users, title: 'You have not joined any communities yet', text: 'Discover one that fits your curiosity.' }}
        >
          {(rows) => (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {rows.map((c) => (
                <CommunityCard key={c.id} c={c} />
              ))}
            </div>
          )}
        </LoadState>
      )}
      <CommunityForm
        open={creating}
        onClose={() => setCreating(false)}
        onSaved={({ slug }) => {
          setCreating(false);
          toast('Community created. You are the owner.', 'success');
          navigate(`/communities/${slug}`);
        }}
      />
    </div>
  );
}
