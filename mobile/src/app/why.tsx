import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Defs, Line, Pattern, Rect } from 'react-native-svg';

import { AppText } from '@/components/ui/app-text';
import { BackButton } from '@/components/ui/detail-header';
import { Icon } from '@/components/ui/icon';
import { Screen } from '@/components/ui/screen';
import { LoadingState } from '@/components/ui/states';
import { useDashboard } from '@/features/dashboard/use-dashboard';
import { useProfile } from '@/features/profile/use-profile';
import { addDays, formatStamp, isoDate } from '@/lib/format';
import type { Contribution, PillarKey, ScoreReport } from '@/lib/score';
import { ACTION_HINT, PILLAR_COLOR, PILLAR_ROUTE } from '@/lib/score-labels';
import { supabase } from '@/lib/supabase';
import { DEFAULT_TARGETS } from '@/lib/targets';
import { radius, space, useTheme } from '@/theme';

const pillarLabel = (key: PillarKey) => {
  if (key === 'bonds') return 'People';
  return key === 'health' ? 'Health' : 'Wealth';
};

const routeFor = (key: PillarKey) => PILLAR_ROUTE[key] ?? '/(tabs)';

/** One window for "this week", one for "the last three months". */
const WEEK_DAYS = 7;
const MONTH_DAYS = 90;
const PEOPLE_TARGET = 5;
const MOOD_SCALE = 10;

/** A real minus sign: "−5" is a number, "-5" is a hyphen that reads as a dash. */
const MINUS = '\u2212';
const ARROW = '\u2192';

const Hatch = ({ color }: { color: string }) => (
  <Svg width="100%" height="100%">
    <Defs>
      <Pattern
        id="why-hatch"
        width={7}
        height={7}
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(45)"
      >
        <Line x1={0} y1={0} x2={0} y2={7} stroke={color} strokeOpacity={0.55} strokeWidth={2} />
      </Pattern>
    </Defs>
    <Rect width="100%" height="100%" fill="url(#why-hatch)" />
  </Svg>
);

/**
 * The hatched part earns nothing today, but it is not locked: the trailing
 * label names the ceiling, and the bar itself carries no pillar colour.
 */
const SegmentBar = ({ ratio, endLabel }: { ratio: number; endLabel: string }) => {
  const { colors } = useTheme();
  const filled = Math.max(0, Math.min(1, ratio));

  return (
    <View
      style={{
        height: 24,
        borderRadius: radius.small,
        overflow: 'hidden',
        backgroundColor: colors.surfaceSunken,
      }}
    >
      <View
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          bottom: 0,
          width: `${filled * 100}%`,
          backgroundColor: colors.textTertiary,
        }}
      />
      {filled < 1 ? (
        <View style={{ position: 'absolute', left: `${filled * 100}%`, right: 0, top: 0, bottom: 0 }}>
          <Hatch color={colors.textTertiary} />
        </View>
      ) : null}
      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: 0,
          bottom: 0,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: 7,
        }}
      >
        <AppText variant="footnote" style={{ color: colors.text }}>
          {`${Math.round(filled * 100)}%`}
        </AppText>
        <AppText variant="footnote" tone="secondary">
          {endLabel}
        </AppText>
      </View>
    </View>
  );
};

/** "22 of 60 pts" only means something next to the input that earned it. */
const inputNote = (item: Contribution) => {
  switch (item.key) {
    case 'savings': {
      const rate = Number(item.display.replace('% saved', ''));
      if (!Number.isFinite(rate)) return item.display;
      // The goal is a fixed rate, never back-solved from today's ratio:
      // inverting the ratio turns an 11% saver's target into "545% scores 60/60".
      const target = DEFAULT_TARGETS.savingsRatePct;
      return `you saved ${rate}% of income; ${target}% scores ${item.max}/${item.max}`;
    }
    case 'spend': {
      const spent = Number(item.display.replace('% of income spent', ''));
      if (!Number.isFinite(spent)) return item.display;
      return `you spent ${spent}% of income; 0% scores ${item.max}/${item.max}`;
    }
    case 'contact':
      return `you reached ${item.display}; ${PEOPLE_TARGET} in 7 days scores ${item.max}/${item.max}`;
    case 'mood':
      return `they rated it ${item.display}; ${MOOD_SCALE}/${MOOD_SCALE} scores ${item.max}/${item.max}`;
    case 'mental':
      return `mood and stress: ${item.display}; ${MOOD_SCALE}/${MOOD_SCALE} mood scores ${item.max}/${item.max}`;
    default:
      return item.display;
  }
};

