/**
 * Plain assertions, run with: node --experimental-strip-types src/lib/targets.test.ts
 * Same style as score.test.ts: no runner, no dependencies, fast enough to run on save.
 */
import {
  clampTarget,
  DEFAULT_TARGETS,
  resolveTargets,
  targetsFromGoals,
  targetsFromPreferences,
  type GoalLike,
} from './targets.ts';

let failures = 0;
const check = (name: string, condition: boolean) => {
  if (!condition) {
    failures += 1;
    console.error(`FAIL  ${name}`);
  } else {
    console.log(`ok    ${name}`);
  }
};

const goal = (overrides: Partial<GoalLike>): GoalLike => ({
  goal_type: 'sleep',
  unit: 'hours',
  target_value: 7.5,
  status: 'active',
  created_at: '2026-01-01T00:00:00Z',
  ...overrides,
});

/* defaults */
const resolved = resolveTargets();
check('empty sources resolve to defaults', Object.entries(DEFAULT_TARGETS).every(([key, value]) => resolved[key as keyof typeof DEFAULT_TARGETS] === value));

/* precedence */
const layered = resolveTargets({
  hydrationTargetMl: 3_000,
  goals: [goal({ goal_type: 'water', unit: 'ml', target_value: 2_800 }), goal({ target_value: 7.5 })],
  preferences: { targets: { sleepHours: 7, steps: 8_000 } },
});
check('preference beats goal', layered.sleepHours === 7);
check('preference leaves untouched targets alone', layered.steps === 8_000);
check('goal beats hydration record', layered.waterMl === 2_800);
check('default fills the rest', layered.exerciseMinutes === DEFAULT_TARGETS.exerciseMinutes);

const waterOnly = resolveTargets({ hydrationTargetMl: 3_200 });
check('hydration record supplies the water target', waterOnly.waterMl === 3_200);

/* goal kinds */
check('activity is an alias for steps', targetsFromGoals([goal({ goal_type: 'activity', unit: 'steps', target_value: 9_000 })]).steps === 9_000);
check('steps goal is accepted', targetsFromGoals([goal({ goal_type: 'steps', unit: 'steps', target_value: 6_500 })]).steps === 6_500);
check('litres convert to millilitres', targetsFromGoals([goal({ goal_type: 'water', unit: 'l', target_value: 2.5 })]).waterMl === 2_500);
check('fitness maps to exercise minutes', targetsFromGoals([goal({ goal_type: 'fitness', unit: 'minutes', target_value: 40 })]).exerciseMinutes === 40);
check('unknown unit is ignored, not guessed', targetsFromGoals([goal({ goal_type: 'fitness', unit: 'sessions', target_value: 2 })]).exerciseMinutes === undefined);
check('unknown goal type is ignored', targetsFromGoals([goal({ goal_type: 'reading', target_value: 30 })]).sleepHours === undefined);

/* ordering and status */
const newest = targetsFromGoals([
  goal({ target_value: 7, created_at: '2026-01-01T00:00:00Z' }),
  goal({ target_value: 9, created_at: '2026-05-01T00:00:00Z' }),
]);
check('newest active goal wins', newest.sleepHours === 9);
check('archived goals are ignored', targetsFromGoals([goal({ status: 'completed' })]).sleepHours === undefined);
check('non-positive goals are ignored', targetsFromGoals([goal({ target_value: 0 })]).sleepHours === undefined);

/* malformed preferences */
check('non-numeric preferences are rejected', targetsFromPreferences({ targets: { sleepHours: 'abc', steps: -1, waterMl: null } }).sleepHours === undefined);
check('unknown preference keys are dropped', Object.keys(targetsFromPreferences({ targets: { naps: 3 } })).length === 0);
check('non-object preferences do not throw', Object.keys(targetsFromPreferences('nope')).length === 0);
check('preferences without a targets block are ignored', Object.keys(targetsFromPreferences({ theme: 'dark' })).length === 0);
const partialPrefs = resolveTargets({ preferences: { targets: { steps: 12_000, bufferPct: 15 } } });
check('a partial preference does not erase other targets', partialPrefs.steps === 12_000 && partialPrefs.sleepHours === 8 && partialPrefs.bufferPct === 15);

/* editor bounds */
check('sleep snaps to half hours', clampTarget('sleepHours', 7.3) === 7.5);
check('sleep is bounded', clampTarget('sleepHours', 20) === 12 && clampTarget('sleepHours', 0) === 4);
check('steps are bounded', clampTarget('steps', 99_000) === 30_000);
check('buffer is bounded', clampTarget('bufferPct', 90) === 60);

if (failures > 0) {
  console.error(`${failures} failing check(s)`);
  process.exit(1);
}
console.log('all target checks passed');