export const VANCOUVER_TIME_ZONE = 'America/Vancouver';
export const VANCOUVER_TIME_LABEL = 'Vancouver, BC';
export const PERMANENT_PACIFIC_FROM_MS = Date.parse('2026-03-08T10:00:00Z');

// Vancouver retains UTC−7 from this transition. Use a fixed IANA offset after
// it so older browser timezone databases cannot reintroduce winter clock changes.
// Earlier instants and explicitly selected non-Vancouver zones retain their rules.
export function effectiveTimeZone(value, timeZone = VANCOUVER_TIME_ZONE) {
  const timestamp = value instanceof Date ? value.getTime() : Number(value);
  return timeZone === VANCOUVER_TIME_ZONE && timestamp >= PERMANENT_PACIFIC_FROM_MS
    ? 'Etc/GMT+7' : timeZone;
}

// Same format/formatToParts call shape as the Intl formatters used by screens;
// the effective zone is chosen for each instant, including historical ranges.
export function dateTimeFormatter(locale = 'en-CA', options = {}) {
  const timeZone = options.timeZone ?? VANCOUVER_TIME_ZONE;
  const historical = new Intl.DateTimeFormat(locale, { ...options, timeZone });
  const permanent = timeZone === VANCOUVER_TIME_ZONE
    ? new Intl.DateTimeFormat(locale, { ...options, timeZone: 'Etc/GMT+7' }) : historical;
  const formatter = value => effectiveTimeZone(value, timeZone) === 'Etc/GMT+7' ? permanent : historical;
  return {
    format: (value = Date.now()) => formatter(value).format(value),
    formatToParts: (value = Date.now()) => formatter(value).formatToParts(value),
  };
}

export function formatDateTime(value, options = { dateStyle: 'medium', timeStyle: 'short' }, locale = 'en-CA') {
  if (value === null || value === undefined || value === '') return 'Time unavailable';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return 'Time unavailable';
  return dateTimeFormatter(locale, options).format(date);
}

export function vancouverDateKey(value = Date.now()) {
  const parts = Object.fromEntries(dateTimeFormatter('en-CA', {
    year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(value).map(({ type, value: part }) => [type, part]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}
