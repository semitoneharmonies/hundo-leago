import { expect, test } from '@playwright/test';

const viewports = [
  { width: 320, height: 740 }, { width: 390, height: 844 }, { width: 430, height: 932 },
  { width: 768, height: 1024 }, { width: 1440, height: 1000 }, { width: 640, height: 360 }, { width: 844, height: 390 },
];
const fixture = '/e2e/fixtures/daily-mobile-standings.html';
const longManager = 'The Extremely Long Harbour Lights Hockey Department';
const longPlayer = 'Aleksander Maximilian van Nieuwendyk-Smythe';

async function noOverflow(page) {
  const dimensions = await page.evaluate(() => ({ width: innerWidth, html: document.documentElement.scrollWidth, body: document.body.scrollWidth }));
  expect(dimensions.html).toBeLessThanOrEqual(dimensions.width + 1);
  expect(dimensions.body).toBeLessThanOrEqual(dimensions.width + 1);
  expect(await page.evaluate(() => window.dailyMobileStandingsFixture.sourceUnchanged())).toBe(true);
}

async function summaryRow(row, player = false) {
  const geometry = await row.evaluate((element, isPlayer) => {
    const selectors = [isPlayer ? '.hds-roster-player' : '.hd-user-stripe-cell', '.hds-status-column', '[data-label="Salary"]', ...(isPlayer ? [] : ['.hds-cap-bonus']), '.hds-fp'];
    const cells = selectors.map(selector => element.querySelector(selector));
    const boxes = cells.map(cell => { const box = cell.getBoundingClientRect(); return { left: box.left, right: box.right, top: box.top, bottom: box.bottom, width: box.width }; });
    return { boxes, overflowingMetrics: cells.slice(1).filter(cell => cell.scrollWidth > cell.clientWidth + 1).map(cell => ({ label: cell.dataset.label, width: cell.clientWidth, contentWidth: cell.scrollWidth })) };
  }, player);
  expect(Math.max(...geometry.boxes.map(box => box.top))).toBeLessThan(Math.min(...geometry.boxes.map(box => box.bottom)));
  expect(geometry.boxes.every(box => box.width > 0)).toBe(true);
  const sorted = geometry.boxes.slice().sort((a, b) => a.left - b.left);
  for (let index = 1; index < sorted.length; index++) expect(sorted[index].left).toBeGreaterThanOrEqual(sorted[index - 1].right - 1);
  expect(geometry.overflowingMetrics).toEqual([]);
}

async function headerAssociations(row) {
  const associations = await row.evaluate(element => [...element.querySelectorAll('.hds-status-column,.hds-salary-total,.hds-cap-bonus,.hds-fp')].map(cell => {
    const headers = (cell.getAttribute('headers') || '').split(/\s+/).map(id => document.getElementById(id));
    return { label: cell.dataset.label, column: headers.find(header => header?.scope === 'col')?.textContent,
      row: headers.includes(element.querySelector('th')), sameTable: headers.every(header => header?.closest('table') === element.closest('table')) };
  }));
  for (const association of associations) {
    expect(association.column).toBe(association.label);
    expect(association.row).toBe(true);
    expect(association.sameTable).toBe(true);
  }
}

async function playerTooltip(page, player, testInfo) {
  const trigger = player.getByRole('button', { name: longPlayer, exact: true });
  await trigger.scrollIntoViewIfNeeded();
  await trigger.focus();
  const tooltip = page.getByRole('tooltip');
  await expect(tooltip).toBeVisible();
  await expect(tooltip.getByText(longPlayer, { exact: true })).toBeVisible();
  await expect(tooltip.getByText('Season stats', { exact: true })).toBeVisible();
  await expect(trigger).toHaveAttribute('aria-describedby', await tooltip.getAttribute('id'));
  const bounds = await tooltip.evaluate(element => {
    const box = element.getBoundingClientRect();
    return { left: box.left, right: box.right, top: box.top, bottom: box.bottom, width: innerWidth, height: innerHeight,
      contained: element.scrollWidth <= element.clientWidth + 1 };
  });
  expect(bounds.left).toBeGreaterThanOrEqual(11);
  expect(bounds.right).toBeLessThanOrEqual(bounds.width - 11);
  expect(bounds.top).toBeGreaterThanOrEqual(11);
  expect(bounds.bottom).toBeLessThanOrEqual(bounds.height - 11);
  expect(bounds.contained).toBe(true);
  if (bounds.width <= 680) {
    const focus = await trigger.evaluate(element => ({ width: getComputedStyle(element).outlineWidth, offset: getComputedStyle(element).outlineOffset, style: getComputedStyle(element).outlineStyle }));
    expect(focus).toEqual({ width: '2px', offset: '-2px', style: 'solid' });
  }
  await page.screenshot({ path: testInfo.outputPath(`player-tooltip-${bounds.width}.png`) });
  await trigger.press('Escape');
  await expect(tooltip).not.toBeVisible();
  await expect(trigger).toBeFocused();
}

