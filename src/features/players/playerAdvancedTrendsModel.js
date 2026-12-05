import { chronologicalGames } from './playerInsightsModel.js';

export function advancedMetricValue(game, metric) {
  const value = game.advancedStats?.[metric === 'corsi' ? 'corsiPercentage' : 'pdo'];
  return Number.isFinite(value) ? value : null;
}

export function advancedReferenceOffset(value, metric) {
  return Number.isFinite(value) ? value - (metric === 'corsi' ? 50 : 100) : null;
}

// Each run is independent: a missing report or undefined metric must leave a gap.
export function advancedLineSegments(values) {
  const segments = [];
  let current = [];
  values.forEach((value, index) => {
    if (Number.isFinite(value)) current.push({ index, value });
    else if (current.length) { segments.push(current); current = []; }
  });
  if (current.length) segments.push(current);
  return segments;
}

export function advancedTrendModel(games, window) {
  const all = chronologicalGames(games);
  const selected = window === 'season' ? all : all.slice(-window);
  const rows = selected.map(game => ({ game, corsi: advancedMetricValue(game, 'corsi'), pdo: advancedMetricValue(game, 'pdo') }));
  const seasonPdo = all.map(game => advancedMetricValue(game, 'pdo')).filter(Number.isFinite);
  // Keep the same PDO scale across windows; include 100 and every reported value.
  const pdoDomain = { min: Math.max(0, Math.floor((Math.min(100, ...seasonPdo) - 2) / 5) * 5),
    max: Math.min(200, Math.ceil((Math.max(100, ...seasonPdo) + 2) / 5) * 5) };
  const seasonOffsets = all.flatMap(game => ['corsi', 'pdo'].map(metric =>
    advancedReferenceOffset(advancedMetricValue(game, metric), metric))).filter(Number.isFinite);
  const comparisonExtent = Math.max(10, Math.ceil((Math.max(0, ...seasonOffsets.map(Math.abs)) + 2) / 5) * 5);
  return { rows, availableGames: all.length,
    limitedWindow: window !== 'season' && window > all.length,
    reportedGames: rows.filter(row => row.game.advancedStats != null).length,
    corsiValues: rows.filter(row => row.corsi !== null).length,
    pdoValues: rows.filter(row => row.pdo !== null).length,
    domains: { corsi: { min: 0, max: 100 }, pdo: pdoDomain,
      comparison: { min: -comparisonExtent, max: comparisonExtent } } };
}
