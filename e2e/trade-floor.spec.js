import { test, expect } from "@playwright/test";
import { writeFile } from "node:fs/promises";

test.beforeEach(async ({ page }, testInfo) => {
  await page.route("**/*", route => {
    const request = route.request(), url = new URL(request.url());
    const local = url.hostname === "127.0.0.1";
    const font = !testInfo.project.metadata.fallbackFonts && request.method() === "GET" &&
      ["fonts.googleapis.com", "fonts.gstatic.com"].includes(url.hostname) && ["stylesheet", "font"].includes(request.resourceType());
    return local || font ? route.continue() : route.abort();
  });
  const dense = testInfo.title.includes("dense");
  const received = testInfo.title.match(/dense ([23])-team received/);
  const query = new URLSearchParams({ ...(dense ? { dense: "1" } : {}), ...(received ? { received: received[1] } : {}), ...(testInfo.title.includes("combined dead-cap") ? { deadcap: "combined" } : {}), ...(testInfo.project.metadata.fontScale ? { font: String(testInfo.project.metadata.fontScale) } : {}) });
  await page.goto(`/e2e/fixtures/trade-floor.html?${query}`, { waitUntil: "domcontentloaded" });
  if (testInfo.project.use.isMobile) {
    await expect(page.getByRole("dialog", { name: "Rotate your phone" })).toBeVisible();
    await expect(page.locator('[inert][aria-hidden="true"]')).toHaveCount(1);
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(page.getByRole("dialog", { name: "Rotate your phone" })).toHaveCount(0);
  }
  if (received) await expect(page.getByRole("button", { name: "Accept", exact: true })).toBeEnabled();
  else await expect(page.getByRole("button", { name: "Add Jamie Drysdale to trade", exact: true })).toBeVisible();
  const fonts = await page.evaluate(async () => {
    await document.fonts.ready;
    const families = ["Barlow Condensed", "Sora", "DM Mono"];
    await Promise.allSettled(families.map(family => document.fonts.load(`700 16px "${family}"`)));
    await document.fonts.ready;
    return Object.fromEntries(families.map(family => [family, [...document.fonts].some(face => face.family.replaceAll('"', "") === family && face.status === "loaded")]));
  });
  const fontReceipt = testInfo.outputPath("font-status.json");
  await writeFile(fontReceipt, JSON.stringify({ intentionallyBlocked: Boolean(testInfo.project.metadata.fallbackFonts), loaded: fonts }, null, 2));
  await testInfo.attach("font-status", { path: fontReceipt, contentType: "application/json" });
});
const writes = page => page.evaluate(() => window.tradeFloorFixture.requests.filter(request => request.method === "POST" && !request.pathname.endsWith("/trades/preview")));
// App.css uses a viewport-height body scroller; expand only the screenshot surface.
const captureStyle = "html, body { height: auto !important; overflow: visible !important; }";
async function noOverflow(page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  if (!test.info().project.use.isMobile) return;
  const failures = await page.locator('div[class*="floorGrid"], div[class*="rosterGrid"], [role="group"][data-sides], [aria-label="Trade impact"] > div, .hl-trade-team-preview').evaluateAll(grids => grids.flatMap(grid => {
    const panels = [...grid.children].filter(element => ["SECTION", "ARTICLE"].includes(element.tagName));
    if (panels.length < 2) return [];
    const rects = panels.map(panel => panel.getBoundingClientRect()), first = rects[0];
    const errors = rects.slice(1).flatMap((rect, index) => [
      ...(Math.abs(rect.top - first.top) > 1 ? [`Team ${index + 2} stacked below another team`] : []),
      ...(rect.left < rects[index].right ? [`Team ${index + 2} overlaps another team`] : []),
    ]);
    if (grid.scrollWidth > grid.clientWidth + 1 && !["auto", "scroll"].includes(getComputedStyle(grid).overflowX)) errors.push("Wide team panels lack a local scroll container");
    return errors.map(error => `${grid.className}: ${error}; columns=${getComputedStyle(grid).gridTemplateColumns}; viewport=${innerWidth}x${innerHeight}; landscape=${matchMedia("(orientation: landscape)").matches}; coarse=${matchMedia("(pointer: coarse)").matches}; sides=${getComputedStyle(grid).getPropertyValue("--trade-sides")}`);
  }));
  expect(failures).toEqual([]);
}

