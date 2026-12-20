import { average, chronologicalGames } from './playerInsightsModel.js';

export function advancedSeasonGames({ season, games }) {
  // NHL regular-season IDs keep the season's starting year even after January 1.
  const currentSeason = new RegExp(`^${season.slice(0, 4)}02\\d{4}$`);
  return chronologicalGames(games.filter(game => currentSeason.test(game.gameId)));
}

function total(games, key) {
  if (!games.length || !games.every(game => Number.isSafeInteger(game[key]))) return null;
  return games.reduce((sum, game) => sum + game[key], 0);
}

export function snapshotModel(games, start, end) {
  // Both handles are inclusive appearance numbers, starting at 1.
  const selected = games.slice(start - 1, end);
  const count = selected.length;
  const goals = total(selected, 'goals');
  const assists = total(selected, 'assists');
  const points = goals === null || assists === null ? null : goals + assists;
  const hundredths = total(selected, 'fantasyPointsHundredths');
  const fp = hundredths === null ? null : hundredths / 100;
  const fpg = hundredths === null ? null : hundredths / (100 * count);

  let corsiFor = 0, corsiAgainst = 0, corsiGames = 0, reports = 0;
  const gamePdo = [];
  for (const { advancedStats: stats } of selected) {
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
  return { count, goals, assists, points, fp, fpg, reports, corsiFor, corsiAgainst, corsiGames,
    corsi: corsiGames ? 100 * corsiFor / (corsiFor + corsiAgainst) : null,
    pdoGames: gamePdo.length, pdo: average(gamePdo) };
}
