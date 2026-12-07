import type { MealVisionItem } from '@/features/health/meal-vision';

/**
 * A dining check compares the plate before the meal with what is left after.
 * Camera estimates are rough, so every number stays editable and the result is
 * never treated as a measurement.
 */

export interface DiningLine {
  id: string;
  name: string;
  beforeGrams: number;
  afterGrams: number | null;
  eatenGrams: number;
  per100: MealVisionItem['per100'];
  confidence?: number;
  /** True when the line was added by hand, not read from a before plate. */
  manual?: boolean;
}

const STOP_WORDS = new Set([
  'a',
  'and',
  'baked',
  'boiled',
  'brown',
  'fried',
  'fresh',
  'grilled',
  'large',
  'mixed',
  'of',
  'plain',
  'roasted',
  'side',
  'small',
  'steamed',
  'the',
  'white',
  'with',
]);

const words = (name: string): Set<string> =>
  new Set(
    name
      .toLowerCase()
      .replace(/[^a-z0-9 ]/g, ' ')
      .split(/\s+/)
      .filter((word) => word.length > 2 && !STOP_WORDS.has(word)),
  );

/** 0 means unrelated; 1 means the same dish with different wording. */
export const matchScore = (left: string, right: string): number => {
  const a = words(left);
  const b = words(right);
  if (a.size === 0 || b.size === 0) return left.trim().toLowerCase() === right.trim().toLowerCase() ? 1 : 0;
  const shared = [...a].filter((word) => b.has(word)).length;
  if (shared === 0) return 0;
  return shared / Math.min(a.size, b.size);
};

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const round = (value: number) => Math.round(value);

const lineFor = (
  item: MealVisionItem,
  beforeGrams: number,
  afterGrams: number | null,
  eatenGrams: number,
): DiningLine => ({
  id: item.id,
  name: item.name,
  beforeGrams: round(beforeGrams),
  afterGrams: afterGrams === null ? null : round(afterGrams),
  eatenGrams: round(clamp(eatenGrams, 0, beforeGrams)),
  per100: item.per100,
  confidence: item.confidence,
});

/**
 * Match each before item to at most one leftover item. A dish that disappeared
 * is treated as finished; a leftover without a matching before item is ignored
 * because it may belong to someone else at the table.
 */
export const comparePlates = (
  before: MealVisionItem[],
  after: MealVisionItem[],
): DiningLine[] => {
  const unused = [...after];
  return before.map((item) => {
    let bestIndex = -1;
    let bestScore = 0.5;
    unused.forEach((candidate, index) => {
      const score = matchScore(item.name, candidate.name);
      if (score >= bestScore) {
        bestScore = score;
        bestIndex = index;
      }
    });

    if (bestIndex < 0) {
      return lineFor(item, item.grams, 0, item.grams);
    }

    const [matched] = unused.splice(bestIndex, 1);
    return lineFor(item, item.grams, matched.grams, item.grams - matched.grams);
  });
};

/** Fallback when the after photo cannot be read: a chosen share of each plate. */
export const applyEatenShare = (lines: DiningLine[], share: number): DiningLine[] => {
  const fraction = clamp(share, 0, 1);
  return lines.map((line) => ({
    ...line,
    afterGrams: null,
    eatenGrams: round(line.beforeGrams * fraction),
  }));
};

export const adjustEaten = (line: DiningLine, grams: number): DiningLine => ({
  ...line,
  eatenGrams: round(clamp(grams, 0, Math.max(line.beforeGrams, 2000))),
});

export const lineFromFood = (
  item: MealVisionItem,
  grams = 100,
): DiningLine => ({
  id: item.id,
  name: item.name,
  beforeGrams: grams,
  afterGrams: 0,
  eatenGrams: grams,
  per100: item.per100,
  confidence: item.confidence,
  manual: true,
});

export interface DiningTotals {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  sugar: number;
  sodium: number;
}

export const totalsForLines = (lines: DiningLine[]): DiningTotals =>
  lines.reduce(
    (sum, line) => {
      const factor = line.eatenGrams / 100;
      return {
        calories: sum.calories + line.per100.calories * factor,
        protein: sum.protein + line.per100.protein * factor,
        carbs: sum.carbs + line.per100.carbs * factor,
        fat: sum.fat + line.per100.fat * factor,
        fiber: sum.fiber + (line.per100.fiber ?? 0) * factor,
        sugar: sum.sugar + (line.per100.sugar ?? 0) * factor,
        sodium: sum.sodium + (line.per100.sodium ?? 0) * factor,
      };
    },
    { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, sugar: 0, sodium: 0 },
  );

export const mealNameFor = (lines: DiningLine[]): string =>
  lines
    .slice(0, 2)
    .map((line) => line.name)
    .join(' + ')
    .slice(0, 100) || 'Dining out';
