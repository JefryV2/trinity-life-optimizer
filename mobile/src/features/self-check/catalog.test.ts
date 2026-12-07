/**
 * Plain assertions, run with:
 * node --experimental-strip-types src/features/self-check/catalog.test.ts
 */
import { triageFindings, emptyFinding } from './catalog.ts';

let failures = 0;
const check = (name: string, condition: boolean) => {
  if (!condition) {
    failures += 1;
    console.error(`FAIL  ${name}`);
  } else {
    console.log(`ok    ${name}`);
  }
};

const finding = (
  kind: 'lump' | 'pain' | 'tenderness' | 'skin' | 'nipple' | 'swelling' | 'underarm',
  value: string,
  overrides: Record<string, unknown> = {},
) => ({ ...emptyFinding(kind), value, ...overrides });

check('no findings is routine', triageFindings([]).level === 'routine');
check('all none is routine', triageFindings([finding('lump', 'none')]).level === 'routine');
check('a new soft lump routes soon', triageFindings([finding('lump', 'soft', { change: 'new' })]).level === 'soon');
check('an unassessed unchanged lump still routes soon', triageFindings([finding('lump', 'firm', { change: 'same', evaluated: false })]).level === 'soon');
check('an assessed stable lump is routine', triageFindings([finding('lump', 'firm', { change: 'same', evaluated: true })]).level === 'routine');
check('a growing lump routes soon', triageFindings([finding('lump', 'soft', { change: 'larger', evaluated: true })]).level === 'soon');
check('underarm lump routes soon', triageFindings([finding('underarm', 'yes')]).level === 'soon');
check('skin dimpling is urgent', triageFindings([finding('skin', 'dimpling')]).level === 'urgent');
check('orange peel is urgent', triageFindings([finding('skin', 'orange_peel')]).level === 'urgent');
check('bloody discharge is urgent', triageFindings([finding('nipple', 'discharge_bloody')]).level === 'urgent');
check('new inversion routes soon', triageFindings([finding('nipple', 'inversion')]).level === 'soon');
check('severe pain routes soon', triageFindings([finding('pain', 'severe')]).level === 'soon');
check('cyclical tenderness is discuss', triageFindings([finding('tenderness', 'cyclical')]).level === 'discuss');
check('swelling is discuss', triageFindings([finding('swelling', 'yes')]).level === 'discuss');
check('the highest finding wins', triageFindings([finding('swelling', 'yes'), finding('skin', 'dimpling')]).level === 'urgent');
check('routine copy never promises safety', triageFindings([]).summary.includes('does not rule out cancer'));
const baselineLump = finding('lump', 'soft', { side: 'left', clock: 3, size: 'pea', evaluated: true });
check(
  'an assessed lump matching the baseline is routine',
  triageFindings(
    [finding('lump', 'soft', { side: 'left', clock: 3, size: 'pea', change: 'same', evaluated: true })],
    [baselineLump],
  ).level === 'routine',
);
check(
  'a lump that moved despite Same routes soon',
  triageFindings(
    [finding('lump', 'soft', { side: 'right', clock: 3, size: 'pea', change: 'same', evaluated: true })],
    [baselineLump],
  ).level === 'soon',
);
check(
  'a lump that became firmer despite Same routes soon',
  triageFindings(
    [finding('lump', 'firm', { side: 'left', clock: 3, size: 'pea', change: 'same', evaluated: true })],
    [baselineLump],
  ).level === 'soon',
);
check(
  'a smaller assessed lump is not treated as an urgent change',
  triageFindings(
    [finding('lump', 'soft', { side: 'left', clock: 3, size: 'pea', change: 'smaller', evaluated: true })],
    [finding('lump', 'soft', { side: 'left', clock: 3, size: 'grape', evaluated: true })],
  ).level !== 'urgent',
);
check('soon copy gives a timeframe', triageFindings([finding('lump', 'soft')]).timeframe === '1–2 weeks');

if (failures > 0) {
  console.error(`\n${failures} self-check triage check(s) failed.`);
  process.exit(1);
}
console.log('\nSelf-check triage is deterministic.');