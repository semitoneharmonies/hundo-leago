import { SCORING_CATEGORIES } from '../shared/scoringCategories.js';
import { createCapOutlookFixture } from './capOutlookFixture.js';
import { createPlayerCardFixture } from './playerCardFixture.js';
import { createAdvancedCoverageFixture, createAdvancedStatsFixture } from './playerInsightsPanelFixture.js';

// Synthetic local data; never reads or writes a hosted API.
export function createPlayerInsightsFixture(count = 25) {
  const base = createCapOutlookFixture();
  const leagueCard = createPlayerCardFixture(base);
  const playerId = '8478402';
  const games = Array.from({ length: count }, (_, index) => {
    const scoringStats = Object.fromEntries(SCORING_CATEGORIES.map(({ key }) => [key, 0]));
    Object.assign(scoringStats, { evenStrengthGoals: index % 3, primaryAssists: index % 2,
      shotsOnGoal: 2 + index % 4, hits: index % 3, blockedShots: index % 2, giveaways: index % 2 });
    if (index === count - 1) {
      for (const key of Object.keys(scoringStats)) scoringStats[key] = 0;
      scoringStats.giveaways = 4;
    }
    const startsAtMs = Date.parse('2026-11-01T20:00:00Z') + index * 86400000;
    return { gameId: String(2026020100 + index), startsAtMs, date: new Date(startsAtMs).toISOString().slice(0, 10),
      team: 'EDM', opponent: ['VAN', 'CGY', 'SEA'][index % 3], homeAway: index % 2 ? 'away' : 'home',
      goals: scoringStats.evenStrengthGoals, assists: scoringStats.primaryAssists, scoringStats,
      fantasyPointsHundredths: SCORING_CATEGORIES.reduce((total, category) => total + scoringStats[category.key] * category.hundredths, 0),
      advancedStats: createAdvancedStatsFixture(index, playerId) };
  }).reverse();
  const statistics = { season: '20262027', gamesPlayed: games.length,
    goals: games.reduce((total, game) => total + game.goals, 0), assists: games.reduce((total, game) => total + game.assists, 0),
    fantasyPointsHundredths: games.reduce((total, game) => total + game.fantasyPointsHundredths, 0),
    sourceUpdatedAtMs: games[0].startsAtMs + 16 * 3600000 };
  leagueCard.statistics = statistics;
  leagueCard.value.fantasyPointsPerGame = statistics.fantasyPointsHundredths / 100 / games.length;
  const dailyCard = { context: 'daily', playerId, name: leagueCard.name, birthDate: leagueCard.birthDate,
    position: 'F', nhlTeam: 'EDM', appearance: leagueCard.appearance, injury: null, statistics,
    value: { fantasyPointsPerGame: leagueCard.value.fantasyPointsPerGame } };
  const dailyPlayer = { id: playerId, name: dailyCard.name, team: 'EDM', position: 'F', opponent: 'VAN', injury: null, seasonStatistics: statistics };
  function log(context = 'league') {
    return { ...(context === 'league' ? { leagueId: leagueCard.leagueId } : {}),
      playerId: context === 'daily' ? playerId : leagueCard.playerId, season: '20262027', timeZone: 'America/Vancouver',
      sourceUpdatedAtMs: statistics.sourceUpdatedAtMs,
      scoring: { context, label: context === 'daily' ? 'Hundo Daily scoring' : 'Current league scoring', ruleVersion: 'expanded-2026-v1', position: 'F' },
      coverage: { status: 'complete', expectedGames: games.length, returnedGames: games.length, message: null },
      advancedCoverage: createAdvancedCoverageFixture(games), games };
  }
  return { leagueCard, dailyCard, dailyPlayer, log };
}
