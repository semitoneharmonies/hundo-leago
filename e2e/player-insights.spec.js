import { expect, test } from '@playwright/test';
import { createPlayerInsightsFixture } from '../src/test/playerInsightsFixture.js';

test.beforeEach(async ({ page }) => {
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
});

async function openCard(page, daily = false) {
  await page.getByRole(daily ? 'button' : 'link', { name: daily ? 'Connor McDavid' : 'Leago player', exact: true }).click();
  const card = page.getByRole('dialog', { name: 'Connor McDavid player card' });
  await expect(card.getByRole('button', { name: 'Show game log and trends' })).toBeVisible();
  return card;
}

async function inViewport(page, card) {
  const box = await card.boundingBox(), viewport = page.viewportSize();
  expect(box.x).toBeGreaterThanOrEqual(0); expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(viewport.width + 1);
  expect(box.y + box.height).toBeLessThanOrEqual(viewport.height + 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
}

test('Leago expands lazily, pages all games, supports each trend and retains focus', async ({ page, isMobile }, info) => {
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto('/e2e/fixtures/player-insights.html');
  const card = await openCard(page);
  await expect(card.getByRole('heading', { name: 'Hundo history' })).toBeVisible();
  expect(await page.evaluate(() => window.playerInsightRequests.filter(r => r.path.endsWith('/game-log')).length)).toBe(0);
  await card.getByRole('button', { name: 'Show game log and trends' }).click();
  const panel = card.getByRole('region', { name: 'Connor McDavid game log and trends', exact: true });
  await expect(panel.locator('tbody tr')).toHaveCount(10);
  await expect(card.getByRole('button', { name: 'Back to card' })).toBeFocused();
  await inViewport(page, card);
  await page.screenshot({ path: info.outputPath('games.png'), animations: 'disabled' });
  await panel.getByRole('button', { name: 'Older ›' }).click(); await expect(panel.locator('tbody tr')).toHaveCount(10);
  await panel.getByRole('button', { name: 'Older ›' }).click(); await expect(panel.locator('tbody tr')).toHaveCount(5);
  const opponent = panel.getByRole('combobox', { name: 'Opponent', exact: true });
  await expect(opponent.locator('option')).toHaveCount(33);
  await opponent.focus();
  await opponent.selectOption('VAN');
  await expect(opponent).toBeFocused();
  await expect(panel.locator('tbody tr')).toHaveCount(9);
  await expect(panel.locator('tbody tr td:nth-child(2)')).toHaveText(Array.from({ length: 9 }, (_, index) => index % 2 ? '@ VAN' : 'vs VAN'));
  await expect(panel.getByText('1–9 of 9')).toBeVisible();
  await expect(panel.getByText(/14\.60 FP/)).toBeVisible();
  await expect(panel.getByText(/1\.62 FP\/GP/)).toBeVisible();
  await inViewport(page, card);
  await page.screenshot({ path: info.outputPath('opponent-filter.png'), animations: 'disabled' });
  await opponent.selectOption('TOR');
  await expect(panel.locator('tbody tr')).toHaveCount(0);
  await expect(panel.getByText(/No completed appearances.*Toronto/)).toBeVisible();
  await opponent.selectOption('VAN');
  await panel.getByRole('tab', { name: 'Trends' }).click();
  for (const value of ['5', '10', '15', '25', '50', 'Season']) {
    await panel.getByRole('button', { name: value, exact: true }).click();
    await expect(panel.getByRole('button', { name: value, exact: true })).toBeFocused();
    await expect(panel.locator('svg rect')).toHaveCount(value === 'Season' ? 25 : Math.min(25, Number(value)));
  }
  await expect(panel.locator('rect[data-negative="true"]')).toHaveCount(1);
  await panel.getByRole('button', { name: '10', exact: true }).click();
  await panel.getByLabel('Trend view').selectOption('stats');
  await panel.getByLabel('Statistic', { exact: true }).selectOption('hits');
  await expect(panel.getByRole('img', { name: /Hits per appearance/ })).toBeVisible();
  await panel.getByLabel('Trend view').selectOption('compare');
  await expect(panel.getByRole('img', { name: /Recent 10 appearances/ })).toBeVisible();
  await panel.getByRole('button', { name: '25', exact: true }).click();
  await expect(panel.getByText(/equal comparison needs 50/)).toBeVisible();
  await panel.getByLabel('Trend view').selectOption('form');
  await page.screenshot({ path: info.outputPath('trends.png'), animations: 'disabled' });
  await inViewport(page, card);
  await panel.getByRole('tab', { name: 'Games' }).click();
  await expect(panel.getByRole('combobox', { name: 'Opponent', exact: true })).toHaveValue('VAN');
  await expect(panel.locator('tbody tr')).toHaveCount(9);
  await panel.getByRole('combobox', { name: 'Opponent', exact: true }).selectOption('');
  await expect(panel.locator('tbody tr')).toHaveCount(10);
  await expect(panel.getByText('1–10 of 25')).toBeVisible();
  await card.getByRole('button', { name: 'Back to card' }).click();
  await expect(card.getByRole('button', { name: 'Show game log and trends' })).toBeFocused();
  await expect(card.getByRole('heading', { name: 'Hundo history' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('link', { name: 'Leago player' })).toBeFocused();
  expect(await page.evaluate(() => window.playerInsightRequests.every(r => r.method === 'GET'))).toBe(true);
  expect(errors).toEqual([]);
  if (isMobile) expect((await page.viewportSize()).width).toBeLessThan(800);
});

test('Daily excludes Leago details and preserves a bid dialog underneath the card', async ({ page }, info) => {
  await page.goto('/e2e/fixtures/player-insights.html');
  let card = await openCard(page, true);
  await expect(card.getByLabel('Hundo Daily')).toBeVisible();
  await expect(card.getByText(/Hundo history|Hundo contract|net AAV|Free agent/)).toHaveCount(0);
  await card.getByRole('button', { name: 'Show game log and trends' }).click();
  await expect(card.getByText(/Hundo Daily scoring/).first()).toBeVisible();
  await card.getByRole('combobox', { name: 'Opponent', exact: true }).selectOption('CGY');
  await expect(card.locator('tbody tr')).toHaveCount(8);
  await expect(card.getByText(/40\.60 FP/)).toBeVisible();
  await expect(card.getByText(/5\.08 FP\/GP/)).toBeVisible();
  await inViewport(page, card);
  await page.screenshot({ path: info.outputPath('daily-expanded.png'), animations: 'disabled' });
  await page.keyboard.press('Escape');
  await expect(page.getByRole('tooltip')).toHaveCount(0);
  await page.getByRole('button', { name: 'Open Daily bid fixture' }).click();
  const bid = page.getByRole('dialog', { name: 'Daily bid fixture', exact: true });
  await bid.getByRole('spinbutton').fill('17');
  await bid.getByRole('button', { name: 'Connor McDavid', exact: true }).click();
  card = page.getByRole('dialog', { name: 'Connor McDavid player card' });
  await expect(card.getByLabel('Hundo Daily')).toBeVisible();
  await card.getByRole('button', { name: 'Show game log and trends' }).click();
  await expect(card.locator('tbody tr')).toHaveCount(10);
  await page.keyboard.press('Escape');
  await expect(bid).toBeVisible(); await expect(bid.getByRole('spinbutton')).toHaveValue('17');
  await expect(bid.getByRole('button', { name: 'Connor McDavid', exact: true })).toBeFocused();
  await bid.getByRole('button', { name: 'Cancel bid' }).click();
  await expect(page.getByText('Submitted bids: 0')).toBeVisible();
  expect(await page.evaluate(() => window.playerInsightRequests.every(r => r.method === 'GET'))).toBe(true);
});

test('missing coverage and recoverable failures do not become zero-point trends', async ({ page }) => {
  await page.goto('/e2e/fixtures/player-insights.html?unavailable');
  let card = await openCard(page);
  await card.getByRole('button', { name: 'Show game log and trends' }).click();
  await expect(card.getByText('Complete season game data is not available yet.')).toBeVisible();
  await card.getByRole('tab', { name: 'Trends' }).click(); await expect(card.locator('svg rect')).toHaveCount(0);
  await page.goto('/e2e/fixtures/player-insights.html?error');
  card = await openCard(page);
  await card.getByRole('button', { name: 'Show game log and trends' }).click();
  await expect(card.getByRole('alert')).toContainText('could not be loaded');
  await card.getByRole('button', { name: 'Try again' }).click(); await expect(card.locator('tbody tr')).toHaveCount(10);
});

test('player-specific advanced graphs support both contexts, metrics, ranges and missing values', async ({ page }, info) => {
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  const fixtureGames = createPlayerInsightsFixture().log().games;
  for (const daily of [false, true]) {
    await page.goto('/e2e/fixtures/player-insights.html');
    const card = await openCard(page, daily);
    await card.getByRole('button', { name: 'Show game log and trends' }).click();
    await card.getByRole('tab', { name: 'Trends' }).click();
    await card.getByLabel('Trend view').selectOption('advanced');
    const metric = card.getByRole('combobox', { name: 'Advanced metric', exact: true });
    await expect(metric).toHaveValue('both');
    await expect(card.getByRole('img', { name: /Corsi.*PDO.*player on-ice, 5-on-5/ })).toBeVisible();
    await expect(card.locator('[data-metric="both"] svg')).toHaveCount(1);
    await expect(card.getByRole('tabpanel').getByRole('img')).toHaveCount(1);
    for (const range of ['5', '10', '15', '25', '50', 'Season']) {
      await card.getByRole('button', { name: range, exact: true }).click();
      const rows = fixtureGames.slice(0, range === 'Season' ? fixtureGames.length : Number(range));
      await expect(card.locator('[data-series="corsi"] circle')).toHaveCount(rows.filter(game => Number.isFinite(game.advancedStats?.corsiPercentage)).length);
      await expect(card.locator('[data-series="pdo"] circle')).toHaveCount(rows.filter(game => Number.isFinite(game.advancedStats?.pdo)).length);
    }
    const missing = fixtureGames.find(game => game.advancedStats?.corsiPercentage === null && game.advancedStats?.pdo === null);
    const zero = fixtureGames.find(game => game.advancedStats?.corsiPercentage === 0);
    expect(missing).toBeTruthy(); expect(zero).toBeTruthy();
    await card.getByLabel('Advanced game details').selectOption(missing.gameId);
    await expect(card.getByRole('region', { name: 'Selected game Corsi', exact: true })).toContainText('Not available');
    await expect(card.getByRole('region', { name: 'Selected game PDO', exact: true })).toContainText('Not available');
    await card.getByLabel('Advanced game details').selectOption(zero.gameId);
    await expect(card.getByRole('region', { name: 'Selected game Corsi', exact: true })).toContainText('0.00%');
    await metric.selectOption('corsi');
    await expect(card.locator('[data-metric="pdo"]')).toHaveCount(0);
    await expect(card.getByRole('img', { name: /^Corsi.*player on-ice, 5-on-5/ })).toBeVisible();
    await metric.selectOption('pdo');
    await expect(card.locator('[data-metric="corsi"]')).toHaveCount(0);
    await expect(card.getByRole('img', { name: /^PDO.*player on-ice, 5-on-5/ })).toBeVisible();
    await metric.selectOption('both');
    await card.getByRole('button', { name: '10', exact: true }).click();
    const combined = card.locator('[data-metric="both"]');
    await expect(combined.locator('svg')).toHaveCount(1);
    await card.getByLabel('Advanced game details').selectOption(fixtureGames[0].gameId);
    const corsiX = await combined.locator('[data-series="corsi"] circle[data-selected="true"]').getAttribute('cx');
    const pdoX = await combined.locator('[data-series="pdo"] circle[data-selected="true"]').getAttribute('cx');
    expect(corsiX).toBe(pdoX);
    await expect(combined.getByText('Corsi 50% · PDO 100')).toBeVisible();
    await expect(combined.getByText(/left axis|right axis/)).toHaveCount(0);
    await combined.scrollIntoViewIfNeeded();
    const inspected = combined.locator('svg [data-series="corsi"] circle').first();
    const inspectedId = await inspected.getAttribute('data-game-id');
    await inspected.hover();
    await expect(card.getByLabel('Advanced game details')).toHaveValue(inspectedId);
    const inspectedGame = fixtureGames.find(game => game.gameId === inspectedId);
    await expect(card.getByRole('region', { name: 'Selected game Corsi', exact: true })).toContainText(inspectedGame.advancedStats.corsiPercentage.toFixed(2) + '%');
    const tapped = combined.locator('svg [data-series="pdo"] circle').last();
    const tappedId = await tapped.getAttribute('data-game-id');
    const tapBox = await tapped.boundingBox();
    if (info.project.use.hasTouch) await page.touchscreen.tap(tapBox.x + tapBox.width / 2, tapBox.y + tapBox.height / 2);
    else await page.mouse.click(tapBox.x + tapBox.width / 2, tapBox.y + tapBox.height / 2);
    await expect(card.getByLabel('Advanced game details')).toHaveValue(tappedId);
    await card.getByLabel('Advanced game details').focus();
    await page.keyboard.press('Home');
    await page.keyboard.press('ArrowDown');
    await expect(card.getByLabel('Advanced game details')).toHaveValue(fixtureGames[1].gameId);
    await page.keyboard.press('Home');
    await expect(card.getByLabel('Advanced game details')).toHaveValue(fixtureGames[0].gameId);
    await expect(card.getByLabel('Advanced game details')).toBeFocused();
    await combined.scrollIntoViewIfNeeded();
    const graphViewport = await card.getByRole('tabpanel').boundingBox();
    const graph = await combined.boundingBox();
    expect(graph.y).toBeGreaterThanOrEqual(graphViewport.y - 1);
    expect(graph.y + graph.height).toBeLessThanOrEqual(graphViewport.y + graphViewport.height + 1);
    await inViewport(page, card);
    await page.screenshot({ path: info.outputPath(daily ? 'daily-advanced.png' : 'leago-advanced.png'), animations: 'disabled' });
    expect(await card.locator('svg').evaluateAll(nodes => nodes.every(node => !/NaN|Infinity/.test(node.innerHTML)))).toBe(true);
    expect(await page.evaluate(() => window.playerInsightRequests.filter(request => request.path.endsWith('/game-log')).length)).toBe(1);
    expect(await page.evaluate(() => window.playerInsightRequests.every(request => request.method === 'GET'))).toBe(true);
    await page.keyboard.press('Escape');
  }
  expect(errors).toEqual([]);
});

test('unavailable and older advanced responses preserve game history and FP charts', async ({ page }) => {
  for (const mode of ['advanced-unavailable', 'advanced-legacy']) {
    await page.goto(`/e2e/fixtures/player-insights.html?${mode}`);
    const card = await openCard(page);
    await card.getByRole('button', { name: 'Show game log and trends' }).click();
    await expect(card.locator('tbody tr')).toHaveCount(10);
    await card.getByRole('tab', { name: 'Trends' }).click();
    await card.getByLabel('Trend view').selectOption('advanced');
    await expect(card.getByRole('status')).toContainText(/not available yet/);
    await expect(card.locator('[data-metric] svg')).toHaveCount(0);
    await card.getByLabel('Trend view').selectOption('form');
    await expect(card.getByRole('img', { name: /Fantasy points per appearance/ })).toBeVisible();
  }
});
