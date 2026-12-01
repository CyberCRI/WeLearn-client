export const secondsToMinAndHours = (seconds: number): string => {
  const modSec = seconds % 60;
  const minutes = Math.floor(seconds / 60);
  if (minutes === 0) return `${modSec}s`;
  if (minutes <= 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const modMin = minutes % 60;
  return `${hours}h${modMin.toString().padStart(2, '0')}m`;
};

// a calendar day (yyyy-mm-dd) in words, read as UTC so a timezone west of UTC does not show the
// day before
export const formatDay = (day: string, locale: string): string =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString(locale, { dateStyle: 'long', timeZone: 'UTC' });

// a date and time from the api. the api writes its timestamps without a timezone, in utc (the
// server's clock): read as local time, they would be off by the user's offset
export const parseApiDate = (value: string): Date =>
  new Date(/(z|[+-]\d{2}:?\d{2})$/i.test(value) ? value : `${value}Z`);

// the age buckets of a list of past items, newest first
export const AGE_GROUPS = ['today', 'week', 'month', 'older'] as const;
export type AgeGroup = (typeof AGE_GROUPS)[number];

const DAY_MS = 24 * 60 * 60 * 1000;

export const ageGroupOf = (date: Date, now = new Date()): AgeGroup => {
  const age = now.getTime() - date.getTime();
  if (age < DAY_MS && now.toDateString() === date.toDateString()) return 'today';
  if (age < 7 * DAY_MS) return 'week';
  if (age < 30 * DAY_MS) return 'month';
  return 'older';
};

// "now", "5 minutes ago", "2 hours ago" within a day, then the day and month
export const formatRelativeDate = (date: Date, locale: string, now = new Date()): string => {
  const minutes = Math.round((now.getTime() - date.getTime()) / 60000);
  const relative = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  // under a minute: "now" (a zero minute would read "this minute")
  if (minutes < 1) return relative.format(0, 'second');
  if (minutes < 60) return relative.format(-minutes, 'minute');
  if (minutes < 24 * 60) return relative.format(-Math.round(minutes / 60), 'hour');
  return date.toLocaleDateString(locale, { day: 'numeric', month: 'short' });
};
