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

async function dragGame(page, slider, to, touch) {
  // Native range geometry reserves half the 44px thumb at each end of each input.
  const { x, y, width, value, max } = await slider.evaluate(input => {
    const box = input.getBoundingClientRect();
    return { x: box.x, y: box.y + box.height / 2, width: box.width, value: input.valueAsNumber, max: Number(input.max) };
  });
  const position = game => x + 22 + (width - 44) * (game - 1) / (max - 1);
  const start = position(value), end = position(to);
  if (touch) {
    const session = await page.context().newCDPSession(page);
    try {
      await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: start, y }] });
      for (let step = 1; step <= 8; step++) {
        await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: start + (end - start) * step / 8, y }] });
      }
      await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } finally {
      await session.detach();
    }
  } else {
    await page.mouse.move(start, y);
    await page.mouse.down();
    await page.mouse.move(end, y, { steps: 8 });
    await page.mouse.up();
  }
  await expect(slider).toHaveValue(String(to));
}

async function expectSnapshot(panel, start, end, values) {
  await expect(panel.getByRole('slider', { name: 'First game' })).toHaveValue(String(start));
  await expect(panel.getByRole('slider', { name: 'Last game' })).toHaveValue(String(end));
  await expect(panel).toContainText(start === end ? `Game ${start}` : `Games ${start}–${end}`);
  for (const [stat, value] of Object.entries({ gp: end - start + 1, ...values })) {
    await expect(panel.locator(`[data-stat="${stat}"]`)).toHaveText(String(value));
  }
}

test('Leago and Daily snapshot sliders move from one game to the whole season and historical ranges', async ({ page, hasTouch }, info) => {
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  for (const daily of [false, true]) {
    await page.goto('/e2e/fixtures/player-insights.html?advanced-season');
    const card = await openCard(page, daily);
    await card.getByRole('button', { name: 'Show game log and trends' }).click();
    await card.getByRole('tab', { name: 'Trends' }).click();
    await card.getByLabel('Trend view').selectOption('advanced');
    const panel = card.getByRole('tabpanel');
    const metric = panel.getByRole('combobox', { name: 'Advanced metric' });
    const first = panel.getByRole('slider', { name: 'First game' });
    const last = panel.getByRole('slider', { name: 'Last game' });
    const capture = name => page.screenshot({ path: info.outputPath(`${daily ? 'daily' : 'leago'}-${name}.png`), animations: 'disabled' });
    await expect(metric).toHaveValue('both');
    for (const slider of [first, last]) {
      await expect(slider).toHaveAttribute('min', '1');
      await expect(slider).toHaveAttribute('max', '83');
      await expect(slider).toHaveAttribute('step', '1');
    }
    await expectSnapshot(panel, 64, 83, { goals: 18, assists: 10, points: 28, fp: '93.90', fpg: '4.70', corsi: '52.81%', pdo: '101.53' });
    await panel.evaluate(element => { element.scrollTop = 0; });
    await inViewport(page, card);
    const layout = await panel.evaluate(element => {
      const box = selector => element.querySelector(selector).getBoundingClientRect();
      const stats = ['gp', 'goals', 'assists', 'points', 'fp', 'fpg'].map(name => box(`[data-stat="${name}"]`));
      return {
        fits: element.scrollWidth <= element.clientWidth + 1,
        belowSlider: stats.every(stat => stat.top >= box('input[type="range"]').bottom - 1),
        aboveGraphs: stats.every(stat => stat.bottom <= box('[data-stat="corsi"]').top),
        valuesVisible: box('[data-stat="pdo"]').bottom <= element.getBoundingClientRect().bottom + 1,
      };
    });
    expect(layout).toEqual({ fits: true, belowSlider: true, aboveGraphs: true, valuesVisible: true });
    await capture('last-20');

    // Both thumbs select game 83. The first thumb must still be draggable back out.
    await dragGame(page, first, 83, hasTouch);
    await expectSnapshot(panel, 83, 83, { goals: 0, assists: 0, points: 0, fp: '-0.40', fpg: '-0.40', corsi: '52.54%', pdo: '111.00' });
    await capture('last-game');
    await dragGame(page, first, 1, hasTouch);
    // 1,798 attempts for and 1,625 against. Only 66 games have defined PDO, totalling 6,738.
    await expectSnapshot(panel, 1, 83, { goals: 81, assists: 41, points: 122, fp: '412.15', fpg: '4.97', corsi: '52.53%', pdo: '102.09' });
    await capture('season');

    await dragGame(page, last, 42, hasTouch);
    await expectSnapshot(panel, 1, 42, { goals: 42, assists: 21, points: 63, fp: '212.75', fpg: '5.07', corsi: '52.78%', pdo: '101.76' });
    await first.press('ArrowRight');
    await expect(first).toBeFocused();
    await last.press('ArrowLeft');
    await expect(last).toBeFocused();
    const historical = { goals: 40, assists: 20, points: 60, fp: '203.00', fpg: '5.08', corsi: '52.50%', pdo: '101.79' };
    await expectSnapshot(panel, 2, 41, historical);
    await capture('historical');
    await metric.selectOption('corsi');
    await expect(panel.locator('[data-stat="pdo"]')).toHaveCount(0);
    await expect(panel.locator('[data-stat="corsi"]')).toHaveText(historical.corsi);
    await metric.selectOption('pdo');
    await expect(panel.locator('[data-stat="corsi"]')).toHaveCount(0);
    await expect(panel.locator('[data-stat="pdo"]')).toHaveText(historical.pdo);
    await metric.selectOption('both');
    await expectSnapshot(panel, 2, 41, historical);
    expect(await page.evaluate(() => window.playerInsightRequests.filter(request => request.path.endsWith('/game-log')).length)).toBe(1);
    expect(await page.evaluate(() => window.playerInsightRequests.every(request => request.method === 'GET'))).toBe(true);
    await page.keyboard.press('Escape');
  }
  expect(errors).toEqual([]);
});

test('a 25-game season includes its first five games and the handles cannot cross', async ({ page, hasTouch }) => {
  await page.goto('/e2e/fixtures/player-insights.html');
  const card = await openCard(page);
  await card.getByRole('button', { name: 'Show game log and trends' }).click();
  await card.getByRole('tab', { name: 'Trends' }).click();
  await card.getByLabel('Trend view').selectOption('advanced');
  const panel = card.getByRole('tabpanel');
  const first = panel.getByRole('slider', { name: 'First game' });
  const last = panel.getByRole('slider', { name: 'Last game' });
  await expectSnapshot(panel, 6, 25, { goals: 20, assists: 10, points: 30, fp: '100.70', fpg: '5.04', corsi: '52.16%', pdo: '101.50' });
  await first.press('Home');
  await expectSnapshot(panel, 1, 25, { goals: 24, assists: 12, points: 36, fp: '121.40', fpg: '4.86', corsi: '50.64%', pdo: '101.70' });
  await first.press('ArrowRight');
  await first.press('ArrowRight');
  await last.press('Home');
  await first.press('End');
  await expectSnapshot(panel, 3, 3, { goals: 2, assists: 0, points: 2, fp: '7.20', fpg: '7.20', corsi: '0.00%', pdo: '111.00' });
  await dragGame(page, last, 25, hasTouch);
  await expect(first).toHaveValue('3');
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
