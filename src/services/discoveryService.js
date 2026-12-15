import { supabase } from '../lib/supabaseClient.js';
import { escapeLike, unwrap } from '../lib/api.js';
import { sanitize } from '../lib/utils.js';

export const DISCOVERY_CATS = [
  { id: 'science', label: 'Science' },
  { id: 'technology', label: 'Technology' },
  { id: 'space', label: 'Space' },
  { id: 'psychology', label: 'Psychology' },
  { id: 'history', label: 'History' },
  { id: 'nature', label: 'Nature' },
  { id: 'general', label: 'General Knowledge' },
  { id: 'interesting', label: 'Interesting Discoveries' },
];

export const categoryLabel = (id) => DISCOVERY_CATS.find((c) => c.id === id)?.label || id;

export async function listDiscoveries({ category, search, featuredOnly = false, limit = 60 } = {}) {
  let q = supabase
    .from('discoveries')
    .select('id, slug, title, summary, category, tags, featured, source_note, published_at')
    .eq('status', 'published')
    .order('published_at', { ascending: false })
    .limit(limit);
  if (category) q = q.eq('category', category);
  if (featuredOnly) q = q.eq('featured', true);
  const term = sanitize(search, 80);
  if (term) {
    // commas, quotes and parentheses would break PostgREST's or() syntax
    const like = `%${escapeLike(term.replace(/[,()"]/g, ' '))}%`;
    q = q.or(`title.ilike.${like},summary.ilike.${like}`);
  }
  return unwrap(q);
}

export const getDiscovery = (slug) =>
  unwrap(supabase.from('discoveries').select('*').eq('slug', slug).eq('status', 'published').maybeSingle());

export const listRelatedDiscoveries = async (discovery, limit = 3) => {
  const rows = await unwrap(
    supabase
      .from('discoveries')
      .select('id, slug, title, summary, category')
      .eq('status', 'published')
      .eq('category', discovery.category)
      .neq('id', discovery.id)
      .limit(limit)
  );
  return rows;
};

export const trendingDiscoveries = (limit = 6) => unwrap(supabase.rpc('trending_discoveries', { p_limit: limit }));

/** Share via the Web Share API when available, otherwise copy the link. Returns 'shared' | 'copied'. */
export async function shareLink({ title, text, url }) {
  const href = url || window.location.href;
  if (navigator.share) {
    try {
      await navigator.share({ title, text, url: href });
      return 'shared';
    } catch (err) {
      if (err?.name === 'AbortError') return 'cancelled';
    }
  }
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(href);
    return 'copied';
  }
  const ta = document.createElement('textarea');
  ta.value = href;
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  ta.remove();
  return 'copied';
}

/**
 * "For you": discoveries from the categories the user bookmarks most, excluding what they already saved.
 * Falls back to trending for new users. Returns { items, categories, personalized }.
 */
export async function personalizedDiscoveries(userId, limit = 6) {
  const marks = await unwrap(supabase.from('bookmarks').select('target_id').eq('user_id', userId).eq('target_type', 'discovery'));
  const savedIds = new Set(marks.map((m) => m.target_id));
  if (savedIds.size === 0) {
    const items = await trendingDiscoveries(limit);
    return { items, categories: [], personalized: false };
  }
  const saved = await unwrap(supabase.from('discoveries').select('id, category').in('id', [...savedIds]));
  const tally = {};
  for (const d of saved) tally[d.category] = (tally[d.category] || 0) + 1;
  const categories = Object.entries(tally)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([c]) => c);
  const rows = await unwrap(
    supabase
      .from('discoveries')
      .select('id, slug, title, summary, category, featured')
      .eq('status', 'published')
      .in('category', categories)
      .order('published_at', { ascending: false })
      .limit(limit + savedIds.size)
  );
  const items = rows.filter((r) => !savedIds.has(r.id)).slice(0, limit);
  if (items.length === 0) return { items: await trendingDiscoveries(limit), categories, personalized: false };
  return { items, categories, personalized: true };
}