async function deadCapCardFits(card) {
  const failures = await card.evaluate(article => {
    const errors = [], face = article.firstElementChild, controls = article.querySelector('[class*="deadCapControls"]'), destination = article.querySelector('[aria-label="Destination for Dead cap"]');
    if (!face || !controls) return ["Dead-cap card controls missing"];
    const outer = article.getBoundingClientRect(), faceRect = face.getBoundingClientRect(), controlsRect = controls.getBoundingClientRect();
    if (faceRect.bottom > controlsRect.top + 1) errors.push("Dead-cap controls overlap the contract");
    if (destination && controlsRect.bottom > destination.getBoundingClientRect().top + 1) errors.push("Dead-cap controls overlap its destination");
    for (const element of article.querySelectorAll('h4, [aria-label="Contract details"], input, button, small')) {
      const rect = element.getBoundingClientRect();
      if (rect.left < outer.left - 1 || rect.right > outer.right + 1 || rect.top < outer.top - 1 || rect.bottom > outer.bottom + 1) errors.push(`${element.tagName} escapes dead-cap card`);
    }
    return errors;
  });
  expect(failures).toEqual([]);
}
async function playerCardFits(page, name, editable = true) {
  const cards = page.getByRole("article", { name, exact: true });
  expect(await cards.count()).toBeGreaterThan(0);
  for (const card of await cards.all()) await assertCardFits(card, editable);
}
async function assertCardFits(card, editable) {
  await expect(card.locator("dl dt")).toHaveText(["FP", "FP/G", "FP/$"]);
  const failures = await card.evaluate((article, editable) => {
    const errors = [], face = article.firstElementChild, metrics = article.querySelector("dl"),
      contract = article.querySelector('[aria-label="Contract details"]'), nameElement = article.querySelector("h4"),
      input = article.querySelector('input[type="number"]'), retention = input?.closest('[class*="retention"]'),
      destination = article.querySelector('[aria-label^="Destination for "]');
    const rect = element => element.getBoundingClientRect();
    function inside(inner, outer, label) {
      if (inner.left < outer.left - 1 || inner.top < outer.top - 1 || inner.right > outer.right + 1 || inner.bottom > outer.bottom + 1) errors.push(`${label} escapes its clipping boundary`);
    }
    function ordered(first, second, label) {
      if (first && second && rect(first).bottom > rect(second).top + 1) errors.push(`${label} overlaps`);
    }
    if (!face || !metrics || !contract || !nameElement || (editable && (!input || !retention))) return ["Required card regions missing"];
    for (const element of [nameElement, contract, metrics, ...metrics.querySelectorAll("dt,dd")]) {
      inside(rect(element), rect(face), `${element.tagName} inside card face`);
      const range = document.createRange(); range.selectNodeContents(element);
      for (const textRect of range.getClientRects()) inside(textRect, rect(face), `${element.tagName} text inside card face`);
    }
    ordered(nameElement, contract, "Player name/contract"); ordered(contract, metrics, "Contract/metrics");
    ordered(metrics, retention, "Metrics/retention"); ordered(face, retention, "Card face/retention"); ordered(retention, destination, "Retention/destination");
    for (const value of metrics.querySelectorAll("dd")) if (!/^\d+\.\d{2}$/.test(value.textContent.trim())) errors.push("Expected loaded season statistic");
    if (!editable && article.children[1]) { ordered(face, article.children[1], "Card face/notes"); inside(rect(article.children[1]), rect(article), "Read-only notes"); }
    for (const element of [...(input ? [input] : []), ...(retention?.querySelectorAll("button") || []), ...(destination ? [destination, ...destination.querySelectorAll("button")] : [])]) {
      inside(rect(element), rect(article), `${element.tagName} inside asset`);
      for (let ancestor = element.parentElement; ancestor && ancestor !== article; ancestor = ancestor.parentElement) {
        const css = getComputedStyle(ancestor);
        if (/(hidden|clip|auto|scroll)/.test(`${css.overflowX} ${css.overflowY}`)) inside(rect(element), rect(ancestor), `${element.tagName} inside ${ancestor.className}`);
      }
    }
    return errors;
  }, editable);
  expect(failures, `Every visible value/control must fit without clipping: ${await card.getAttribute("aria-label")}`).toEqual([]);
}
async function readOnlyCardsFit(page) {
  const cards = page.locator("article:has(> div > dl)");
  expect(await cards.count()).toBeGreaterThan(0);
  for (const card of await cards.all()) await assertCardFits(card, false);
}
async function teamHeadersMatch(page) {
  const headers = page.locator('header[class*="teamHeading"]');
  expect(await headers.count()).toBeGreaterThan(0);
  const mismatches = await headers.evaluateAll(elements => elements.flatMap(header => {
    const heading = header.querySelector("h3"), overlay = getComputedStyle(header, "::after");
    const response = header.querySelector('[data-response]'), outer = header.getBoundingClientRect(), badge = response?.getBoundingClientRect();
    return [
      ...(getComputedStyle(heading).textAlign !== "center" ? ["Team name is not centered"] : []),
      ...(!overlay.backgroundImage.includes("linear-gradient") || !overlay.backgroundImage.includes("rgb(9, 17, 33)") ? ["Centered dark gradient missing"] : []),
      ...(badge && (badge.top < heading.getBoundingClientRect().bottom || badge.bottom > outer.bottom || badge.left < outer.left || badge.right > outer.right) ? ["Response badge overlaps the name or escapes its team header"] : []),
    ];
  }));
  expect(mismatches).toEqual([]);
}

