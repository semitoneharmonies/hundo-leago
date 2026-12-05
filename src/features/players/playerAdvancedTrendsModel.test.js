import { describe, expect, it } from 'vitest';
import { advancedLineSegments, advancedMetricValue, advancedReferenceOffset, advancedTrendModel } from './playerAdvancedTrendsModel.js';

function game(index, corsi, pdo, reported = true) {
  return { gameId: String(index), startsAtMs: index * 1000, advancedStats: reported
    ? { corsiFor: corsi ?? 0, corsiAgainst: corsi === null ? 0 : 100 - corsi, corsiPercentage: corsi, pdo } : null };
}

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

  it('keeps one symmetric padded comparison domain across windows using both season metrics', () => {
    const games = [game(1, 13, 103), game(2, 50, 100)];
    const season = advancedTrendModel(games, 'season');
    expect(season.domains.comparison).toEqual({ min: -40, max: 40 });
    expect(advancedTrendModel(games, 1).domains.comparison).toEqual(season.domains.comparison);
    expect(season.rows.map(({ corsi, pdo }) => ({ corsi, pdo }))).toEqual([
      { corsi: 13, pdo: 103 }, { corsi: 50, pdo: 100 },
    ]);
    expect(advancedTrendModel([game(1, 50, 143)], 'season').domains.comparison).toEqual({ min: -45, max: 45 });
  });

  it('includes both PDO extremes and uses at least ten points of space around the reference', () => {
    expect(advancedTrendModel([game(1, 0, 0), game(2, 100, 200)], 'season').domains.comparison).toEqual({ min: -105, max: 105 });
    expect(advancedTrendModel([game(1, 49, 101)], 'season').domains.comparison).toEqual({ min: -10, max: 10 });
    expect(advancedTrendModel([], 'season').domains.comparison).toEqual({ min: -10, max: 10 });
    expect(advancedTrendModel([game(1, null, null)], 'season').domains.comparison).toEqual({ min: -10, max: 10 });
  });

  it('preserves zero values and breaks lines at every missing metric', () => {
    expect(advancedMetricValue(game(1, 0, 0), 'corsi')).toBe(0);
    expect(advancedMetricValue(game(1, 0, 0), 'pdo')).toBe(0);
    expect(advancedMetricValue(game(2, null, null), 'corsi')).toBeNull();
    expect(advancedLineSegments([0, null, 40, 60, undefined, NaN, 0])).toEqual([
      [{ index: 0, value: 0 }], [{ index: 2, value: 40 }, { index: 3, value: 60 }], [{ index: 6, value: 0 }],
    ]);
  });

  it('selects actual appearances before assessing each metric and keeps reports separate from defined values', () => {
    const games = [game(6, 70, 110), game(5, null, null), game(4, 0, 0), game(3, 40, null), game(2, null, null, false), game(1, 60, 200)];
    const before = structuredClone(games);
    const model = advancedTrendModel(games, 5);
    expect(model.rows.map(row => row.game.gameId)).toEqual(['2', '3', '4', '5', '6']);
    expect(model).toMatchObject({ reportedGames: 4, corsiValues: 3, pdoValues: 2, availableGames: 6, limitedWindow: false });
    expect(model.rows[2]).toMatchObject({ corsi: 0, pdo: 0 });
    expect(model.domains.corsi).toEqual({ min: 0, max: 100 });
    expect(model.domains.pdo).toEqual({ min: 0, max: 200 });
    expect(advancedTrendModel(games, 2).domains).toEqual(model.domains);
    expect(games).toEqual(before);
  });

  it('uses safe baseline scales and honest short-season coverage without fabricated points', () => {
    const games = [game(1, null, null), game(2, null, null, false)];
    const model = advancedTrendModel(games, 50);
    expect(model).toMatchObject({ availableGames: 2, limitedWindow: true, reportedGames: 1, corsiValues: 0, pdoValues: 0 });
    expect(model.domains.pdo).toEqual({ min: 95, max: 105 });
    expect(advancedLineSegments(model.rows.map(row => row.pdo))).toEqual([]);
    expect(advancedTrendModel([], 'season').rows).toEqual([]);
  });
});
