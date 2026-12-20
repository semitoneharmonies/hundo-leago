import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { Link, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

vi.mock("socket.io-client", () => ({
  io: () => ({ onAny() {}, offAny() {}, disconnect() {} }),
}));

import { renderWithProviders } from "../../test/render.jsx";
import { PlayersCatalogPage } from "./PlayersCatalogPage.jsx";
import { SCORING_CATEGORIES, EXPANDED_SCORING_VERSION } from "../../shared/scoringCategories.js";

const leagueId = "11111111-1111-4111-8111-111111111111";
const seasonId = "22222222-2222-4222-8222-222222222222";
const teamA = "33333333-3333-4333-8333-333333333333";
const teamB = "44444444-4444-4444-8444-444444444444";
const userId = "55555555-5555-4555-8555-555555555555";
const freeAgentId = "66666666-6666-4666-8666-666666666666";
const ownedPlayerId = "77777777-7777-4777-8777-777777777777";
const prospectId = "88888888-8888-4888-8888-888888888888";
const unavailableId = "99999999-9999-4999-8999-999999999999";
const config = {
  appEnv: "local",
  apiOrigin: "http://localhost:4000",
  socketOrigin: "http://localhost:4000",
  buildId: null,
};

function envelope(data, { actions, page } = {}) {
  return new Response(
    JSON.stringify({
      data,
      ...(actions ? { actions } : {}),
      ...(page ? { page } : {}),
      meta: { requestId: "request-1" },
    }),
    { status: 200, headers: { "Content-Type": "application/json" } }
  );
}

function auctionActions(allowed = true) {
  return {
    startTeams: [
      {
        teamId: teamA,
        team: {
          teamId: teamA,
          name: "Alpha Team",
          primaryColour: "#16324f",
          secondaryColour: "#f7f7f7",
          tertiaryColour: null,
          patternTemplate: "solid",
          logoReference: null,
        },
        sourceKind: "fad_open_rapid",
        fadId: seasonId,
        fadRolloverId: null,
        targetRolloverAtMs: null,
        creationCutoffAtMs: null,
        startAuction: {
          allowed,
          reasonCode: allowed ? null : "PHASE_CLOSED",
        },
      },
    ],
  };
}

function session() {
  return {
    csrfToken: "D".repeat(43),
    session: {
      id: userId,
      userId,
      status: "active",
      createdAtMs: 1,
      lastUsedAtMs: 1,
      idleExpiresAtMs: 2,
      absoluteExpiresAtMs: 3,
      version: 1,
    },
    user: {
      id: userId,
      displayName: "Manager",
      status: "active",
      version: 1,
    },
  };
}

function league() {
  return {
    id: leagueId,
    name: "Test League",
    status: "active",
    timezone: "America/Vancouver",
    currentSeason: {
      id: seasonId,
      label: "2026-27",
      status: "active",
      version: 1,
    },
    membership: {
      id: userId,
      permissionCategory: "manager",
      status: "active",
      version: 1,
    },
    version: 1,
  };
}

function team(id, name) {
  return {
    id,
    leagueId,
    name,
    status: "active",
    primaryColour: "#16324f",
    secondaryColour: "#f7f7f7",
    logoReference: null,
    createdAtMs: 1,
    updatedAtMs: 1,
    version: 1,
    currentManager: null,
  };
}

function player({
  id,
  name,
  active = true,
  gamesPlayed,
  fantasyPointsHundredths,
  ownership = null,
  activeContract = null,
}) {
  const [firstName, ...lastParts] = name.split(" ");
  const lastName = lastParts.join(" ");
  return {
    id,
    firstName,
    lastName,
    fullName: name,
    birthDate: "1998-01-01",
    status: "active",
    provider: {
      provider: "sportsdataio-discovery-lab",
      sourcePosition: "C",
      normalizedPosition: "F",
      nhlTeamAbbreviation: "VAN",
      active,
      sourceVersion: "2026REG",
      effectiveAtMs: 1,
    },
    statistics: {
      provider: "release_qa_fixture",
      nhlSeasonKey: "20262027",
      gamesPlayed,
      goals: 1,
      assists: 2,
      nhlPoints: 3,
      fantasyPointsHundredths,
      sourceUpdatedAtMs: 1,
    },
    version: 1,
    league: {
      id: leagueId,
      ownership,
      activeContract,
    },
  };
}

function createContractFilterTestFixture() {
  const requests = [];
  const ownership = (category = "Active", kind = "Rostered") => ({
    kind, category, team: { id: teamA, name: "Alpha Team" },
  });
  const contract = (aavCents, remainingYears) => ({
    aavCents, remainingYears, originalTermYears: 3, originalTotalValueCents: aavCents * 3,
  });
  const rows = [
    player({ id: freeAgentId, name: "Free Agent", gamesPlayed: 50, fantasyPointsHundredths: 9000 }),
    player({ id: ownedPlayerId, name: "Lower Boundary", gamesPlayed: 50, fantasyPointsHundredths: 8000, ownership: ownership(), activeContract: contract(200, 1) }),
    player({ id: unavailableId, name: "Upper Boundary", gamesPlayed: 50, fantasyPointsHundredths: 7000, ownership: ownership(), activeContract: contract(600, 2) }),
    player({ id: seasonId, name: "ELC Prospect", gamesPlayed: 5, fantasyPointsHundredths: 500, ownership: ownership("Prospect"), activeContract: contract(100, 3) }),
    player({ id: prospectId, name: "Unsigned Prospect", gamesPlayed: 0, fantasyPointsHundredths: 0, ownership: ownership("Prospect", "Prospect Right") }),
  ];
  const fetchImpl = async (url, options = {}) => {
    requests.push({ url: String(url), method: options.method || "GET" });
    const { pathname, searchParams: params } = new URL(url);
    if (pathname === "/api/v1/session") return envelope(session());
    if (pathname === "/api/v1/leagues") return envelope({ code: "LEAGUES_FOUND", leagues: [league()] });
    if (pathname.endsWith("/teams")) return envelope({ code: "TEAMS_FOUND", teams: [team(teamA, "Alpha Team")] });
    if (pathname.endsWith("/auctions")) return envelope([], { actions: { startTeams: [] }, page: { nextCursor: null, hasMore: false } });
    const detail = rows.find((row) => pathname.endsWith(`/players/${row.id}`));
    if (detail) return envelope({ ...detail, externalIds: [] });
    if (!pathname.endsWith("/players")) throw new Error(`Unexpected fixture request: ${pathname}`);
    const matches = rows.filter(({ fullName, league: { ownership: owned, activeContract: signed }, id }) =>
      (!params.get("query") || fullName.toLowerCase().includes(params.get("query").toLowerCase())) &&
      (!params.get("teamId") || owned?.team.id === params.get("teamId")) &&
      (params.get("ownership") !== "signed" || signed) &&
      (params.get("ownership") !== "free" || !owned) &&
      (params.get("ownership") !== "prospects" || owned?.category === "Prospect") &&
      (!params.has("minimumAavCents") || (signed && signed.aavCents >= Number(params.get("minimumAavCents")))) &&
      (!params.has("maximumAavCents") || (signed && signed.aavCents <= Number(params.get("maximumAavCents")))) &&
      (!params.has("remainingYears") || signed?.remainingYears === Number(params.get("remainingYears"))) &&
      (!params.has("contractType") || (signed && (params.get("contractType") === "fantasy_elc" ? id === seasonId : id !== seasonId)))
    );
    return envelope(matches, { page: { nextCursor: null, hasMore: false } });
  };
  return { fetchImpl, requests };
}

function createPeriodFixture({ delayDetail, unavailable = false, omitPeriod = false } = {}) {
  const fixture = createContractFilterTestFixture();
  return { ...fixture, fetchImpl: async (url, options) => {
    const response = await fixture.fetchImpl(url, options);
    const { pathname, searchParams } = new URL(url);
    const mode = searchParams.get("statsPeriod");
    if (!mode || !pathname.includes("/players")) return response;
    if (unavailable) return new Response(JSON.stringify({ error: { code: "PLAYER_PERIOD_UNAVAILABLE", message: "Game data is incomplete.", requestId: "period-request" } }),
      { status: 503, headers: { "Content-Type": "application/json" } });
    if (delayDetail && !pathname.endsWith("/players")) await delayDetail;
    const body = await response.json();
    const period = mode === "dateRange"
      ? { mode, startDate: searchParams.get("startDate"), endDate: searchParams.get("endDate"), timeZone: "America/Vancouver" }
      : { mode, lastGames: Number(searchParams.get("lastGames")), timeZone: "America/Vancouver" };
    const scoped = row => ({ ...row, statistics: { ...row.statistics, gamesPlayed: mode === "dateRange" ? 2 : Math.min(5, period.lastGames),
      fantasyPointsHundredths: 1250, ...(omitPeriod ? {} : { period }) } });
    body.data = Array.isArray(body.data) ? body.data.map(scoped) : scoped(body.data);
    return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
  } };
}

describe("league player catalog", () => {
  it("loads free agents and my own players together across filtered pages without a team override", async () => {
    const fixture = createContractFilterTestFixture();
    const requests = [];
    const fetchImpl = async (url, options) => {
      const { pathname, searchParams } = new URL(url);
      if (pathname.endsWith("/teams")) return envelope({ code: "TEAMS_FOUND", teams: [
        { ...team(teamA, "Alpha Team"), currentManager: { assignmentId: teamA, userId, displayName: "Manager", version: 1 } },
        team(teamB, "Beta Team"),
      ] });
      if (!pathname.endsWith("/players") || searchParams.get("ownership") !== "free_or_mine") {
        return fixture.fetchImpl(url, options);
      }
      requests.push({ ...Object.fromEntries(searchParams), method: options?.method || "GET" });
      const owned = (id, name, teamId) => player({ id, name, gamesPlayed: 50, fantasyPointsHundredths: 500,
        ownership: { kind: "Rostered", category: "Active", team: { id: teamId, name: teamId === teamA ? "Alpha Team" : "Beta Team" } } });
      return searchParams.has("cursor")
        ? envelope([owned(ownedPlayerId, "My Forward", teamA), owned(unavailableId, "Other Forward", teamB)],
          { page: { nextCursor: null, hasMore: false } })
        : envelope([player({ id: freeAgentId, name: "Free Forward", gamesPlayed: 50, fantasyPointsHundredths: 9000 })],
          { page: { nextCursor: freeAgentId, hasMore: true } });
    };
    const { user } = renderWithProviders(<Routes><Route path="/leagues/:leagueId/players" element={<PlayersCatalogPage />} /></Routes>, {
      initialEntries: [`/leagues/${leagueId}/players`], enableSession: true, config, sessionOptions: { fetchImpl },
    });
    const assignment = await screen.findByRole("combobox", { name: "League assignment" });
    await user.selectOptions(screen.getByRole("combobox", { name: "Position" }), "F");
    await user.selectOptions(assignment, "Free agents + My team");
    await user.click(await screen.findByRole("button", { name: "Load next 100 players" }));
    expect(await screen.findByRole("rowheader", { name: "My Forward" })).toBeVisible();
    expect(screen.getByRole("rowheader", { name: "Free Forward" })).toBeVisible();
    expect(screen.queryByText("Other Forward")).not.toBeInTheDocument();
    expect(requests).toHaveLength(2);
    expect(requests[0]).toMatchObject({ method: "GET", ownership: "free_or_mine", position: "F" });
    expect(requests[0]).not.toHaveProperty("teamId");
    expect(requests[1]).toEqual({ ...requests[0], cursor: freeAgentId });
    await user.selectOptions(assignment, "free");
    expect(await screen.findByRole("rowheader", { name: "Free Agent" })).toBeVisible();
    expect(screen.queryByText("My Forward")).not.toBeInTheDocument();
  });

  it("keeps period controls under More filters, validates dates before applying, combines filters and returns to season totals", async () => {
    const fixture = createPeriodFixture();
    const view = renderWithProviders(<Routes><Route path="/leagues/:leagueId/players" element={<PlayersCatalogPage />} /></Routes>, {
      initialEntries: [`/leagues/${leagueId}/players`], enableSession: true, config, sessionOptions: { fetchImpl: fixture.fetchImpl },
    });
    await screen.findByRole("rowheader", { name: "Free Agent" });
    expect(screen.queryByRole("option", { name: "Free agents + My team" })).not.toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Show stats for" })).not.toBeVisible();
    await view.user.selectOptions(screen.getByRole("combobox", { name: "League assignment" }), "free");
    await view.user.selectOptions(screen.getByRole("combobox", { name: "Position" }), "F");
    await view.user.click(screen.getByText("More filters"));
    await view.user.selectOptions(screen.getByRole("combobox", { name: "Show stats for" }), "dateRange");
    fireEvent.change(screen.getByLabelText("Start date"), { target: { value: "2026-11-18" } });
    await view.user.click(screen.getByRole("button", { name: "Apply period" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Choose a valid start and end date");
    fireEvent.change(screen.getByLabelText("End date"), { target: { value: "2026-10-28" } });
    await view.user.click(screen.getByRole("button", { name: "Apply period" }));
    expect(screen.getByRole("alert")).toHaveTextContent("end date must be on or after");
    expect(fixture.requests.some(({ url }) => new URL(url).searchParams.has("statsPeriod"))).toBe(false);
    fireEvent.change(screen.getByLabelText("Start date"), { target: { value: "2026-10-28" } });
    fireEvent.change(screen.getByLabelText("End date"), { target: { value: "2026-11-18" } });
    await view.user.click(screen.getByRole("button", { name: "Apply period" }));
    const row = (await screen.findByRole("rowheader", { name: "Free Agent" })).closest("tr");
    expect(within(row).getByText("12.50")).toBeInTheDocument();
    expect(within(row).getByText("6.25")).toBeInTheDocument();
    const request = fixture.requests.map(({ url }) => new URL(url)).find(url => url.searchParams.get("statsPeriod") === "dateRange");
    expect(Object.fromEntries(request.searchParams)).toMatchObject({ startDate: "2026-10-28", endDate: "2026-11-18", position: "F", ownership: "free" });
    await view.user.click(screen.getByText("More filters"));
    expect(screen.getByRole("combobox", { name: "Show stats for" })).not.toBeVisible();
    expect(screen.getByText(/Stats: Oct 28, 2026 – Nov 18, 2026/)).toBeVisible();
    expect(screen.getByText("More filters")).toHaveTextContent("1 active");
    await view.user.click(screen.getByText("More filters"));
    await view.user.selectOptions(screen.getByRole("combobox", { name: "Show stats for" }), "season");
    await waitFor(() => expect(within(screen.getByRole("rowheader", { name: "Free Agent" }).closest("tr")).getByText("90.00")).toBeInTheDocument());
    expect(screen.queryByText(/^Stats:/)).not.toBeInTheDocument();
    expect(fixture.requests.every(({ method }) => method === "GET")).toBe(true);
  });

  it("loads scoped favourite stats without temporarily showing saved season totals and accepts a custom game count", async () => {
    let releaseDetail;
    const delayDetail = new Promise(resolve => { releaseDetail = resolve; });
    const fixture = createPeriodFixture({ delayDetail });
    const view = renderWithProviders(<Routes><Route path="/leagues/:leagueId/players" element={<PlayersCatalogPage />} /></Routes>, {
      initialEntries: [`/leagues/${leagueId}/players`], enableSession: true, config, sessionOptions: { fetchImpl: fixture.fetchImpl },
    });
    await view.user.click(await screen.findByRole("button", { name: "Add Free Agent to favourites" }));
    await view.user.selectOptions(screen.getByRole("combobox", { name: "League assignment" }), "favourites");
    await screen.findByText("Showing 1 of 1 favourites.");
    await view.user.click(screen.getByText("More filters"));
    await view.user.selectOptions(screen.getByRole("combobox", { name: "Show stats for" }), "lastGames");
    fireEvent.change(screen.getByRole("spinbutton", { name: "Games per player" }), { target: { value: "0" } });
    await view.user.click(screen.getByRole("button", { name: "Apply period" }));
    expect(screen.getByRole("alert")).toHaveTextContent("between 1 and 200");
    fireEvent.change(screen.getByRole("spinbutton", { name: "Games per player" }), { target: { value: "7" } });
    await view.user.click(screen.getByRole("button", { name: "Apply period" }));
    await waitFor(() => expect(fixture.requests.some(({ url }) => new URL(url).pathname.endsWith(freeAgentId) && new URL(url).searchParams.get("lastGames") === "7")).toBe(true));
    expect(screen.getByText("Loading players…")).toBeInTheDocument();
    expect(screen.queryByText("90.00")).not.toBeInTheDocument();
    await act(async () => releaseDetail());
    const row = (await screen.findByRole("rowheader", { name: "Free Agent" })).closest("tr");
    expect(within(row).getByText("12.50")).toBeInTheDocument();
    expect(within(row).getByText("2.50")).toBeInTheDocument();
    expect(screen.getByText(/Stats: Last 7 games per player/)).toBeVisible();
    await view.user.selectOptions(screen.getByRole("combobox", { name: "Show stats for" }), "season");
    expect(await screen.findByText("90.00")).toBeInTheDocument();
  });

  it.each([true, false])("never substitutes season totals when period data is unavailable or missing metadata (%s)", async unavailable => {
    const fixture = createPeriodFixture({ unavailable, omitPeriod: !unavailable });
    const view = renderWithProviders(<Routes><Route path="/leagues/:leagueId/players" element={<PlayersCatalogPage />} /></Routes>, {
      initialEntries: [`/leagues/${leagueId}/players`], enableSession: true, config, sessionOptions: { fetchImpl: fixture.fetchImpl },
    });
    await screen.findByRole("rowheader", { name: "Free Agent" });
    await view.user.click(screen.getByText("More filters"));
    await view.user.selectOptions(screen.getByRole("combobox", { name: "Show stats for" }), "lastGames");
    await view.user.click(screen.getByRole("button", { name: "Apply period" }));
    expect(await screen.findByRole("alert", {}, { timeout: 3000 })).toHaveTextContent(unavailable ? "Stats for this period are not available yet" : "player request could not be completed");
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.queryByText("90.00")).not.toBeInTheDocument();
  });

  it("switches leagues while viewing favourites without waiting for the disabled player list", async () => {
    const otherLeagueId = "11111111-1111-4111-8111-111111111112";
    const fixture = createContractFilterTestFixture();
    const fetchImpl = vi.fn(async (url, options) => {
      if (new URL(url).pathname === "/api/v1/leagues") return envelope({ code: "LEAGUES_FOUND", leagues: [league(), { ...league(), id: otherLeagueId, name: "Other League" }] });
      const response = await fixture.fetchImpl(url, options);
      if (!url.includes(otherLeagueId)) return response;
      return new Response((await response.text()).replaceAll(leagueId, otherLeagueId), { status: response.status, headers: response.headers });
    });
    const view = renderWithProviders(<><Link to={`/leagues/${otherLeagueId}/players`}>Other league</Link><Routes><Route path="/leagues/:leagueId/players" element={<PlayersCatalogPage />} /></Routes></>, {
      initialEntries: [`/leagues/${leagueId}/players`], enableSession: true, config, sessionOptions: { fetchImpl },
    });
    await view.user.click(await screen.findByRole("button", { name: "Add Free Agent to favourites" }));
    await view.user.selectOptions(screen.getByRole("combobox", { name: "League assignment" }), "favourites");
    expect(screen.getByText("Showing 1 of 1 favourites.")).toBeInTheDocument();
    await view.user.click(screen.getByRole("link", { name: "Other league" }));
    expect(await screen.findByText("Showing 0 of 0 favourites.")).toBeInTheDocument();
    expect(screen.getByText("Other League", { exact: true })).toBeInTheDocument();
    expect(screen.queryByText("Loading players…")).not.toBeInTheDocument();
    expect(fetchImpl.mock.calls.some(([url]) => url.includes(otherLeagueId) && new URL(url).pathname.endsWith("/players"))).toBe(false);
    expect(screen.queryByText("Free Agent", { exact: true })).not.toBeInTheDocument();
  });
  it("reveals player filters and rows together after auction actions and preserves rows while refreshing", async () => {
    const fixture = createContractFilterTestFixture();
    let releaseActions;
    let actionsWait = new Promise(resolve => { releaseActions = resolve; });
    const fetchImpl = vi.fn(async (url, options) => {
      if (new URL(url).pathname.endsWith("/auctions")) await actionsWait;
      return fixture.fetchImpl(url, options);
    });
    const view = renderWithProviders(<Routes><Route path="/leagues/:leagueId/players" element={<PlayersCatalogPage />} /></Routes>, {
      initialEntries: [`/leagues/${leagueId}/players`], enableSession: true, config, sessionOptions: { fetchImpl },
    });
    await waitFor(() => expect(fixture.requests.some(({ url }) => new URL(url).pathname.endsWith("/players"))).toBe(true));
    expect(screen.getByText("Loading players…")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Player filters" })).not.toBeInTheDocument();
    expect(screen.queryByText("Free Agent", { exact: true })).not.toBeInTheDocument();
    await act(async () => releaseActions());
    expect(await screen.findByText("Free Agent", { exact: true })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Player filters" })).toBeInTheDocument();
    actionsWait = new Promise(resolve => { releaseActions = resolve; });
    act(() => { void view.queryClient.invalidateQueries({ queryKey: ["league", leagueId, "auctions"] }); });
    await waitFor(() => expect(fetchImpl.mock.calls.filter(([url]) => new URL(url).pathname.endsWith("/auctions"))).toHaveLength(2));
    expect(screen.getByText("Free Agent", { exact: true })).toBeInTheDocument();
    expect(screen.queryByText("Loading players…")).not.toBeInTheDocument();
    await act(async () => releaseActions());
    expect(fixture.requests.every(({ method }) => method === "GET")).toBe(true);
  });

  it("shows players with an unavailable auction action when that optional read fails", async () => {
    const fixture = createContractFilterTestFixture();
    const fetchImpl = async (url, options) => new URL(url).pathname.endsWith("/auctions")
      ? new Response(JSON.stringify({ error: { code: "AUCTIONS_UNAVAILABLE", message: "Auction actions unavailable" } }), { status: 404, headers: { "Content-Type": "application/json" } })
      : fixture.fetchImpl(url, options);
    renderWithProviders(<Routes><Route path="/leagues/:leagueId/players" element={<PlayersCatalogPage />} /></Routes>, {
      initialEntries: [`/leagues/${leagueId}/players`], enableSession: true, config, sessionOptions: { fetchImpl },
    });
    expect(await screen.findByText("Free Agent", { exact: true })).toBeInTheDocument();
    expect(screen.getByLabelText(/Start auction unavailable for Free Agent: Auction availability could not be checked/)).toHaveAttribute("aria-disabled", "true");
    expect(screen.queryByText("Loading players…")).not.toBeInTheDocument();
  });
  it.each([
    ["LAK", "LA"], ["MTL", "MON"], ["NJD", "NJ"], ["NSH", "NAS"],
    ["SJS", "SJ"], ["TBL", "TB"], ["VGK", "VEG"], ["WSH", "WAS"],
  ])("keeps both %s and %s players visible when filtering by NHL team", async (canonical, alternate) => {
    const fixture = createContractFilterTestFixture();
    const rows = [canonical, alternate, "VAN"].map((code, index) => {
      const row = player({ id: [freeAgentId, ownedPlayerId, prospectId][index],
        name: `${code} Player`, gamesPlayed: 20, fantasyPointsHundredths: 2000 });
      row.provider.nhlTeamAbbreviation = code;
      return row;
    });
    const fetchImpl = vi.fn(async (url, options) => new URL(url).pathname.endsWith("/players")
      ? envelope(rows, { page: { nextCursor: null, hasMore: false } })
      : fixture.fetchImpl(url, options));
    const view = renderWithProviders(
      <Routes><Route path="/leagues/:leagueId/players" element={<PlayersCatalogPage />} /></Routes>,
      { initialEntries: [`/leagues/${leagueId}/players`], enableSession: true, config, sessionOptions: { fetchImpl } }
    );
    await screen.findByRole("rowheader", { name: "VAN Player" });
    await view.user.click(screen.getByText("More filters"));
    await view.user.selectOptions(screen.getByRole("combobox", { name: "NHL team" }), canonical);
    await waitFor(() => {
      expect(screen.getByRole("rowheader", { name: `${canonical} Player` })).toBeVisible();
      expect(screen.getByRole("rowheader", { name: `${alternate} Player` })).toBeVisible();
      expect(screen.queryByRole("rowheader", { name: "VAN Player" })).not.toBeInTheDocument();
    });
    expect(fetchImpl.mock.calls.some(([url]) => new URL(url).searchParams.get("nhlTeam") === canonical)).toBe(true);
    await view.user.selectOptions(screen.getByRole("combobox", { name: "NHL team" }), "all");
    await screen.findByRole("rowheader", { name: "VAN Player" });
  });

  it.each([0, 5000])("uses last names for FP ties while keeping FP first (%i)", async (points) => {
    const players = [
      player({ id: freeAgentId, name: "Aaron Zulu", gamesPlayed: 0, fantasyPointsHundredths: points }),
      player({ id: ownedPlayerId, name: "Zach Alpha", gamesPlayed: 0, fantasyPointsHundredths: 0 }),
      player({ id: prospectId, name: "Adam Alpha", gamesPlayed: 0, fantasyPointsHundredths: 0 }),
    ];
    const fetchImpl = vi.fn(async (url) => {
      const path = new URL(url).pathname;
      if (path === "/api/v1/session") return envelope(session());
      if (path === "/api/v1/leagues") return envelope({ code: "LEAGUES_FOUND", leagues: [league()] });
      if (path === `/api/v1/leagues/${leagueId}/teams`) return envelope({ code: "TEAMS_FOUND", teams: [] });
      if (path === `/api/v1/leagues/${leagueId}/players`) return envelope(players, { page: { nextCursor: null, hasMore: false } });
      if (path === `/api/v1/leagues/${leagueId}/auctions`) return envelope([], { actions: auctionActions(), page: { nextCursor: null, hasMore: false } });
      throw new Error(`Unexpected request: ${path}`);
    });
    renderWithProviders(
      <Routes><Route path="/leagues/:leagueId/players" element={<PlayersCatalogPage />} /></Routes>,
      { initialEntries: [`/leagues/${leagueId}/players`], enableSession: true, config, sessionOptions: { fetchImpl } }
    );
    const table = await screen.findByRole("table");
    expect(within(table).getAllByRole("rowheader").map((row) => row.textContent)).toEqual(
      points ? ["Aaron Zulu", "Adam Alpha", "Zach Alpha"] : ["Adam Alpha", "Zach Alpha", "Aaron Zulu"]
    );
  });


  it("keeps contract filters authoritative when showing favourites", async () => {
    const fixture = createContractFilterTestFixture();
    const view = renderWithProviders(
      <Routes><Route path="/leagues/:leagueId/players" element={<PlayersCatalogPage />} /></Routes>,
      { initialEntries: [`/leagues/${leagueId}/players`], enableSession: true, config, sessionOptions: { fetchImpl: fixture.fetchImpl } }
    );
    await view.user.click(await screen.findByRole("button", { name: "Add Lower Boundary to favourites" }));
    await view.user.click(screen.getByRole("button", { name: "Add ELC Prospect to favourites" }));
    await view.user.selectOptions(screen.getByRole("combobox", { name: "League assignment" }), "favourites");
    expect(screen.getByText("Showing 2 of 2 favourites.")).toBeInTheDocument();
    await view.user.click(screen.getByText("More filters"));
    await view.user.selectOptions(screen.getByRole("combobox", { name: "Contract type" }), "fantasy_elc");
    await waitFor(() => expect(screen.getByText("Showing 1 of 2 favourites.")).toBeInTheDocument());
    expect(screen.getByRole("rowheader", { name: "ELC Prospect" })).toBeInTheDocument();
    expect(screen.queryByRole("rowheader", { name: "Lower Boundary" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Load next 100 players" })).not.toBeInTheDocument();
    await view.user.selectOptions(screen.getByRole("combobox", { name: "Contract type" }), "normal");
    expect(await screen.findByRole("rowheader", { name: "Lower Boundary" })).toBeInTheDocument();
    expect(screen.queryByRole("rowheader", { name: "ELC Prospect" })).not.toBeInTheDocument();
    expect(fixture.requests.every(({ method }) => method === "GET")).toBe(true);
  });

  it("combines and resets signed, AAV, remaining-year, prospect and ELC filters with read-only requests", async () => {
    const fixture = createContractFilterTestFixture();
    const view = renderWithProviders(
      <Routes><Route path="/leagues/:leagueId/players" element={<PlayersCatalogPage />} /></Routes>,
      { initialEntries: [`/leagues/${leagueId}/players`], enableSession: true, config, sessionOptions: { fetchImpl: fixture.fetchImpl } }
    );
    await screen.findByRole("rowheader", { name: "Free Agent" });
    const assignment = screen.getByRole("combobox", { name: "League assignment" });
    const moreFilters = screen.getByText("More filters");
    expect(moreFilters.closest("details")).not.toHaveAttribute("open");
    await view.user.click(moreFilters);
    expect(moreFilters.closest("details")).toHaveAttribute("open");
    expect(screen.queryByRole("spinbutton")).not.toBeInTheDocument();
    const years = screen.getByRole("combobox", { name: "Contract length (remaining)" });
    const type = screen.getByRole("combobox", { name: "Contract type" });
    const range = screen.getByRole("checkbox", { name: "Filter by AAV" });
    await view.user.selectOptions(assignment, "signed");
    await screen.findByRole("rowheader", { name: "ELC Prospect" });
    expect(screen.queryByRole("rowheader", { name: "Unsigned Prospect" })).not.toBeInTheDocument();
    expect(screen.queryByRole("rowheader", { name: "Free Agent" })).not.toBeInTheDocument();
    await view.user.click(range);
    await screen.findByRole("rowheader", { name: "Upper Boundary" });
    expect(screen.getByRole("rowheader", { name: "Lower Boundary" })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("rowheader", { name: "ELC Prospect" })).not.toBeInTheDocument());
    await view.user.selectOptions(years, "1");
    await waitFor(() => expect(screen.queryByRole("rowheader", { name: "Upper Boundary" })).not.toBeInTheDocument());
    await screen.findByRole("rowheader", { name: "Lower Boundary" });
    const minimum = screen.getByRole("slider", { name: "Minimum AAV slider" });
    expect(minimum).toHaveAttribute("step", "0.25");
    expect(screen.getByRole("slider", { name: "Maximum AAV slider" })).toHaveAttribute("step", "0.25");
    fireEvent.change(minimum, { target: { value: "2.25" } });
    await screen.findByText("No players match these filters");
    expect(fixture.requests.some(({ url }) => new URL(url).searchParams.get("minimumAavCents") === "225")).toBe(true);
    fireEvent.change(minimum, { target: { value: "7" } });
    expect(minimum).toHaveValue("6");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    fireEvent.change(minimum, { target: { value: "2" } });
    await screen.findByRole("rowheader", { name: "Lower Boundary" });
    await view.user.click(moreFilters);
    expect(moreFilters.closest("details")).not.toHaveAttribute("open");
    expect(moreFilters).toHaveTextContent("2 active");
    expect(screen.getByRole("rowheader", { name: "Lower Boundary" })).toBeInTheDocument();
    await view.user.click(moreFilters);
    expect(minimum).toHaveValue("2");
    expect(years).toHaveValue("1");
    await view.user.click(range);
    await view.user.selectOptions(years, "all");
    await view.user.selectOptions(assignment, "prospects");
    await screen.findByRole("rowheader", { name: "Unsigned Prospect" });
    await view.user.selectOptions(type, "fantasy_elc");
    await waitFor(() => expect(screen.queryByRole("rowheader", { name: "Unsigned Prospect" })).not.toBeInTheDocument());
    await screen.findByRole("rowheader", { name: "ELC Prospect" });
    await view.user.selectOptions(type, "all");
    await view.user.selectOptions(assignment, "all");
    await screen.findByRole("rowheader", { name: "Free Agent" });
    expect(fixture.requests.every(({ method }) => method === "GET")).toBe(true);
  });

  it("accepts and shows the complete expanded breakdown with negative fantasy points", async () => {
    const entry = player({ id: freeAgentId, name: "Expanded Player", gamesPlayed: 1, fantasyPointsHundredths: -50 });
    Object.assign(entry.statistics, { goals: 0, assists: 0, nhlPoints: 0, scoringRuleVersion: EXPANDED_SCORING_VERSION,
      scoringStats: { ...Object.fromEntries(SCORING_CATEGORIES.map(({ key }) => [key, 0])), giveaways: 1, penaltiesTaken: 2 } });
    const fetchImpl = async url => {
      const path = new URL(url).pathname;
      if (path === "/api/v1/session") return envelope(session());
      if (path === "/api/v1/leagues") return envelope({ code: "LEAGUES_FOUND", leagues: [league()] });
      if (path.endsWith("/teams")) return envelope({ code: "TEAMS_FOUND", teams: [] });
      if (path.endsWith("/players")) return envelope([entry], { page: { nextCursor: null, hasMore: false } });
      if (path.endsWith("/auctions")) return envelope([], { actions: auctionActions(true), page: { nextCursor: null, hasMore: false } });
      throw new Error(`Unexpected request: ${path}`);
    };
    renderWithProviders(<Routes><Route path="/leagues/:leagueId/players" element={<PlayersCatalogPage />} /></Routes>, {
      initialEntries: [`/leagues/${leagueId}/players`], enableSession: true, config, sessionOptions: { fetchImpl },
    });
    const row = (await screen.findByRole("rowheader", { name: "Expanded Player" })).closest("tr");
    expect(within(row).getAllByText("-0.50")).toHaveLength(2);
    expect(within(row).getByTitle("Giveaways")).toHaveTextContent("1");
    expect(within(row).getByTitle("Penalties taken")).toHaveTextContent("2");
    for (const { abbreviation } of SCORING_CATEGORIES) expect(screen.getByRole("button", { name: `Sort by ${abbreviation}` })).toBeInTheDocument();
  });
  it("shows FPG and filters favourites, teams, and prospects while hiding unavailable players", async () => {
    const players = [
      player({
        id: freeAgentId,
        name: "Free Agent",
        gamesPlayed: 10,
        fantasyPointsHundredths: 2500,
      }),
      player({
        id: ownedPlayerId,
        name: "Owned Player",
        gamesPlayed: 5,
        fantasyPointsHundredths: 500,
        ownership: {
          kind: "Rostered",
          category: "Active",
          team: { id: teamA, name: "Alpha Team" },
        },
        activeContract: {
          originalTotalValueCents: 1_000,
          originalTermYears: 2,
          aavCents: 500,
          remainingYears: 2,
        },
      }),
      player({
        id: prospectId,
        name: "Draft Prospect",
        gamesPlayed: 0,
        fantasyPointsHundredths: 0,
        ownership: {
          kind: "Prospect Right",
          category: "Prospect",
          team: { id: teamB, name: "Beta Team" },
        },
      }),
      player({
        id: unavailableId,
        name: "Unavailable Player",
        active: false,
        gamesPlayed: 10,
        fantasyPointsHundredths: 9999,
      }),
    ];
    const fetchImpl = vi.fn(async (url) => {
      const parsed = new URL(url);
      const path = parsed.pathname;
      if (path === "/api/v1/session") return envelope(session());
      if (path === "/api/v1/leagues") {
        return envelope({ code: "LEAGUES_FOUND", leagues: [league()] });
      }
      if (path === `/api/v1/leagues/${leagueId}/teams`) {
        return envelope({
          code: "TEAMS_FOUND",
          teams: [team(teamA, "Alpha Team"), team(teamB, "Beta Team")],
        });
      }
      const favourite = players.find((candidate) => path === `/api/v1/leagues/${leagueId}/players/${candidate.id}`);
      if (favourite) return envelope({ ...favourite, externalIds: [] });
      if (path === `/api/v1/leagues/${leagueId}/players`) {
        const teamId = parsed.searchParams.get("teamId");
        const selectedPlayers = teamId
          ? players.filter(
              (candidate) => candidate.league.ownership?.team.id === teamId
            )
          : players;
        return envelope(selectedPlayers, {
          page: { nextCursor: null, hasMore: false },
        });
      }
      if (path === `/api/v1/leagues/${leagueId}/auctions`) {
        return envelope([], {
          actions: auctionActions(true),
          page: { nextCursor: null, hasMore: false },
        });
      }
      throw new Error(`Unexpected request: ${path}`);
    });
    const view = renderWithProviders(
      <Routes>
        <Route
          path="/leagues/:leagueId/players"
          element={<PlayersCatalogPage />}
        />
      </Routes>,
      {
        initialEntries: [`/leagues/${leagueId}/players`],
        enableSession: true,
        config,
        sessionOptions: { fetchImpl },
      }
    );

    let table = await screen.findByRole("table");
    const playerRequests = fetchImpl.mock.calls
      .map(([url]) => new URL(url))
      .filter(
        ({ pathname }) =>
          pathname === `/api/v1/leagues/${leagueId}/players`
      );
    expect(playerRequests[0].searchParams.get("limit")).toBe("100");
    expect(playerRequests[0].searchParams.get("sort")).toBe(
      "fantasyPoints"
    );
    const catalogRegion = screen.getByRole("region", {
      name: "Player catalog",
    });
    expect(catalogRegion).toHaveAttribute("tabindex", "0");
    expect(
      within(table)
        .getAllByRole("columnheader")
        .map(({ textContent }) => textContent.replace(/[ ↑↓]/g, ""))
    ).toEqual([
      "Team",
      "Pos",
      "Player",
      "AAV/FA",
      "Years",
      "Age",
      "NHL",
      "GP",
      "G",
      "A",
      "P",
      "EVG", "PPG", "SHG", "GWG", "A1", "A2", "SOG", "HIT", "BLK", "TK", "GV", "PD", "PT",
      "FP",
      "FPG",
      "Actions",
    ]);
    await view.user.click(screen.getByText("More filters"));
    const nhlTeamFilter = screen.getByRole("combobox", { name: "NHL team" });
    expect(within(nhlTeamFilter).getAllByRole("option")).toHaveLength(33);
    expect(
      within(nhlTeamFilter).getByRole("option", {
        name: "Anaheim Ducks (ANA)",
      })
    ).toBeInTheDocument();
    expect(
      within(table).getByRole("link", { name: "Free Agent" })
    ).toHaveAttribute(
      "href",
      `/leagues/${leagueId}/players/${freeAgentId}`
    );
    expect(
      within(
        within(table).getByRole("rowheader", { name: "Owned Player" })
          .closest("tr")
      ).getByText("$5.00")
    ).toBeInTheDocument();
    const fantasyPointsSort = within(table).getByRole("button", {
      name: "Sort by FP",
    });
    expect(fantasyPointsSort.closest("th")).toHaveAttribute(
      "aria-sort",
      "descending"
    );
    const fpgSort = within(table).getByRole("button", {
      name: "Sort by FPG",
    });
    expect(fpgSort.closest("th")).not.toHaveAttribute("aria-sort");
    await view.user.click(fpgSort);
    expect(fpgSort.closest("th")).toHaveAttribute(
      "aria-sort",
      "descending"
    );
    expect(fantasyPointsSort.closest("th")).not.toHaveAttribute("aria-sort");
    expect(within(table).getByText("2.50")).toBeInTheDocument();
    expect(screen.queryByText("Unavailable Player")).not.toBeInTheDocument();
    const rowNames = within(table)
      .getAllByRole("rowheader")
      .map(({ textContent }) => textContent);
    expect(rowNames.slice(0, 3)).toEqual([
      "Free Agent",
      "Owned Player",
      "Draft Prospect",
    ]);
    expect(within(table).getByRole("link", { name: "Start auction" })).toHaveAttribute(
      "href",
      `/leagues/${leagueId}/auctions?playerId=${freeAgentId}`
    );
    const nameSearch = screen.getByRole("combobox", {
      name: "Search by player name",
    });
    await view.user.type(nameSearch, "free");
    const suggestions = await screen.findByRole("listbox");
    const suggestion = within(suggestions).getByRole("option", {
      name: /Free Agent/,
    });
    const autocompleteRequest = fetchImpl.mock.calls
      .map(([url]) => new URL(url))
      .find(
        ({ pathname, searchParams }) =>
          pathname === `/api/v1/leagues/${leagueId}/players` &&
          searchParams.get("sort") === "name"
      );
    expect(autocompleteRequest.searchParams.get("limit")).toBe("100");
    await view.user.keyboard("{ArrowDown}");
    expect(suggestion).toHaveFocus();
    await view.user.keyboard("{Enter}");
    expect(nameSearch).toHaveValue("Free Agent");
    const searchedTable = await screen.findByRole("table");
    expect(
      within(searchedTable).getByRole("rowheader", { name: "Free Agent" })
    ).toBeInTheDocument();
    await view.user.clear(nameSearch);
    await view.user.click(screen.getByRole("button", { name: "Search" }));
    await screen.findByRole("rowheader", { name: "Owned Player" });
    table = screen.getByRole("table");

    const favouriteButton = within(table).getByRole("button", {
      name: "Add Free Agent to favourites",
    });
    expect(favouriteButton.querySelector(".hl-hockey-stick")).not.toBeNull();
    await view.user.click(favouriteButton);
    const assignmentFilter = screen.getByRole("combobox", {
      name: "League assignment",
    });
    await view.user.selectOptions(assignmentFilter, "favourites");
    expect(
      within(table).getByRole("rowheader", { name: "Free Agent" })
    ).toBeInTheDocument();
    expect(
      within(table).queryByRole("rowheader", { name: "Owned Player" })
    ).not.toBeInTheDocument();
    await waitFor(() => expect(fetchImpl.mock.calls.some(([url]) => new URL(url).pathname.endsWith(`/players/${freeAgentId}`))).toBe(true));

    await view.user.selectOptions(assignmentFilter, `team:${teamB}`);
    expect(
      await screen.findByRole("rowheader", { name: "Draft Prospect" })
    ).toBeInTheDocument();
    table = screen.getByRole("table");
    expect(
      within(table).queryByRole("rowheader", { name: "Free Agent" })
    ).not.toBeInTheDocument();

    await view.user.selectOptions(assignmentFilter, "prospects");
    expect(
      await screen.findByRole("rowheader", { name: "Draft Prospect" })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: /Compare/ })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Load next 100 players" })
    ).not.toBeInTheDocument();
    expect(screen.getByText("All matching players loaded.")).toBeInTheDocument();
  });

  it("appends the next player page only after the user requests it", async () => {
    let playerPageRequests = 0;
    const fetchImpl = vi.fn(async (url) => {
      const parsed = new URL(url);
      const { pathname, searchParams } = parsed;
      if (pathname === "/api/v1/session") return envelope(session());
      if (pathname === "/api/v1/leagues") {
        return envelope({ code: "LEAGUES_FOUND", leagues: [league()] });
      }
      if (pathname === `/api/v1/leagues/${leagueId}/teams`) {
        return envelope({
          code: "TEAMS_FOUND",
          teams: [team(teamA, "Alpha Team")],
        });
      }
      if (pathname === `/api/v1/leagues/${leagueId}/players/${ownedPlayerId}`) {
        return envelope({ ...player({ id: ownedPlayerId, name: "Second Page Player", gamesPlayed: 8, fantasyPointsHundredths: 1500 }), externalIds: [] });
      }
      if (pathname === `/api/v1/leagues/${leagueId}/players`) {
        playerPageRequests += 1;
        if (!searchParams.get("cursor")) {
          return envelope(
            [
              player({
                id: freeAgentId,
                name: "First Page Player",
                gamesPlayed: 10,
                fantasyPointsHundredths: 2500,
              }),
            ],
            {
              page: { nextCursor: freeAgentId, hasMore: true },
            }
          );
        }
        expect(searchParams.get("cursor")).toBe(freeAgentId);
        return envelope(
          [
            player({
              id: ownedPlayerId,
              name: "Second Page Player",
              gamesPlayed: 8,
              fantasyPointsHundredths: 1500,
            }),
          ],
          { page: { nextCursor: null, hasMore: false } }
        );
      }
      if (pathname === `/api/v1/leagues/${leagueId}/auctions`) {
        return envelope([], {
          actions: auctionActions(false),
          page: { nextCursor: null, hasMore: false },
        });
      }
      throw new Error(`Unexpected request: ${pathname}`);
    });
    const view = renderWithProviders(
      <Routes>
        <Route
          path="/leagues/:leagueId/players"
          element={<PlayersCatalogPage />}
        />
      </Routes>,
      {
        initialEntries: [`/leagues/${leagueId}/players`],
        enableSession: true,
        config,
        sessionOptions: { fetchImpl },
      }
    );

    expect(
      await screen.findByRole("rowheader", { name: "First Page Player" })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("rowheader", { name: "Second Page Player" })
    ).not.toBeInTheDocument();
    expect(playerPageRequests).toBe(1);
    expect(screen.queryByRole("link", { name: "Start auction" })).toBeNull();
    expect(
      screen.getByLabelText(/Start auction unavailable for First Page Player/i)
    ).toHaveAttribute("title", "This action isn’t available right now.");

    await view.user.click(
      screen.getByRole("button", { name: "Load next 100 players" })
    );

    expect(
      await screen.findByRole("rowheader", { name: "Second Page Player" })
    ).toBeInTheDocument();
    expect(playerPageRequests).toBe(2);
    expect(
      screen.queryByRole("button", { name: "Load next 100 players" })
    ).not.toBeInTheDocument();
    await view.user.click(screen.getByRole("button", { name: "Add Second Page Player to favourites" }));
    // Evict the catalogue pages: favourites must have their own data source.
    view.queryClient.removeQueries({ queryKey: ["league", leagueId, "players", "infinite"] });
    await view.user.selectOptions(screen.getByRole("combobox", { name: "League assignment" }), "favourites");
    expect(await screen.findByRole("rowheader", { name: "Second Page Player" })).toBeInTheDocument();
    expect(screen.queryByRole("rowheader", { name: "First Page Player" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Load next 100 players" })).not.toBeInTheDocument();
    expect(screen.getByText("Showing 1 of 1 favourites.")).toBeInTheDocument();
    await waitFor(() => expect(fetchImpl.mock.calls.some(([url]) => String(url).endsWith(`/players/${ownedPlayerId}`))).toBe(true));
    await view.user.click(screen.getByRole("button", { name: "Remove Second Page Player from favourites" }));
    expect(screen.getByText("Showing 0 of 0 favourites.")).toBeInTheDocument();
  });
});