async function statStrip(row, expectedCount, { keyboard = false } = {}) {
  const group = row.locator('.hds-mobile-stats-scroll');
  await expect(group).toBeVisible();
  await expect(group).toHaveAttribute('role', 'group');
  await expect(group).toHaveAttribute('tabindex', '0');
  await expect(group).toHaveAttribute('aria-label', / statistics$/);
  await expect(group.locator('dt')).toHaveCount(expectedCount);
  await expect(group.locator('dd')).toHaveCount(expectedCount);
  const geometry = await group.evaluate(element => {
    const values = [...element.querySelectorAll('dd')].map(item => { const box = item.getBoundingClientRect(); return { top: box.top, bottom: box.bottom, left: box.left, right: box.right, fits: item.scrollWidth <= item.clientWidth + 1 }; });
    const header = element.closest('tr').querySelector('th').getBoundingClientRect();
    return { values, headerBottom: header.bottom, top: element.getBoundingClientRect().top, width: element.clientWidth, scrollWidth: element.scrollWidth };
  });
  expect(geometry.top).toBeGreaterThanOrEqual(geometry.headerBottom - 1);
  expect(Math.max(...geometry.values.map(box => box.top)) - Math.min(...geometry.values.map(box => box.top))).toBeLessThanOrEqual(1);
  expect(geometry.values.every(box => box.fits)).toBe(true);
  for (let index = 1; index < geometry.values.length; index++) expect(geometry.values[index].left).toBeGreaterThanOrEqual(geometry.values[index - 1].right - 1);
  if (keyboard && geometry.scrollWidth > geometry.width + 1) {
    await group.focus();
    await group.press('ArrowRight');
    await expect.poll(() => group.evaluate(element => element.scrollLeft)).toBeGreaterThan(0);
    // Finish the browser's native keyboard animation before testing the end and reset.
    await group.evaluate(element => new Promise((resolve, reject) => {
      let previous = element.scrollLeft, stable = 0, frames = 0;
      const sample = () => {
        const current = element.scrollLeft;
        stable = Math.abs(current - previous) < .1 ? stable + 1 : 0;
        previous = current;
        if (stable >= 6) resolve();
        else if (++frames > 120) reject(new Error('Stats keyboard scrolling did not settle'));
        else requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    }));
    await group.evaluate(element => { element.scrollLeft = element.scrollWidth; });
    expect(await group.evaluate(element => element.querySelector('dd:last-child') !== null)).toBe(true);
    const edges = await group.evaluate(element => ({ viewport: element.getBoundingClientRect().right,
      last: element.querySelector('.hds-mobile-stats > :last-child').getBoundingClientRect().right }));
    expect(edges.last).toBeLessThanOrEqual(edges.viewport + 1);
    await group.evaluate(element => { element.scrollLeft = 0; });
    await expect.poll(() => group.evaluate(element => element.scrollLeft)).toBe(0);
  }
}

async function banners(page, width, testInfo) {
  const banners = page.getByRole('region', { name: 'Recent winner examples' }).getByRole('status');
  await expect(banners).toHaveCount(2);
  const metrics = [];
  for (const banner of await banners.all()) {
    metrics.push(await banner.evaluate(element => {
      const rect = element.getBoundingClientRect();
      const text = [...element.querySelectorAll('.hds-winner-banner__room,.hds-winner-banner__names,.hds-winner-banner__line,.hds-winner-banner__score')];
      return { height: rect.height, trophy: element.querySelector('.hds-winner-banner__trophy').getBoundingClientRect().width,
        scoreFont: parseFloat(getComputedStyle(element.querySelector('.hds-winner-banner__score > b')).fontSize),
        contained: text.every(item => { const box = item.getBoundingClientRect(); return box.left >= rect.left && box.right <= rect.right + 1 && box.top >= rect.top && box.bottom <= rect.bottom + 1 && item.scrollHeight <= item.clientHeight + 1; }) };
    }));
  }
  await expect(banners.first().getByText('Put it on your résumé.', { exact: true })).toBeVisible();
  await expect(banners.last().getByText('Don’t spend it all at once.', { exact: true })).toBeVisible();
  for (const metric of metrics) {
    expect(metric.contained).toBe(true);
    expect(metric.trophy).toBe(width <= 640 ? 14 : 26);
    expect(metric.scoreFont).toBe(width <= 640 ? 15 : 20);
  }
  if (width <= 640) {
    expect(metrics[0].height).toBeLessThanOrEqual(56);
    expect(metrics[1].height).toBeLessThanOrEqual(76);
    for (const banner of await banners.all()) {
      const rows = await banner.evaluate(element => {
        const room = element.querySelector('.hds-winner-banner__room').getBoundingClientRect();
        const score = element.querySelector('.hds-winner-banner__score').getBoundingClientRect();
        const entry = element.querySelector('.hds-winner-banner__entry').getBoundingClientRect();
        return { roomBottom: room.bottom, scoreBottom: score.bottom, entryTop: entry.top,
          centerDifference: Math.abs((room.top + room.bottom - score.top - score.bottom) / 2), roomRight: room.right, scoreLeft: score.left };
      });
      expect(rows.centerDifference).toBeLessThanOrEqual(1);
      expect(rows.roomRight).toBeLessThanOrEqual(rows.scoreLeft - 5);
      expect(rows.entryTop).toBeGreaterThanOrEqual(Math.max(rows.roomBottom, rows.scoreBottom));
    }
  }
  const longBanners = page.getByRole('region', { name: 'Long winner examples' }).getByRole('status');
  await expect(longBanners).toHaveCount(2);
  await expect(longBanners.first().locator('.hds-winner-banner__names')).toHaveText([longManager, 'Another Equally Long Harbour Lights Hockey Department', 'UnbrokenChampionshipWinningManagerName']);
  for (const banner of await longBanners.all()) {
    expect(await banner.evaluate(element => [...element.querySelectorAll('.hds-winner-banner__room,.hds-winner-banner__entry,.hds-winner-banner__score')].every(item => {
      const box = item.getBoundingClientRect(), container = element.getBoundingClientRect();
      return box.left >= container.left && box.right <= container.right + 1 && box.bottom <= container.bottom + 1
        && item.scrollWidth <= item.clientWidth + 1 && item.scrollHeight <= item.clientHeight + 1;
    }))).toBe(true);
  }
  await page.getByRole('region', { name: 'Recent winner examples' }).screenshot({ path: testInfo.outputPath(`winner-banners-${width}.png`) });
  await testInfo.attach('winner-banner-measurements', { body: JSON.stringify({ width, metrics }, null, 2), contentType: 'application/json' });
}

for (const viewport of viewports) test(`standings preserve readable rows at ${viewport.width}×${viewport.height}`, async ({ page, baseURL }, testInfo) => {
  const errors = [], unexpected = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize(viewport);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/*', route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin === baseURL && !url.pathname.startsWith('/api/')) return route.continue();
    if (url.origin === 'https://fonts.googleapis.com' && request.resourceType() === 'stylesheet') return route.continue();
    if (url.origin === 'https://fonts.gstatic.com' && request.resourceType() === 'font') return route.continue();
    unexpected.push(url.pathname); return route.abort();
  });
  await page.goto(fixture);
  const table = page.getByRole('table', { name: 'Current synthetic standings', exact: true });
  await expect(table).toBeVisible();
  const fonts = await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(['700 16px "Sora"', '700 16px "Barlow Condensed"', '400 12px "DM Mono"'].map(font => document.fonts.load(font)));
    await document.fonts.ready;
    return [...document.fonts].filter(font => font.status === 'loaded').map(font => font.family.replaceAll('"', ''));
  });
  expect(fonts).toEqual(expect.arrayContaining(['Sora', 'Barlow Condensed', 'DM Mono']));
  await testInfo.attach('loaded-fonts', { body: JSON.stringify([...new Set(fonts)]), contentType: 'application/json' });
  const rows = table.locator('.hds-manager-row');
  expect(await rows.locator('.hds-score-name').allTextContents()).toEqual(await page.evaluate(() => window.dailyMobileStandingsFixture.expectedNames));
  const leader = rows.first(), toggle = leader.getByRole('button', { name: longManager + ' (you)', exact: true });
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await toggle.focus(); await toggle.press('Enter');
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  const roster = page.locator(`[id="${await toggle.getAttribute('aria-controls')}"]`);
  await expect(roster.locator('.hds-player-row')).toHaveCount(7);
  const player = roster.locator('.hds-player-row').first();
  await expect(player.getByRole('button', { name: longPlayer, exact: true })).toBeVisible();
  await headerAssociations(leader); await headerAssociations(player);
  const headerIds = await page.locator('thead th[id]').evaluateAll(elements => elements.map(element => element.id));
  expect(new Set(headerIds).size).toBe(headerIds.length);
  if ([320, 1440].includes(viewport.width)) {
    await playerTooltip(page, player, testInfo);
    await testInfo.attach('standings-accessibility-tree', { body: await table.ariaSnapshot(), contentType: 'text/plain' });
  }
  await expect(roster.locator('.hds-player-row').nth(1).locator('.hds-fp')).toHaveText('-123.45');
  await expect(player.locator('.hds-fp')).toHaveText('1234.56');
  await expect(leader.locator('.hds-fp')).toHaveText(await page.evaluate(() => window.dailyMobileStandingsFixture.total));
  if (viewport.width <= 680) {
    await summaryRow(leader); await summaryRow(player, true);
    await statStrip(leader, 15, { keyboard: true }); await statStrip(player, 14);
    await expect(player.locator('.hds-player-cap-spacer')).not.toBeVisible();
    await expect(player.locator('.hds-mobile-stats-scroll dt').filter({ hasText: /^Cap bonus$/ })).toHaveCount(0);
  } else {
    await expect(table.getByRole('columnheader')).toHaveCount(20);
    await expect(leader.locator('.hds-mobile-stat-strip')).not.toBeVisible();
    const columns = await table.evaluate(element => {
      const cells = row => ['[data-label="Salary"]', '.hds-fp'].map(selector => { const box = row.querySelector(selector).getBoundingClientRect(); return { x: box.x, width: box.width }; });
      return { manager: cells(element.querySelector('.hds-manager-row')), player: cells(element.querySelector('.hds-player-row')) };
    });
    columns.manager.forEach((column, index) => { expect(column.x).toBeCloseTo(columns.player[index].x, 0); expect(column.width).toBeCloseTo(columns.player[index].width, 0); });
  }
  await banners(page, viewport.width, testInfo);
  await noOverflow(page);
  await page.screenshot({ path: testInfo.outputPath(`standings-${viewport.width}x${viewport.height}.png`), fullPage: true });
  const history = page.getByRole('table', { name: 'Historical synthetic standings', exact: true });
  const emptyToggle = history.getByRole('button', { name: 'Empty Roster Manager', exact: true });
  await emptyToggle.click();
  const emptyRoster = page.locator(`[id="${await emptyToggle.getAttribute('aria-controls')}"]`);
  await expect(emptyRoster.getByText('Empty slot', { exact: true })).toHaveCount(7);
  if (viewport.width <= 680) { await statStrip(history.locator('.hds-manager-row').first(), 2); await statStrip(emptyRoster.locator('.hds-player-row').first(), 1); }
  const noBonus = page.getByRole('table', { name: 'No bonus synthetic standings' });
  await expect(noBonus.locator('.hds-manager-row .hds-cap-bonus')).toHaveText('—');
  await expect(noBonus.locator('.hds-salary-bonus')).toHaveCount(0);
  const legacy = rows.filter({ has: page.getByRole('button', { name: 'Legacy Unknown Manager', exact: true }) });
  await expect(legacy.locator('.hds-fp')).toHaveText('—');
  await expect(legacy.getByRole('img', { name: 'Stats unavailable', exact: true })).toBeVisible();
  await noOverflow(page);
  expect(errors).toEqual([]); expect(unexpected).toEqual([]);
});
