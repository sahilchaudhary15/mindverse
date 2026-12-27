import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Brain, Flame, MessageSquare, Orbit, Puzzle, Sparkles } from 'lucide-react';
import Badge from '../components/ui/Badge.jsx';
import Button from '../components/ui/Button.jsx';
import Card from '../components/ui/Card.jsx';
import XPBar from '../components/brain/XPBar.jsx';
import TodayChallenge from '../components/home/TodayChallenge.jsx';
import DailyMissions from '../components/brain/DailyMissions.jsx';
import LoadState from '../components/common/LoadState.jsx';
import DiscoveryCard from '../components/discovery/DiscoveryCard.jsx';
import PostCard from '../components/social/PostCard.jsx';
import SuggestedUsers from '../components/social/SuggestedUsers.jsx';
import ScenarioCard from '../components/whatif/ScenarioCard.jsx';
import { QuizCard } from './arena/BrainArena.jsx';
import { typeLabel } from './mystery/MysteryZone.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { DISCOVERY_CATS, personalizedDiscoveries, trendingDiscoveries } from '../services/discoveryService.js';
import { fetchXp } from '../services/profileService.js';
import { listMyProgress, listMysteries } from '../services/mysteryService.js';
import { listQuizzes, pickDailyQuiz } from '../services/quizService.js';
import { listRecentPosts, trendingPosts } from '../services/postService.js';
import { listScenarios } from '../services/whatIfService.js';