async function warningPanelsShareRow(page, teamCount) {
  const warnings = page.getByLabel("Acceptance preview", { exact: true });
  await expect(warnings.locator(":scope > article")).toHaveCount(teamCount);
  expect(await warnings.locator(":scope > article > strong").allTextContents()).toEqual(
    await page.getByRole("region", { name: "Trade impact", exact: true }).getByRole("heading", { level: 4 }).allTextContents());
  const failures = await warnings.evaluate(container => {
    const panels = [...container.children], boxes = panels.map(panel => panel.getBoundingClientRect()), errors = [];
    for (let index = 1; index < boxes.length; index++) {
      if (Math.abs(boxes[index].top - boxes[0].top) > 1) errors.push("Warning panels are stacked vertically");
      if (boxes[index].left < boxes[index - 1].right) errors.push("Warning panels overlap");
    }
    if (container.scrollWidth > container.clientWidth + 1 && !["auto", "scroll"].includes(getComputedStyle(container).overflowX)) errors.push("Wide warning row lacks local horizontal scrolling");
    return errors;
  });
  expect(failures).toEqual([]);
}

test("trade block link opens its panel after trade data loads", async ({ page }) => {
  await page.goto("/e2e/fixtures/trade-floor.html#trade-block", { waitUntil: "domcontentloaded" });
  const panel = page.getByRole("region", { name: "Trade block", exact: true });
  await expect(panel).toBeFocused();
  await expect(panel).toBeInViewport();
  expect(await writes(page)).toHaveLength(0);
});

test("saved preview alternatives remain available and keep recipient labels", async ({ page }, testInfo) => {
  await page.getByRole("combobox", { name: "Receiving team", exact: true }).selectOption({ label: "Benning Did Nothing Wrong" });
  for (const name of ["Jamie Drysdale", "Darren Raddysh"]) await page.getByRole("button", { name: `Add ${name} to trade`, exact: true }).click();
  const card = page.getByRole("article", { name: "Jamie Drysdale", exact: true });
  await expect(card.locator('[class*="retentionBadge"]')).toHaveCount(0);
  await page.getByRole("button", { name: "Increase retention for Jamie Drysdale" }).click();
  await expect(card.getByText("$0.25 retained", { exact: true })).toBeVisible();
  await playerCardFits(page, "Jamie Drysdale");
  await page.getByRole("button", { name: "Preview trade at top", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Review trade", exact: true })).toBeVisible();
  await expect(page.getByText("$0.25 retained", { exact: true })).toHaveCount(2);
  await readOnlyCardsFit(page);
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  await expect(page.getByText(/Draft saved in this browser/)).toBeInViewport();
  await page.getByRole("button", { name: "Edit trade at top", exact: true }).click();
  await page.getByRole("button", { name: "Increase retention for Jamie Drysdale" }).click();
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  await page.reload();
  const load = page.getByRole("button", { name: "Load draft", exact: true });
  await load.click();
  const menu = page.getByRole("menu", { name: "Saved trade drafts" });
  await expect(menu.getByRole("menuitem", { name: /^Remove draft / })).toHaveCount(2);
  await expect(menu.getByRole("menuitem", { name: /^Benning Did Nothing Wrong 2/ })).toBeVisible();
  await page.keyboard.press("Escape"); await expect(menu).toHaveCount(0); await expect(load).toBeFocused();
  await load.click();
  await page.getByRole("heading", { name: "Trades", exact: true }).click();
  await expect(menu).toHaveCount(0);
  if (!testInfo.project.use.isMobile) await page.setViewportSize({ width: 390, height: 844 });
  await load.click();
  const bounds = await menu.boundingBox();
  expect(bounds.x).toBeGreaterThanOrEqual(0);
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(page.viewportSize().width);
  await page.screenshot({ path: testInfo.outputPath("saved-drafts-menu.png"), style: captureStyle });
  await menu.getByRole("menuitem", { name: /^Benning Did Nothing Wrong 1/ }).click();
  await expect(page.getByRole("spinbutton", { name: "Retained salary for Jamie Drysdale" })).toHaveValue("0.25");
  expect(await writes(page)).toHaveLength(0);
});

test("trade notes stay with the chosen draft and the X removes only its saved copy", async ({ page }, testInfo) => {
  await page.getByRole("combobox", { name: "Receiving team", exact: true }).selectOption({ label: "Benning Did Nothing Wrong" });
  for (const name of ["Jamie Drysdale", "Darren Raddysh"]) await page.getByRole("button", { name: `Add ${name} to trade`, exact: true }).click();
  const field = page.getByRole("textbox", { name: /Notes/ });
  const save = page.getByRole("button", { name: "Save draft", exact: true });
  const load = page.getByRole("button", { name: "Load draft", exact: true });
  await field.fill("First option");
  await save.click();
  const note = "Could you make this work before our next matchup? 🏒";
  await field.fill(note);
  await save.click();
  await field.fill("🏒".repeat(101));
  await expect(field).toHaveValue("🏒".repeat(100));
  await expect(page.getByText("100/100", { exact: true })).toBeVisible();
  await load.click();
  await page.screenshot({ path: testInfo.outputPath("draft-menu.png") });
  await page.getByRole("menuitem", { name: /^Remove draft .* 1$/ }).click();
  await expect(field).toHaveValue("🏒".repeat(100));
  await load.click();
  await expect(field).toHaveValue(note);
  await page.getByRole("button", { name: /^Remove draft / }).click();
  await expect(load).toHaveCount(0);
  await expect(field).toHaveValue(note);
  await field.scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath("notes-editor.png") });
  await page.getByRole("button", { name: "Preview trade", exact: true }).click();
  await expect(page.getByText(note, { exact: true })).toBeVisible();
  expect(await writes(page)).toHaveLength(0);
  await page.getByRole("button", { name: "Send trade", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Trade details" })).toBeVisible();
  const message = page.getByText(note, { exact: true });
  await expect(message).toBeVisible();
  await message.scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath("sent-note.png") });
  await noOverflow(page);
  expect((await writes(page))[0].body.note).toBe(note);
});

