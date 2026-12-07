import assert from 'node:assert/strict';

import {
  adjustEaten,
  applyEatenShare,
  comparePlates,
  lineFromFood,
  matchScore,
  mealNameFor,
  totalsForLines,
  type DiningLine,
} from './compare.ts';
import type { MealVisionItem } from '../health/meal-vision.ts';

const item = (name: string, grams: number, calories = 100): MealVisionItem => ({
  id: name,
  name,
  grams,
  per100: { calories, protein: 5, carbs: 10, fat: 3 },
});

const check = (name: string, run: () => void) => {
  run();
  console.log('ok   ', name);
};

check('same dish with a cooking word still matches', () => {
  assert.equal(matchScore('grilled chicken breast', 'chicken'), 1);
});

check('different dishes do not match', () => {
  assert.equal(matchScore('mashed potatoes', 'green salad'), 0);
});

check('a finished dish is fully eaten', () => {
  const [line] = comparePlates([item('rice', 180)], []);
  assert.equal(line.eatenGrams, 180);
  assert.equal(line.afterGrams, 0);
});

check('leftovers reduce the amount eaten', () => {
  const [line] = comparePlates([item('rice', 180)], [item('white rice', 60)]);
  assert.equal(line.eatenGrams, 120);
  assert.equal(line.afterGrams, 60);
});

check('a bigger after portion never becomes negative eating', () => {
  const [line] = comparePlates([item('rice', 100)], [item('rice', 150)]);
  assert.equal(line.eatenGrams, 0);
});

check('leftovers without a before match are ignored', () => {
  const lines = comparePlates([item('rice', 100)], [item('salad', 50)]);
  assert.equal(lines.length, 1);
  assert.equal(lines[0].eatenGrams, 100);
});

check('a share applies to every line', () => {
  const before = [item('rice', 100), item('chicken', 200)];
  const lines = applyEatenShare(comparePlates(before, []), 0.5);
  assert.deepEqual(lines.map((line) => line.eatenGrams), [50, 100]);
});

check('manual adjustment refuses negative food', () => {
  const [line] = comparePlates([item('rice', 100)], []);
  assert.equal(adjustEaten(line, 140).eatenGrams, 140);
  assert.equal(adjustEaten(line, -3).eatenGrams, 0);
});

check('a new food starts as a full portion', () => {
  const line = lineFromFood(item('salad', 100, 50));
  assert.equal(line.eatenGrams, 100);
  assert.equal(line.afterGrams, 0);
});

check('totals scale by what was eaten', () => {
  const lines: DiningLine[] = [
    { ...lineFromFood(item('rice', 100, 200)), eatenGrams: 50 },
    { ...lineFromFood(item('chicken', 100, 100)), eatenGrams: 100 },
  ];
  const totals = totalsForLines(lines);
  assert.equal(totals.calories, 200);
  assert.equal(totals.protein, 7.5);
});

check('the meal name stays short', () => {
  const lines = [lineFromFood(item('rice', 100)), lineFromFood(item('chicken', 100))];
  assert.equal(mealNameFor(lines), 'rice + chicken');
});

console.log('all dining checks passed');
