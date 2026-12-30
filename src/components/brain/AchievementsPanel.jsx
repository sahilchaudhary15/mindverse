import { Award, Crown, Flame, Lock, Megaphone, Shield, Star, Trophy } from 'lucide-react';
import Card from '../ui/Card.jsx';
import LoadState from '../common/LoadState.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { timeAgo } from '../../lib/utils.js';
import { ACHIEVEMENT_CATEGORIES, listAchievementProgress } from '../../services/gamificationService.js';

const ICONS = { megaphone: Megaphone, trophy: Trophy, star: Star, shield: Shield, flame: Flame, crown: Crown };
const iconFor = (name) => ICONS[name] || Award;

/** All achievements grouped by category, with progress toward the locked ones. */
export default function AchievementsPanel({ userId }) {
  const state = useAsync(() => listAchievementProgress(userId), [userId]);
  return (
    <LoadState state={state} rows={3} skeletonClass="h-20" isEmpty={(d) => d.length === 0} empty={{ icon: Award, title: 'No achievements defined yet' }}>
      {(all) => (
        <div className="space-y-6">
          <p className="text-sm mv-muted">
            {all.filter((a) => a.earnedAt).length} of {all.length} unlocked
          </p>
          {all.some((a) => a.earnedAt) && (
            <div className="mv-surface rounded-3xl p-4" aria-label="Badge shelf">
              <p className="text-xs font-semibold mv-muted mb-3">My badge shelf</p>
              <div className="flex flex-wrap gap-3">
                {all.filter((a) => a.earnedAt).map((a) => {
                  const I = iconFor(a.icon);
                  return (
                    <div key={a.id} className="w-16 text-center" title={a.description}>
                      <span className="mx-auto grid place-items-center w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-glow"><I className="w-6 h-6" /></span>
                      <span className="block text-[10px] font-semibold mt-1 leading-tight">{a.name}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          {ACHIEVEMENT_CATEGORIES.map((cat) => {
            const items = all.filter((a) => a.category === cat.id);
            if (!items.length) return null;
            return (
              <section key={cat.id} aria-label={cat.label}>
                <h3 className="font-semibold mb-2">{cat.label}</h3>
                <div className="grid sm:grid-cols-2 gap-3">
                  {items.map((a) => {
                    const pct = a.threshold ? Math.round((a.progress / a.threshold) * 100) : 0;
                    return (
                      <Card key={a.id} className={`flex items-start gap-3 ${a.earnedAt ? '' : 'opacity-80'}`}>
                        <span className={`rounded-xl p-2.5 ${a.earnedAt ? 'bg-brand-gradient text-white shadow-glow' : 'mv-surface-2 mv-muted'}`}>
                          {a.earnedAt ? (() => { const I = iconFor(a.icon); return <I className="w-5 h-5" />; })() : <Lock className="w-5 h-5" />}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-sm">{a.name}</p>
                          <p className="text-xs mv-muted">{a.description}</p>
                          {a.earnedAt ? (
                            <p className="text-[11px] text-emerald-500 mt-1">
                              Unlocked {timeAgo(a.earnedAt)}
                              {a.xp_reward > 0 && ` · +${a.xp_reward} XP`}
                            </p>
                          ) : (
                            a.threshold && (
                              <div className="mt-2">
                                <div className="h-1.5 rounded-full mv-surface-2 overflow-hidden" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
                                  <div className="h-full bg-brand-gradient" style={{ width: `${pct}%` }} />
                                </div>
                                <p className="text-[11px] mv-muted mt-1">
                                  {a.progress} / {a.threshold}
                                </p>
                              </div>
                            )
                          )}
                        </div>
                      </Card>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </LoadState>
  );
}
