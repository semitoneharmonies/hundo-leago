import { ResponseContractError } from '../../shared/api/responseContracts.js';

const scoringKeys = [
  'evenStrengthGoals', 'powerPlayGoals', 'shortHandedGoals', 'gameWinningGoals',
  'primaryAssists', 'secondaryAssists', 'shotsOnGoal', 'hits', 'blockedShots',
  'takeaways', 'giveaways', 'penaltiesDrawn', 'penaltiesTaken',
];
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const count = value => Number.isSafeInteger(value) && value >= 0;
const timestamp = value => count(value) && value <= 8_640_000_000_000_000;
const text = value => typeof value === 'string' && value.trim().length > 0;
const team = value => typeof value === 'string' && /^[A-Z]{2,3}$/.test(value);

function date(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}

function validSeason(value) {
  return typeof value === 'string' && /^\d{8}$/.test(value) &&
    Number(value.slice(4)) === Number(value.slice(0, 4)) + 1;
}

function validateAdvancedInsights(data, invalid) {
  if (!Object.hasOwn(data, 'advancedCoverage')) {
    if (data.games.some(game => Object.hasOwn(game, 'advancedStats'))) {
      invalid('The player advanced statistics are missing their coverage details.');
    }
    return;
  }
  const coverage = data.advancedCoverage;
  if (!record(coverage) || coverage.scope !== 'player-on-ice' || coverage.strength !== '5v5' ||
      !['complete', 'partial', 'unavailable'].includes(coverage.status) ||
      coverage.expectedGames !== data.coverage.expectedGames || !count(coverage.availableGames) ||
      !(coverage.sourceUpdatedAtMs === null || timestamp(coverage.sourceUpdatedAtMs)) ||
      (coverage.status === 'complete' ? coverage.message !== null : !text(coverage.message))) {
    invalid('The player advanced statistics coverage is invalid.');
  }
  const percentage = (value, maximum = 100) => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= maximum;
  const nullablePercentage = (value, maximum) => value === null || percentage(value, maximum);
  const sources = [];
  for (const game of data.games) {
    const stats = game.advancedStats;
    if (stats === null) continue;
    if (!record(stats) || !count(stats.corsiFor) || !count(stats.corsiAgainst) ||
        !Number.isSafeInteger(stats.corsiFor + stats.corsiAgainst) ||
        !nullablePercentage(stats.corsiPercentage) || !nullablePercentage(stats.onIceShootingPercentage) ||
        !nullablePercentage(stats.onIceSavePercentage) || !nullablePercentage(stats.pdo, 200) ||
        !timestamp(stats.sourceUpdatedAtMs)) {
      invalid('A player advanced statistics row is invalid.');
    }
    const attempts = stats.corsiFor + stats.corsiAgainst;
    if (attempts === 0 ? stats.corsiPercentage !== null :
      stats.corsiPercentage === null || Math.abs(stats.corsiPercentage - stats.corsiFor / attempts * 100) > 1e-8) {
      invalid('A player Corsi percentage does not match its attempt counts.');
    }
    const hasPdoComponents = stats.onIceShootingPercentage !== null && stats.onIceSavePercentage !== null;
    // NHL report fractions have three decimal places; component truncation can differ from reported PDO.
    if (hasPdoComponents ? stats.pdo === null ||
        Math.abs(stats.pdo - stats.onIceShootingPercentage - stats.onIceSavePercentage) > 0.21 + Number.EPSILON * 200 :
      stats.pdo !== null) {
      invalid('A player PDO value does not match its shooting and save percentages.');
    }
    sources.push(stats.sourceUpdatedAtMs);
  }
  const expectedStatus = data.coverage.status === 'unavailable' ? 'unavailable' :
    sources.length === data.games.length ? 'complete' : sources.length > 0 ? 'partial' : 'unavailable';
  if (coverage.availableGames !== sources.length || coverage.status !== expectedStatus ||
      coverage.sourceUpdatedAtMs !== (sources.length ? Math.min(...sources) : null)) {
    invalid('The player advanced statistics coverage does not match the available games.');
  }
}

