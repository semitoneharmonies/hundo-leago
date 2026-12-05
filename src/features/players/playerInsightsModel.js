export const INSIGHT_WINDOWS = [5, 10, 15, 25, 50, 'season'];

export const INSIGHT_METRICS = [
  { key: 'fantasyPoints', label: 'Fantasy points', shortLabel: 'FP' },
  { key: 'goals', label: 'Goals', shortLabel: 'Goals' },
  { key: 'assists', label: 'Assists', shortLabel: 'Assists' },
  { key: 'shotsOnGoal', label: 'Shots on goal', shortLabel: 'Shots' },
  { key: 'hits', label: 'Hits', shortLabel: 'Hits' },
  { key: 'blockedShots', label: 'Blocked shots', shortLabel: 'Blocks' },
];

export function metricValue(game, key) {
  const value = key === 'fantasyPoints' ? game.fantasyPointsHundredths
    : key === 'goals' || key === 'assists' ? game[key] : game.scoringStats?.[key];
  return Number.isFinite(value) ? value / (key === 'fantasyPoints' ? 100 : 1) : null;
}

export function average(values) {
  if (!values.length || values.some(value => !Number.isFinite(value))) return null;
  return values.reduce((total, value) => total + value, 0) / values.length;
}

export function chronologicalGames(games) {
  return [...games].sort((a, b) => a.startsAtMs - b.startsAtMs || a.gameId.localeCompare(b.gameId));
}

export function gamePage(games, requestedPage, pageSize = 10) {
  const newest = chronologicalGames(games).reverse();
  const lastPage = Math.max(0, Math.ceil(newest.length / pageSize) - 1);
  const page = Math.max(0, Math.min(requestedPage, lastPage));
  return { page, lastPage, rows: newest.slice(page * pageSize, (page + 1) * pageSize), total: newest.length };
}

export function trendModel(games, window, metric = 'fantasyPoints') {
  const all = chronologicalGames(games);
  const count = window === 'season' ? all.length : Math.min(window, all.length);
  const start = all.length - count;
  const values = all.map(game => metricValue(game, metric));
  const rows = all.slice(start).map((game, index) => {
    const absoluteIndex = start + index;
    return { game, value: values[absoluteIndex], rollingAverage: absoluteIndex >= 4
      ? average(values.slice(absoluteIndex - 4, absoluteIndex + 1)) : null };
  });
  const previous = window === 'season' || start < count || !count ? [] : all.slice(start - count, start);
  const currentAverage = average(rows.map(row => row.value));
  const previousAverage = previous.length === count && count > 0
    ? average(previous.map(game => metricValue(game, metric))) : null;
  const seasonAverage = average(values);
  const difference = currentAverage !== null && previousAverage !== null ? currentAverage - previousAverage : null;
  // A percentage from a zero or negative starting point is not a useful pace comparison.
  const percentageChange = difference !== null && previousAverage > 0 ? difference / previousAverage * 100 : null;
  const finite = values.filter(Number.isFinite);
  const minimum = Math.min(0, ...finite);
  const maximum = Math.max(0, ...finite);
  const magnitude = Math.max(Math.abs(minimum), Math.abs(maximum), 1);
  const step = magnitude > 20 ? 5 : magnitude > 10 ? 2 : 1;
  const domain = { min: Math.floor(minimum / step) * step, max: Math.ceil(maximum / step) * step || (minimum < 0 ? 0 : 1) };
  return { rows, previous, currentAverage, previousAverage, seasonAverage, difference, percentageChange, domain,
    availableGames: all.length, limitedWindow: window !== 'season' && window > all.length };
}

export function formatInsightNumber(value, digits = 2) {
  return Number.isFinite(value) ? value.toFixed(digits) : '—';
}

export function formatGameDate(date) {
  return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', timeZone: 'UTC' })
    .format(new Date(`${date}T12:00:00Z`));
}

export function opponentLabel(game) {
  return `${game.homeAway === 'home' ? 'vs' : '@'} ${game.opponent}`;
}
