import { describe, expect, it } from 'vitest';
import { advancedLineSegments, ADVANCED_WINDOWS, advancedReferenceOffset, advancedTrendModel } from './playerAdvancedTrendsModel.js';

function game(index, corsi, pdo, reported = true) {
  return { gameId: String(2026020000 + index), startsAtMs: index * 1000, advancedStats: reported
    ? { corsiFor: corsi ?? 0, corsiAgainst: corsi === null ? 0 : 100 - corsi, corsiPercentage: corsi, pdo } : null };
}

const games = (count, corsi = 50, pdo = 100, offset = 0) =>
  Array.from({ length: count }, (_, i) => game(i + offset + 1, corsi, pdo));
const model = (appearances, window = 'season') =>
  advancedTrendModel({ season: '20262027', games: appearances }, window);

describe('advanced player trend model', () => {
  it('aligns the two references while preserving true zero values and missing data', () => {
    expect(advancedReferenceOffset(60, 'corsi')).toBe(10);
    expect(advancedReferenceOffset(110, 'pdo')).toBe(10);
    expect(advancedReferenceOffset(50, 'corsi')).toBe(0);
    expect(advancedReferenceOffset(100, 'pdo')).toBe(0);
    expect(advancedReferenceOffset(0, 'corsi')).toBe(-50);
    expect(advancedReferenceOffset(0, 'pdo')).toBe(-100);
    for (const metric of ['corsi', 'pdo']) {
      for (const value of [null, undefined, NaN, Infinity, -Infinity]) {
        expect(advancedReferenceOffset(value, metric)).toBeNull();
      }
    }
  });

  it('counts full blocks backwards from the newest appearance with a separate whole-range summary', () => {
    const season = [...games(3, 0, 10), ...games(80, 50, 100, 3)].reverse();
    const before = structuredClone(season);
    expect(ADVANCED_WINDOWS).toEqual([20, 40, 60, 'season']);
    for (const [window, ranges] of [[20, ['64–83']], [40, ['44–63', '64–83']],
      [60, ['24–43', '44–63', '64–83']], ['season', ['4–23', '24–43', '44–63', '64–83']]]) {
      const result = model(season, window);
      expect(result.rows.map(row => row.range)).toEqual(ranges);
      for (const row of result.rows) expect(row).toMatchObject({ count: 20, corsi: 50, pdo: 100 });
      expect(result.summary.count).toBe(window === 'season' ? 83 : window);
      expect(result.remainingGames).toBe(window === 'season' ? 3 : 0);
    }
    expect(model(season).summary.corsi).toBeCloseTo(4000 / 83);
    expect(model(season).summary.pdo).toBeCloseTo(8030 / 83);
    expect(model(season, 60).summary).toMatchObject({ corsi: 50, pdo: 100 });
    expect(season).toEqual(before);
  });

  it('pools attempts, averages reported game PDO, counts zeros and keeps missing reports in place', () => {
    const season = [...games(20, 60, 110), ...games(20, 0, 0, 20)];
    season[20].advancedStats = { corsiFor: 200, corsiAgainst: 0, corsiPercentage: 100, pdo: 150 };
    season[21].advancedStats = null;
    season[22].advancedStats.pdo = null;
    const result = model(season, 20);
    expect(result.rows[0]).toMatchObject({ range: '21–40', count: 20, reports: 19, corsiGames: 19,
      pdoGames: 18, corsiFor: 200, corsiAgainst: 1800, corsi: 10, pdo: 150 / 18 });
    expect(result.summary).toMatchObject({ corsi: 10, pdo: 150 / 18 });
    expect(model(season).rows[0]).toMatchObject({ corsi: 60, pdo: 110 });
  });

  it('uses only regular-season appearances in the supplied NHL season, across calendar years', () => {
    const season = games(20);
    season[19].date = '2027-01-07';
    for (const gameId of ['2025020001', '2026010001', '2026030001', '2027020001']) {
      season.push({ ...game(21, 0, 0), gameId });
    }
    expect(model(season, 60)).toMatchObject({ availableGames: 20, limitedWindow: true,
      rows: [{ range: '1–20', lastDate: '2027-01-07', corsi: 50, pdo: 100 }] });
    expect(advancedTrendModel({ season: '20272028', games: season }, 'season').availableGames).toBe(1);
  });

  it('never plots incomplete blocks or a single available game, and keeps gaps independent', () => {
    for (const count of [0, 1, 19, 20, 21, 39, 40, 59, 60, 61, 81, 82, 84]) {
      const result = model(games(count));
      expect(result.rows).toHaveLength(Math.floor(count / 20));
      expect(result.summary.count).toBe(count);
    }
    const partial = games(20, null, 0);
    partial[0] = game(1, 50, 100);
    expect(model(partial, 40).rows[0]).toMatchObject({ corsi: null, corsiGames: 1, pdo: 5 });
    expect(model(games(20, 0, null)).rows[0]).toMatchObject({ corsi: 0, pdo: null });
    expect(advancedLineSegments([0, null, 40, 60, undefined, NaN, 0])).toEqual([
      [{ index: 0, value: 0 }], [{ index: 2, value: 40 }, { index: 3, value: 60 }], [{ index: 6, value: 0 }],
    ]);
  });

  it('keeps stable axes across ranges, including extremes, empty seasons and zero denominators', () => {
    const season = [...games(20, 0, 0), ...games(20, 100, 200, 20)];
    expect(model(season).domains).toEqual({ corsi: { min: 0, max: 100 }, pdo: { min: 0, max: 200 },
      comparison: { min: -105, max: 105 } });
    expect(model(season, 20).domains).toEqual(model(season).domains);
    for (const data of [[], games(20, null, null), games(20, 49, 101)]) {
      expect(model(data).domains.comparison).toEqual({ min: -10, max: 10 });
      expect(model(data).domains.pdo).toEqual({ min: 95, max: 105 });
    }
  });
});
