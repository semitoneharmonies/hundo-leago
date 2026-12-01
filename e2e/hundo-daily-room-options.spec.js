import { expect, test } from '@playwright/test';

const fixtureUrl = '/e2e/fixtures/daily-room-options.html#/daily/create';
// One creation flow: real UI -> agreed payload -> synthetic room view.
// No browser run is needed to load the fixture manually for visual review.
test('later starts update game inclusion and recommendations before a Rapid room is created', async ({ page, baseURL }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== new URL(baseURL).origin || url.pathname.startsWith('/api/')) {
      errors.push('Unexpected network request: ' + url.href);
      return route.abort();
    }
    return route.continue();
  });
  await page.goto(fixtureUrl);
  const gameDay = page.getByRole('combobox', { name: 'Game day', exact: true });
  await expect(gameDay.locator('option')).toHaveCount(8);
  await expect(gameDay).toHaveValue('2026-11-30');
  const games = page.getByRole('table', { name: 'NHL games for this day', exact: true });
  await expect(games.locator('tbody tr')).toHaveCount(7);
  await expect(games.getByText('Already started', { exact: true })).toHaveCount(1);
  const start = page.getByRole('combobox', { name: 'Auction start time', exact: true });
  const capacity = page.getByRole('combobox', { name: 'Maximum managers', exact: true });
  await start.selectOption('2026-11-30T22:30:00.000Z'); // 15:30 PT, locks16:00.
  await expect(games.getByText('Included', { exact: true })).toHaveCount(6);
  await expect(capacity).toHaveValue('10');
  await start.selectOption('2026-11-30T23:30:00.000Z'); // 16:30 PT, locks17:00.
  await expect(games.getByText('Included', { exact: true })).toHaveCount(4);
  await expect(games.getByText('Starts before rosters lock', { exact: true })).toHaveCount(2);
  await expect(capacity).toHaveValue('8');
  await capacity.selectOption('12');
  await page.getByRole('radio', { name: 'Rapid', exact: true }).check();
  await start.selectOption('2026-11-30T23:50:00.000Z'); // 16:50 PT, locks17:00.
  await expect(games.getByText('Included', { exact: true })).toHaveCount(4);
  await expect(capacity).toHaveValue('12'); // Explicit manager choice survives format changes.
  const bonus = page.getByRole('combobox', { name: 'Cap savings bonus', exact: true });
  await expect(bonus.locator('option')).toHaveCount(11);
  await bonus.selectOption('0.5');
  await page.getByLabel('Room name', { exact: true }).fill('Late Shift');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
  await page.getByRole('button', { name: 'Create room', exact: true }).click();
  await expect(page).toHaveURL(/#\/daily\/rooms\/synthetic-created-1$/);
  await expect(page.getByRole('heading', { name: 'Late Shift', exact: true })).toBeVisible();
  const result = await page.evaluate(() => ({ writes: window.dailyRoomOptionsFixture.writes,
    rooms: window.dailyRoomOptionsFixture.rooms, unexpected: window.dailyRoomOptionsFixture.unexpected }));
  expect(result.writes).toHaveLength(1);
  expect(result.writes[0].body).toEqual({ name: 'Late Shift', capacity: 12, slateDate: '2026-11-30',
    auctionStartsAt: '2026-11-30T23:50:00.000Z', allowSpectatorChat: false, auctionFormat: 'rapid', capBonusRatePercent: 0.5 });
  expect(result.writes[0].idempotencyKey).toBeTruthy();
  expect(result.rooms[0].games).toHaveLength(4);
  expect(result.rooms[0].auctionDurationMinutes).toBe(10);
  expect(result.rooms[0].playerAuctionSeconds).toBe(60);
  expect(result.unexpected).toEqual([]);
  expect(errors).toEqual([]);
});
