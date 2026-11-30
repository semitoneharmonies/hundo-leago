import { expect, test } from '@playwright/test';

const fixtureUrl = '/e2e/fixtures/daily-results-refresh.html';
const errors = new WeakMap();
test.beforeEach(async ({ page, baseURL }) => {
  const failures = [];
  errors.set(page, failures);
  page.on('pageerror', error => failures.push(error.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== baseURL || url.pathname.startsWith('/api/')) {
      failures.push(`Unexpected network request: ${url.href}`);
      return route.abort();
    }
    return route.continue();
  });
});
test.afterEach(async ({ page }) => {
  expect(errors.get(page)).toEqual([]);
  expect(await page.evaluate(() => window.dailyResultsFixture?.unexpected || [])).toEqual([]);
  expect(await page.evaluate(() => window.dailyResultsFixture?.requests.every(request => request.method === 'GET'))).toBe(true);
});

async function lobby(page) {
  await page.goto(`${fixtureUrl}#/daily`);
  await expect(page.getByRole('table', { name: 'Completed Daily rooms', exact: true })).toBeVisible();
  await expect(page.getByRole('table', { name: 'Daily leaderboard', exact: true }).locator('tbody > tr')).toHaveCount(10);
  await expect(page.getByRole('region', { name: 'Daily winners from the last 24 hours', exact: true }).locator('.hds-winner-banner')).toHaveCount(2);
}
async function noPageOverflow(page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
}

test('lobby puts matching results panels below rooms and keeps narrow pages contained', async ({ page }, testInfo) => {
  for (const width of testInfo.project.name === 'desktop' ? [1280, 1440] : [390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    await lobby(page);
    const rooms = await page.getByRole('region', { name: 'Daily rooms', exact: true }).boundingBox();
    const recent = page.getByRole('region', { name: 'Daily winners from the last 24 hours', exact: true });
    const recentBox = await recent.boundingBox();
    expect(recentBox.y + recentBox.height).toBeLessThanOrEqual(rooms.y);
    await expect(recent.getByRole('heading', { name: 'Championship Ice', exact: true })).toBeVisible();
    await expect(recent.getByRole('heading', { name: 'November Classic 02', exact: true })).toBeVisible();
    await expect(recent.getByRole('heading', { name: 'November Classic 03', exact: true })).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Daily rooms', exact: true }).getByRole('heading', { name: 'Championship Ice', exact: true })).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Daily rooms', exact: true }).locator('.hds-room-card')).toHaveCount(2);
    for (const entry of await recent.locator('.hds-winner-banner__entry').all()) {
      const name = await entry.locator('.hds-winner-banner__names').boundingBox();
      const comment = await entry.locator('.hds-winner-banner__line').boundingBox();
      expect(comment.x).toBeGreaterThanOrEqual(0);
      expect(comment.x + comment.width).toBeLessThanOrEqual(width);
      if (width >= 1000) {
        expect(comment.x).toBeGreaterThanOrEqual(name.x + name.width);
        expect(comment.y).toBeLessThan(name.y + name.height);
      }
    }
    const history = await page.getByRole('region', { name: 'Hundo Daily History', exact: true }).boundingBox();
    const leaders = await page.getByRole('region', { name: 'Daily Leaderboard', exact: true }).boundingBox();
    expect(history.y).toBeGreaterThanOrEqual(rooms.y + rooms.height);
    if (width >= 1000) {
      expect(history.y).toBeCloseTo(leaders.y, 0);
      expect(history.width).toBeCloseTo(leaders.width, 0);
      expect(leaders.x).toBeGreaterThan(history.x + history.width);
    } else {
      expect(leaders.y).toBeGreaterThanOrEqual(history.y + history.height);
      expect(leaders.x).toBeCloseTo(history.x, 0);
    }
    await noPageOverflow(page);
    await page.screenshot({ path: testInfo.outputPath(`lobby-${width}.png`), fullPage: true });
  }
});

