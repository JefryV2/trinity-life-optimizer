import type { SelfCheckSettings } from './types';

const atHour = (date: Date, hour: number): Date => {
  const next = new Date(date);
  next.setHours(hour, 0, 0, 0);
  return next;
};

const addDays = (date: Date, days: number): Date => {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
};

const addMonths = (date: Date, months: number, day: number, hour: number): Date => {
  const year = date.getFullYear();
  const month = date.getMonth() + months;
  const lastDay = new Date(year, month + 1, 0).getDate();
  return new Date(year, month, Math.min(day, lastDay), hour, 0, 0, 0);
};

/**
 * A premenopausal check is easiest 3–7 days after the period ends, when the
 * breast is least tender. Postmenopausal and irregular cycles fall back to a
 * fixed day of the month.
 */
export const nextCheckDates = ({
  settings,
  lastPeriodEnd,
  now = new Date(),
  count = 6,
}: {
  settings: Pick<SelfCheckSettings, 'anchor' | 'day' | 'hour'>;
  lastPeriodEnd?: string | null;
  now?: Date;
  count?: number;
}): Date[] => {
  if (settings.anchor === 'cycle' && lastPeriodEnd) {
    const end = new Date(`${lastPeriodEnd}T12:00:00`);
    if (Number.isFinite(end.getTime())) {
      let next = atHour(addDays(end, 4), settings.hour);
      while (next.getTime() <= now.getTime()) next = addDays(next, 28);
      return Array.from({ length: count }, (_value, index) => addDays(next, index * 28));
    }
  }

  let first = new Date(now.getFullYear(), now.getMonth(), settings.day, settings.hour, 0, 0, 0);
  if (first.getTime() <= now.getTime()) first = addMonths(first, 1, settings.day, settings.hour);
  return Array.from({ length: count }, (_value, index) =>
    addMonths(first, index, settings.day, settings.hour),
  );
};

export const nextCheckLabel = (date: Date): string =>
  date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });