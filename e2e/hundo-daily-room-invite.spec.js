import { expect, test } from "@playwright/test";
import { resolve, sep } from "node:path";

const roomId = "412045fd-ab31-40bd-a84f-000000000001";
const viewer = { id: "visitor-1", displayName: "West Coast", status: "active", version: 1 };
const csrfToken = "C".repeat(43);
const roomPath = id => "/daily/rooms/" + id;
const member = (id, name) => ({ id, name, remainingCap: 100, availableCap: 100, reserved: 0, spent: 0, roster: [] });
const visitor = member(viewer.id, viewer.displayName);
const host = member("host-2", "Pacific Host");

function makeRoom(id, name, phase, { joined = true, capacity = 8 } = {}) {
  const offset = phase === "waiting" ? 20 : phase === "auction" ? -10 : -60;
  const at = minutes => new Date(Date.now() + minutes * 60_000).toISOString();
  const members = joined ? [host, visitor] : [host];
  return {
    id, name, phase, capacity, members, joined, memberCount: members.length,
    commissionerId: host.id, commissionerName: host.name, canClose: false,
    auctionStartsAt: at(offset), auctionEndsAt: at(offset + 30), firstGameAt: at(offset + 45),
    date: at(0).slice(0, 10), auctionFormat: "standard", mode: "regular",
    rules: { minBid: 1, cap: 100, lotSeconds: 120 }, availablePlayers: [], auctions: [], winners: [], games: [],
  };
}

// The same test can run against local Vite or the compiled site. Never forward a real API call.
async function installFixture(page, rooms, { signedIn = true, denied = false } = {}) {
  const { use, metadata } = test.info().project;
  const origin = new URL(use.baseURL).origin;
  const writes = [], errors = [], roomReads = [];
  let guest = null;
  page.on("pageerror", error => errors.push(error.message));
  await page.addInitScript(({ denied, userId }) => {
    localStorage.setItem("hundo:observed-install:v1", "installed");
    localStorage.setItem("hundo-daily-sound:" + userId, "off");
    localStorage.setItem("hundo-daily-auctioneer:" + userId, "off");
    localStorage.setItem("hundo:last-area:v1:" + userId, JSON.stringify({ product: "leago", leagueId: "prior" }));
    window.copiedInvites = [];
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: {
      async writeText(text) {
        if (denied) throw new DOMException("Clipboard blocked by user", "NotAllowedError");
        window.copiedInvites.push(text);
      },
    } });
  }, { denied, userId: viewer.id });
  await page.context().routeWebSocket("**/*", socket => socket.close());
  await page.route("**/*", async route => {
    const request = route.request(), url = new URL(request.url()), method = request.method();
    if (!url.pathname.startsWith("/api/v1/")) {
      if (url.origin !== origin || url.pathname.startsWith("/socket.io/")) return route.abort();
      if (metadata.buildDir) {
        const file = resolve(metadata.buildDir, request.isNavigationRequest() ? "index.html" : url.pathname.slice(1));
        if (!file.startsWith(resolve(metadata.buildDir) + sep) || !["GET", "HEAD"].includes(method)) return route.abort();
        return route.fulfill({ path: file });
      }
      return ["localhost", "127.0.0.1"].includes(url.hostname) ? route.continue() : route.abort();
    }
    let path = url.pathname.slice("/api/v1".length);
    const headers = {
      "access-control-allow-origin": origin, "access-control-allow-credentials": "true",
      "access-control-allow-methods": "GET, POST, DELETE, OPTIONS",
      "access-control-allow-headers": request.headers()["access-control-request-headers"] || "content-type",
    };
    if (method === "OPTIONS") return route.fulfill({ status: 204, headers });
    const answer = data => route.fulfill({ headers, json: { data, meta: { requestId: "room-invite", serverNowMs: Date.now() } } });
    const reject = (status, code) => route.fulfill({ status, headers, json: { error: { code, message: code, requestId: "room-invite" } } });
    if (path === "/analytics/aggregate") return answer({ accepted: true });
    if (method !== "GET") writes.push({ path, method, csrf: request.headers()["x-csrf-token"] });
    if (path === "/session") {
      if (method === "POST") signedIn = true;
      if (!signedIn) return reject(401, "SESSION_REQUIRED");
      return answer({ user: viewer, csrfToken, session: {
        id: "fixture-session", userId: viewer.id, version: 1, status: "active", createdAtMs: 1, lastUsedAtMs: 1,
        idleExpiresAtMs: Date.now() + 3_600_000, absoluteExpiresAtMs: Date.now() + 86_400_000,
      } });
    }
    if (path === "/daily/guest/session") {
      if (method === "POST") guest = { id: "daily-guest:123", displayName: request.postDataJSON().name + " (Guest)" };
      if (method === "DELETE") guest = null;
      return answer(guest ? { user: guest, csrfToken } : { user: null });
    }
    if (guest && path.startsWith("/daily/guest/")) path = path.replace("/daily/guest/", "/daily/");
    const reads = {
      "/daily/recent-winners": { rooms: [] },
      "/daily/history": { rooms: [], totalRooms: 0, nextOffset: null },
      "/daily/leaderboard": { entries: [], totalParticipants: 0 },
      "/leagues": { code: "LEAGUES_FOUND", leagues: [] },
      "/notifications": { code: "NOTIFICATIONS_FOUND", notifications: [], page: { nextCursor: null, hasMore: false } },
      "/daily/notifications": { notifications: [], unreadCount: 0 },
      "/daily/profile": { profile: { appearance: { patternTemplate: "even-two", primaryColour: "#445566", secondaryColour: "#112233" } } },
      "/daily/notification-settings": { configured: true, preferences: { enabled: false } },
      "/daily/reminders": { reminders: [] },
      "/daily/rooms": { rooms, slateOptions: [] },
    };
    if (method === "GET" && Object.hasOwn(reads, path)) return answer(reads[path]);
    for (const room of rooms) {
      const target = roomPath(room.id);
      if (method === "GET" && path === target) {
        roomReads.push(room.id);
        return answer({ room });
      }
      if (method === "GET" && path === target + "/chat") return answer({ messages: [], readOnly: false });
      if (method === "POST" && path === target + "/join") {
        room.joined = true;
        room.memberCount = room.members.push(guest ? member(guest.id, guest.displayName) : visitor);
        return answer({ room });
      }
    }
    errors.push(method + " " + path);
    return reject(404, "UNEXPECTED_FIXTURE_REQUEST");
  });
  return { origin, writes, errors, roomReads };
}

