import type { Finding, FindingKind, TriageLevel } from './types';

export interface FindingOption {
  value: string;
  label: string;
  hint: string;
  level: TriageLevel | null;
}

export interface FindingCategory {
  kind: FindingKind;
  title: string;
  prompt: string;
  options: FindingOption[];
  size: boolean;
}

const none = (hint = 'Nothing different from your normal.') => ({
  value: 'none',
  label: 'None',
  hint,
  level: null as TriageLevel | null,
});

/**
 * Every finding is chosen from this fixed list so the triage stays
 * deterministic. No free-text diagnosis, no model guessing.
 */
export const FINDING_CATEGORIES: FindingCategory[] = [
  {
    kind: 'lump',
    title: 'Lump or thickening',
    prompt: 'A new lump, a firm area, or tissue that feels different from the other side.',
    size: true,
    options: [
      none('No lump or thickening found.'),
      { value: 'soft', label: 'Soft', hint: 'Squishy, moves easily.', level: 'soon' },
      { value: 'firm', label: 'Firm', hint: 'Feels denser than the surrounding tissue.', level: 'soon' },
      { value: 'hard', label: 'Hard', hint: 'Hard and fixed, like a seed or stone.', level: 'soon' },
      { value: 'unsure', label: 'Not sure', hint: 'Something feels different but you cannot name it.', level: 'soon' },
    ],
  },
  {
    kind: 'pain',
    title: 'Pain',
    prompt: 'Pain in the breast or underarm, separate from your usual cycle.',
    size: false,
    options: [
      none('No breast or underarm pain.'),
      { value: 'mild', label: 'Mild', hint: 'Noticeable, not limiting.', level: 'discuss' },
      { value: 'moderate', label: 'Moderate', hint: 'Hard to ignore.', level: 'discuss' },
      { value: 'severe', label: 'Severe', hint: 'Stops you or wakes you up.', level: 'soon' },
    ],
  },
  {
    kind: 'tenderness',
    title: 'Tenderness',
    prompt: 'Soreness when you press, especially if it follows your cycle.',
    size: false,
    options: [
      none('No unusual soreness.'),
      { value: 'cyclical', label: 'Cyclical', hint: 'Both sides, before your period.', level: 'discuss' },
      { value: 'focal', label: 'One spot', hint: 'Sore in one specific place.', level: 'discuss' },
      { value: 'diffuse', label: 'All over', hint: 'Sore across the breast.', level: 'discuss' },
    ],
  },
  {
    kind: 'skin',
    title: 'Skin changes',
    prompt: 'Dimpling, puckering, redness, or an orange-peel texture.',
    size: false,
    options: [
      none('Skin looks and feels as usual.'),
      { value: 'dimpling', label: 'Dimpling', hint: 'A small dent or puckered patch.', level: 'urgent' },
      { value: 'redness', label: 'Redness', hint: 'A red area that is new or spreading.', level: 'soon' },
      { value: 'orange_peel', label: 'Orange peel', hint: 'Pitted, thickened skin.', level: 'urgent' },
      { value: 'rash', label: 'Rash', hint: 'Itchy or scaly skin.', level: 'soon' },
    ],
  },
  {
    kind: 'nipple',
    title: 'Nipple changes',
    prompt: 'Discharge, a new inversion, or crusting that was not there before.',
    size: false,
    options: [
      none('No nipple changes.'),
      { value: 'inversion', label: 'New inversion', hint: 'The nipple has turned inward recently.', level: 'soon' },
      { value: 'discharge_clear', label: 'Clear discharge', hint: 'Leaks without squeezing.', level: 'soon' },
      { value: 'discharge_bloody', label: 'Bloody discharge', hint: 'Blood or dark fluid from the nipple.', level: 'urgent' },
      { value: 'crusting', label: 'Crusting', hint: 'Flaky, itchy, or weeping skin on the nipple.', level: 'soon' },
    ],
  },
  {
    kind: 'swelling',
    title: 'Swelling',
    prompt: 'One breast looks or feels larger, or the skin is tighter.',
    size: false,
    options: [
      none('No new swelling.'),
      { value: 'yes', label: 'Yes', hint: 'One side is clearly different.', level: 'discuss' },
      { value: 'unsure', label: 'Not sure', hint: 'Something looks uneven.', level: 'discuss' },
    ],
  },
  {
    kind: 'underarm',
    title: 'Underarm lump',
    prompt: 'A lump or fullness in the armpit, on the same side as the breast.',
    size: false,
    options: [
      none('No underarm lump.'),
      { value: 'yes', label: 'Yes', hint: 'A lump or fullness is present.', level: 'soon' },
      { value: 'unsure', label: 'Not sure', hint: 'It feels different but you cannot tell.', level: 'soon' },
    ],
  },
];

