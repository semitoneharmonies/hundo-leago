import { expect, test } from '@playwright/test';

const fixture = '/e2e/fixtures/daily-results-refresh.html?refinements=1';
const lobby = fixture + '#/daily';
const card = page => page.locator('.hds-room-card').filter({ has: page.getByRole('heading', { name: 'Tonight’s Auction', exact: true }) });
const flag = page => page.getByRole('complementary', { name: 'Daily setup reminder' });

test.beforeEach(async ({ page, baseURL }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.origin === baseURL && !url.pathname.startsWith('/api/') ? route.continue() : route.abort();
  });
});

async function clean(page) {
  expect(await page.evaluate(() => window.dailyResultsFixture.unexpected)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
}

async function clickPoint(page, locator, corner = false) {
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  const point = { x: box.x + (corner ? 4 : box.width / 2), y: box.y + (corner ? 4 : box.height / 2) };
  expect(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('a')?.getAttribute('href'), point)).toBe('#/daily/rooms/waiting-room');
  await page.mouse.click(point.x, point.y);
}

async function expectRow(page, row) {
  await expect(row.locator('li')).toHaveCount(16);
  const layout = await row.evaluate(element => {
    const items = [...element.querySelectorAll('li')];
    const rects = items.map(item => item.getBoundingClientRect());
    return { tops: rects.map(rect => rect.top), colours: items.slice(0, 4).map(item => getComputedStyle(item).color),
      width: element.clientWidth, scrollWidth: element.scrollWidth,
      overlap: rects.some((rect, index) => index && rect.left < rects[index - 1].right - 1),
      textOverflow: items.some(item => item.scrollWidth > item.clientWidth + 1) };
  });
  expect(Math.max(...layout.tops) - Math.min(...layout.tops)).toBeLessThanOrEqual(1);
  expect(layout.colours).toEqual(['rgb(99, 183, 255)', 'rgb(255, 202, 84)', 'rgb(255, 202, 84)', 'rgb(94, 242, 164)']);
  expect(layout.overlap).toBe(false);
  expect(layout.textOverflow).toBe(false);
  if (page.viewportSize().width >= 1440) expect(layout.scrollWidth).toBeLessThanOrEqual(layout.width + 1);
  if (page.viewportSize().width <= 680) expect(layout.scrollWidth).toBeGreaterThan(layout.width);
  if (layout.scrollWidth > layout.width) {
    await row.evaluate(element => { element.scrollLeft = element.scrollWidth; });
    expect(await row.evaluate(element => element.scrollLeft)).toBeGreaterThan(0);
    const rightEdge = await row.evaluate(element => ({ viewport: element.getBoundingClientRect().right, game: element.querySelector('li:last-child').getBoundingClientRect().right }));
    expect(rightEdge.game).toBeLessThanOrEqual(rightEdge.viewport + 1);
    await row.evaluate(element => { element.scrollLeft = 0; });
  }
}

test('whole card is a native link and its right strip spans the complete card', async ({ page }, testInfo) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(lobby);
  const room = card(page);
  await expect(room.getByRole('link', { name: 'View room', exact: true })).toHaveAttribute('href', '#/daily/rooms/waiting-room');
  const geometry = await room.evaluate(element => {
    const outer = element.getBoundingClientRect(), strip = element.querySelector('.hds-room-link').getBoundingClientRect();
    return { top: strip.top - outer.top, bottom: outer.bottom - strip.bottom, right: outer.right - strip.right };
  });
  for (const value of Object.values(geometry)) expect(Math.abs(value)).toBeLessThanOrEqual(2);
  await room.screenshot({ path: testInfo.outputPath('room-card.png') });
  for (const part of ['title', 'time', 'background', 'strip']) {
    const target = part === 'title' ? room.locator('h3') : part === 'time' ? room.locator('time') : part === 'strip' ? room.locator('.hds-room-link') : room;
    await clickPoint(page, target, part === 'background');
    await expect(page).toHaveURL(/#\/daily\/rooms\/waiting-room$/);
    await expect(page.locator('article.hd-room-box')).toHaveCount(1);
    await page.getByRole('link', { name: 'All rooms', exact: true }).click();
    await expect(room).toBeVisible();
  }
  await clean(page);
  expect(errors).toEqual([]);
  expect(await page.evaluate(() => window.dailyResultsFixture.requests.filter(request => request.method !== 'GET'))).toEqual([]);
});

test('format bonus and all manager names open without navigating while Join remains separate', async ({ page }, testInfo) => {
  await page.goto(lobby);
  const room = card(page);
  for (const [name, text] of [['Classic auction timing', '30 minutes maximum'], ['Cap savings bonus: 0.25%', '0.25% per $1 saved'], ['4 of 8 managers', 'Northern Harbour Hockey Club']]) {
    const button = room.getByRole('button', { name, exact: true });
    if (testInfo.project.use.isMobile) await button.tap(); else await button.hover();
    const tooltip = page.getByRole('tooltip');
    await expect(tooltip).toContainText(text);
    await expect(page).toHaveURL(/#\/daily$/);
    const box = await tooltip.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize().width);
    if (name === '4 of 8 managers') {
      await expect(tooltip.locator('li')).toHaveText(['Harbour Lights', 'Bench Warmers', 'Ice Breakers', 'Northern Harbour Hockey Club']);
      await page.screenshot({ path: testInfo.outputPath('manager-tooltip.png'), fullPage: true });
    }
    await page.getByRole('heading', { name: 'Rooms', exact: true }).click();
  }
  await room.getByRole('button', { name: 'Join Tonight’s Auction', exact: true }).click();
  await expect(page).toHaveURL(/#\/daily\/rooms\/waiting-room$/);
  expect(await page.evaluate(() => window.dailyResultsFixture.requests.filter(request => request.method !== 'GET'))).toEqual([{ path: '/api/v1/daily/rooms/waiting-room/join', method: 'POST' }]);
  await expect(page.locator('article.hd-room-box')).toHaveCount(4);
  await clean(page);
});

test('day dividers and all sixteen game colours fit one row in lobby and Room Standings', async ({ page }, testInfo) => {
  await page.goto(lobby);
  await expect(page.locator('.hds-day-heading')).toHaveCount(2);
  const separator = await page.locator('.hds-room-group').nth(1).evaluate(element => getComputedStyle(element).borderTopWidth);
  expect(Number.parseFloat(separator)).toBeGreaterThan(0);
  await expectRow(page, page.locator('.hds-day-heading .hd-slate-games').first());
  await page.screenshot({ path: testInfo.outputPath('lobby.png'), fullPage: true });
  await page.locator('.hds-room-card').filter({ has: page.getByRole('heading', { name: 'Late Ice', exact: true }) }).getByRole('link', { name: 'View room' }).click();
  const standingsGames = page.locator('.hds-standings-title .hd-slate-games');
  await expect(standingsGames).toHaveCount(1);
  await expectRow(page, standingsGames);
  if (page.viewportSize().width > 680) {
    const heading = await page.getByRole('heading', { name: 'Room standings', exact: true }).boundingBox();
    const games = await standingsGames.boundingBox();
    expect(games.x).toBeGreaterThanOrEqual(heading.x + heading.width);
    expect(games.y).toBeLessThan(heading.y + heading.height);
  }
  await standingsGames.screenshot({ path: testInfo.outputPath('standings-games.png') });
  await clean(page);
});

test('joined rooms stay chronological across days and direct unjoined viewing stays standalone', async ({ page }, testInfo) => {
  await page.goto(fixture + '#/daily/rooms/live-room');
  await expect(page.locator('article.hd-room-box')).toHaveCount(3);
  expect(await page.locator('article.hd-room-box > header :is(h1,h2)').allTextContents()).toEqual(['Earlier Joined', 'Late Ice', 'Next Day Joined']);
  await expect(page.getByRole('heading', { name: 'Late Ice', level: 1 })).toBeVisible();
  await expect(page.locator('.hd-room-day-divider')).toHaveCount(3);
  const dates = await page.locator('.hd-room-day-divider time').evaluateAll(elements => elements.map(element => element.dateTime));
  expect(dates).toEqual([...dates].sort());
  await page.screenshot({ path: testInfo.outputPath('joined-room-stack.png'), fullPage: true });
  await page.goto(fixture + '#/daily/rooms/waiting-room');
  await expect(page.locator('article.hd-room-box')).toHaveCount(1);
  await expect(page.getByRole('heading', { name: 'Tonight’s Auction', level: 1 })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Join room', exact: true })).toBeVisible();
  await clean(page);
});

test('setup reminder points at each target and expires after one eight-second visit', async ({ page }, testInfo) => {
  await page.clock.install();
  await page.goto(fixture + '&setup=1#/daily');
  await expect(flag(page)).toContainText('Choose your team colours');
  const visit = await page.evaluate(() => JSON.parse(localStorage.getItem('hundo:daily-setup:v1:synthetic-daily-viewer')));
  expect(visit.expiresAtMs - visit.startedAtMs).toBe(8000);
  const advanceTo = async offset => {
    const now = await page.evaluate(() => Date.now());
    await page.clock.fastForward(Math.max(0, visit.startedAtMs + offset - now));
  };
  const arrowAt = async target => {
    const arrow = await page.locator('.hd-setup-reminder__arrow').boundingBox();
    const button = await target.boundingBox();
    await testInfo.attach('setup-arrow-geometry', { body: JSON.stringify({ arrow, button }), contentType: 'application/json' });
    await page.screenshot({ path: testInfo.outputPath('setup-reminder-' + await flag(page).getAttribute('data-target') + '.png') });
    expect(Math.abs(arrow.x + arrow.width / 2 - button.x - button.width / 2)).toBeLessThanOrEqual(2);
    const box = await flag(page).boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize().width);
  };
  await arrowAt(page.getByRole('button', { name: 'Account menu' }));
  await advanceTo(2800);
  await expect(flag(page)).toContainText('Download the app');
  await advanceTo(5500);
  await expect(flag(page)).toContainText('Select notifications');
  await arrowAt(page.getByRole('link', { name: 'Daily notifications', exact: true }));
  await page.screenshot({ path: testInfo.outputPath('setup-reminder.png') });
  await advanceTo(8100);
  await expect(flag(page)).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Rooms', exact: true })).toBeVisible();
  await expect(flag(page)).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('hundo:daily-setup:v1:synthetic-daily-viewer')))).toEqual(visit);
  await clean(page);
});