async function screenshot(page, state) {
  if (test.info().project.metadata.buildDir) {
    await page.screenshot({ path: test.info().outputPath(state + ".png"), animations: "disabled" });
  }
}
const card = (page, room) => page.getByRole("article", { name: room.name, exact: true });
const invite = article => article.getByRole("button", { name: "Copy invite link", exact: true });
const noOverflow = async page => expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);

for (const entry of ["lobby", "invitation"]) test("Daily guest plays via " + entry + " without signing up", async ({ page }, testInfo) => {
  const room = makeRoom(roomId, "Pacific Ice", "waiting", { joined: false });
  const { writes, errors } = await installFixture(page, [room], { signedIn: false });
  await page.goto(entry === "lobby" ? "/daily" : roomPath(room.id));
  await page.getByLabel("Guest name").fill("Mia");
  await expect(page.getByText(/won’t count on the leaderboard/)).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("daily-guest-entry.png"), animations: "disabled" });
  await noOverflow(page);
  await page.getByRole("button", { name: "Play as a guest" }).click();
  await expect(page.getByLabel("Daily guest session")).toContainText("Mia (Guest)");
  await noOverflow(page);
  if (entry === "lobby") {
    await page.getByRole("button", { name: "Dismiss Daily introduction" }).click();
    await page.getByRole("button", { name: "Join Pacific Ice" }).click();
  } else {
    await card(page, room).getByRole("button", { name: "Join room" }).click();
  }
  await expect(invite(card(page, room))).toBeVisible();
  await page.reload();
  await expect(invite(card(page, room))).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("daily-guest-room.png"), animations: "disabled" });
  await noOverflow(page);
  await page.getByRole("button", { name: "Leave guest mode" }).click();
  await page.getByRole("button", { name: "End session" }).click();
  await expect(page.getByLabel("Guest name")).toBeVisible();
  expect(writes).toEqual([
    { path: "/daily/guest/session", method: "POST", csrf: undefined },
    { path: "/daily/guest/rooms/" + room.id + "/join", method: "POST", csrf: csrfToken },
    { path: "/daily/guest/session", method: "DELETE", csrf: csrfToken },
  ]);
  expect(errors).toEqual([]);
});