export function validatePlayerInsights(data, { context = 'league', leagueId, playerId } = {}) {
  const invalid = message => { throw new ResponseContractError(message); };
  if (!['league', 'daily'].includes(context) || !record(data) ||
      data.playerId !== String(playerId) || !validSeason(data.season) ||
      !(data.sourceUpdatedAtMs === null || timestamp(data.sourceUpdatedAtMs)) ||
      !record(data.scoring) || data.scoring.context !== context ||
      !['F', 'D'].includes(data.scoring.position) || !text(data.scoring.label) || !text(data.scoring.ruleVersion) ||
      (context === 'league' ? data.leagueId !== leagueId || !text(leagueId) :
        Object.hasOwn(data, 'leagueId') || !/^\d+$/.test(data.playerId))) {
    invalid('The player game log is invalid or belongs to another scoring context.');
  }
  try {
    if (!text(data.timeZone)) throw new Error('Missing time zone');
    new Intl.DateTimeFormat('en-CA', { timeZone: data.timeZone }).format(0);
  } catch {
    invalid('The player game log time zone is invalid.');
  }
  const coverage = data.coverage;
  if (!record(coverage) || !['complete', 'unavailable'].includes(coverage.status) ||
      !(coverage.expectedGames === null || count(coverage.expectedGames)) || !count(coverage.returnedGames) ||
      !(coverage.message === null || text(coverage.message)) || !Array.isArray(data.games) || data.games.length > 200 ||
      coverage.returnedGames !== data.games.length ||
      (coverage.status === 'complete' && coverage.expectedGames !== data.games.length) ||
      (coverage.status === 'unavailable' && (data.games.length !== 0 || !text(coverage.message)))) {
    invalid('The player game log coverage could not be verified.');
  }
  const gameIds = new Set();
  let previousStart = Infinity;
  for (const game of data.games) {
    if (!record(game) || !text(game.gameId) || gameIds.has(game.gameId) ||
        !timestamp(game.startsAtMs) || game.startsAtMs > previousStart || !date(game.date) ||
        !team(game.team) || !team(game.opponent) || game.team === game.opponent ||
        !['home', 'away'].includes(game.homeAway) || !count(game.goals) || !count(game.assists) ||
        !Number.isSafeInteger(game.fantasyPointsHundredths) || !record(game.scoringStats) ||
        Object.keys(game.scoringStats).length !== scoringKeys.length ||
        scoringKeys.some(key => !count(game.scoringStats[key]))) {
      invalid('A player game log row is invalid.');
    }
    const stats = game.scoringStats;
    if (game.goals !== stats.evenStrengthGoals + stats.powerPlayGoals + stats.shortHandedGoals ||
        game.assists !== stats.primaryAssists + stats.secondaryAssists || stats.gameWinningGoals > game.goals) {
      invalid('A player game log scoring breakdown is inconsistent.');
    }
    gameIds.add(game.gameId);
    previousStart = game.startsAtMs;
  }
  validateAdvancedInsights(data, invalid);
  return true;
}

export function playerInsightsQuery(httpClient, { context = 'league', leagueId, playerId, privacyEpoch = 0, userId = null } = {}) {
  const id = String(playerId);
  const daily = context === 'daily';
  return {
    queryKey: daily ? ['daily', userId, 'players', 'game-log', id, privacyEpoch]
      : ['league', leagueId, 'players', 'game-log', id, privacyEpoch],
    queryFn: async ({ signal }) => {
      if (!httpClient) throw new Error('Player game history is unavailable.');
      if (!['league', 'daily'].includes(context)) throw new Error('The player scoring context is invalid.');
      const scope = daily ? '/api/v1/daily' : `/api/v1/leagues/${encodeURIComponent(leagueId)}`;
      const expected = { context, leagueId, playerId: id };
      const response = await httpClient.request(`${scope}/players/${encodeURIComponent(id)}/game-log`, {
        authenticated: true, dataKind: 'object', signal,
        validateData: data => validatePlayerInsights(data, expected),
      });
      validatePlayerInsights(response.data, expected);
      return response.data;
    },
    staleTime: 0, gcTime: 0,
    meta: daily ? { private: true } : { private: true, leagueId },
  };
}
