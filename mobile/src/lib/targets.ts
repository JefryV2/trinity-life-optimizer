/**
 * Daily targets — one source of truth for every "compared to what?" question.
 *
 * Before this module existed the score, the rings, the sleep copy, the stress
 * model and the water tracker each carried their own number. They disagreed.
 *
 * Precedence, lowest to highest:
 *   app default < hydration record < legacy health goal < explicit preference
 *
 * Legacy goals and hydration rows are read-only inputs here. New writes go
 * through `useUpdateTargets`, so a user can never have two editors.
 *
 * Pure by design: no React, no Supabase, no imports. It is unit-tested with
 * plain Node assertions.
 */

export interface Targets {
  sleepHours: number;
  steps: number;
  waterMl: number;
  exerciseMinutes: number;
  /** Share of income to keep, 0..100. */
  savingsRatePct: number;
  /** Share of income held back before "safe to spend", 0..100. */
  bufferPct: number;
}

export const DEFAULT_TARGETS: Targets = {
  sleepHours: 8,
  steps: 10_000,
  waterMl: 2_500,
  exerciseMinutes: 30,
  savingsRatePct: 20,
  bufferPct: 20,
};

export type TargetKey = keyof Targets;

/** A goal row as stored by the app; only the fields the resolver reads. */
export interface GoalLike {
  goal_type: string | null;
  unit: string | null;
  target_value: number | null;
  status: string | null;
  created_at: string | null;
}

/**
 * Goal kinds are historical: the form used to write `steps`, the demo seed and
 * the old Overview used `activity`. Both mean the same thing now.
 */
const GOAL_TARGET: Record<string, { key: TargetKey; units: Record<string, number> }> = {
  sleep: { key: 'sleepHours', units: { hours: 1, h: 1 } },
  steps: { key: 'steps', units: { steps: 1 } },
  activity: { key: 'steps', units: { steps: 1 } },
  water: { key: 'waterMl', units: { ml: 1, l: 1000 } },
  exercise: { key: 'exerciseMinutes', units: { minutes: 1, min: 1 } },
  fitness: { key: 'exerciseMinutes', units: { minutes: 1, min: 1 } },
};

const positive = (value: unknown): number | null => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
};

/**
 * Newest active goal wins per target. A goal with an unknown unit is ignored
 * rather than guessed, so a "2 sessions" fitness goal cannot become 2 minutes.
 */
export function targetsFromGoals(goals: GoalLike[]): Partial<Targets> {
  const active = goals
    .filter((goal) => (goal.status ?? 'active') === 'active')
    .sort((a, b) => String(b.created_at ?? '').localeCompare(String(a.created_at ?? '')));
  const found: Partial<Targets> = {};
  for (const goal of active) {
    const rule = GOAL_TARGET[(goal.goal_type ?? '').toLowerCase()];
    if (!rule || rule.key in found) continue;
    const unit = (goal.unit ?? Object.keys(rule.units)[0]).toLowerCase();
    const scale = rule.units[unit];
    if (!scale) continue;
    const value = positive(Number(goal.target_value ?? 0) * scale);
    if (value === null) continue;
    found[rule.key] = value;
  }
  return found;
}

/** Reads `profiles.data_preferences.targets`, rejecting anything malformed. */
export function targetsFromPreferences(raw: unknown): Partial<Targets> {
  const bag = (raw as { targets?: Record<string, unknown> } | null)?.targets ?? {};
  const out: Partial<Targets> = {};
  for (const key of Object.keys(DEFAULT_TARGETS) as TargetKey[]) {
    const value = positive(bag[key]);
    if (value !== null) out[key] = value;
  }
  return out;
}

export interface TargetSources {
  preferences?: unknown;
  goals?: GoalLike[];
  hydrationTargetMl?: number | null;
}

export function resolveTargets(sources: TargetSources = {}): Targets {
  const hydration = positive(sources.hydrationTargetMl ?? 0);
  return {
    ...DEFAULT_TARGETS,
    ...(hydration !== null ? { waterMl: hydration } : {}),
    ...targetsFromGoals(sources.goals ?? []),
    ...targetsFromPreferences(sources.preferences),
  };
}

/** The four targets the score engine needs. */
export const scoreTargets = (targets: Targets) => ({
  steps: targets.steps,
  sleepHours: targets.sleepHours,
  exerciseMinutes: targets.exerciseMinutes,
  waterMl: targets.waterMl,
});

/** Clamps an edited value into the range the editor offers. */
export const clampTarget = (key: TargetKey, value: number): number => {
  const bounds: Record<TargetKey, [number, number]> = {
    sleepHours: [4, 12],
    steps: [1_000, 30_000],
    waterMl: [500, 6_000],
    exerciseMinutes: [0, 180],
    savingsRatePct: [0, 100],
    bufferPct: [0, 60],
  };
  const [min, max] = bounds[key];
  const rounded = key === 'sleepHours' ? Math.round(value * 2) / 2 : Math.round(value);
  return Math.min(max, Math.max(min, rounded));
};

export const TARGET_LABEL: Record<TargetKey, string> = {
  sleepHours: 'Sleep',
  steps: 'Steps',
  waterMl: 'Water',
  exerciseMinutes: 'Exercise',
  savingsRatePct: 'Savings rate',
  bufferPct: 'Safe-to-spend buffer',
};