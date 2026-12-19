import { average, chronologicalGames } from './playerInsightsModel.js';

export const ADVANCED_WINDOWS = [20, 40, 60, 'season'];
const BLOCK_SIZE = 20;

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

function summarize(games) {
  let corsiFor = 0, corsiAgainst = 0, corsiGames = 0, reports = 0;
  const gamePdo = [];
  for (const { advancedStats: stats } of games) {
    if (!stats) continue;
    reports++;
    if (stats.corsiFor + stats.corsiAgainst > 0) {
      corsiFor += stats.corsiFor;
      corsiAgainst += stats.corsiAgainst;
      corsiGames++;
    }
    // The report has per-game PDO but no on-ice shots to pool shooting and save rates.
    if (Number.isFinite(stats.pdo)) gamePdo.push(stats.pdo);
  }
  // A sparse report must never put a single game's value back on the chart.
  return { count: games.length, reports, corsiFor, corsiAgainst, corsiGames, pdoGames: gamePdo.length,
    corsi: corsiGames > 1 ? 100 * corsiFor / (corsiFor + corsiAgainst) : null,
    pdo: gamePdo.length > 1 ? average(gamePdo) : null };
}

export function advancedTrendModel({ season, games }, window) {
  // Match the game log's NHL regular-season identifiers, including games after January 1.
  const currentSeason = new RegExp(`^${season.slice(0, 4)}02\\d{4}$`);
  const all = chronologicalGames(games.filter(game => currentSeason.test(game.gameId)));
  const selected = window === 'season' ? all : all.slice(-window);
  // Anchor every block to the latest appearance. Earlier leftovers count in the
  // summary only, so even the last game of a season can't create a tiny block.
  const blocks = [];
  for (let end = all.length; end >= BLOCK_SIZE; end -= BLOCK_SIZE) {
    const start = end - BLOCK_SIZE;
    blocks.unshift({ ...summarize(all.slice(start, end)), range: `${start + 1}–${end}`,
      firstDate: all[start].date, lastDate: all[end - 1].date });
  }
  const rows = window === 'season' ? blocks : blocks.slice(-window / BLOCK_SIZE);
  const seasonPdo = blocks.map(row => row.pdo).filter(Number.isFinite);
  // Use the same axes across ranges, scaled to the blocks actually plotted.
  const pdoDomain = { min: Math.max(0, Math.floor((Math.min(100, ...seasonPdo) - 2) / 5) * 5),
    max: Math.min(200, Math.ceil((Math.max(100, ...seasonPdo) + 2) / 5) * 5) };
  const seasonOffsets = blocks.flatMap(row => ['corsi', 'pdo'].map(metric =>
    advancedReferenceOffset(row[metric], metric))).filter(Number.isFinite);
  const comparisonExtent = Math.max(10, Math.ceil((Math.max(0, ...seasonOffsets.map(Math.abs)) + 2) / 5) * 5);
  return { rows, summary: summarize(selected), availableGames: all.length,
    limitedWindow: window !== 'season' && window > all.length,
    remainingGames: selected.length % BLOCK_SIZE,
    domains: { corsi: { min: 0, max: 100 }, pdo: pdoDomain,
      comparison: { min: -comparisonExtent, max: comparisonExtent } } };
}