function Section({ icon: Icon, title, to, children }) {
  return (
    <section className="space-y-3" aria-label={title}>
      <div className="flex items-center justify-between">
        <h2 className="font-semibold flex items-center gap-2">
          <Icon className="w-4 h-4 text-brand-purple" /> {title}
        </h2>
        {to && (
          <Link to={to} className="text-sm text-brand-purple inline-flex items-center gap-1">
            See all <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

function Hero() {
  const { user, profile, isAuthed } = useAuth();
  const xp = useAsync(() => fetchXp(user.id), [user?.id], { enabled: isAuthed });
  return (
    <Card className="animate-fade-up bg-brand-gradient/10">
      {isAuthed ? (
        <>
          <h1 className="text-2xl font-bold mb-1">
            Welcome back, <span className="text-gradient">@{profile?.username}</span>
          </h1>
          <p className="mv-muted text-sm mb-4">What will you play today?</p>
          <XPBar xp={xp.data?.total_xp ?? 0} />
        </>
      ) : (
        <>
          <h1 className="text-3xl font-bold mb-2">
            <span className="text-gradient">Think, play and have fun.</span>
          </h1>
          <p className="mv-muted mb-4 max-w-xl">Games, mysteries, what-ifs and quick polls, with friends to chat with. Jump in and play!</p>
          <div className="flex gap-2">
            <Button as={Link} to="/signup">
              Join MINDVERSE
            </Button>
            <Button as={Link} to="/what-if" variant="secondary">
              Start exploring
            </Button>
          </div>
        </>
      )}
    </Card>
  );
}

function ForYou({ personal }) {
  const { isAuthed } = useAuth();
  const trending = useAsync(() => trendingDiscoveries(3), [], { enabled: !isAuthed });
  const state = isAuthed ? personal : trending;
  const mapped = { ...state, data: state.data ? (isAuthed ? state.data.items : state.data) : null };
  return (
    <Section icon={Sparkles} title={isAuthed && personal.data?.personalized ? 'Discoveries for you' : 'Trending discoveries'} to="/discovery">
      <LoadState state={mapped} rows={1} skeletonClass="h-32" isEmpty={(d) => d.length === 0} empty={{ icon: Sparkles, title: 'Nothing to show yet' }}>
        {(items) => (
          <div className="grid gap-4 sm:grid-cols-3">
            {items.map((d) => (
              <DiscoveryCard key={d.id} item={d} />
            ))}
          </div>
        )}
      </LoadState>
    </Section>
  );
}

function Challenges() {
  const { user, isAuthed } = useAuth();
  const quizzes = useAsync(listQuizzes, []);
  const mysteries = useAsync(() => listMysteries(), []);
  const prog = useAsync(() => listMyProgress(user.id), [user?.id], { enabled: isAuthed });
  const daily = quizzes.data ? pickDailyQuiz(quizzes.data) : null;
  const next = (mysteries.data || []).find((m) => !prog.data?.[m.id]?.solved && !prog.data?.[m.id]?.gaveUp) || null;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Section icon={Brain} title="Brain Arena" to="/brain-arena">
        <LoadState state={quizzes} rows={1} skeletonClass="h-28" isEmpty={() => !daily} empty={{ icon: Brain, title: 'No quizzes yet' }}>
          {() => <QuizCard quiz={daily} featured />}
        </LoadState>
      </Section>
      <Section icon={Puzzle} title="Mystery challenge" to="/mysteries">
        <LoadState state={mysteries} rows={1} skeletonClass="h-28" isEmpty={(d) => d.length === 0} empty={{ icon: Puzzle, title: 'No mysteries yet' }}>
          {() =>
            next ? (
              <Card as={Link} to={`/mysteries/${next.id}`} hover className="block">
                <div className="flex gap-1.5 mb-2">
                  <Badge tone="purple">{typeLabel(next.category)}</Badge>
                  <Badge tone="amber">{next.difficulty}</Badge>
                </div>
                <h3 className="font-semibold">{next.title}</h3>
                <p className="text-sm mv-muted line-clamp-2 mt-1">{next.story}</p>
              </Card>
            ) : (
              <Card className="text-sm">You have solved or revealed every mystery. New ones are coming.</Card>
            )
          }
        </LoadState>
      </Section>
    </div>
  );
}

export default function Home() {
  const { user, isAuthed } = useAuth();
  const personal = useAsync(() => personalizedDiscoveries(user.id, 3), [user?.id], { enabled: isAuthed });
  const picked = personal.data?.categories || [];
  const cats = [...DISCOVERY_CATS].sort((x, y) => Number(picked.includes(y.id)) - Number(picked.includes(x.id)));
  const featured = useAsync(() => listScenarios({ featuredOnly: true, limit: 3 }), []);
  const trending = useAsync(() => trendingPosts(5), []);
  const [count, setCount] = useState(10);
  const recent = useAsync(() => listRecentPosts(count), [count]);
  const shown = recent.data || [];

  return (
    <div className="space-y-8">
      <Hero />
      <TodayChallenge />

      {/* The feed comes first: only posts. */}
      <Section icon={MessageSquare} title="Recent from the community">
        <LoadState state={recent.data ? { ...recent, loading: false } : recent} rows={3} isEmpty={(d) => d.length === 0} empty={{ icon: MessageSquare, title: 'No posts yet', text: 'Be the first to share something.', action: <Link to="/create" className="text-brand-purple text-sm font-medium">Create a post</Link> }}>
          {(posts) => (
            <div className="space-y-4 max-w-2xl">
              {posts.map((p) => (
                <PostCard key={p.id} post={p} />
              ))}
              {posts.length >= count && (
                <div className="text-center">
                  <Button variant="secondary" onClick={() => setCount((n) => n + 10)} disabled={recent.loading}>
                    Load more
                  </Button>
                </div>
              )}
            </div>
          )}
        </LoadState>
      </Section>

      {/* Everything else sits below the feed. */}
      <div className="border-t mv-border pt-6 space-y-8">
        <h2 className="text-xl font-bold">Explore more</h2>
        <Section icon={Orbit} title="Featured What If" to="/what-if">
          <LoadState state={featured} rows={1} skeletonClass="h-32" isEmpty={(d) => d.length === 0} empty={{ icon: Orbit, title: 'No featured scenarios yet' }}>
            {(items) => (
              <div className="grid gap-4 sm:grid-cols-2">
                {items.slice(0, 2).map((s) => (
                  <ScenarioCard key={s.id} scenario={s} />
                ))}
              </div>
            )}
          </LoadState>
        </Section>
        <Challenges />
        <ForYou personal={personal} />
        <div className="grid gap-6 md:grid-cols-2">
          <DailyMissions />
          <SuggestedUsers />
          <Card>
            <h2 className="font-semibold mb-3 flex items-center gap-2">
              <Flame className="w-4 h-4 text-rose-500" /> Trending discussions
            </h2>
            <LoadState state={trending} rows={3} skeletonClass="h-10" isEmpty={(d) => d.length === 0} empty={{ title: 'Nothing trending yet' }}>
              {(rows) => (
                <ul className="space-y-2">
                  {rows.map((t) => (
                    <li key={t.id}>
                      <Link to={`/post/${t.id}`} className="block rounded-xl px-3 py-2 hover:bg-brand-purple/10">
                        <p className="text-sm font-medium line-clamp-2">{t.title}</p>
                        <p className="text-xs mv-muted">
                          @{t.author_username} · {t.comment_count} comments · {t.like_count} likes
                        </p>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </LoadState>
          </Card>
          <Card>
            <h2 className="font-semibold mb-3">{picked.length ? 'Recommended categories' : 'Browse categories'}</h2>
            <div className="flex flex-wrap gap-2">
              {cats.map((c) => (
                <Link key={c.id} to={`/discovery?category=${c.id}`} className="mv-surface rounded-full px-3 py-1 text-sm hover:border-brand-purple">
                  {c.label}
                </Link>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
