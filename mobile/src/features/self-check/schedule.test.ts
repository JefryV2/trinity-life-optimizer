import { nextCheckDates } from './schedule.ts';

let failures = 0;
const check = (name: string, actual: unknown, expected: unknown) => {
  const pass = JSON.stringify(actual) === JSON.stringify(expected);
  if (!pass) failures += 1;
  console.log(`${pass ? 'ok  ' : 'FAIL'}  ${name}`);
  if (!pass) console.log(`      expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
};

const parts = (date: Date) => [
  date.getFullYear(),
  date.getMonth() + 1,
  date.getDate(),
  date.getHours(),
  date.getMinutes(),
];

const settings = { anchor: 'cycle' as const, day: 1, hour: 20 };

const first = nextCheckDates({
  settings,
  lastPeriodEnd: '2026-11-10',
  now: new Date(2026, 10, 12, 9, 0, 0),
  count: 1,
})[0];
check('cycle anchor is four days after the period ends', parts(first), [2026, 11, 14, 20, 0]);

const rolled = nextCheckDates({
  settings,
  lastPeriodEnd: '2026-11-10',
  now: new Date(2026, 10, 20, 9, 0, 0),
  count: 2,
});
check('a passed window rolls forward by 28 days', parts(rolled[0]), [2026, 12, 12, 20, 0]);
check('cycle dates stay 28 days apart', parts(rolled[1]), [2027, 1, 9, 20, 0]);

const fixed = nextCheckDates({
  settings: { anchor: 'fixed', day: 1, hour: 20 },
  now: new Date(2026, 10, 26, 9, 0, 0),
  count: 2,
});
check('fixed day moves to next month when passed', parts(fixed[0]), [2026, 12, 1, 20, 0]);
check('fixed day repeats monthly', parts(fixed[1]), [2027, 1, 1, 20, 0]);

const today = nextCheckDates({
  settings: { anchor: 'fixed', day: 1, hour: 20 },
  now: new Date(2026, 10, 1, 9, 0, 0),
  count: 1,
})[0];
check('today is used when the hour has not passed', parts(today), [2026, 11, 1, 20, 0]);

const fallback = nextCheckDates({
  settings,
  lastPeriodEnd: 'not-a-date',
  now: new Date(2026, 10, 26, 9, 0, 0),
  count: 1,
})[0];
check('an invalid period date falls back to the fixed day', parts(fallback), [2026, 12, 1, 20, 0]);

const six = nextCheckDates({ settings, lastPeriodEnd: '2026-11-10', now: new Date(2026, 10, 12), count: 6 });
check('six reminders are scheduled', six.length, 6);

if (failures > 0) {
  console.error(`${failures} schedule check(s) failed`);
  process.exit(1);
}
console.log('Reminder dates are stable.');
