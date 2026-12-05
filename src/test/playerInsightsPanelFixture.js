// Synthetic appearances for local verification; never a real player's game log.
export function createAdvancedStatsFixture(index, playerId) {
  const seed = [...String(playerId)].reduce((value, character) => (value * 31 + character.charCodeAt(0)) % 997, 0);
  const corsiFor = index % 10 === 0 || index === 2 ? 0 : 10 + (index * 7 + seed) % 31;
  const corsiAgainst = index % 10 === 0 ? 0 : 8 + (index * 11 + seed * 3) % 29;
  const onIceShootingPercentage = index % 9 === 0 ? null : 6 + (index * 3 + seed) % 12;
  const onIceSavePercentage = index % 11 === 0 ? null : 87 + (index * 7 + seed) % 10;
  return { corsiFor, corsiAgainst, corsiPercentage: corsiFor + corsiAgainst ? corsiFor / (corsiFor + corsiAgainst) * 100 : null,
    onIceShootingPercentage, onIceSavePercentage,
    pdo: onIceShootingPercentage === null || onIceSavePercentage === null ? null : onIceShootingPercentage + onIceSavePercentage,
    sourceUpdatedAtMs: Date.parse('2026-11-26T12:00:00Z') + index * 1000 };
}

export function createAdvancedCoverageFixture(games, expectedGames = games.length) {
  const sources = games.flatMap(game => game.advancedStats ? [game.advancedStats.sourceUpdatedAtMs] : []);
  const status = sources.length === expectedGames ? 'complete' : sources.length > 0 ? 'partial' : 'unavailable';
  return { scope: 'player-on-ice', strength: '5v5', status, expectedGames, availableGames: sources.length,
    sourceUpdatedAtMs: sources.length ? Math.min(...sources) : null,
    message: status === 'complete' ? null : 'Synthetic advanced statistics are missing for some games.' };
}

export function createPlayerInsightsFixture({ count = 25, playerId = '00000000-0000-4000-8000-000000000001',
  leagueId = '00000000-0000-4000-8000-000000000002', context = 'league' } = {}) {
  const start = Date.parse('2026-10-07T23:00:00Z');
  const games = Array.from({ length: count }, (_, index) => {
    const startsAtMs = start + index * 86_400_000;
    return { gameId: String(2026020001 + index), startsAtMs, date: new Date(startsAtMs).toISOString().slice(0, 10),
      team: 'VAN', opponent: ['EDM', 'SEA', 'CGY'][index % 3], homeAway: index % 2 ? 'away' : 'home',
      goals: index % 3, assists: index % 2, fantasyPointsHundredths: [-45, 125, 550, 310, 0][index % 5],
      scoringStats: { evenStrengthGoals: index % 3, powerPlayGoals: 0, shortHandedGoals: 0, gameWinningGoals: 0,
        primaryAssists: index % 2, secondaryAssists: 0, shotsOnGoal: index % 6, hits: index % 4, blockedShots: index % 3,
        takeaways: 1, giveaways: 2, penaltiesDrawn: 0, penaltiesTaken: 1 },
      advancedStats: createAdvancedStatsFixture(index, playerId) };
  }).reverse();
  return { playerId, ...(context === 'league' ? { leagueId } : {}), season: '20262027', timeZone: 'America/Vancouver',
    sourceUpdatedAtMs: start + count * 86_400_000,
    scoring: { context, label: context === 'league' ? 'Current league scoring' : 'Hundo Daily scoring', ruleVersion: 'test-rule', position: 'F' },
    coverage: { status: 'complete', expectedGames: count, returnedGames: count, message: null },
    advancedCoverage: createAdvancedCoverageFixture(games), games };
}
