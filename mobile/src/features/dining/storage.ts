import AsyncStorage from '@react-native-async-storage/async-storage';

import type { MealVisionItem } from '@/features/health/meal-vision';

const KEY = 'auxo.dining.v1.pending';

/**
 * Only the plate estimate and timing are kept. The before/after photos stay in
 * the camera cache and are deleted once the reading finishes.
 */
export interface DiningPending {
  version: 1;
  startedAt: string;
  meal: string;
  before: MealVisionItem[];
  reminderAt: string | null;
}

const isIso = (value: unknown): value is string =>
  typeof value === 'string' && Number.isFinite(new Date(value).getTime());

const item = (value: unknown): value is MealVisionItem => {
  if (!value || typeof value !== 'object') return false;
  const entry = value as Record<string, unknown>;
  const per100 = entry.per100 as Record<string, unknown> | undefined;
  return (
    typeof entry.name === 'string' &&
    entry.name.trim().length > 0 &&
    typeof entry.grams === 'number' &&
    Number.isFinite(entry.grams) &&
    entry.grams > 0 &&
    Boolean(per100) &&
    typeof per100?.calories === 'number' &&
    Number.isFinite(per100.calories)
  );
};

export const loadDiningPending = async (): Promise<DiningPending | null> => {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DiningPending> | null;
    if (!parsed || !isIso(parsed.startedAt) || typeof parsed.meal !== 'string') return null;
    const before = Array.isArray(parsed.before) ? parsed.before.filter(item) : [];
    return {
      version: 1,
      startedAt: parsed.startedAt,
      meal: parsed.meal,
      before,
      reminderAt: isIso(parsed.reminderAt) ? parsed.reminderAt : null,
    };
  } catch {
    return null;
  }
};

export const saveDiningPending = async (pending: DiningPending): Promise<void> => {
  await AsyncStorage.setItem(KEY, JSON.stringify(pending));
};

export const clearDiningPending = async (): Promise<void> => {
  await AsyncStorage.removeItem(KEY);
};
