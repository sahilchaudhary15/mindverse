import { supabase } from '../lib/supabaseClient.js';
import { unwrap } from '../lib/api.js';
import { sanitize } from '../lib/utils.js';

export const SEARCH_SCOPES = [
  { id: 'all', label: 'All' },
  { id: 'user', label: 'People' },
  { id: 'community', label: 'Communities' },
  { id: 'post', label: 'Posts' },
  { id: 'whatif', label: 'What If' },
  { id: 'mystery', label: 'Mysteries' },
  { id: 'discovery', label: 'Discoveries' },
];

export const KIND_LABEL = {
  user: 'Person',
  community: 'Community',
  post: 'Post',
  whatif: 'What If',
  mystery: 'Mystery',
  discovery: 'Discovery',
};

/** Where a search result leads. */
export function resultLink(r) {
  switch (r.kind) {
    case 'user':
      return `/u/${r.slug}`;
    case 'community':
      return `/communities/${r.slug}`;
    case 'post':
      return `/post/${r.id}`;
    case 'whatif':
      return `/what-if/${r.slug}`;
    case 'mystery':
      return `/mysteries/${r.id}`;
    case 'discovery':
      return `/discovery/${r.slug}`;
    default:
      return '/';
  }
}

/**
 * Global search. The database runs it under the caller's own permissions, so private
 * profiles' posts, private communities, drafts and removed content never come back.
 */
export function globalSearch(query, { scope = 'all', category = '', limit = 8 } = {}) {
  const q = sanitize(query, 80);
  if (q.length < 2) return Promise.resolve([]);
  return unwrap(
    supabase.rpc('global_search', {
      p_query: q,
      p_scopes: scope === 'all' ? null : [scope],
      p_category: category || null,
      p_limit: limit,
    })
  );
}

export const recordSearch = (query) => supabase.rpc('record_search', { p_query: sanitize(query, 80) }).then(() => {});

export const listRecentSearches = () =>
  unwrap(supabase.from('search_history').select('id, query, created_at').order('created_at', { ascending: false }).limit(8));

export const removeRecentSearch = (id) => unwrap(supabase.from('search_history').delete().eq('id', id));
export const clearRecentSearches = (userId) => unwrap(supabase.from('search_history').delete().eq('user_id', userId));