test("saved three-team preview restores from the default builder", async ({ page }) => {
  await page.getByRole("button", { name: "Three-team trade", exact: true }).click();
  await page.getByRole("combobox", { name: "Invited team 1", exact: true }).selectOption({ label: "Benning Did Nothing Wrong" });
  await page.getByRole("combobox", { name: "Invited team 2", exact: true }).selectOption({ label: "Wolfy's" });
  for (const name of ["Jamie Drysdale", "Darren Raddysh", "Sidney Crosby"]) await page.getByRole("button", { name: `Add ${name} to trade`, exact: true }).click();
  for (const [name, destination] of [["Jamie Drysdale", "Wolfy's"], ["Darren Raddysh", "Own Goal Hat Trick"], ["Sidney Crosby", "Benning Did Nothing Wrong"]]) {
    await page.getByRole("group", { name: `Destination for ${name}`, exact: true }).getByRole("button", { name: destination, exact: true }).click();
  }
  await page.getByRole("button", { name: "Preview trade at top", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Review trade", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  await expect(page.getByRole("button", { name: "Load draft", exact: true })).toContainText("Benning Did Nothing Wrong + Wolfy's");
  await page.reload();
  await expect(page.getByRole("button", { name: "Two-team trade", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Load draft", exact: true }).click();
  await expect(page.getByRole("button", { name: "Three-team trade", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("group", { name: "Destination for Jamie Drysdale", exact: true }).getByRole("button", { name: "Wolfy's", exact: true })).toHaveAttribute("aria-pressed", "true");
  expect(await writes(page)).toHaveLength(0);
});

test("saved partial draft marks a lost player red without discarding the snapshot", async ({ page }, testInfo) => {
  await page.getByRole("button", { name: "Add Jamie Drysdale to trade", exact: true }).click();
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  await page.reload();
  await page.getByRole("button", { name: "Load draft", exact: true }).click();
  await expect(page.getByRole("article", { name: "Jamie Drysdale", exact: true })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Receiving team", exact: true })).toHaveValue("");
  const saved = await page.evaluate(() => {
    const key = Object.keys(localStorage).find(key => key.startsWith("hundo:trade-draft:v2:"));
    const workspace = [...window.tradeFloorFixture.workspaces.values()].find(item => item.players.some(player => player.name === "Jamie Drysdale"));
    const player = workspace.players.find(player => player.name === "Jamie Drysdale");
    workspace.players = workspace.players.filter(item => item !== player);
    workspace.tradeAssets.contracts = workspace.tradeAssets.contracts.filter(item => item.id !== player.contract.id);
    return { key, raw: localStorage.getItem(key) };
  });
  await page.getByRole("button", { name: "Load draft", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Jamie Drysdale is no longer available");
  await expect(page.getByRole("button", { name: "Load draft", exact: true })).toHaveClass(/unavailableDraft/);
  await expect(page.getByRole("button", { name: "Load draft", exact: true })).toHaveCSS("color", "rgb(255, 144, 155)");
  const heading = await page.getByRole("heading", { name: "Trades", exact: true }).boundingBox();
  const error = await page.getByRole("alert").boundingBox();
  expect(error.x >= heading.x + heading.width || error.y >= heading.y + heading.height || heading.y >= error.y + error.height).toBe(true);
  expect(await page.evaluate(key => localStorage.getItem(key), saved.key)).toBe(saved.raw);
  await page.screenshot({ path: testInfo.outputPath("unavailable-saved-draft.png"), style: captureStyle });
  expect(await writes(page)).toHaveLength(0);
});

test("two-team builder, saved draft and review remain clear on screen", async ({ page }) => {
  await expect(page.getByRole("combobox", { name: "Receiving team", exact: true })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Receiving team", exact: true })).toHaveValue("");
  await expect(page.getByRole("button", { name: "Preview trade at top", exact: true })).toBeDisabled();
  await page.getByRole("combobox", { name: "Receiving team", exact: true }).selectOption({ label: "Benning Did Nothing Wrong" });
  await page.getByRole("link", { name: "View Benning Did Nothing Wrong roster", exact: true }).click();
  await expect(page.getByRole("region", { name: "Benning Did Nothing Wrong roster", exact: true })).toBeFocused();
  await expect(page.getByRole("button", { name: "Sort all rosters by Term", exact: true })).toHaveCount(2);
  await page.getByRole("button", { name: "Sort all rosters by Salary", exact: true }).last().click();
  await expect(page.getByRole("region", { name: "Own Goal Hat Trick players", exact: true }).locator("tbody tr").first()).toContainText("Connor McDavid");
  await expect(page.getByRole("region", { name: "Benning Did Nothing Wrong players", exact: true }).locator("tbody tr").first()).toContainText("Nathan MacKinnon");
  await page.getByRole("button", { name: "Sort all rosters by FP/G", exact: true }).first().click();
  await expect(page.getByRole("region", { name: "Own Goal Hat Trick players", exact: true }).locator("tbody tr").first()).toContainText("Jack Hughes");
  await expect(page.getByRole("region", { name: "Benning Did Nothing Wrong players", exact: true }).locator("tbody tr").first()).toContainText("Darren Raddysh");
  await page.getByRole("button", { name: "Add Jamie Drysdale to trade", exact: true }).click();
  await page.getByRole("button", { name: "Remove Jamie Drysdale from trade", exact: true }).locator("xpath=ancestor::tr").locator("td").first().click();
  await expect(page.getByRole("article", { name: "Jamie Drysdale", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Add Jamie Drysdale to trade", exact: true }).click();
  await page.getByRole("button", { name: "Add Darren Raddysh to trade", exact: true }).click();
  await page.getByRole("button", { name: "Increase retention for Jamie Drysdale" }).click();
  await expect(page.getByRole("spinbutton", { name: "Retained salary for Jamie Drysdale" })).toHaveValue("0.25");
  await page.getByRole("button", { name: "Decrease retention for Jamie Drysdale" }).click();
  await expect(page.getByRole("spinbutton", { name: "Retained salary for Jamie Drysdale" })).toHaveValue("0");
  await page.getByRole("button", { name: "Add 2027-28 Round 1 Pick 1* from League Team 10", exact: true }).click();
  await expect(page.getByRole("button", { name: "Added 2027-28 Round 1 Pick 1* from League Team 10", exact: true })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Add 2027-28 Round 2 Pick 11 from League Team 10", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  expect(await writes(page)).toHaveLength(0);
  await page.reload();
  await page.getByRole("button", { name: "Load draft", exact: true }).click();
  await expect(page.getByRole("button", { name: "Remove Jamie Drysdale from trade", exact: true })).toBeEnabled();
  await playerCardFits(page, "Jamie Drysdale");
  await playerCardFits(page, "Darren Raddysh");
  await expect(page.getByLabel("Own Goal Hat Trick after-trade roster", { exact: true })).toContainText("Active 5/18Bench 1/4IR 0/4");
  await noOverflow(page);
  await teamHeadersMatch(page);
  await page.screenshot({ path: test.info().outputPath("trade-builder.png"), fullPage: true, style: captureStyle });
  await page.getByRole("button", { name: "Preview trade at top", exact: true }).click();
  await expect(page.getByRole("button", { name: "Send trade", exact: true })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Send trade at top", exact: true })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Edit trade at top", exact: true })).toBeVisible();
  await expect(page.getByRole("group", { name: "Trade breakdown", exact: true })).toContainText("FP/G");
  await expect(page.getByRole("group", { name: "Trade breakdown", exact: true })).not.toContainText(/\bAAV\b/);
  expect(await writes(page)).toHaveLength(0);
  await readOnlyCardsFit(page); await teamHeadersMatch(page);
  await warningPanelsShareRow(page, 2);
  await noOverflow(page);
  await page.screenshot({ path: test.info().outputPath("trade-preview.png"), fullPage: true, style: captureStyle });
  await page.getByRole("button", { name: "Send trade", exact: true }).click();
  await expect.poll(async () => (await writes(page)).length).toBe(1);
  const body = await page.evaluate(() => window.tradeFloorFixture.submittedBody);
  expect(body.proposingAssets.some(asset => asset.type === "requested_retention")).toBe(false);
});

test("three-team builder shows distinct rosters and explicit destinations", async ({ page }) => {
  await page.getByRole("button", { name: "Three-team trade", exact: true }).click();
  await page.getByRole("combobox", { name: "Invited team 1", exact: true }).selectOption({ label: "Benning Did Nothing Wrong" });
  await page.getByRole("combobox", { name: "Invited team 2", exact: true }).selectOption({ label: "Wolfy's" });
  for (const name of ["Jamie Drysdale", "Darren Raddysh", "Sidney Crosby"]) await page.getByRole("button", { name: `Add ${name} to trade`, exact: true }).click();
  for (const [name, destination] of [["Jamie Drysdale", "Wolfy's"], ["Darren Raddysh", "Own Goal Hat Trick"], ["Sidney Crosby", "Benning Did Nothing Wrong"]]) {
    await page.getByRole("group", { name: `Destination for ${name}`, exact: true }).getByRole("button", { name: destination, exact: true }).click();
  }
  await page.getByRole("button", { name: "Sort all rosters by FP/G", exact: true }).last().click();
  await expect(page.getByRole("region", { name: "Wolfy's players", exact: true }).locator("tbody tr").first()).toContainText("Kirill Kaprizov");
  await expect(page.getByRole("button", { name: "Preview trade", exact: true })).toBeEnabled();
  await expect(page.getByRole("region", { name: "Trade impact", exact: true })).toBeVisible();
  for (const name of ["Jamie Drysdale", "Darren Raddysh", "Sidney Crosby"]) await playerCardFits(page, name);
  await noOverflow(page); await teamHeadersMatch(page);
  await page.screenshot({ path: test.info().outputPath("three-team-builder.png"), fullPage: true, style: captureStyle });
  await page.getByRole("button", { name: "Preview trade", exact: true }).click();
  await expect(page.getByRole("button", { name: "Send trade", exact: true })).toBeEnabled();
  expect(await writes(page)).toHaveLength(0);
  await readOnlyCardsFit(page); await teamHeadersMatch(page);
  await warningPanelsShareRow(page, 3);
  await noOverflow(page);
  await page.screenshot({ path: test.info().outputPath("three-team-preview.png"), fullPage: true, style: captureStyle });
});

for (const teamCount of [2, 3]) test(`dense ${teamCount}-team cards keep every statistic and control readable`, async ({ page }) => {
  const sides = await page.evaluate(() => window.tradeFloorFixture.teams.slice(0, 3).map(team => ({
    id: team.id, name: team.name, players: window.tradeFloorFixture.workspaces.get(team.id).players.slice(0, 4).map(player => player.name),
  })));
  if (teamCount === 3) {
    await page.getByRole("button", { name: "Three-team trade", exact: true }).click();
    await page.getByRole("combobox", { name: "Invited team 1", exact: true }).selectOption(sides[1].id);
    await page.getByRole("combobox", { name: "Invited team 2", exact: true }).selectOption(sides[2].id);
  } else {
    await page.getByRole("combobox", { name: "Receiving team", exact: true }).selectOption(sides[1].id);
  }
  for (const [index, side] of sides.slice(0, teamCount).entries()) {
    for (const name of side.players) await page.getByRole("button", { name: `Add ${name} to trade`, exact: true }).click();
    const roster = page.getByRole("region", { name: `${side.name} roster`, exact: true });
    const picks = roster.getByRole("button", { name: /^Add 2027-28 Round / });
    await expect(picks).toHaveCount(2);
    await picks.first().click(); await picks.first().click();
    await roster.getByRole("button", { name: /^Dead cap / }).click();
    await roster.getByRole("button", { name: "Add dead cap", exact: true }).click();
    const floorForCap = page.getByRole("article", { name: side.players[0], exact: true }).locator("xpath=ancestor::section[1]");
    const deadCapCard = floorForCap.getByRole("article", { name: "Dead cap", exact: true });
    await deadCapCard.getByRole("button", { name: "Increase dead cap", exact: true }).click();
    await expect(deadCapCard.getByRole("spinbutton", { name: "Dead cap amount per year" })).toHaveValue("0.5");
    await deadCapCardFits(deadCapCard);
    if (teamCount === 3) {
      const destination = sides[(index + 1) % teamCount].name;
      const floor = page.getByRole("article", { name: side.players[0], exact: true }).locator("xpath=ancestor::section[1]");
      for (const group of await floor.getByRole("group", { name: /^Destination for / }).all()) await group.getByRole("button", { name: destination, exact: true }).click();
    }
  }
  for (const side of sides.slice(0, teamCount)) for (const name of side.players) await playerCardFits(page, name);
  await expect(page.getByRole("button", { name: "Preview trade", exact: true })).toBeEnabled();
  await noOverflow(page); await teamHeadersMatch(page);
  await page.getByRole("article", { name: sides[0].players[0], exact: true }).locator("xpath=ancestor::section[1]")
    .screenshot({ path: test.info().outputPath(`dense-${teamCount}-team-floor.png`) });
  await page.screenshot({ path: test.info().outputPath(`dense-${teamCount}-team-builder.png`), fullPage: true, style: captureStyle });
  await page.getByRole("button", { name: "Preview trade", exact: true }).click();
  await expect(page.getByRole("button", { name: "Send trade", exact: true })).toBeEnabled();
  await noOverflow(page); expect(await writes(page)).toHaveLength(0);
  await readOnlyCardsFit(page); await teamHeadersMatch(page);
  await warningPanelsShareRow(page, teamCount);
  await page.screenshot({ path: test.info().outputPath(`dense-${teamCount}-team-preview.png`), fullPage: true, style: captureStyle });
});

for (const teamCount of [2, 3]) test(`dense ${teamCount}-team received offer uses the same readable cards`, async ({ page }) => {
  await expect(page.getByRole("heading", { name: "Trade proposal", exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Trade impact", exact: true })).toContainText("FP/G");
  await expect(page.getByRole("region", { name: "Trade impact", exact: true })).toContainText("FP/$");
  await expect(page.getByLabel("Benning Did Nothing Wrong at the Trade Deadline: Accepted", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Own Goal Hat Trick: Awaiting Response", { exact: true })).toBeVisible();
  await expect(page.getByRole("list", { name: "Team responses", exact: true })).toHaveCount(0);
  await readOnlyCardsFit(page); await teamHeadersMatch(page); await noOverflow(page);
  await warningPanelsShareRow(page, teamCount);
  await expect(page.getByRole("button", { name: "Accept", exact: true })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Counter", exact: true })).toBeEnabled();
  for (const label of ["Accept", "Decline", "Counter"]) {
    await expect(page.getByRole("button", { name: label, exact: true })).toHaveCount(1);
    await expect(page.getByRole("button", { name: `${label} at top`, exact: true })).toHaveCount(1);
  }
  expect(await writes(page)).toHaveLength(0);
  expect(await page.evaluate(() => window.tradeFloorFixture.requests.every(request => request.method === "GET"))).toBe(true);
  if (test.info().project.use.isMobile) {
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByRole("dialog", { name: "Rotate your phone" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Accept", exact: true })).toHaveCount(0);
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(page.getByRole("button", { name: "Accept", exact: true })).toBeEnabled();
  }
  await page.screenshot({ path: test.info().outputPath(`received-${teamCount}-team-offer.png`), fullPage: true, style: captureStyle });
});

test("phone portrait guard preserves builder and preview through rotation", async ({ page }, testInfo) => {
  test.skip(!testInfo.project.use.isMobile, "Touch phone orientation behavior");
  await page.getByRole("combobox", { name: "Receiving team", exact: true }).selectOption({ label: "Benning Did Nothing Wrong" });
  await page.getByRole("button", { name: "Add Jamie Drysdale to trade", exact: true }).click();
  await page.getByRole("button", { name: "Add Darren Raddysh to trade", exact: true }).click();
  const retention = page.getByRole("spinbutton", { name: "Retained salary for Jamie Drysdale" });
  await retention.fill("0.5");
  await retention.focus();
  await page.setViewportSize({ width: 390, height: 844 });
  const dialog = page.getByRole("dialog", { name: "Rotate your phone" });
  const leaveTrades = dialog.getByRole("button", { name: "Leave trades", exact: true });
  await expect(leaveTrades).toBeFocused();
  await expect(page.getByRole("button", { name: "Preview trade", exact: true })).toHaveCount(0);
  await page.keyboard.press("Tab"); await expect(dialog.getByRole("button", { name: "Back", exact: true })).toBeFocused();
  await page.keyboard.press("Shift+Tab"); await expect(leaveTrades).toBeFocused();
  await expect(page.locator('#root')).toHaveJSProperty("inert", true);
  await page.screenshot({ path: testInfo.outputPath("phone-rotate-prompt.png") });
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(retention).toHaveValue("0.5");
  await expect(retention).not.toBeFocused();
  await expect(retention.locator('xpath=ancestor::div[@tabindex="-1"][1]')).toBeFocused();
  await page.getByRole("button", { name: "Preview trade", exact: true }).click();
  await expect(page.getByRole("button", { name: "Send trade", exact: true })).toBeEnabled();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(dialog).toBeVisible();
  await expect(page.getByRole("button", { name: "Send trade", exact: true })).toHaveCount(0);
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.getByRole("button", { name: "Send trade", exact: true })).toBeEnabled();
  await noOverflow(page);
  expect(await writes(page)).toHaveLength(0);
});

test("saved dead-cap draft accepts another asset after a full reload", async ({ page }) => {
  const roster = page.getByRole("region", { name: "Own Goal Hat Trick roster", exact: true });
  await roster.getByRole("button", { name: /^Dead cap / }).click();
  await roster.getByRole("button", { name: "Add dead cap", exact: true }).click();
  await roster.getByRole("button", { name: "Add dead cap", exact: true }).click();
  await expect(page.getByRole("article", { name: "Dead cap", exact: true })).toHaveCount(2);
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  await page.reload();
  await page.getByRole("button", { name: "Load draft", exact: true }).click();
  await expect(page.getByRole("article", { name: "Dead cap", exact: true })).toHaveCount(2);
  await roster.getByRole("button", { name: /^Dead cap / }).click();
  await roster.getByRole("button", { name: "Add dead cap", exact: true }).click();
  await expect(page.getByRole("article", { name: "Dead cap", exact: true })).toHaveCount(3);
  await roster.getByRole("button", { name: "Add dead cap", exact: true }).click();
  await expect(page.getByRole("article", { name: "Dead cap", exact: true })).toHaveCount(4);
  expect(await writes(page)).toHaveLength(0);
});

test("combined dead-cap balance supports two terms and separate destinations", async ({ page }, testInfo) => {
  await page.getByRole("button", { name: "Three-team trade", exact: true }).click();
  await page.getByRole("combobox", { name: "Invited team 1", exact: true }).selectOption({ label: "Benning Did Nothing Wrong" });
  await page.getByRole("combobox", { name: "Invited team 2", exact: true }).selectOption({ label: "Wolfy's" });
  const roster = page.getByRole("region", { name: "Own Goal Hat Trick roster", exact: true });
  await roster.getByRole("button", { name: /^Dead cap / }).click();
  await roster.getByRole("group", { name: "New dead cap term", exact: true }).getByRole("button", { name: "2 years", exact: true }).click();
  await roster.getByRole("spinbutton", { name: "New dead cap amount per year", exact: true }).fill("2");
  await roster.getByRole("button", { name: "Add dead cap", exact: true }).click();
  await expect(roster.getByRole("button", { name: "Add dead cap", exact: true })).toBeDisabled();
  await roster.getByRole("group", { name: "New dead cap term", exact: true }).getByRole("button", { name: "1 year", exact: true }).click();
  await expect(roster.getByRole("spinbutton", { name: "New dead cap amount per year", exact: true })).toHaveValue("1");
  await roster.getByRole("button", { name: "Add dead cap", exact: true }).click();
  const floor = page.getByRole("region", { name: "Own Goal Hat Trick sends", exact: true });
  const cards = floor.getByRole("article", { name: "Dead cap", exact: true });
  await expect(cards).toHaveCount(2);
  for (const [index, name] of ["Benning Did Nothing Wrong", "Wolfy's"].entries()) {
    await cards.nth(index).getByRole("group", { name: "Destination for Dead cap", exact: true }).getByRole("button", { name, exact: true }).click();
    await deadCapCardFits(cards.nth(index));
  }
  for (const name of ["Darren Raddysh", "Sidney Crosby"]) {
    await page.getByRole("button", { name: `Add ${name} to trade`, exact: true }).click();
    await page.getByRole("group", { name: `Destination for ${name}`, exact: true }).getByRole("button", { name: "Own Goal Hat Trick", exact: true }).click();
  }
  await noOverflow(page);
  await floor.screenshot({ path: testInfo.outputPath("combined-dead-cap-floor.png") });
  await page.getByRole("button", { name: "Preview trade", exact: true }).click();
  await expect(page.getByRole("button", { name: "Send trade", exact: true })).toBeEnabled();
  const proposed = await page.evaluate(() => window.tradeFloorFixture.requests.filter(request => request.pathname.endsWith("/trades/preview")).at(-1).body.participants[0].assets);
  expect(proposed.map(asset => [asset.annualAmountCents, asset.termYears])).toEqual([[200, 2], [100, 1]]);
  expect(new Set(proposed.map(asset => asset.destinationTeamId)).size).toBe(2);
  await noOverflow(page);
  await page.screenshot({ path: testInfo.outputPath("combined-dead-cap-preview.png"), fullPage: true, style: captureStyle });
  expect(await writes(page)).toHaveLength(0);
});
