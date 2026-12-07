/* dry-run: ux-T11 */
import { useNavigate } from 'react-router-dom';
import { format } from 'date-fns';

import { BottomNav } from '@/components/Navigation/BottomNav';
import { Group, PillButton, Topline } from '@/components/ds';
import { useScore } from '@/hooks/use-score';

const PILLAR_COLOR: Record<string, string> = {
  health: '#c6f24e',
  wealth: '#ffb020',
  bonds: '#3d7bff',
};

/** What to actually do about each input. The score is only useful if this is obvious. */
export const ACTION_HINT: Record<string, string> = {
  steps: 'Walk 2,000 more steps',
  sleep: 'Get to bed 30 minutes earlier',
  exercise: 'One 20-minute session',
  water: 'Two more glasses',
  mental: 'Log mood and stress',
  savings: 'Log this month’s income',
  spend: 'Log this month’s spending',
  contact: 'Message one person',
  mood: 'Log how it felt',
};

const PILLAR_ROUTE: Record<string, string> = {
  health: '/health',
  wealth: '/wealth',
  bonds: '/relations',
};

/**
 * The explanation screen. Occasional, so it is allowed one deliberate entrance:
 * content settles in, bars draw once, and nothing moves again.
 */
export default function Why() {
  const navigate = useNavigate();
  const { report, loading } = useScore();

  const strongest = report.pillars.find((p) => p.key === report.strongest);
  const weakest = report.pillars.find((p) => p.key === report.weakest);

  return (
    <div className="min-h-screen bg-background pb-40">
      <div className="mx-auto w-full max-w-[430px] px-[18px]">
        <Topline
          left={
            <span className="flex items-center gap-[10px]">
              <button
                onClick={() => navigate('/')}
                aria-label="Back"
                className="press -ml-[2px] px-[2px] text-[16px] font-extrabold leading-none text-[#8a8a92]"
              >
                ←
              </button>
              <span className="text-[15px] font-extrabold uppercase tracking-[0.02em]">
                Why
              </span>
            </span>
          }
          right={format(new Date(), 'EEE d MMM').toUpperCase()}
        />

        {(() => {
          const TREND_KEY = 'why.trends.v1';
          const today = new Date().toISOString().slice(0, 10);
          const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
          let seen: Record<string, number> = {};
          try {
            const stored = JSON.parse(localStorage.getItem(TREND_KEY) ?? '{}') as Record<
              string,
              Record<string, number>
            >;
            const baseline = Object.keys(stored)
              .filter((date) => date <= weekAgo)
              .sort()
              .pop();
            const prior = baseline ? stored[baseline] : undefined;
            seen = prior && typeof prior === 'object' ? prior : {};
          } catch {
            seen = {};
          }

          const current: Record<string, number> = { total: report.total };
          report.pillars.forEach((pillar) => {
            current[pillar.key] = pillar.value;
            pillar.contributions.forEach((item) => {
              current[item.key] = item.points;
            });
          });
          const snapshot = JSON.stringify(current);
          const saveSnapshot = (node: HTMLSpanElement | null) => {
            if (!node || loading || node.dataset.snapshot === snapshot) return;
            node.dataset.snapshot = snapshot;
            try {
              const stored = JSON.parse(localStorage.getItem(TREND_KEY) ?? '{}') as Record<
                string,
                Record<string, number>
              >;
              stored[today] = current;
              localStorage.setItem(TREND_KEY, JSON.stringify(stored));
            } catch {
              // The page still works if storage is unavailable.
            }
          };

          const best = report.topAction;
          const bestCta = best ? (ACTION_HINT[best.key] ?? 'Log this to earn the points') : '';
          const pointsLeft = Math.max(0, 100 - report.total);
          const totalDelta = seen.total !== undefined ? report.total - seen.total : null;
          const trend = (delta: number) =>
            `${delta > 0 ? '+' : '−'}${Math.abs(delta)}`;

          return (
            <>
              <span ref={saveSnapshot} hidden aria-hidden="true" />

              <div className="reveal pt-4" style={{ ['--d' as string]: '0ms' }}>
                <div className="cap">LIFE SCORE</div>
                <div className="flex items-end gap-[12px]">
                  <span className="ds-num block text-[104px] leading-[0.92] tracking-[-0.06em]">
                    {loading ? '···' : report.total}
                  </span>
                  <span className="ds-dim pb-[16px] text-[12px] font-semibold">of 100 pts</span>
                </div>
                {!loading && (
                  <div className="mt-[2px] flex flex-wrap items-baseline gap-x-[8px] gap-y-[2px]">
                    <span className="ds-dim text-[11px] font-semibold tabular-nums">
                      {pointsLeft > 0
                        ? `${pointsLeft} pts still on the table`
                        : 'Nothing left on the table'}
                    </span>
                    {totalDelta !== null && totalDelta !== 0 && (
                      <span
                        className={`text-[11px] font-extrabold tabular-nums ${totalDelta > 0 ? 'ds-gain' : 'ds-loss'}`}
                        title="Change vs. this week"
                        aria-label={`${Math.abs(totalDelta)} points ${totalDelta > 0 ? 'gained' : 'lost'} this week`}
                      >
                        {trend(totalDelta)}
                        <span className="ds-dim ml-[2px] font-semibold">this week</span>
                      </span>
                    )}
                  </div>
                )}
                <p className="ds-body mt-[6px] max-w-[330px]">
                  {loading
                    ? 'Reading your last seven days…'
                    : report.total === 0
                      ? 'Nothing logged yet. One entry is enough to start the reading.'
                      : `${strongest?.label} is carrying you. ${weakest?.label} has the most room.`}
                </p>
              </div>

              {!loading && best && (
                <div className="sticky top-0 z-20 -mx-[18px] mt-3 border-b border-[#1b1b1e] bg-background px-[18px] py-[8px]">
                  <PillButton
                    onClick={() => navigate(PILLAR_ROUTE[best.pillar])}
                    right={`+ ${best.points} pts`}
                    aria-label={`${bestCta}, worth ${best.points} points`}
                  >
                    {bestCta}
                  </PillButton>
                </div>
              )}

              {best && !loading && (
                <div className="reveal mt-5" style={{ ['--d' as string]: '60ms' }}>
                  <div className="sec-h">
                    <span className="idx">01</span>
                    <span>BIGGEST MOVE</span>
                    <span className="rule" />
                  </div>
                  <Group className="px-[15px] py-[14px]">
                    <div className="text-[17px] font-extrabold leading-tight">{best.label}</div>
                    <div className="ds-dim mt-[4px] text-[11px] font-semibold">{best.display}</div>
                    <div className="mt-[10px] text-[14px] font-bold">{bestCta}</div>
                    <div className="ds-gain mt-[3px] text-[11px] font-extrabold uppercase tracking-[0.1em]">
                      {best.points} points available
                    </div>
                    <PillButton
                      className="mt-[12px]"
                      variant="ghost"
                      onClick={() => navigate(PILLAR_ROUTE[best.pillar])}
                      right="›"
                    >
                      GO TO {best.pillar.toUpperCase()}
                    </PillButton>
                    <button
                      onClick={() => navigate('/experiments')}
                      className="press ds-gain mt-[10px] w-full text-left text-[10px] font-extrabold uppercase tracking-[0.12em]"
                    >
                      TRY IT FOR 7 DAYS →
                    </button>
                  </Group>
                </div>
              )}

              {report.pillars.map((pillar, index) => {
                const before = seen[pillar.key];
                const pillarDelta = before !== undefined ? pillar.value - before : null;
                return (
                  <div
                    key={pillar.key}
                    className="reveal mt-5"
                    style={{ ['--d' as string]: `${120 + index * 70}ms` }}
                  >
                    <div className="sec-h">
                      <span className="idx">{String(index + 2).padStart(2, '0')}</span>
                      <span className="flex items-center gap-[7px]">
                        <span
                          aria-hidden="true"
                          className="h-[9px] w-[3px] rounded-pill"
                          style={{ background: PILLAR_COLOR[pillar.key] }}
                        />
                        {pillar.label}
                      </span>
                      <span className="rule" />
                      <span className="flex items-baseline gap-[6px]">
                        {pillarDelta !== null && pillarDelta !== 0 && (
                          <span
                            className={`text-[10px] font-extrabold tabular-nums ${pillarDelta > 0 ? 'ds-gain' : 'ds-loss'}`}
                            title="Change vs. this week"
                            aria-label={`${Math.abs(pillarDelta)} points ${pillarDelta > 0 ? 'gained' : 'lost'} this week`}
                          >
                            {trend(pillarDelta)}
                            <span className="ds-dim ml-[2px] font-semibold">this week</span>
                          </span>
                        )}
                        <span className="text-[13px] font-extrabold tabular-nums">
                          {pillar.value}
                          <span className="ds-dim ml-[3px] text-[10px] font-semibold">OF 100</span>
                        </span>
                      </span>
                    </div>

                    <Group padded>
                      {pillar.contributions.map((item, itemIndex) => {
                        const prior = seen[item.key];
                        const itemDelta = prior !== undefined ? item.points - prior : null;
                        return (
                          <div
                            key={item.key}
                            className={itemIndex === 0 ? 'py-[10px]' : 'row-div py-[10px]'}
                          >
                            <div className="flex items-baseline justify-between gap-3">
                              <span className="flex items-baseline gap-[6px]">
                                <span className="ds-label text-[9.5px]">{item.label}</span>
                                {itemDelta !== null && itemDelta !== 0 && (
                                  <span
                                    className={`text-[10px] font-extrabold tabular-nums ${itemDelta > 0 ? 'ds-gain' : 'ds-loss'}`}
                                    title="Change vs. this week"
                                    aria-label={`${Math.abs(itemDelta)} points ${itemDelta > 0 ? 'gained' : 'lost'} this week`}
                                  >
                                    {trend(itemDelta)}
                                  </span>
                                )}
                              </span>
                              <span className="flex items-baseline gap-[5px]">
                                <span className="ds-value text-[17px] tabular-nums">
                                  {item.points}
                                </span>
                                <span className="ds-dim text-[9px] font-bold uppercase tracking-[0.1em]">
                                  pts · weight {item.max}
                                </span>
                              </span>
                            </div>
                            <div
                              className="mt-[9px] h-[5px] overflow-hidden rounded-pill"
                              style={{
                                backgroundImage:
                                  'repeating-linear-gradient(135deg, #2a2a30 0 2px, #1e1e22 2px 4px)',
                              }}
                              role="progressbar"
                              aria-valuenow={item.points}
                              aria-valuemin={0}
                              aria-valuemax={item.max}
                              aria-label={`${item.label}: ${item.points} of ${item.max} pts, ${item.lost} left`}
                            >
                              <div
                                className="grow h-full rounded-pill"
                                style={{
                                  width: `${Math.max(0, Math.min(100, item.ratio * 100))}%`,
                                  background: PILLAR_COLOR[pillar.key],
                                  ['--d' as string]: `${180 + index * 70 + itemIndex * 50}ms`,
                                }}
                              />
                            </div>
                            <div className="mt-[7px] flex items-baseline justify-between gap-[10px]">
                              <span className="ds-dim min-w-0 text-[9px] font-bold uppercase tracking-[0.12em]">
                                {item.display}
                              </span>
                              <span className="ds-dim flex-none text-[9px] font-bold uppercase tracking-[0.12em]">
                                {item.lost > 0 ? `${item.lost} left` : 'FULL'}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </Group>
                  </div>
                );
              })}
            </>
          );
        })()}

        <p className="ds-dim mt-5 px-[2px] text-[10.5px] font-medium leading-[1.6]">
          Each input has a fixed ceiling, so every point can be traced back to something you
          logged. These are heuristics for spotting patterns — not medical or financial advice.
        </p>
      </div>

      <BottomNav activeTab="home" />
    </div>
  );
}
