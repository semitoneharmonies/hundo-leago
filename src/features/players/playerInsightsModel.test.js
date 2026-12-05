import { describe, expect, it } from 'vitest';
import { createPlayerInsightsFixture } from '../../test/playerInsightsPanelFixture.js';
import { average, gamePage, metricValue, trendModel } from './playerInsightsModel.js';

describe('player insight calculations', () => {
  it('uses backend FP directly and includes earlier appearances in the rolling average', () => {
    const { games } = createPlayerInsightsFixture({ count: 12 });
    games.forEach((game, index) => { game.fantasyPointsHundredths = (12 - index) * 100; });
    const before = structuredClone(games);
    const model = trendModel(games, 5);
    expect(model.rows.map(row => row.value)).toEqual([8, 9, 10, 11, 12]);
    expect(model.rows[0].rollingAverage).toBe(6);
    expect(model.currentAverage).toBe(10);
    expect(model.previousAverage).toBe(5);
    expect(model.seasonAverage).toBe(6.5);
    expect(model.difference).toBe(5);
    expect(model.percentageChange).toBe(100);
    expect(games).toEqual(before);
  });

  it('does not invent missing or absence values and waits for five actual appearances', () => {
    const { games } = createPlayerInsightsFixture({ count: 5 });
    // A week with no appearance adds no synthetic rows to the five-game window.
    games[0].startsAtMs += 7 * 86_400_000;
    const model = trendModel(games, 'season');
    expect(model.rows).toHaveLength(5);
    expect(model.rows.slice(0, 4).every(row => row.rollingAverage === null)).toBe(true);
    expect(model.rows[4].rollingAverage).toBeCloseTo(1.88);
    delete games[1].fantasyPointsHundredths;
    expect(metricValue(games[1], 'fantasyPoints')).toBeNull();
    expect(trendModel(games, 'season').currentAverage).toBeNull();
    expect(trendModel(games, 'season').rows[4].rollingAverage).toBeNull();
    expect(average([])).toBeNull();
  });

  it('keeps all 50-window coverage honest and compares only equal complete windows', () => {
    const { games } = createPlayerInsightsFixture({ count: 25 });
    expect(trendModel(games, 50)).toMatchObject({ availableGames: 25, limitedWindow: true, previousAverage: null, difference: null });
    expect(trendModel(games, 15).previousAverage).toBeNull();
    expect(trendModel(games, 10).previous).toHaveLength(10);
    expect(trendModel(games, 'season').previousAverage).toBeNull();
  });

  it('supports negative FP and avoids percentage claims from nonpositive baselines', () => {
    const { games } = createPlayerInsightsFixture({ count: 10 });
    games.forEach((game, index) => { game.fantasyPointsHundredths = index < 5 ? 100 : -200; });
    const model = trendModel(games, 5);
    expect(model.domain).toEqual({ min: -2, max: 1 });
    expect(model.currentAverage).toBe(1);
    expect(model.previousAverage).toBe(-2);
    expect(model.difference).toBe(3);
    expect(model.percentageChange).toBeNull();
    games.forEach(game => { game.fantasyPointsHundredths = 0; });
    expect(trendModel(games, 5).domain).toEqual({ min: 0, max: 1 });
    expect(trendModel(games, 5).percentageChange).toBeNull();
  });

  it('paginates newest first without mutating data and clamps a shorter refreshed log', () => {
    const { games } = createPlayerInsightsFixture();
    const page = gamePage([...games].reverse(), 1);
    expect(page.rows).toEqual(games.slice(10, 20));
    expect(page).toMatchObject({ page: 1, lastPage: 2, total: 25 });
    expect(gamePage(games.slice(0, 4), 2)).toMatchObject({ page: 0, lastPage: 0, total: 4 });
  });
});
