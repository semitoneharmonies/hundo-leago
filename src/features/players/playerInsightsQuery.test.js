import { describe, expect, it, vi } from 'vitest';
import { ResponseContractError } from '../../shared/api/responseContracts.js';
import { createPlayerInsightsFixture as createBrowserFixture } from '../../test/playerInsightsFixture.js';
import { createAdvancedCoverageFixture, createAdvancedStatsFixture, createPlayerInsightsFixture as createPanelFixture } from '../../test/playerInsightsPanelFixture.js';
import { playerInsightsQuery, validatePlayerInsights } from './playerInsightsQuery.js';

const leagueId = 'league-a', playerId = 'player-a';
const expected = { context: 'league', leagueId, playerId };
const emptyStats = () => ({ evenStrengthGoals: 0, powerPlayGoals: 0, shortHandedGoals: 0, gameWinningGoals: 0,
  primaryAssists: 0, secondaryAssists: 0, shotsOnGoal: 0, hits: 0, blockedShots: 0,
  takeaways: 0, giveaways: 0, penaltiesDrawn: 0, penaltiesTaken: 0 });
function fixture(overrides = {}) {
  return {
    leagueId, playerId, season: '20262027', timeZone: 'America/Vancouver', sourceUpdatedAtMs: Date.parse('2026-11-22T12:00:00Z'),
    scoring: { context: 'league', label: 'Current league scoring', ruleVersion: 'expanded-2026-v1', position: 'F' },
    coverage: { status: 'complete', expectedGames: 2, returnedGames: 2, message: null },
    games: [
      { gameId: '2026020002', startsAtMs: Date.parse('2026-11-21T02:00:00Z'), date: '2026-11-20', team: 'VAN', opponent: 'SEA', homeAway: 'home', goals: 0, assists: 0, scoringStats: { ...emptyStats(), giveaways: 4 }, fantasyPointsHundredths: -40 },
      { gameId: '2026020001', startsAtMs: Date.parse('2026-11-19T02:00:00Z'), date: '2026-11-18', team: 'VAN', opponent: 'CGY', homeAway: 'away', goals: 1, assists: 0, scoringStats: { ...emptyStats(), evenStrengthGoals: 1, shotsOnGoal: 3 }, fantasyPointsHundredths: 360 },
    ], ...overrides,
  };
}

function advancedFixture() {
  const data = fixture();
  data.games.forEach((game, index) => { game.advancedStats = createAdvancedStatsFixture(index + 1, playerId); });
  data.advancedCoverage = createAdvancedCoverageFixture(data.games);
  return data;
}

describe('player insight response contract', () => {
  it('accepts negative official FP, complete empty seasons, and explicitly unavailable coverage', () => {
    expect(validatePlayerInsights(fixture(), expected)).toBe(true);
    expect(validatePlayerInsights(fixture({ games: [], coverage: { status: 'complete', expectedGames: 0, returnedGames: 0, message: null } }), expected)).toBe(true);
    expect(validatePlayerInsights(fixture({ games: [], sourceUpdatedAtMs: null, coverage: { status: 'unavailable', expectedGames: null, returnedGames: 0, message: 'Complete game data is not yet available.' } }), expected)).toBe(true);
  });

  it.each([
    ['another league', data => { data.leagueId = 'league-b'; }],
    ['another player', data => { data.playerId = 'player-b'; }],
    ['another scoring context', data => { data.scoring.context = 'daily'; }],
    ['invalid season', data => { data.season = '20262029'; }],
    ['invalid zone', data => { data.timeZone = 'Not/AZone'; }],
    ['invalid calendar day', data => { data.games[0].date = '2026-02-30'; }],
    ['unknown home/away', data => { data.games[0].homeAway = 'neutral'; }],
    ['fractional FP hundredths', data => { data.games[0].fantasyPointsHundredths = 1.5; }],
    ['missing stats', data => { delete data.games[0].scoringStats.blockedShots; }],
    ['inconsistent goals', data => { data.games[0].goals = 1; }],
    ['inconsistent assists', data => { data.games[0].assists = 1; }],
    ['duplicate games', data => { data.games[1].gameId = data.games[0].gameId; }],
    ['out-of-order games', data => { data.games.reverse(); }],
    ['a partial season marked complete', data => { data.coverage.expectedGames = 3; }],
    ['rows disguised as unavailable', data => { data.coverage.status = 'unavailable'; data.coverage.message = 'Missing data'; }],
    ['unavailable without explanation', data => { data.games = []; data.coverage = { status: 'unavailable', expectedGames: null, returnedGames: 0, message: null }; }],
  ])('rejects %s', (_name, mutate) => {
    const data = fixture(); mutate(data);
    expect(() => validatePlayerInsights(data, expected)).toThrow(ResponseContractError);
  });

  it('binds Daily reads to the NHL string identity and excludes league identity', () => {
    const data = fixture({ playerId: '8478402', scoring: { context: 'daily', label: 'Hundo Daily scoring', ruleVersion: 'expanded-2026-v1', position: 'F' } });
    delete data.leagueId;
    const dailyExpected = { context: 'daily', playerId: '8478402' };
    expect(validatePlayerInsights(data, dailyExpected)).toBe(true);
    expect(() => validatePlayerInsights({ ...data, leagueId: null }, dailyExpected)).toThrow(ResponseContractError);
    expect(() => validatePlayerInsights({ ...data, playerId: 8478402 }, dailyExpected)).toThrow(ResponseContractError);
  });
});

