import { describe, expect, it } from 'vitest';
import { createPlayerInsightsFixture } from '../../test/playerInsightsPanelFixture.js';
import { advancedSeasonGames, snapshotModel } from './playerAdvancedTrendsModel.js';

describe('player snapshot', () => {
  it('orders only regular-season appearances for the current NHL season across calendar years', () => {
    const data = createPlayerInsightsFixture({ count: 2 });
    const [later, earlier] = data.games;
    later.startsAtMs = Date.parse('2027-01-07T15:00:00Z');
    later.date = '2027-01-07';
    for (const gameId of ['2025020001', '2026010001', '2026030001', '2027020001']) {
      data.games.push({ ...later, gameId });
    }
    const before = structuredClone(data);
    expect(advancedSeasonGames(data)).toEqual([earlier, later]);
    expect(advancedSeasonGames({ ...data, season: '20272028' }).map(game => game.gameId)).toEqual(['2027020001']);
    expect(data).toEqual(before);
  });

  it.each([
    [1, 37, 36, 18, 66.60, 1.80],
    [18, 37, 20, 10, 37.60, 1.88],
    [5, 21, 18, 8, 27.75, 27.75 / 17],
    [37, 37, 0, 0, 1.25, 1.25],
    [1, 1, 0, 0, -0.45, -0.45],
  ])('includes both endpoints of games %i through %i', (start, end, goals, assists, fp, fpg) => {
    const games = advancedSeasonGames(createPlayerInsightsFixture({ count: 37 }));
    expect(snapshotModel(games, start, end)).toMatchObject({
      count: end - start + 1, goals, assists, points: goals + assists, fp, fpg,
    });
  });

  it('uses the exact same historical slice for scoring and both advanced metrics', () => {
    const games = [
      { goals: 8, assists: 9, fantasyPointsHundredths: 9900, advancedStats: { corsiFor: 90, corsiAgainst: 10, pdo: 170 } },
      { goals: 0, assists: 1, fantasyPointsHundredths: 200, advancedStats: { corsiFor: 2, corsiAgainst: 0, pdo: 120 } },
      { goals: 1, assists: 0, fantasyPointsHundredths: 201, advancedStats: null },
      { goals: 0, assists: 0, fantasyPointsHundredths: -20, advancedStats: { corsiFor: 0, corsiAgainst: 18, pdo: 80 } },
      { goals: 0, assists: 0, fantasyPointsHundredths: 0, advancedStats: { corsiFor: 0, corsiAgainst: 0, pdo: null } },
      { goals: 3, assists: 2, fantasyPointsHundredths: 800, advancedStats: { corsiFor: 40, corsiAgainst: 10, pdo: 130 } },
    ];
    const before = structuredClone(games);
    expect(snapshotModel(games, 2, 5)).toEqual({
      count: 4, goals: 1, assists: 1, points: 2, fp: 3.81, fpg: 0.9525,
      reports: 3, corsiFor: 2, corsiAgainst: 18, corsiGames: 2, pdoGames: 2, corsi: 10, pdo: 100,
    });
    expect(games).toEqual(before);
  });

  it('distinguishes missing reports, zero attempts, unavailable PDO and real zero values', () => {
    const games = [
      { goals: 0, assists: 0, fantasyPointsHundredths: 0, advancedStats: { corsiFor: 0, corsiAgainst: 6, pdo: null } },
      { goals: 0, assists: 0, fantasyPointsHundredths: 0, advancedStats: { corsiFor: 0, corsiAgainst: 0, pdo: 0 } },
      { goals: 0, assists: 1, fantasyPointsHundredths: 200 },
    ];
    expect(snapshotModel(games, 1, 1)).toMatchObject({ fp: 0, fpg: 0, corsi: 0, pdo: null });
    expect(snapshotModel(games, 2, 2)).toMatchObject({ corsi: null, pdo: 0 });
    expect(snapshotModel(games, 3, 3)).toMatchObject({ points: 1, fp: 2, fpg: 2, reports: 0, corsi: null, pdo: null });
    expect(snapshotModel(games, 1, 3)).toMatchObject({ count: 3, reports: 2, corsiGames: 1, pdoGames: 1, corsi: 0, pdo: 0 });
  });

  it('preserves the precision of the supplied scoring context and never substitutes missing FP with zero', () => {
    const games = advancedSeasonGames(createPlayerInsightsFixture({ context: 'daily', count: 2 }));
    games[0].fantasyPointsHundredths = 10;
    games[1].fantasyPointsHundredths = 20;
    expect(snapshotModel(games, 1, 2)).toMatchObject({ fp: 0.3, fpg: 0.15 });
    games[1].fantasyPointsHundredths = null;
    expect(snapshotModel(games, 1, 2)).toMatchObject({ count: 2, fp: null, fpg: null });
    expect(snapshotModel([], 1, 1)).toMatchObject({ count: 0, fp: null, fpg: null, corsi: null, pdo: null });
  });
});