test('history loads twenty then more and opens managers with aligned inline roster rows', async ({ page }, testInfo) => {
  await lobby(page);
  const history = page.getByRole('table', { name: 'Completed Daily rooms', exact: true });
  await expect(history.locator('.hd-history-toggle')).toHaveCount(20);
  expect(await page.evaluate(() => window.dailyResultsFixture.requests.some(({ path }) => /\/history\//.test(path)))).toBe(false);
  const room = history.getByRole('button', { name: 'November Classic 01', exact: true });
  await room.click();
  const standings = page.getByRole('table', { name: 'Final standings for November Classic 01', exact: true });
  await expect(standings).toBeVisible();
  const manager = standings.getByRole('button', { name: 'Harbour Lights (you)', exact: true });
  await manager.click();
  const roster = page.locator(`[id="${await manager.getAttribute('aria-controls')}"]`);
  await expect(roster.locator('tr')).toHaveCount(7);
  await expect(roster.getByRole('button', { name: 'Sol Mercer', exact: true })).toBeVisible();
  await expect(standings.locator('thead')).toHaveCount(1);
  await expect(standings.locator('table')).toHaveCount(0);
  const columnGeometry = await standings.evaluate(table => {
    const cells = selector => [...table.querySelector(selector).children].slice(-3).map(cell => {
      const rect = cell.getBoundingClientRect(); return { x: rect.x, width: rect.width };
    });
    return { manager: cells('.hds-manager-row'), player: cells('.hds-player-row') };
  });
  columnGeometry.manager.forEach((cell, index) => {
    expect(cell.x).toBeCloseTo(columnGeometry.player[index].x, 0);
    expect(cell.width).toBeCloseTo(columnGeometry.player[index].width, 0);
  });
  const leaderRow = standings.locator('.hds-manager-row').first();
  await expect(leaderRow.locator('.hds-salary-total')).toHaveText('$60+10%');
  await expect(leaderRow.locator('.hds-cap-bonus')).toHaveText('+3.80');
  await expect(leaderRow.locator('.hds-fp')).toHaveText('41.80');
  await noPageOverflow(page);
  await page.screenshot({ path: testInfo.outputPath('history-expanded.png') });
  await room.click();
  await room.click();
  expect(await page.evaluate(() => window.dailyResultsFixture.requests.filter(({ path }) => path === '/api/v1/daily/history/history-1').length)).toBe(1);
  await page.getByRole('button', { name: 'Show more rooms', exact: true }).click();
  await expect(history.locator('.hd-history-toggle')).toHaveCount(21);
  await expect(page.getByRole('button', { name: 'Show more rooms', exact: true })).toHaveCount(0);
});

test('leaderboard requests server sorting for every column and shows ten managers', async ({ page }) => {
  await lobby(page);
  const table = page.getByRole('table', { name: 'Daily leaderboard', exact: true });
  const top = table.locator('tbody > tr').first().getByRole('rowheader');
  await expect(top).toHaveText('Zulu Zamboni');
  for (const [label, expected, key, direction] of [
    ['Manager', 'Amber Ice', 'username', 'asc'],
    ['Wins', 'Zulu Zamboni', 'wins', 'desc'],
    ['Played', 'Frost Line', 'participations', 'desc'],
    ['Win %', 'Zulu Zamboni', 'winPercentage', 'desc'],
    ['Avg salary', 'Frost Line', 'averageTeamSalary', 'desc'],
    ['Avg salary', 'Zulu Zamboni', 'averageTeamSalary', 'asc'],
  ]) {
    await table.getByRole('button', { name: `Sort by ${label}`, exact: true }).click();
    await expect(top).toHaveText(expected);
    await expect(table.locator('tbody > tr')).toHaveCount(10);
    expect(await page.evaluate(path => window.dailyResultsFixture.requests.some(request => request.path === path), `/api/v1/daily/leaderboard?sort=${key}&direction=${direction}`)).toBe(true);
    await noPageOverflow(page);
  }
});

test('finished room shimmers without rerender flicker and live status dots remain accessible', async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto(`${fixtureUrl}#/daily/rooms/finished-room`);
  const banner = page.locator('.hds-winner-banner');
  await expect(banner).toContainText('Harbour Lights');
  await expect(banner).toContainText('41.80 FP');
  await expect(banner).toHaveAttribute('role', 'status');
  expect(await banner.evaluate(el => getComputedStyle(el, '::before').animationName)).toBe('hds-winner-shimmer');
  const line = 'Put it on your résumé.';
  await expect(banner.locator('.hds-winner-banner__line')).toHaveText(line);
  await page.evaluate(() => window.dailyResultsClient.invalidateQueries());
  await expect(banner.locator('.hds-winner-banner__line')).toHaveText(line);
  const standings = page.getByRole('table', { name: 'Manager rankings', exact: true });
  await standings.getByRole('button', { name: 'Harbour Lights (you)', exact: true }).click();
  await expect(standings.locator('thead')).toHaveCount(1);
  await expect(standings.locator('.hds-player-row')).toHaveCount(7);
  const fpVisibility = await standings.evaluate(table => {
    const container = table.closest('.hds-table-scroll').getBoundingClientRect();
    const header = table.querySelector('thead th:last-child').getBoundingClientRect();
    return { left: header.left, right: header.right, containerLeft: container.left, containerRight: container.right };
  });
  expect(fpVisibility.left).toBeGreaterThanOrEqual(fpVisibility.containerLeft);
  expect(fpVisibility.right).toBeLessThanOrEqual(fpVisibility.containerRight + 1);
  await noPageOverflow(page);
  await page.screenshot({ path: testInfo.outputPath('finished-room.png'), fullPage: true });
  await standings.locator('..').evaluate(container => { container.scrollLeft = container.scrollWidth; });
  await expect(standings.getByRole('columnheader', { name: 'Salary', exact: true })).toBeInViewport();
  await expect(standings.getByRole('columnheader', { name: 'Cap bonus', exact: true })).toBeInViewport();
  await page.screenshot({ path: testInfo.outputPath('finished-salary-columns.png'), fullPage: true });
  if (testInfo.project.name === 'mobile') {
    const previousViewport = page.viewportSize();
    await page.setViewportSize({ width: 844, height: 390 });
    const landscape = await standings.locator('..').evaluate(container => ({ visible: container.clientWidth, full: container.scrollWidth }));
    expect(landscape.full).toBeLessThanOrEqual(landscape.visible + 1);
    await noPageOverflow(page);
    await page.screenshot({ path: testInfo.outputPath('finished-landscape.png'), fullPage: true });
    await page.setViewportSize(previousViewport);
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await banner.evaluate(el => getComputedStyle(el, '::before').animationName)).toBe('none');
  await page.goto(`${fixtureUrl}#/daily/rooms/live-room`);
  const liveTable = page.getByRole('article', { name: 'Late Ice', exact: true }).getByRole('table', { name: 'Manager rankings', exact: true });
  await expect(liveTable.getByRole('img', { name: 'Stats collected (1 of 1 games)', exact: true })).toBeVisible();
  await expect(liveTable.getByRole('img', { name: 'Stats collected (1 of 1 games)', exact: true })).toHaveCSS('background-color', 'rgb(94, 242, 164)');
  await expect(liveTable.getByRole('img', { name: 'Stats being collected (0 of 1 games)', exact: true })).toBeVisible();
  await expect(liveTable.getByRole('img', { name: 'Game not started (0 of 1 games)', exact: true })).toBeVisible();
  await expect(liveTable.getByRole('img', { name: 'Stats being collected (0 of 1 games)', exact: true })).toHaveCSS('background-color', 'rgb(255, 202, 84)');
  await expect(liveTable.getByRole('img', { name: 'Game not started (0 of 1 games)', exact: true })).toHaveCSS('background-color', 'rgb(99, 183, 255)');
  await noPageOverflow(page);
  await page.screenshot({ path: testInfo.outputPath('live-status-dots.png'), fullPage: true });
});

test('recent server comments survive reload and room navigation while archived and expired results stay in history', async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await lobby(page);
  const recent = page.getByRole('region', { name: 'Daily winners from the last 24 hours', exact: true });
  const expectedEntries = [
    ['Harbour Lights', 'Put it on your résumé.'],
    ['North Shore', 'Congratu-fucking-lations.'],
    ['Evening Crew', 'Don’t spend all your winnings on hookers and blow. Or do, Hundo doesn’t care.'],
  ];
  const comments = () => recent.locator('.hds-winner-banner__entry').evaluateAll(entries => entries.map(entry => [
    entry.querySelector('.hds-winner-banner__names').textContent,
    entry.querySelector('.hds-winner-banner__line').textContent,
  ]));
  expect(await comments()).toEqual(expectedEntries);
  await page.reload();
  await expect(recent.locator('.hds-winner-banner')).toHaveCount(2);
  expect(await comments()).toEqual(expectedEntries);
  await page.goto(`${fixtureUrl}#/daily/rooms/finished-room`);
  await expect(page.getByRole('article', { name: 'Championship Ice', exact: true }).locator('.hds-winner-banner__line')).toHaveText(expectedEntries[0][1]);
  await page.getByRole('link', { name: 'All rooms', exact: true }).click();
  await expect(recent.locator('.hds-winner-banner')).toHaveCount(2);
  expect(await comments()).toEqual(expectedEntries);
  const archived = recent.locator('.hds-winner-banner').filter({ has: page.getByRole('heading', { name: 'November Classic 02', exact: true }) });
  await expect(archived).toContainText('Joint winners');
  expect(await archived.evaluate(el => getComputedStyle(el, '::before').animationName)).toBe('none');
  await expect(archived.getByRole('button', { name: 'View Daily history', exact: true })).toHaveCount(0);
  const history = page.locator('#daily-history');
  await history.getByRole('heading', { name: 'Hundo Daily History', exact: true }).scrollIntoViewIfNeeded();
  await expect(history.getByRole('heading', { name: 'Hundo Daily History', exact: true })).toBeInViewport();
  await history.getByRole('button', { name: 'November Classic 02', exact: true }).click();
  const archivedTable = page.getByRole('table', { name: 'Final standings for November Classic 02', exact: true });
  await expect(archivedTable.getByRole('button', { name: 'North Shore', exact: true })).toBeVisible();
  await expect(archivedTable.getByRole('button', { name: 'Evening Crew', exact: true })).toBeVisible();
  await archivedTable.getByRole('button', { name: 'North Shore', exact: true }).click();
  await expect(archivedTable.locator('.hds-player-row')).toHaveCount(7);
  await history.getByRole('button', { name: 'November Classic 03', exact: true }).click();
  await expect(page.getByRole('table', { name: 'Final standings for November Classic 03', exact: true })).toBeVisible();
  await expect(recent.getByRole('heading', { name: 'November Classic 03', exact: true })).toHaveCount(0);
  await noPageOverflow(page);
  await page.screenshot({ path: testInfo.outputPath('archived-history-detail.png'), fullPage: true });
});