/** What the pinned action opens: a form when one exists, else the pillar. */
const ACTION_LABEL: Record<string, string> = {
  steps: 'Log steps',
  sleep: 'Log sleep',
  exercise: 'Log a workout',
  water: 'Log water',
  mental: 'Log mood',
  savings: 'Add income',
  spend: 'Add an expense',
  contact: 'Log contact',
  mood: 'Log how it felt',
};

const actionFor = (key: string) => ACTION_LABEL[key] ?? 'Open';

const previewFor = (key: string) =>
  key === 'savings' ? 'Raise savings rate' : (ACTION_HINT[key] ?? 'Next step');

interface HistoryRow {
  date: string;
  total: number;
  health: number;
  wealth: number;
  bonds: number;
}

const mean = (values: number[]) =>
  values.length > 0
    ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length)
    : null;

const historyKey = (userId: string | undefined) => ['score-history', userId] as const;

const SLOW_QUERY = { staleTime: 60_000, retry: false };

/**
 * Daily snapshots the dashboard already writes. They are what let the screen
 * answer "compared with what?" instead of showing a number in a vacuum.
 */
const useScoreHistory = (userId: string | undefined) => {
  return useQuery({
    queryKey: historyKey(userId),
    enabled: Boolean(userId),
    ...SLOW_QUERY,
    queryFn: async (): Promise<HistoryRow[]> => {
      const since = isoDate(addDays(new Date(), -MONTH_DAYS - WEEK_DAYS));
      const { data, error } = await supabase
        .from('score_snapshots')
        .select('date,total,health,wealth,bonds')
        .eq('user_id', userId!)
        .gte('date', since)
        .order('date', { ascending: true });
      if (error) throw new Error(error.message);
      return (data ?? []) as HistoryRow[];
    },
  });
};


/** Which form (if any) each input can be moved from, and what it scores. */
const ADD_FORM: Record<string, string> = {
  steps: 'steps',
  sleep: 'sleep',
  exercise: 'exercise',
  water: 'hydration',
  mental: 'mental',
  savings: 'transaction',
  spend: 'transaction',
  contact: 'interaction',
  mood: 'mental',
};