describe('player on-ice advanced statistics contract', () => {
  it('accepts complete and partial coverage while preserving legitimate zero values and gaps', () => {
    const data = advancedFixture();
    expect(validatePlayerInsights(data, expected)).toBe(true);
    expect(data.games[1].advancedStats.corsiPercentage).toBe(0);
    data.games[0].advancedStats = { corsiFor: 0, corsiAgainst: 0, corsiPercentage: null,
      onIceShootingPercentage: null, onIceSavePercentage: null, pdo: null, sourceUpdatedAtMs: 1000 };
    data.advancedCoverage = createAdvancedCoverageFixture(data.games);
    expect(validatePlayerInsights(data, expected)).toBe(true);
    data.games[0].advancedStats = null;
    data.advancedCoverage = createAdvancedCoverageFixture(data.games);
    expect(data.advancedCoverage.status).toBe('partial');
    expect(validatePlayerInsights(data, expected)).toBe(true);
  });

  it('accepts provider rounding in PDO, and zero shooting/save percentages without inventing a gap', () => {
    const data = advancedFixture();
    Object.assign(data.games[0].advancedStats, { onIceShootingPercentage: 27.2, onIceSavePercentage: 100, pdo: 127.4 });
    Object.assign(data.games[1].advancedStats, { onIceShootingPercentage: 0, onIceSavePercentage: 0, pdo: 0 });
    expect(validatePlayerInsights(data, expected)).toBe(true);
  });

  it('keeps FP usable when all advanced reports are unavailable or an older backend omits them', () => {
    const data = advancedFixture();
    data.games.forEach(game => { game.advancedStats = null; });
    data.advancedCoverage = createAdvancedCoverageFixture(data.games);
    expect(validatePlayerInsights(data, expected)).toBe(true);
    delete data.advancedCoverage;
    data.games.forEach(game => { delete game.advancedStats; });
    expect(validatePlayerInsights(data, expected)).toBe(true);
    expect(data.games[0].fantasyPointsHundredths).toBe(-40);
  });

  it.each([null, 18])('uses official expected appearances %s when the FP log is unavailable', expectedGames => {
    const data = fixture({ games: [], coverage: { status: 'unavailable', expectedGames, returnedGames: 0, message: 'Game log unavailable.' },
      advancedCoverage: createAdvancedCoverageFixture([], expectedGames) });
    expect(data.advancedCoverage.status).toBe('unavailable');
    expect(validatePlayerInsights(data, expected)).toBe(true);
  });

  it('accepts verified zero appearances with complete empty coverage and no source timestamp', () => {
    const data = createPanelFixture({ count: 0, leagueId, playerId });
    expect(validatePlayerInsights(data, expected)).toBe(true);
    expect(data.advancedCoverage).toMatchObject({ status: 'complete', availableGames: 0, sourceUpdatedAtMs: null });
  });

  it.each([
    ['report rows without coverage', data => { delete data.advancedCoverage; }],
    ['coverage without a row field', data => { delete data.games[0].advancedStats; }],
    ['team-wide scope', data => { data.advancedCoverage.scope = 'team'; }],
    ['all-strength results', data => { data.advancedCoverage.strength = 'all'; }],
    ['an incorrect expected game count', data => { data.advancedCoverage.expectedGames = 3; }],
    ['an incorrect available game count', data => { data.advancedCoverage.availableGames = 1; }],
    ['partial reports marked complete', data => { data.games[0].advancedStats = null; }],
    ['complete reports marked unavailable', data => { data.advancedCoverage.status = 'unavailable'; data.advancedCoverage.message = 'Missing'; }],
    ['partial reports without explanation', data => { data.games[0].advancedStats = null; data.advancedCoverage = createAdvancedCoverageFixture(data.games); data.advancedCoverage.message = null; }],
    ['a stale or incorrect aggregate source time', data => { data.advancedCoverage.sourceUpdatedAtMs -= 1; }],
    ['a missing source time', data => { data.games[0].advancedStats.sourceUpdatedAtMs = null; }],
    ['negative attempts', data => { data.games[0].advancedStats.corsiFor = -1; }],
    ['fractional attempts', data => { data.games[0].advancedStats.corsiAgainst = 1.5; }],
    ['unsafe attempt totals', data => { data.games[0].advancedStats.corsiFor = Number.MAX_SAFE_INTEGER; }],
    ['fraction units for Corsi', data => { data.games[0].advancedStats.corsiPercentage /= 100; }],
    ['a Corsi percentage inconsistent with attempts', data => { data.games[0].advancedStats.corsiPercentage += 0.01; }],
    ['null Corsi with attempts', data => { data.games[0].advancedStats.corsiPercentage = null; }],
    ['zero Corsi without attempts', data => { Object.assign(data.games[0].advancedStats, { corsiFor: 0, corsiAgainst: 0, corsiPercentage: 0 }); }],
    ['shooting percentage above 100', data => { data.games[0].advancedStats.onIceShootingPercentage = 101; }],
    ['negative save percentage', data => { data.games[0].advancedStats.onIceSavePercentage = -0.1; }],
    ['non-finite percentage', data => { data.games[0].advancedStats.onIceSavePercentage = NaN; }],
    ['a missing percentage', data => { delete data.games[0].advancedStats.onIceShootingPercentage; }],
    ['PDO above 200', data => { data.games[0].advancedStats.pdo = 201; }],
    ['PDO with missing components', data => { data.games[0].advancedStats.onIceShootingPercentage = null; }],
    ['null PDO with valid components', data => { data.games[0].advancedStats.pdo = null; }],
    ['PDO beyond provider rounding tolerance', data => { data.games[0].advancedStats.pdo += 0.22; }],
  ])('rejects %s', (_name, mutate) => {
    const data = advancedFixture(); mutate(data);
    expect(() => validatePlayerInsights(data, expected)).toThrow(ResponseContractError);
  });

  it('keeps synthetic teammate on-ice results distinct and validates both shared fixtures', () => {
    const first = createPanelFixture({ leagueId, playerId: '8478402' });
    const second = createPanelFixture({ leagueId, playerId: '8477934' });
    expect(first.games[0].team).toBe(second.games[0].team);
    expect(first.games[0].advancedStats).not.toEqual(second.games[0].advancedStats);
    expect(validatePlayerInsights(first, { ...expected, playerId: first.playerId })).toBe(true);
    expect(validatePlayerInsights(second, { ...expected, playerId: second.playerId })).toBe(true);
    expect(first.games.some(game => game.advancedStats.corsiPercentage === null && game.advancedStats.pdo === null)).toBe(true);
    expect(first.games.some(game => game.advancedStats.corsiPercentage === 0)).toBe(true);
    const browser = createBrowserFixture();
    expect(validatePlayerInsights(browser.log(), { context: 'league', leagueId: browser.leagueCard.leagueId, playerId: browser.leagueCard.playerId })).toBe(true);
    expect(validatePlayerInsights(browser.log('daily'), { context: 'daily', playerId: browser.dailyCard.playerId })).toBe(true);
  });
});

