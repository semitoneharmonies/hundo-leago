import { expect, test } from '@playwright/test';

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

test('player-specific advanced graphs show 20-game blocks and current-season totals in both contexts', async ({ page }, info) => {
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  const blocks = ['64–83', '44–63', '24–43', '4–23'];
  for (const daily of [false, true]) {
    await page.goto('/e2e/fixtures/player-insights.html?advanced-season');
    const card = await openCard(page, daily);
    await card.getByRole('button', { name: 'Show game log and trends' }).click();
    await card.getByRole('tab', { name: 'Trends' }).click();
    await card.getByLabel('Trend view').selectOption('advanced');
    const metric = card.getByRole('combobox', { name: 'Advanced metric', exact: true });
    const inspect = card.getByLabel('Inspect games');
    const combined = card.locator('[data-metric="both"]');
    const corsi = card.getByRole('region', { name: 'Selected Corsi', exact: true });
    const pdo = card.getByRole('region', { name: 'Selected average game PDO', exact: true });
    const team = daily ? 'daily' : 'leago';
    await expect(metric).toHaveValue('both');
    await expect(card.getByRole('img', { name: /Corsi.*PDO.*player on-ice, 5-on-5/ })).toBeVisible();
    await expect(card.getByRole('tabpanel').getByRole('img')).toHaveCount(1);
    await expect(card.getByRole('button', { name: 'Last 20 games', exact: true })).toHaveAttribute('aria-pressed', 'true');

    // All 83 games contribute 1,798 attempts for and 1,625 against. Only 66 report PDO (sum 6,738).
    for (const [range, count, cf, mean] of [
      ['Last 20 games', 1, '52.81%', '101.53'], ['Last 40 games', 2, '52.15%', '102.16'],
      ['Last 60 games', 3, '53.29%', '102.13'], ['Full season', 4, '52.53%', '102.09'],
    ]) {
      const button = card.getByRole('button', { name: range, exact: true });
      await button.click();
      await expect(button).toHaveAttribute('aria-pressed', 'true');
      for (const series of ['corsi', 'pdo']) {
        const dots = combined.locator(`[data-series="${series}"] circle`);
        await expect(dots).toHaveCount(count);
        expect(await dots.evaluateAll(nodes => nodes.map(dot => dot.dataset.block))).toEqual(blocks.slice(0, count).reverse());
      }
      if (count > 1) {
        await expect(inspect).toHaveValue('summary');
        expect(await inspect.locator('option').evaluateAll(nodes => nodes.map(node => node.value))).toEqual(['summary', ...blocks.slice(0, count)]);
      }
      await expect(corsi).toContainText(cf);
      await expect(pdo).toContainText(mean);
      if (count === 1) {
        await card.getByRole('tabpanel').evaluate(panel => { panel.scrollTop = 0; });
        await inViewport(page, card);
        await page.screenshot({ path: info.outputPath(`${team}-last-20.png`), animations: 'disabled' });
      }
    }

    await metric.selectOption('corsi');
    await expect(card.getByRole('img', { name: /^Corsi.*player on-ice, 5-on-5/ })).toBeVisible();
    await expect(card.locator('svg [data-series="pdo"]')).toHaveCount(0);
    await metric.selectOption('pdo');
    await expect(card.getByRole('img', { name: /^Avg\. game PDO.*player on-ice, 5-on-5/ })).toBeVisible();
    await expect(card.locator('svg [data-series="corsi"]')).toHaveCount(0);
    await metric.selectOption('both');
    await expect(combined.getByText('Corsi 50% · PDO 100')).toBeVisible();
    await expect(combined.getByText(/left axis|right axis/)).toHaveCount(0);
    await card.getByRole('tabpanel').evaluate(panel => { panel.scrollTop = 0; });
    const inspected = combined.locator('svg [data-series="corsi"] circle').first();
    await inspected.hover();
    await expect(inspect).toHaveValue('4–23');
    await expect(corsi).toContainText('52.41%');
    await expect(pdo).toContainText('101.50');
    const tapped = combined.locator('svg [data-series="pdo"] circle').last();
    const tapBox = await tapped.boundingBox();
    if (info.project.use.hasTouch) await page.touchscreen.tap(tapBox.x + tapBox.width / 2, tapBox.y + tapBox.height / 2);
    else await page.mouse.click(tapBox.x + tapBox.width / 2, tapBox.y + tapBox.height / 2);
    await expect(inspect).toHaveValue('64–83');
    await expect(corsi).toContainText('52.81%');
    await expect(pdo).toContainText('101.53');
    const corsiX = await combined.locator('[data-series="corsi"] circle[data-selected="true"]').getAttribute('cx');
    const pdoX = await combined.locator('[data-series="pdo"] circle[data-selected="true"]').getAttribute('cx');
    expect(corsiX).toBe(pdoX);
    await inspect.focus();
    await page.keyboard.press('ArrowDown');
    await expect(inspect).toHaveValue('44–63');
    await expect(corsi).toContainText('51.49%');
    await expect(pdo).toContainText('102.75');
    await page.keyboard.press('Home');
    await expect(inspect).toHaveValue('summary');
    await expect(inspect).toBeFocused();
    await expect(corsi).toContainText('52.53%');
    await expect(pdo).toContainText('102.09');
    await card.getByRole('tabpanel').evaluate(panel => { panel.scrollTop = 0; });
    const graphViewport = await card.getByRole('tabpanel').boundingBox();
    const graph = await combined.locator('svg').boundingBox();
    const rangeGroup = await card.getByRole('group', { name: 'Games to display' }).boundingBox();
    expect(rangeGroup.y).toBeGreaterThanOrEqual(graphViewport.y - 1);
    expect(rangeGroup.height).toBeLessThanOrEqual(46);
    expect(graph.y).toBeGreaterThanOrEqual(graphViewport.y - 1);
    expect(graph.y + graph.height).toBeLessThanOrEqual(graphViewport.y + graphViewport.height + 1);
    expect(graph.x).toBeGreaterThanOrEqual(graphViewport.x - 1);
    expect(graph.x + graph.width).toBeLessThanOrEqual(graphViewport.x + graphViewport.width + 1);
    await inViewport(page, card);
    await page.screenshot({ path: info.outputPath(`${team}-advanced.png`), animations: 'disabled' });
    expect(await card.locator('svg').evaluateAll(nodes => nodes.every(node => !/NaN|Infinity/.test(node.innerHTML)))).toBe(true);
    expect(await page.evaluate(() => window.playerInsightRequests.filter(request => request.path.endsWith('/game-log')).length)).toBe(1);
    expect(await page.evaluate(() => window.playerInsightRequests.every(request => request.method === 'GET'))).toBe(true);
    await page.keyboard.press('Escape');
  }
  expect(errors).toEqual([]);
});