export default function Why() {
  const { colors } = useTheme();
  const { data, isPending } = useDashboard();
  const { data: profileData } = useProfile();
  const queryClient = useQueryClient();
  const userId = profileData?.profile?.id;
  const history = useScoreHistory(userId);
  const [picked, setPicked] = useState<PillarKey | null>(null);

  const report = data?.score;
  const strongest = report?.pillars.find((pillar) => pillar.key === report.strongest);
  const weakest = report?.pillars.find((pillar) => pillar.key === report.weakest);
  const activeKey = picked ?? report?.weakest ?? 'health';
  const active = report?.pillars.find((pillar) => pillar.key === activeKey);
  const trackedInputs = active?.contributions.filter((item) => item.tracked) ?? [];

  // Today's snapshot is the reading on screen, so every comparison leaves it out.
  // When history has not loaded yet the screen says "first reading" rather than
  // inventing a comparison it cannot back up.
  const earlier = (history.data ?? []).filter((row) => row.date !== isoDate());
  const lastWeek = earlier.slice(-WEEK_DAYS);
  const lastQuarter = earlier.slice(-MONTH_DAYS);
  const averageTotal = mean(lastQuarter.map((row) => row.total));

  // Direction, not colour, says which way a pillar moved: the bar is colour,
  // the glyph and the +/− sign are trend.
  const pillarDelta = (key: PillarKey) => {
    if (!active) return null;
    const average = mean(lastWeek.map((row) => row[key]));
    return average === null ? null : Math.round(active.value - average);
  };

  const calledUp = () => {
    void queryClient.invalidateQueries({ queryKey: ['score-history'] });
  };

  const stepFor = (key: string, pillar: PillarKey) => {
    // Rows the user can move directly open their own form; the rest land where
    // the input lives, so nothing on this screen is a dead end.
    if (ADD_FORM[key]) {
      calledUp();
      router.push({ pathname: '/add/[form]', params: { form: ADD_FORM[key] } });
      return;
    }
    router.push(routeFor(pillar) as never);
  };

  return (
    <Screen
      contentContainerStyle={{ paddingTop: space.xl, gap: space.lg }}
      footer={
        report ? (
          <NextStep report={report} average={averageTotal} onStep={stepFor} />
        ) : null
      }
    >
      <View
        style={{
          minHeight: 44,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: space.md,
        }}
      >
        <BackButton fallback="/(tabs)" />
        <AppText variant="mono" tone="tertiary">
          {formatStamp()}
        </AppText>
      </View>

      {isPending || !report || !active ? <LoadingState rows={4} /> : null}

      {report && active ? (
        <>
          <View style={{ gap: space.sm }}>
            <AppText variant="title">Where your score comes from</AppText>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.sm }}>
              <AppText
                variant="display"
                selectable
                accessibilityLabel={`${report.total} of 100 points`}
                style={{ fontSize: 52, lineHeight: 54, letterSpacing: -2.4 }}
              >
                {report.total}
              </AppText>
              <View style={{ paddingBottom: 5 }}>
                <AppText variant="footnote" tone="tertiary">
                  {'of 100 points'}
                </AppText>
              </View>
              <View style={{ flex: 1 }} />
              <AppText variant="footnote" tone="secondary" style={{ paddingBottom: 6 }}>
                {averageTotal !== null
                  ? `3-month average ${averageTotal}`
                  : 'today is the first reading'}
              </AppText>
            </View>
          </View>

          <AppText variant="body" style={{ lineHeight: 22 }}>
            {report.total === 0
              ? 'Nothing logged yet. One entry is enough to start the reading.'
              : `Every input has a ceiling, so the total is ${report.total} of 100 points.${
                  averageTotal === null
                    ? ''
                    : averageTotal === report.total
                      ? ' That is level with your 3-month average.'
                      : ` That is a ${Math.abs(report.total - averageTotal)}-pt gap ${report.total > averageTotal ? 'above' : 'below'} your 3-month average.`
                }`}
          </AppText>

          <View style={{ gap: space.md }}>
            <View style={{ flexDirection: 'row', gap: space.md }}>
              {report.pillars.map((pillar) => {
                const selected = pillar.key === activeKey;
                const color = PILLAR_COLOR[pillar.key] ?? colors.primary;
                const delta = pillarDelta(pillar.key);
                return (
                  <View key={pillar.key} style={{ flex: 1, gap: 4 }}>
                    <Pressable
                      accessibilityRole="tab"
                      accessibilityState={{ selected }}
                      accessibilityLabel={`${pillar.label}, ${Math.round(pillar.value)} of 100 points`
                        + (delta === null
                          ? ''
                          : `, ${Math.abs(delta)} ${delta === 0 ? 'level' : delta > 0 ? 'above' : 'below'} its 7-day average`)
                      }
                      onPress={() => setPicked(pillar.key)}
                      style={({ pressed }) => ({
                        gap: 2,
                        padding: space.sm,
                        borderRadius: radius.inner,
                        borderWidth: 1,
                        borderColor: selected ? color : colors.separator,
                        opacity: pressed ? 0.65 : 1,
                      })}
                    >
                      <AppText variant="caption" tone={selected ? 'primary' : 'tertiary'} numberOfLines={1}>
                        {pillar.label}
                      </AppText>
                      <AppText variant="numeric" style={{ fontSize: 26, lineHeight: 30 }}>
                        {Math.round(pillar.value)}
                        <AppText variant="footnote" tone="tertiary">
                          {'/100'}
                        </AppText>
                      </AppText>
                      {delta === null ? (
                        <AppText variant="footnote" tone="tertiary">
                          {'no prior week'}
                        </AppText>
                      ) : (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                          <Icon
                            name={delta > 0 ? 'arrowUp' : delta < 0 ? 'arrowDown' : 'minus'}
                            size={12}
                            color={colors.textSecondary}
                          />
                          <AppText variant="footnote" tone="secondary">
                            {delta === 0
                              ? 'level this week'
                              : `${delta > 0 ? '+' : MINUS}${Math.abs(delta)} this week`}
                          </AppText>
                        </View>
                      )}
                    </Pressable>
                    <View
                      style={{
                        height: 3,
                        borderRadius: 999,
                        backgroundColor: selected ? color : 'transparent',
                      }}
                    />
                  </View>
                );
              })}
            </View>
            <View style={{ height: 1, backgroundColor: colors.separator }} />
          </View>

          <View style={{ gap: space.md }}>
            <AppText variant="caption" tone="tertiary">
              {`How ${pillarLabel(activeKey)} adds up · ${trackedInputs.length} ${""}
              }${trackedInputs.length === 1 ? 'input logged' : 'inputs logged'}`}
            </AppText>

            <View
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                columnGap: space.lg,
                rowGap: space.xl,
              }}
            >
              {active.contributions.map((item) => (
                <View key={item.key} style={{ width: '47%', gap: space.sm }}>
                  <SegmentBar
                    ratio={item.ratio}
                    endLabel={item.tracked ? `of ${item.max}` : `0 of ${item.max}`}
                  />
                  <View style={{ gap: 1 }}>
                    <AppText variant="callout" style={{ fontWeight: '700' }}>
                      {item.label}
                    </AppText>
                    <AppText variant="footnote" tone="secondary">
                      {`${item.points} of ${item.max} pts`}
                    </AppText>
                    <AppText variant="footnote" tone="tertiary" style={{ lineHeight: 16 }}>
                      {inputNote(item)}
                    </AppText>
                    {item.tracked && item.lost > 0 ? (
                      <AppText variant="caption" tone="secondary">
                        {`${item.lost} pts still earnable`}
                      </AppText>
                    ) : null}
                  </View>
                </View>
              ))}
            </View>
          </View>

          <View>
            {active.contributions.map((item) => {
              const biggest =
                report.topAction?.pillar === active.key && report.topAction.key === item.key;
              return (
                <View
                  key={item.key}
                  style={{
                    gap: 4,
                    paddingVertical: space.lg,
                    borderTopWidth: 1,
                    borderTopColor: colors.separator,
                  }}
                >
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: space.sm,
                    }}
                  >
                    <AppText variant="headline" style={{ flexShrink: 1 }}>
                      {item.label}
                    </AppText>
                    {biggest ? (
                      <View
                        style={{
                          borderWidth: 1,
                          borderColor: colors.textSecondary,
                          borderRadius: radius.pill,
                          paddingHorizontal: 9,
                          paddingVertical: 3,
                        }}
                      >
                        <AppText variant="caption" tone="secondary" style={{ letterSpacing: 0.7 }}>
                          {'MOST TO GAIN'}
                        </AppText>
                      </View>
                    ) : null}
                    <View style={{ flex: 1 }} />
                    <AppText variant="numeric" style={{ fontSize: 28, lineHeight: 30 }}>
                      {item.points}
                      <AppText variant="footnote" tone="tertiary">
                        {` of ${item.max} pts`}
                      </AppText>
                    </AppText>
                  </View>
                  <View
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'baseline',
                      gap: space.md,
                    }}
                  >
                    <AppText variant="footnote" tone="tertiary" style={{ flex: 1 }}>
                      {item.display}
                    </AppText>
                    <AppText variant="footnote" tone="secondary">
                      {item.lost > 0 ? `${item.lost} pts left` : 'at its ceiling'}
                    </AppText>
                  </View>
                </View>
              );
            })}
          </View>

          {report.topAction ? (
            <View
              style={{
                backgroundColor: colors.primary,
                borderRadius: radius.group,
                padding: space.xl,
                gap: space.md,
              }}
            >
              <AppText
                variant="caption"
                style={{ color: colors.onPrimary, letterSpacing: 0.8, fontWeight: '700' }}
              >
                {`NEXT STEP · +${report.topAction.points} PTS`}
              </AppText>
              <AppText
                variant="headline"
                style={{ color: colors.onPrimary, fontSize: 26, lineHeight: 30 }}
              >
                {previewFor(report.topAction.key)}
              </AppText>
              <AppText variant="footnote" style={{ color: colors.onPrimary }}>
                {`${report.topAction.display} · ${report.topAction.points} pts on the table`}
              </AppText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${actionFor(report.topAction.key)}: ${previewFor(report.topAction.key)}`}
                onPress={() => stepFor(report.topAction!.key, report.topAction!.pillar)}
                style={({ pressed }) => ({
                  minHeight: 50,
                  borderRadius: radius.pill,
                  backgroundColor: colors.background,
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexDirection: 'row',
                  gap: 7,
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <AppText variant="callout" tone="primary" style={{ fontWeight: '700' }}>
                  {`${actionFor(report.topAction.key)} ${ARROW}`}
                </AppText>
              </Pressable>
            </View>
          ) : null}

          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.sm }}>
            <Icon name="info" size={16} color={colors.textTertiary} />
            <AppText variant="footnote" tone="tertiary" style={{ flex: 1, lineHeight: 19 }}>
              Each input has a fixed ceiling, so every point can be traced back to something you
              logged. These are heuristics for spotting patterns, not medical or financial advice.
            </AppText>
          </View>
        </>
      ) : null}
    </Screen>
  );
}

/**
 * The action lives in the headline area and stays pinned at the bottom while
 * the page scrolls, so "what do I do?" is never more than a glance away.
 */
const NextStep = ({
  report,
  average,
  onStep,
}: {
  report: ScoreReport;
  average: number | null;
  onStep: (key: string, pillar: PillarKey) => void;
}) => {
  const { colors } = useTheme();
  const action = report.topAction;
  // The line the user reads first: what to do, in the words of the change itself.
  const step = action ? previewFor(action.key) : 'Every input is at its ceiling';
  const note =
    average !== null && average !== report.total
      ? `${Math.abs(report.total - average)} points ${report.total > average ? 'above' : 'below'} your 3-month average`
      : average !== null
        ? 'level with your 3-month average'
        : 'first reading';

  return (
    <View
      style={{
        backgroundColor: colors.background,
        borderRadius: radius.group,
        borderWidth: 1,
        borderColor: colors.border,
        padding: space.md,
        gap: 2,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={action ? `${step}, ${actionFor(action.key)}. ${note}.` : step}
        onPress={() => (action ? onStep(action.key, action.pillar) : router.push('/(tabs)' as never))}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: space.md,
          minHeight: 48,
          borderRadius: radius.pill,
          paddingLeft: space.lg,
          paddingRight: 6,
          backgroundColor: colors.primary,
          opacity: pressed ? 0.85 : 1,
        })}
      >
        <AppText variant="callout" tone="onPrimary" style={{ fontWeight: '800', flexShrink: 1 }}>
          {step}
        </AppText>
        <View style={{ flex: 1 }} />
        {action ? (
          <AppText variant="footnote" tone="onPrimary" style={{ fontWeight: '800' }}>
            {`+${action.points} pts`}
          </AppText>
        ) : null}
        <View
          style={{
            minHeight: 36,
            borderRadius: radius.pill,
            paddingHorizontal: space.md,
            backgroundColor: colors.background,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <AppText variant="footnote" tone="primary" style={{ fontWeight: '800' }}>
            {action ? actionFor(action.key) : 'Done'}
          </AppText>
        </View>
      </Pressable>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.sm }}>
        <AppText variant="footnote" tone="tertiary">
          {`${report.total} of 100 pts`}
        </AppText>
        <AppText variant="footnote" tone="secondary" style={{ textAlign: 'right' }}>
          {note}
        </AppText>
      </View>
    </View>
  );
};
