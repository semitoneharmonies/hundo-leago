import { expect, test } from '@playwright/test';

const results = '/e2e/fixtures/daily-results-refresh.html';
async function contained(page) {
  const sizes = await page.evaluate(() => ({ width: innerWidth, page: document.documentElement.scrollWidth,
    panels: [...document.querySelectorAll('.hd-content,.hd-nav,.hds-rankings,.hds-own-roster,.hda-auction')].map(element => {
      const rect = element.getBoundingClientRect();
      return { left: rect.left, right: rect.right };
    }) }));
  expect(sizes.page).toBeLessThanOrEqual(sizes.width);
  for (const panel of sizes.panels) {
    expect(panel.left).toBeGreaterThanOrEqual(0);
    expect(panel.right).toBeLessThanOrEqual(sizes.width + 1);
  }
  if (sizes.width <= 480) {
    for (const table of await page.locator('.hd-leaderboard-scroll,.hds-own-roster .hds-table-scroll').all()) {
      expect(await table.evaluate(element => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
    }
  }
}
test.beforeEach(async ({ page, baseURL }) => {
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.origin === baseURL && !url.pathname.startsWith('/api/') ? route.continue() : route.abort();
  });
});

test('lobby tooltips and help controls fit the viewport', async ({ page }, testInfo) => {
  await page.goto(results + '#/daily');
  await expect(page.getByRole('region', { name: 'Daily rooms', exact: true })).toBeVisible();
  await expect(page.locator('.hd-audio-actions')).toHaveCount(0);
  await expect(page.locator('.hd-nav').getByText(/Practice|Open room/)).toHaveCount(0);
  const button = page.getByRole('button', { name: 'Classic auction timing' }).first();
  if (testInfo.project.use.isMobile) await button.tap();
  else await button.hover();
  await expect(page.getByRole('tooltip')).toHaveText('30 minutes maximum120 seconds per playerPlayer timers never extend the room deadline.');
  const tooltip = await page.getByRole('tooltip').boundingBox();
  expect(tooltip.x).toBeGreaterThanOrEqual(0);
  expect(tooltip.x + tooltip.width).toBeLessThanOrEqual(page.viewportSize().width);
  await page.getByRole('heading', { name: 'Rooms', exact: true }).click();
  const bonus = page.getByRole('button', { name: 'Cap savings bonus: 0.25%' }).first();
  if (testInfo.project.use.isMobile) await bonus.tap();
  else await bonus.hover();
  await expect(page.getByRole('tooltip')).toContainText('0.25% per $1 saved');
  const bonusTooltip = await page.getByRole('tooltip').boundingBox();
  expect(bonusTooltip.x).toBeGreaterThanOrEqual(0);
  expect(bonusTooltip.x + bonusTooltip.width).toBeLessThanOrEqual(page.viewportSize().width);
  await contained(page);
  await page.screenshot({ path: testInfo.outputPath('lobby.png'), fullPage: true });
});

test('waiting and live auction controls fit while ended rooms hide audio and show base FP', async ({ page }, testInfo) => {
  await page.goto(results + '#/daily/rooms/waiting-room');
  await expect(page.locator('.hd-audio-actions .hd-action')).toHaveCount(2);
  await expect(page.locator('.hd-room-cap-rate').first()).toHaveText('Cap savings bonus 0.25%per $1 saved');
  await contained(page);
  await page.screenshot({ path: testInfo.outputPath('waiting.png'), fullPage: true });
  await page.evaluate(async () => {
    const room = window.dailyResultsFixture.rooms.find(item => item.id === 'waiting-room');
    Object.assign(room, { phase: 'auction', joined: true, auctionFormat: 'rapid', outlineColour: 'ice-blue',
      auctionStartsAt: new Date(Date.now() - 10_000).toISOString(), auctionEndsAt: new Date(Date.now() + 590_000).toISOString(),
      playerAuctionSeconds: 60, biddingVersion: 'minute-floor-v1', nominationMinimum: 1,
      nominationMinimumIntervalMs: 30_000, nominationMinimumIncreasesAt: new Date(Date.now() + 20_000).toISOString(),
      members: [{ id: 'synthetic-daily-viewer', name: 'Harbour Lights', roster: [], remainingCap: 100, availableCap: 100, spent: 0, reserved: 0 }],
      availablePlayers: [{ id: 'pool', name: 'Pool Skater', position: 'F', team: 'VAN', opponent: 'SEA' }], auctions: [],
      bidLimits: { F: { maxAmount: 94 }, D: { maxAmount: 94 } }, rules: { minBid: 1, cap: 100 } });
    await window.dailyResultsClient.invalidateQueries({ queryKey: ['daily'] });
  });
  await expect(page.getByLabel('New player minimum $1')).toBeVisible();
  expect(await page.locator('.hda-minimum').evaluate(element => Number.parseFloat(getComputedStyle(element).fontSize))).toBeGreaterThanOrEqual(16);
  await expect(page.locator('.hd-audio-actions .hd-action')).toHaveCount(2);
  await expect(page.locator('.hd-room-box[aria-labelledby="hd-room-waiting-room"]')).toHaveAttribute('data-room-outline', 'ice-blue');
  await contained(page);
  await page.screenshot({ path: testInfo.outputPath('auction.png'), fullPage: true });
  await page.goto(results + '#/daily/rooms/finished-room');
  await expect(page.locator('.hd-audio-actions')).toHaveCount(0);
  const standings = page.getByRole('table', { name: 'Manager rankings', exact: true }).first();
  await expect(standings.getByRole('columnheader', { name: 'FP', exact: true })).toHaveCount(1);
  await standings.getByRole('button', { name: 'Harbour Lights (you)' }).click();
  const roster = page.getByRole('table', { name: 'Your roster slots', exact: true }).first();
  await expect(roster.getByRole('columnheader', { name: 'Cap bonus' })).toHaveCount(0);
  if (page.viewportSize().width <= 680) expect(await standings.evaluate(element => element.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
  await contained(page);
  await page.screenshot({ path: testInfo.outputPath('results.png'), fullPage: true });
  expect(await page.evaluate(() => window.dailyResultsFixture.unexpected)).toEqual([]);
});

test('creation fits the screen and preserves edited names across formats', async ({ page }, testInfo) => {
  await page.goto('/e2e/fixtures/daily-room-options.html#/daily/create');
  const name = page.getByLabel('Room name', { exact: true });
  await expect(name).toHaveValue("Harbour Lights's Room ☕");
  await page.getByRole('radio', { name: 'Rapid', exact: true }).check();
  await expect(name).toHaveValue("Harbour Lights's Room ⚡");
  await name.fill('Friends on Ice');
  await page.getByRole('radio', { name: 'Classic', exact: true }).check();
  await expect(name).toHaveValue('Friends on Ice');
  if (page.viewportSize().width <= 680) expect(await name.evaluate(element => Number.parseFloat(getComputedStyle(element).fontSize))).toBeGreaterThanOrEqual(16);
  await contained(page);
  await page.screenshot({ path: testInfo.outputPath('creation.png'), fullPage: true });
});