export const CATEGORY_BY_KIND: Record<FindingKind, FindingCategory> = FINDING_CATEGORIES.reduce(
  (all, category) => ({ ...all, [category.kind]: category }),
  {} as Record<FindingKind, FindingCategory>,
);

export const emptyFinding = (kind: FindingKind): Finding => ({
  kind,
  value: 'none',
  side: null,
  clock: null,
  distance: null,
  size: null,
  change: null,
  evaluated: null,
  notes: '',
});

export const isAbnormal = (finding: Finding): boolean => finding.value !== 'none';

const SIZE_RANK: Record<string, number> = {
  pea: 1,
  grape: 2,
  walnut: 3,
  larger: 4,
  unsure: 5,
};

/** A location, size, or character change is treated as changed even if the user tapped Same. */
const changedFromBaseline = (current: Finding, prior: Finding): boolean => {
  if (current.value !== prior.value) return true;
  if (current.side && prior.side && current.side !== prior.side) return true;
  if (current.clock && prior.clock && current.clock !== prior.clock) return true;
  if (current.size && prior.size) {
    return (SIZE_RANK[current.size] ?? 0) > (SIZE_RANK[prior.size] ?? 0);
  }
  return false;
};

const RANK: Record<TriageLevel, number> = { routine: 0, discuss: 1, soon: 2, urgent: 3 };

const maxLevel = (a: TriageLevel, b: TriageLevel): TriageLevel => (RANK[a] >= RANK[b] ? a : b);

export interface TriageResult {
  level: TriageLevel;
  title: string;
  summary: string;
  timeframe: string;
}

const COPY: Record<TriageLevel, TriageResult> = {
  routine: {
    level: 'routine',
    title: 'No changes logged',
    summary:
      'Keep noticing what is normal for you. A clear check does not rule out cancer, so keep your screening schedule.',
    timeframe: 'Routine',
  },
  discuss: {
    level: 'discuss',
    title: 'Mention this at your next visit',
    summary:
      'Nothing here needs urgent care, but it is worth showing a clinician. If it grows, hardens, or lasts more than a few weeks, book sooner.',
    timeframe: 'Next few weeks',
  },
  soon: {
    level: 'soon',
    title: 'Book a clinician within 1–2 weeks',
    summary:
      'A new or persistent change should be examined in person. Most are not cancer, but this needs a clinical check.',
    timeframe: '1–2 weeks',
  },
  urgent: {
    level: 'urgent',
    title: 'See a clinician within 48 hours',
    summary:
      'Skin dimpling, an orange-peel texture, or bloody nipple discharge needs prompt attention. Contact your clinician now.',
    timeframe: 'Within 48 hours',
  },
};

const ROUTINE_WITH_FINDING: TriageResult = {
  level: 'routine',
  title: 'No new changes',
  summary:
    'What you logged matches your last check and has been clinician-checked. Keep your screening schedule; a clear check does not rule out cancer.',
  timeframe: 'Routine',
};

/**
 * Deterministic triage. The rule is conservative: a finding is never
 * downgraded just because it is unchanged, unless a clinician has already
 * assessed it and it is stable.
 */
export const triageFindings = (findings: Finding[], baseline: Finding[] = []): TriageResult => {
  const abnormal = findings.filter(isAbnormal);
  if (abnormal.length === 0) return COPY.routine;

  let level: TriageLevel = 'routine';

  for (const finding of abnormal) {
    const category = CATEGORY_BY_KIND[finding.kind];
    const option = category?.options.find((item) => item.value === finding.value);
    const prior = baseline.find((item) => item.kind === finding.kind && isAbnormal(item));
    const changed = prior ? changedFromBaseline(finding, prior) : false;
    const stableAndAssessed =
      finding.evaluated === true &&
      finding.change === 'same' &&
      !changed &&
      (finding.kind === 'lump' || finding.kind === 'underarm');
    if (stableAndAssessed) continue;

    let next: TriageLevel = option?.level ?? 'discuss';

    // A new or growing lump is never left at 'discuss', even if it feels soft.
    if (
      finding.kind === 'lump' &&
      (changed || (finding.change !== 'same' && finding.change !== 'smaller'))
    ) {
      next = maxLevel(next, 'soon');
    }
    // An unassessed lump is not reassured by time alone.
    if (finding.kind === 'lump' && finding.evaluated !== true) next = maxLevel(next, 'soon');
    if (finding.kind === 'underarm' && finding.evaluated !== true) next = maxLevel(next, 'soon');

    level = maxLevel(level, next);
  }

  if (level === 'routine' && abnormal.length > 0) return ROUTINE_WITH_FINDING;
  return COPY[level];
};

export const DISCLAIMER =
  'This check is not a diagnosis. It cannot rule out cancer, and it does not replace a clinical exam or mammogram.';

export const findingLabel = (finding: Finding): string => {
  const category = CATEGORY_BY_KIND[finding.kind];
  const option = category?.options.find((item) => item.value === finding.value);
  return option?.label ?? finding.value;
};