describe('player insight queries', () => {
  it('makes an authenticated read with abort signal and validates even stub client responses', async () => {
    const data = fixture(), request = vi.fn(async () => ({ data }));
    const query = playerInsightsQuery({ request }, expected), signal = new AbortController().signal;
    await expect(query.queryFn({ signal })).resolves.toBe(data);
    expect(request).toHaveBeenCalledWith('/api/v1/leagues/league-a/players/player-a/game-log', expect.objectContaining({ authenticated: true, dataKind: 'object', signal, validateData: expect.any(Function) }));
    expect(request.mock.calls[0][1]).not.toHaveProperty('method');
    expect(request.mock.calls[0][1]).not.toHaveProperty('body');
    request.mockResolvedValue({ data: { ...data, leagueId: 'league-b' } });
    await expect(query.queryFn({ signal })).rejects.toThrow(ResponseContractError);
    expect(query).toMatchObject({ staleTime: 0, gcTime: 0, meta: { private: true, leagueId } });
  });

  it('separates leagues, Daily accounts, players and authorization epochs in query keys', () => {
    const key = options => playerInsightsQuery(null, options).queryKey;
    expect(key(expected)).not.toEqual(key({ ...expected, leagueId: 'league-b' }));
    expect(key(expected)).not.toEqual(key({ ...expected, privacyEpoch: 1 }));
    expect(key(expected)).not.toEqual(key({ ...expected, playerId: 'player-b' }));
    const daily = { context: 'daily', playerId: '8478402', userId: 'user-a' };
    expect(key(daily)).not.toEqual(key({ ...daily, userId: 'user-b' }));
    expect(key(daily)).not.toEqual(key({ ...daily, privacyEpoch: 1 }));
    expect(key(daily)).not.toEqual(key({ ...expected, playerId: '8478402' }));
  });

  it('uses the Daily namespace without a league and preserves request failures', async () => {
    const data = fixture({ playerId: '8478402', scoring: { context: 'daily', label: 'Hundo Daily scoring', ruleVersion: 'expanded-2026-v1', position: 'F' } });
    delete data.leagueId;
    const request = vi.fn(async () => ({ data }));
    const query = playerInsightsQuery({ request }, { context: 'daily', playerId: '8478402', userId: 'user-a' });
    await query.queryFn({ signal: undefined });
    expect(request.mock.calls[0][0]).toBe('/api/v1/daily/players/8478402/game-log');
    expect(query.meta).toEqual({ private: true });
    const denied = new Error('Access denied');request.mockRejectedValue(denied);
    await expect(query.queryFn({ signal: undefined })).rejects.toBe(denied);
  });
});