test('the season summary includes games outside the one complete block', async ({ page }, info) => {
  await page.goto('/e2e/fixtures/player-insights.html');
  const card = await openCard(page);
  await card.getByRole('button', { name: 'Show game log and trends' }).click();
  await card.getByRole('tab', { name: 'Trends' }).click();
  await card.getByLabel('Trend view').selectOption('advanced');
  const corsi = card.getByRole('region', { name: 'Selected Corsi', exact: true });
  const last20 = await corsi.innerText();
  for (const choice of ['Last 40 games', 'Last 60 games', 'Full season']) {
    await card.getByRole('button', { name: choice, exact: true }).click();
    await expect(card.getByLabel('Inspect games')).toHaveValue('summary');
    await expect(corsi).toContainText('/25 games');
    await expect(card.getByText(/Games 1–5 in summary only/)).toBeVisible();
    await expect(card.locator('svg [data-series="corsi"] circle')).toHaveCount(1);
    await expect(card.locator('svg [data-series="corsi"] circle')).toHaveAttribute('data-block', '6–25');
  }
  await page.screenshot({ path: info.outputPath('season-25.png'), animations: 'disabled' });
  await card.getByLabel('Inspect games').selectOption('6–25');
  expect(await corsi.innerText()).toBe(last20);
  await inViewport(page, card);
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