test("members copy each open room's own link from the stack without exposing the current query or hash", async ({ page }) => {
  const waiting = makeRoom(roomId, "Sunset League", "waiting");
  const live = makeRoom("ongoing-room", "Lunch Rush", "auction");
  const full = makeRoom("full-room", "Sold Out", "waiting", { capacity: 2 });
  const locked = makeRoom("scoring-room", "Scoreboard", "locked");
  const { origin, writes, errors } = await installFixture(page, [waiting, live, full, locked]);
  await page.goto(roomPath(roomId) + "?source=local#section");
  for (const unavailable of [full, locked]) {
    await expect(card(page, unavailable)).toBeVisible();
    await expect(invite(card(page, unavailable))).toHaveCount(0);
  }
  for (const room of [live, waiting]) {
    const article = card(page, room);
    await invite(article).scrollIntoViewIfNeeded();
    await screenshot(page, room.phase);
    await invite(article).click();
    await expect(article.getByText("Link copied", { exact: true })).toBeVisible();
    await noOverflow(page);
    await screenshot(page, room.phase + "-copied");
  }
  expect(await page.evaluate(() => window.copiedInvites)).toEqual([origin + roomPath(live.id), origin + roomPath(waiting.id)]);
  expect(writes).toEqual([]);
  expect(errors).toEqual([]);
});

test("denied clipboard access leaves a read-only link for manual copying", async ({ page }) => {
  const room = makeRoom(roomId, "Pacific Ice", "waiting");
  const { origin, writes, errors } = await installFixture(page, [room], { denied: true });
  await page.goto(roomPath(room.id));
  const article = card(page, room);
  await invite(article).click();
  const field = article.getByLabel("Room invite link", { exact: true });
  await expect(field).toBeVisible();
  await expect(field).toHaveValue(origin + roomPath(room.id));
  await expect(field).toHaveJSProperty("readOnly", true);
  await screenshot(page, "fallback");
  await expect(article.getByText("Link copied", { exact: true })).toHaveCount(0);
  expect(await page.evaluate(() => window.copiedInvites)).toEqual([]);
  await noOverflow(page);
  expect(writes).toEqual([]);
  expect(errors).toEqual([]);
});

test("a guest returns to the exact invited room after sign-in and must explicitly join", async ({ page }) => {
  const room = makeRoom(roomId, "Pacific Ice", "waiting", { joined: false });
  const { origin, roomReads, writes, errors } = await installFixture(page, [room], { signedIn: false });
  await page.goto(roomPath(room.id));
  await page.getByRole("link", { name: "Sign in or create an account" }).click();
  expect(roomReads).toEqual([]);
  const form = page.getByRole("form", { name: "Sign in", exact: true });
  await form.getByLabel("Username or email").fill("invitee@example.test");
  await form.getByLabel("Password", { exact: true }).fill("synthetic-test-only");
  await form.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(origin + roomPath(room.id));
  const article = card(page, room);
  await expect(article.getByText("Watching as a spectator.")).toBeVisible();
  await expect(invite(article)).toHaveCount(0);
  await screenshot(page, "spectator");
  expect(writes.map(write => write.path)).toEqual(["/session"]);
  await article.getByRole("button", { name: "Join room", exact: true }).click();
  await expect(invite(article)).toBeVisible();
  await screenshot(page, "joined");
  expect(writes.slice(1)).toEqual([{ path: roomPath(room.id) + "/join", method: "POST", csrf: csrfToken }]);
  await noOverflow(page);
  expect(errors).toEqual([]);
});

