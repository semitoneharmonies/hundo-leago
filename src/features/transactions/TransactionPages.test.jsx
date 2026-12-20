import { act, screen, waitFor, within } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

vi.mock("socket.io-client", () => ({
  io: () => ({ onAny() {}, offAny() {}, disconnect() {} }),
}));

import { renderWithProviders } from "../../test/render.jsx";
import { ActivityPage, AuctionsPage, TradeDetailPage, TradesPage } from "./TransactionPages.jsx";

const leagueId = "11111111-1111-4111-8111-111111111111";
const seasonId = "22222222-2222-4222-8222-222222222222";
const teamA = "33333333-3333-4333-8333-333333333333";
const teamB = "44444444-4444-4444-8444-444444444444";
const tradeId = "55555555-5555-4555-8555-555555555555";
const auctionId = "66666666-6666-4666-8666-666666666666";
const assetId = "77777777-7777-4777-8777-777777777777";
const playerSearchId = "88888888-8888-4888-8888-888888888888";
const actorUserId = "99999999-9999-4999-8999-999999999999";
const correctionId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const actorMembershipId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const ownershipId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const config = { appEnv: "local", apiOrigin: "http://localhost:4000", socketOrigin: "http://localhost:4000", buildId: null };

function envelope(data) {
  return new Response(JSON.stringify({ data, meta: { requestId: "request-1" } }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

function pageEnvelope(data) {
  return new Response(JSON.stringify({
    data,
    page: { nextCursor: null, hasMore: false },
    meta: { requestId: "request-1" },
  }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

function session() {
  return { csrfToken: "D".repeat(43), session: { id: assetId, userId: "user-1", status: "active", createdAtMs: 1, lastUsedAtMs: 1, idleExpiresAtMs: 2, absoluteExpiresAtMs: 3, version: 1 }, user: { id: "user-1", displayName: "Manager", status: "active", version: 1 } };
}

function teamWorkspace(teamId) {
  return {
    code: "TEAM_WORKSPACE_FOUND",
    canManage: teamId === teamA,
    orderVersion: 0,
    league: { id: leagueId, name: "Test League" },
    season: { id: seasonId, label: "2026-27" },
    team: {
      id: teamId,
      name: teamId === teamA ? "Managed Team" : "Other Team",
      primaryColour: null,
      secondaryColour: null,
      logoReference: null,
      version: 1,
    },
    players: teamId === teamA ? [{
      ownershipId,
      ownershipVersion: 1,
      playerId: playerSearchId,
      name: "Trade Player",
      normalizedPosition: "F",
      rosterCategory: "Active",
      ownershipKind: "Rostered",
      slotNumber: 1,
      displayOrder: 1,
      onTradeBlock: false,
      nhlTeamAbbreviation: "VAN",
      injuredReserveEligible: false,
      age: 28,
      contract: {
        id: assetId,
        version: 1,
        type: "Standard",
        originalTotalValueCents: 1_000,
        originalTermYears: 2,
        aavCents: 500,
        retainedAavCents: 0,
        remainingYears: 2,
      },
      statistics: null,
    }] : [],
    cap: {
      limitCents: 10_000,
      usageCents: teamId === teamA ? 625 : 0,
      spaceCents: teamId === teamA ? 9_375 : 10_000,
      activePlayerCents: teamId === teamA ? 500 : 0,
      retainedSalaryCents: 0,
      buyoutPenaltyCents: teamId === teamA ? 125 : 0,
      retentionSlotsUsed: 0,
      retentionSlotLimit: 3,
      complete: true,
      issues: [],
    },
    draftPicks: teamId === teamB ? [{ id: correctionId, version: 1, targetSeason: { id: seasonId, label: "2027-28" }, round: 2, position: 1, originalTeam: { id: teamB, name: "Other Team" } }] : [],
    tradeAssets: {
      contracts: [{ id: assetId, label: "Trade Player · $5.00 AAV · 2y" }],
      prospects: [],
      draftPicks: teamId === teamB ? [{ id: correctionId, label: "2027-28 Round 2" }] : [],
      retentions: [],
      buyouts: teamId === teamA ? [{
        id: correctionId,
        label: "Bought Out Player · $1.25 penalty · 3y",
        playerName: "Bought Out Player",
        annualPenaltyCents: 125,
        remainingYears: 3,
      }] : [],
      futureConsiderations: [],
      deadCap: { baseSeasonId: seasonId, years: [seasonId, assetId, correctionId].map((id, index) => ({ seasonId: id, seasonLabel: `${2026 + index}-${27 + index}`, seasonOrder: index + 1, amountCents: teamId === teamA ? 125 : 0 })) },
    },
  };
}

function baseFetch(
  extra,
  permissionCategory = "manager",
  currentManagerUserId = "user-1"
) {
  return vi.fn(async (url, options = {}) => {
    const parsedUrl = new URL(url);
    const path = parsedUrl.pathname;
    if (path === "/api/v1/session") return envelope(session());
    if (path === "/api/v1/leagues") return envelope({ code: "LEAGUES_FOUND", leagues: [{ id: leagueId, name: "Test League", status: "active", timezone: "America/Vancouver", currentSeason: null, membership: { id: assetId, permissionCategory, status: "active", version: 1 }, version: 1 }] });
    if (path === `/api/v1/leagues/${leagueId}/teams`) return envelope({ code: "TEAMS_FOUND", teams: [
      { id: teamA, leagueId, name: "Managed Team", status: "active", primaryColour: null, secondaryColour: null, logoReference: null, createdAtMs: 1, updatedAtMs: 1, version: 1, currentManager: currentManagerUserId ? { assignmentId: assetId, userId: currentManagerUserId, displayName: "Manager", acceptedAtMs: 1, version: 1 } : null },
      { id: teamB, leagueId, name: "Other Team", status: "active", primaryColour: null, secondaryColour: null, logoReference: null, createdAtMs: 1, updatedAtMs: 1, version: 1, currentManager: null },
    ] });
    const workspaceMatch = path.match(
      new RegExp(`^/api/v1/leagues/${leagueId}/teams/([^/]+)/roster$`)
    );
    if (workspaceMatch) return envelope(teamWorkspace(workspaceMatch[1]));
    if (path.endsWith("/trades/preview")) {
      const counts = { activeForwards: 1, activeDefence: 0, bench: 0, injuredReserve: 0, prospects: 0 };
      return envelope({ code: "TRADE_PROPOSAL_PREVIEWED", leagueId, generallyIllegal: false,
        teams: [teamA, teamB].map(teamId => ({ teamId, before: { cap: { usageCents: teamWorkspace(teamId).cap.usageCents }, rosterCounts: counts },
          cap: { salaryCapCents: 10000, usageCents: 625, spaceCents: 9375 }, rosterCounts: counts, generallyIllegal: false, issues: [] })) });
    }
    return extra(path, options, parsedUrl);
  });
}

function renderPage(path, route, element, fetchImpl) {
  return renderWithProviders(<Routes><Route path={route} element={element} /></Routes>, {
    initialEntries: [path], enableSession: true, config, sessionOptions: { fetchImpl },
  });
}

describe("M5-11 authenticated transaction pages", () => {
  it.each([false, true])("waits for trade-block rosters before revealing the composer and proposals (workspace failure: %s)", async (failWorkspace) => {
    let releaseWorkspaces;
    const workspaceWait = new Promise(resolve => { releaseWorkspaces = resolve; });
    const request = baseFetch(path => {
      if (path.endsWith("/trades")) return envelope({ code: "TRADE_PROPOSALS_FOUND", proposals: [] });
      throw new Error(`Unexpected request: ${path}`);
    });
    const fetchImpl = vi.fn(async (url, options) => {
      const path = new URL(url).pathname;
      if (path === "/api/v1/leagues") {
        const response = await request(url, options);
        const body = await response.json();
        body.data.leagues[0].currentSeason = { id: seasonId, label: "2026-27", status: "active", version: 1 };
        return envelope(body.data);
      }
      if (path.endsWith("/roster")) {
        await workspaceWait;
        if (failWorkspace && path.includes(teamB)) return new Response(JSON.stringify({ error: { code: "ROSTER_UNAVAILABLE", message: "Roster unavailable" } }), { status: 404, headers: { "Content-Type": "application/json" } });
      }
      return request(url, options);
    });
    renderPage(`/leagues/${leagueId}/trades`, "/leagues/:leagueId/trades", <TradesPage />, fetchImpl);
    await waitFor(() => expect(fetchImpl.mock.calls.filter(([url]) => url.endsWith("/roster"))).toHaveLength(2));
    expect(screen.getByText("Loading trades…")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Proposing team sends" })).not.toBeInTheDocument();
    expect(screen.queryByText("No proposals in this view.")).not.toBeInTheDocument();
    await act(async () => releaseWorkspaces());
    expect(await screen.findByRole("region", { name: "Proposing team sends" })).toBeInTheDocument();
    expect(screen.getByText("No proposals in this view.")).toBeInTheDocument();
    expect(screen.queryByText("Loading trades…")).not.toBeInTheDocument();
    if (failWorkspace) expect(await screen.findByText("The trade block could not be loaded.")).toBeInTheDocument();
    else expect(fetchImpl.mock.calls.filter(([url]) => url.endsWith("/roster"))).toHaveLength(2);
    expect(fetchImpl.mock.calls.every(([, options]) => !options.method || options.method === "GET")).toBe(true);
  });
  it.each(["accept", "approve"])("refreshes both current cap totals after %s without invalidating another team's workspace", async (action) => {
    let completed = false;
    let writes = 0;
    const workspaceReads = { [teamA]: 0, [teamB]: 0 };
    const initialStatus = action === "approve" ? "awaiting_commissioner_approval" : "proposed";
    const request = baseFetch((path, options) => {
      if (path.endsWith(`/${action}`) && options.method === "POST") {
        writes += 1;
        completed = true;
        return envelope({ code: "TRADE_ACCEPTED" });
      }
      if (path === `/api/v1/leagues/${leagueId}/trades/${tradeId}`) return envelope({
        code: "TRADE_PROPOSAL_FOUND",
        proposal: {
          id: tradeId, leagueId, seasonId,
          proposingTeam: { id: teamB, name: "Other Team" },
          receivingTeam: { id: teamA, name: "Managed Team" },
          proposingUserId: "user-2",
          status: completed ? "Accepted" : action === "approve" ? "Awaiting Commissioner Approval" : "Pending",
          storageStatus: completed ? "completed" : initialStatus,
          createdAtMs: 1, expiresAtMs: 99, tradeDeadlineAtMs: null, effectiveDeadlineAtMs: 99,
          respondedAtMs: completed ? 2 : null, completedAtMs: completed ? 2 : null,
          commissionerCompletionReference: null, version: completed ? 2 : 1,
          assets: [{ id: assetId, type: "draft_pick", sourceTeamId: teamB, destinationTeamId: teamA,
            snapshot: { type: "draft_pick", id: correctionId, targetSeasonLabel: "2027-28", roundNumber: 2 } }],
          history: [{ id: assetId, actorUserId: "user-2", type: "proposal_created", reason: null, metadata: {}, occurredAtMs: 1 }],
        },
      });
      if (path.endsWith("/acceptance-preview")) return envelope({
        code: "TRADE_ACCEPTANCE_PREVIEWED", proposal: { id: tradeId }, assets: [], generallyIllegal: false,
        teams: [teamA, teamB].map((teamId) => ({
          teamId, before: { cap: { usageCents: teamId === teamA ? 625 : 0 } }, rosterCounts: {},
          cap: { salaryCapCents: 10_000, usageCents: teamId === teamA ? 1_025 : 350, spaceCents: teamId === teamA ? 8_975 : 9_650 },
          retentionSlots: 0, issues: [], generallyIllegal: false,
        })),
      });
      throw new Error(`Unexpected request: ${path}`);
    }, action === "approve" ? "commissioner" : "manager", action === "approve" ? null : "user-1");
    const fetchImpl = vi.fn((url, options) => {
      const match = new URL(url).pathname.match(new RegExp(`^/api/v1/leagues/${leagueId}/teams/([^/]+)/roster$`));
      if (!match) return request(url, options);
      const teamId = match[1];
      workspaceReads[teamId] += 1;
      const workspace = teamWorkspace(teamId);
      if (completed) {
        const usageCents = teamId === teamA ? 1_025 : 350;
        workspace.cap = { ...workspace.cap, usageCents, spaceCents: 10_000 - usageCents,
          activePlayerCents: usageCents - workspace.cap.buyoutPenaltyCents };
      }
      return envelope(workspace);
    });
    const view = renderPage(`/leagues/${leagueId}/trades/${tradeId}`, "/leagues/:leagueId/trades/:tradeId", <TradeDetailPage />, fetchImpl);
    const untouchedKey = ["league", leagueId, "team", correctionId, "workspace"];
    const foreignKey = ["league", correctionId, "team", teamA, "workspace"];
    view.queryClient.setQueryData(untouchedKey, { marker: "another-team" });
    view.queryClient.setQueryData(foreignKey, { marker: "another-league" });
    if (action === "approve") {
      await view.user.click(await screen.findByRole("button", { name: "Preview commissioner approval" }));
    }
    const confirm = await screen.findByRole("button", { name: action === "approve" ? "Approve and complete trade" : "Accept" });
    await waitFor(() => expect(confirm).toBeEnabled());
    await waitFor(() => expect(workspaceReads).toEqual({ [teamA]: 1, [teamB]: 1 }));
    await view.user.click(confirm);
    await waitFor(() => expect(confirm).not.toBeInTheDocument());
    expect(screen.getByLabelText("Managed Team: Accepted")).toBeInTheDocument();
    const summary = screen.getByRole("heading", { name: "Trade impact" }).closest("section");
    await waitFor(() => {
      expect(within(summary).getByText("$10.25")).toBeInTheDocument();
      expect(within(summary).getByText("$3.50")).toBeInTheDocument();
    });
    expect(workspaceReads).toEqual({ [teamA]: 2, [teamB]: 2 });
    expect(writes).toBe(1);
    expect(view.queryClient.getQueryState(untouchedKey).isInvalidated).toBe(false);
    expect(view.queryClient.getQueryData(untouchedKey)).toEqual({ marker: "another-team" });
    expect(view.queryClient.getQueryState(foreignKey).isInvalidated).toBe(false);
    expect(view.queryClient.getQueryData(foreignKey)).toEqual({ marker: "another-league" });
  });

  it("redirects a signed-out protected route without waiting on a disabled league query", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({
      error: { code: "SESSION_MISSING", message: "Sign in required." },
    }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    }));
    renderWithProviders(
      <Routes>
        <Route path="/" element={<p>Sign in required</p>} />
        <Route path="/leagues/:leagueId/activity" element={<ActivityPage />} />
      </Routes>,
      {
        initialEntries: [`/leagues/${leagueId}/activity`],
        enableSession: true,
        config,
        sessionOptions: { fetchImpl },
      }
    );
    expect(await screen.findByText("Sign in required")).toBeInTheDocument();
    expect(screen.queryByText("Checking secure league access…")).not.toBeInTheDocument();
  });

  it("renders only the caller's sealed bid value while naming participants", async () => {
    let bidBody = null;
    const fetchImpl = baseFetch((path, options) => {
      if (path === `/api/v1/leagues/${leagueId}/auctions/${auctionId}/bids/mine`) {
        bidBody = JSON.parse(options.body);
        return envelope({ code: "AUCTION_BID_SAVED" });
      }
      if (path === `/api/v1/leagues/${leagueId}/auctions`) return envelope({ code: "ACTIVE_AUCTIONS_FOUND", auctions: [{ id: auctionId, leagueId, seasonId, player: { id: assetId, fullName: "Auction Player", positionGroup: "F" }, status: "Active", openedAtMs: 1, bidClosesAtMs: 99, participantCount: 2, participants: [{ teamId: teamA, teamName: "Managed Team" }, { teamId: teamB, teamName: "Other Team" }], ownBid: { id: assetId, teamId: teamA, totalValueCents: 500, termYears: 2, aavCents: 250, firstSubmittedAtMs: 1, lastEditedAtMs: 1, editCount: 0, version: 1 } }] });
      throw new Error(`Unexpected request: ${path}`);
    });
    const view = renderPage(`/leagues/${leagueId}/auctions`, "/leagues/:leagueId/auctions", <AuctionsPage />, fetchImpl);
    expect(await screen.findByRole("heading", { name: "Auction Player (F)" })).toBeInTheDocument();
    expect(screen.getByText(/Your sealed bid: \$2\.50 AAV/)).toBeInTheDocument();
    expect(screen.getByText(/Participants: Managed Team, Other Team/)).toBeInTheDocument();
    const dollarInputs = screen.getAllByLabelText("AAV (dollars per year)");
    expect(dollarInputs[1]).toHaveValue(2.5);
    expect(screen.queryByText(/value \(cents\)/i)).not.toBeInTheDocument();
    await view.user.clear(dollarInputs[1]);
    await view.user.type(dollarInputs[1], "6");
    await view.user.click(screen.getByRole("button", { name: "Update my bid" }));
    await waitFor(() => {
      expect(bidBody).toMatchObject({
        teamId: teamA,
        totalValueCents: 1200,
        termYears: 2,
      });
    });
  });

  it("searches eligible player names and converts opening dollars to integer cents", async () => {
    let playerRequest = null;
    let auctionBody = null;
    const fetchImpl = baseFetch((path, options, url) => {
      if (path === "/api/v1/players") {
        playerRequest = url;
        return pageEnvelope([{
          id: playerSearchId,
          firstName: "Fixture",
          lastName: "Player",
          fullName: "Fixture Player",
          birthDate: "1999-01-02",
          status: "active",
          provider: {
            provider: "nhl",
            sourcePosition: "C",
            normalizedPosition: "F",
            nhlTeamAbbreviation: "VAN",
            active: true,
            sourceVersion: "2026-07-22",
            effectiveAtMs: 1,
          },
          statistics: null,
          version: 1,
        }]);
      }
      if (path === `/api/v1/leagues/${leagueId}/auctions`) {
        if (options.method === "POST") {
          auctionBody = JSON.parse(options.body);
          return envelope({ code: "AUCTION_STARTED" });
        }
        return envelope({ code: "ACTIVE_AUCTIONS_FOUND", auctions: [] });
      }
      throw new Error(`Unexpected request: ${path}`);
    });
    const view = renderPage(`/leagues/${leagueId}/auctions`, "/leagues/:leagueId/auctions", <AuctionsPage />, fetchImpl);
    const playerInput = await screen.findByRole("combobox", { name: "Player" });
    expect(screen.queryByText("Player ID")).not.toBeInTheDocument();
    await view.user.type(playerInput, "fixture");
    await view.user.click(await screen.findByRole("option", { name: /Fixture Player/ }));
    const dollars = screen.getByLabelText("AAV (dollars per year)");
    await view.user.clear(dollars);
    await view.user.type(dollars, "4.25");
    await view.user.click(screen.getByRole("button", { name: "Start auction" }));
    await waitFor(() => {
      expect(playerRequest.searchParams.get("query")).toBe("Fixture Player");
      expect(playerRequest.searchParams.get("leagueId")).toBe(leagueId);
      expect(playerRequest.searchParams.get("auctionEligible")).toBe("true");
      expect(auctionBody).toEqual({
        teamId: teamA,
        playerId: playerSearchId,
        totalValueCents: 425,
        termYears: 1,
      });
    });
  });

  it("renders the typed proposal builder and excludes expired proposals", async () => {
    const fetchImpl = baseFetch((path) => {
      if (path === `/api/v1/leagues/${leagueId}/trades`) return envelope({ code: "TRADE_PROPOSALS_FOUND", proposals: [{ id: tradeId, leagueId, seasonId, proposingTeam: { id: teamA, name: "Managed Team" }, receivingTeam: { id: teamB, name: "Other Team" }, proposingUserId: "user-1", status: "Expired", storageStatus: "expired", createdAtMs: 1, expiresAtMs: 2, tradeDeadlineAtMs: null, effectiveDeadlineAtMs: 2, respondedAtMs: 2, completedAtMs: null, commissionerCompletionReference: null, version: 2 }] });
      throw new Error(`Unexpected request: ${path}`);
    });
    renderPage(`/leagues/${leagueId}/trades`, "/leagues/:leagueId/trades", <TradesPage />, fetchImpl);
    expect(await screen.findByRole("region", { name: "Proposing team sends" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Trade block" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Proposing team sends" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Receiving team sends" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Receiving team" })).toHaveValue("");
    expect(screen.getByText("No proposals in this view.")).toBeInTheDocument();
  });

  it("does not offer proposal composition to a commissioner without a team assignment", async () => {
    const fetchImpl = baseFetch((path) => {
      if (path === `/api/v1/leagues/${leagueId}/trades`) {
        return envelope({ code: "TRADE_PROPOSALS_FOUND", proposals: [] });
      }
      throw new Error(`Unexpected request: ${path}`);
    }, "commissioner", null);

    renderPage(
      `/leagues/${leagueId}/trades`,
      "/leagues/:leagueId/trades",
      <TradesPage />,
      fetchImpl
    );

    expect(
      await screen.findByText(
        "You do not currently control a team that can propose a trade."
      )
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("region", { name: "Proposing team sends" })
    ).not.toBeInTheDocument();
  });

  it("highlights a pending proposal awaiting the receiving manager", async () => {
    const fetchImpl = baseFetch((path) => {
      if (path === `/api/v1/leagues/${leagueId}/trades`) {
        return envelope({
          code: "TRADE_PROPOSALS_FOUND",
          proposals: [{
            id: tradeId,
            leagueId,
            seasonId,
            proposingTeam: { id: teamB, name: "Other Team" },
            receivingTeam: { id: teamA, name: "Managed Team" },
            proposingUserId: "user-2",
            status: "Pending",
            storageStatus: "proposed",
            createdAtMs: 1,
            expiresAtMs: 2,
            tradeDeadlineAtMs: null,
            effectiveDeadlineAtMs: 2,
            respondedAtMs: null,
            completedAtMs: null,
            commissionerCompletionReference: null,
            version: 1,
          }],
        });
      }
      throw new Error(`Unexpected request: ${path}`);
    });
    renderPage(
      `/leagues/${leagueId}/trades`,
      "/leagues/:leagueId/trades",
      <TradesPage />,
      fetchImpl
    );

    const responseLabel = await screen.findByText("Awaiting your response");
    expect(responseLabel.closest("li")).toHaveClass("is-awaiting-you");
  });

  it("preloads another roster's stable asset on the requested side", async () => {
    const fetchImpl = baseFetch((path) => {
      if (path === `/api/v1/leagues/${leagueId}/trades`) {
        return envelope({ code: "TRADE_PROPOSALS_FOUND", proposals: [] });
      }
      throw new Error(`Unexpected request: ${path}`);
    });
    renderPage(
      `/leagues/${leagueId}/trades?assetDirection=requested&assetType=contract&assetId=${assetId}&sourceTeamId=${teamB}&proposingTeamId=${teamA}`,
      "/leagues/:leagueId/trades",
      <TradesPage />,
      fetchImpl
    );

    await screen.findByRole("region", { name: "Receiving team sends" });
    expect(within(screen.getByRole("region", { name: "Proposing team sends" })).getByRole("heading", { name: "Managed Team" })).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Receiving team sends" })).getByRole("heading", { name: "Other Team" })).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Proposing team sends" })).queryAllByRole("article")).toHaveLength(0);
    await waitFor(() => expect(screen.getByRole("region", { name: "Receiving team sends" })).toHaveTextContent("Trade Player"));
  });

  it("adds optional retention to a contract for a draft-pick exchange", async () => {
    let submitted = null;
    const fetchImpl = baseFetch((path, options) => {
      if (path === `/api/v1/leagues/${leagueId}/trades`) {
        if (options.method === "POST") {
          submitted = JSON.parse(options.body);
          return envelope({ code: "TRADE_PROPOSAL_CREATED", proposal: { id: assetId } });
        }
        return envelope({ code: "TRADE_PROPOSALS_FOUND", proposals: [] });
      }
      throw new Error(`Unexpected request: ${path}`);
    });
    const view = renderPage(
      `/leagues/${leagueId}/trades`,
      "/leagues/:leagueId/trades",
      <TradesPage />,
      fetchImpl
    );

    await screen.findByRole("region", { name: "Proposing team sends" });
    await view.user.click(await screen.findByRole("button", { name: "Add Trade Player to trade" }));
    await view.user.selectOptions(screen.getByRole("combobox", { name: "Receiving team" }), teamB);
    await view.user.clear(screen.getByRole("spinbutton", { name: "Retained salary for Trade Player" }));
    await view.user.type(
      screen.getByRole("spinbutton", {
        name: "Retained salary for Trade Player",
      }),
      "1.25"
    );
    const otherRoster = within(await screen.findByRole("region", { name: "Other Team roster" }));
    await view.user.click(otherRoster.getByRole("button", { name: /^Add 2027-28 Round 2/ }));
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    const capSummary = screen.getByRole("region", { name: "Trade impact" });
    const managedCap = within(capSummary)
      .getByText("Managed Team")
      .closest("article");
    const otherCap = within(capSummary)
      .getByText("Other Team")
      .closest("article");
    expect(managedCap).toHaveTextContent("Salary cap$6.25−$3.75$2.50");
    expect(otherCap).toHaveTextContent("Salary cap$0.00+$3.75$3.75");
    await view.user.click(
      screen.getByRole("button", { name: "Preview trade" })
    );
    await waitFor(() => expect(screen.getByRole("button", { name: "Send trade" })).toBeEnabled());
    await view.user.click(screen.getByRole("button", { name: "Send trade" }));

    await waitFor(() => {
      expect(submitted).toEqual({
        proposingTeamId: teamA,
        receivingTeamId: teamB,
        proposingAssets: [
          { type: "contract", contractId: assetId },
          {
            type: "requested_retention",
            contractId: assetId,
            retainedAavCents: 125,
          },
        ],
        receivingAssets: [
          {
            type: "draft_pick",
            draftPickId: correctionId,
          },
        ],
      });
    });
  });

  it("selects pooled dead cap by amount and remaining term without player names", async () => {
    let submitted = null;
    const fetchImpl = baseFetch((path, options) => {
      if (path === `/api/v1/leagues/${leagueId}/trades`) {
        if (options.method === "POST") {
          submitted = JSON.parse(options.body);
          return envelope({ code: "TRADE_PROPOSAL_CREATED", proposal: { id: assetId } });
        }
        return envelope({ code: "TRADE_PROPOSALS_FOUND", proposals: [] });
      }
      throw new Error(`Unexpected request: ${path}`);
    });
    const view = renderPage(
      `/leagues/${leagueId}/trades`,
      "/leagues/:leagueId/trades",
      <TradesPage />,
      fetchImpl
    );

    await screen.findByRole("region", { name: "Proposing team sends" });
    const managedRoster = within(await screen.findByRole("region", { name: "Managed Team roster" }));
    await view.user.selectOptions(screen.getByRole("combobox", { name: "Receiving team" }), teamB);
    await view.user.click(managedRoster.getByRole("button", { name: /^Dead cap/ }));
    await view.user.clear(managedRoster.getByLabelText("New dead cap amount per year"));
    await view.user.type(managedRoster.getByLabelText("New dead cap amount per year"), "1.25");
    await view.user.click(managedRoster.getByRole("button", { name: "3 years", exact: true }));
    await view.user.click(managedRoster.getByRole("button", { name: "Add dead cap", exact: true }));
    const buyoutCard = within(screen.getByRole("region", { name: "Proposing team sends" })).getByRole("article", { name: "Dead cap" });
    expect(buyoutCard).toHaveTextContent("$1.25");
    expect(within(buyoutCard).getByRole("group", { name: "Contract details" })).toHaveTextContent("$1.25 × 3");
    expect(buyoutCard).not.toHaveTextContent(/obligation|Bought Out Player/);
    const otherRoster = within(screen.getByRole("region", { name: "Other Team roster" }));
    await view.user.click(otherRoster.getByRole("button", { name: /^Add 2027-28 Round 2/ }));
    await view.user.click(
      screen.getByRole("button", { name: "Preview trade" })
    );
    await waitFor(() => expect(screen.getByRole("button", { name: "Send trade" })).toBeEnabled());
    await view.user.click(screen.getByRole("button", { name: "Send trade" }));

    await waitFor(() => {
      expect(submitted?.proposingAssets).toEqual([
        {
          type: "dead_cap", annualAmountCents: 125, termYears: 3, baseSeasonId: seasonId,
        },
      ]);
    });
  });

  it("automatically previews authoritative cap totals without accepting until Accept", async () => {
    let accepted = 0;
    const fetchImpl = baseFetch((path, options) => {
      if (path.endsWith("/accept") && options.method === "POST") { accepted += 1; return envelope({ code: "TRADE_ACCEPTED" }); }
      if (path === `/api/v1/leagues/${leagueId}/trades/${tradeId}`) return envelope({ code: "TRADE_PROPOSAL_FOUND", proposal: { id: tradeId, leagueId, seasonId, proposingTeam: { id: teamB, name: "Other Team" }, receivingTeam: { id: teamA, name: "Managed Team" }, proposingUserId: "user-2", status: "Pending", storageStatus: "proposed", createdAtMs: 1, expiresAtMs: 99, tradeDeadlineAtMs: null, effectiveDeadlineAtMs: 99, respondedAtMs: null, completedAtMs: null, commissionerCompletionReference: null, version: 1, assets: [{ id: assetId, type: "contract", snapshot: { type: "contract", player: { name: "Trade Player" } } }], history: [{ id: assetId, actorUserId: "user-2", type: "proposal_created", reason: null, metadata: {}, occurredAtMs: 1 }] } });
      if (path.endsWith("/acceptance-preview")) return envelope({
        code: "TRADE_ACCEPTANCE_PREVIEWED",
        proposal: { id: tradeId },
        assets: [],
        teams: [{
          teamId: teamA,
          before: { cap: { usageCents: 10_000 } },
          rosterCounts: {},
          cap: {
            salaryCapCents: 10_000,
            usageCents: 10_100,
            spaceCents: -100,
          },
          retentionSlots: 0,
          issues: [{
            code: "SALARY_CAP_EXCEEDED",
            usageCents: 10_100,
            limitCents: 10_000,
          }],
          generallyIllegal: true,
        }, {
          teamId: teamB,
          before: { cap: { usageCents: 750 } },
          rosterCounts: {},
          cap: {
            salaryCapCents: 10_000,
            usageCents: 500,
            spaceCents: 9_500,
          },
          retentionSlots: 0,
          issues: [],
          generallyIllegal: false,
        }],
        generallyIllegal: true,
      });
      throw new Error(`Unexpected request: ${path}`);
    });
    const view = renderPage(`/leagues/${leagueId}/trades/${tradeId}`, "/leagues/:leagueId/trades/:tradeId", <TradeDetailPage />, fetchImpl);
    expect(await screen.findByRole("article", { name: "Managed Team roster warnings" }))
      .toHaveTextContent("Cap $101/$100");
    expect(screen.getByText("Cap $101/$100")).toBeInTheDocument();
    const capSummary = screen
      .getByRole("heading", { name: "Trade impact" })
      .closest("section");
    expect(within(capSummary).getByText("+$1.00")).toBeInTheDocument();
    expect(within(capSummary).getByText("−$2.50")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Preview acceptance" })).not.toBeInTheDocument();
    expect(fetchImpl.mock.calls.filter(([, options]) => options?.method === "POST")).toHaveLength(0);
    await view.user.click(screen.getByRole("button", { name: "Accept" }));
    await waitFor(() => expect(accepted).toBe(1));
  });

  it("disables Accept after a failed automatic preview and allows a read-only retry", async () => {
    let accepted = 0;
    let previewAttempts = 0;
    const fetchImpl = baseFetch((path, options) => {
      if (path.endsWith("/accept") && options.method === "POST") { accepted += 1; return envelope({ code: "TRADE_ACCEPTED" }); }
      if (path === `/api/v1/leagues/${leagueId}/trades/${tradeId}`) return envelope({ code: "TRADE_PROPOSAL_FOUND", proposal: { id: tradeId, leagueId, seasonId, proposingTeam: { id: teamB, name: "Other Team" }, receivingTeam: { id: teamA, name: "Managed Team" }, proposingUserId: "user-2", status: "Pending", storageStatus: "proposed", createdAtMs: 1, expiresAtMs: 99, tradeDeadlineAtMs: null, effectiveDeadlineAtMs: 99, respondedAtMs: null, completedAtMs: null, commissionerCompletionReference: null, version: 1, assets: [{ id: assetId, type: "contract", snapshot: { type: "contract", player: { name: "Trade Player" } } }], history: [{ id: assetId, actorUserId: "user-2", type: "proposal_created", reason: null, metadata: {}, occurredAtMs: 1 }] } });
      if (path.endsWith("/acceptance-preview") && previewAttempts++ === 0) return new Response(JSON.stringify({ error: { code: "TRADE_CONFLICT", message: "Refresh the preview." } }), { status: 409, headers: { "Content-Type": "application/json" } });
      if (path.endsWith("/acceptance-preview")) return envelope({
        code: "TRADE_ACCEPTANCE_PREVIEWED",
        proposal: { id: tradeId },
        assets: [],
        teams: [{
          teamId: teamA,
          before: { cap: { usageCents: 10_000 } },
          rosterCounts: {},
          cap: {
            salaryCapCents: 10_000,
            usageCents: 10_100,
            spaceCents: -100,
          },
          retentionSlots: 0,
          issues: [{
            code: "SALARY_CAP_EXCEEDED",
            usageCents: 10_100,
            limitCents: 10_000,
          }],
          generallyIllegal: true,
        }, {
          teamId: teamB,
          before: { cap: { usageCents: 750 } },
          rosterCounts: {},
          cap: {
            salaryCapCents: 10_000,
            usageCents: 500,
            spaceCents: 9_500,
          },
          retentionSlots: 0,
          issues: [],
          generallyIllegal: false,
        }],
        generallyIllegal: true,
      });
      throw new Error(`Unexpected request: ${path}`);
    });
    const view = renderPage(`/leagues/${leagueId}/trades/${tradeId}`, "/leagues/:leagueId/trades/:tradeId", <TradeDetailPage />, fetchImpl);
    await screen.findByRole("button", { name: "Retry preview" });
    expect(screen.getByRole("button", { name: "Accept" })).toBeDisabled();
    expect(accepted).toBe(0);
    await view.user.click(screen.getByRole("button", { name: "Retry preview" }));
    expect(await screen.findByRole("article", { name: "Managed Team roster warnings" }))
      .toHaveTextContent("Cap $101/$100");
    expect(screen.getByText("Cap $101/$100")).toBeInTheDocument();
    const capSummary = screen
      .getByRole("heading", { name: "Trade impact" })
      .closest("section");
    expect(within(capSummary).getByText("+$1.00")).toBeInTheDocument();
    expect(within(capSummary).getByText("−$2.50")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Preview acceptance" })).not.toBeInTheDocument();
    expect(fetchImpl.mock.calls.filter(([, options]) => options?.method === "POST")).toHaveLength(0);
    await view.user.click(screen.getByRole("button", { name: "Accept" }));
    await waitFor(() => expect(accepted).toBe(1));
  });

  it("keeps a commissioner without a team assignment in read-only inspection of Pending proposals", async () => {
    const fetchImpl = baseFetch((path) => {
      if (path === `/api/v1/leagues/${leagueId}/trades/${tradeId}`) {
        return envelope({
          code: "TRADE_PROPOSAL_FOUND",
          proposal: {
            id: tradeId,
            leagueId,
            seasonId,
            proposingTeam: { id: teamB, name: "Other Team" },
            receivingTeam: { id: teamA, name: "Managed Team" },
            proposingUserId: "user-2",
            status: "Pending",
            storageStatus: "proposed",
            createdAtMs: 1,
            expiresAtMs: 99,
            tradeDeadlineAtMs: null,
            effectiveDeadlineAtMs: 99,
            respondedAtMs: null,
            completedAtMs: null,
            commissionerCompletionReference: null,
            version: 1,
            assets: [],
            history: [],
          },
        });
      }
      throw new Error(`Unexpected request: ${path}`);
    }, "commissioner", null);

    renderPage(
      `/leagues/${leagueId}/trades/${tradeId}`,
      "/leagues/:leagueId/trades/:tradeId",
      <TradeDetailPage />,
      fetchImpl
    );

    expect(await screen.findByText("Pending")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Preview acceptance" })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Decline" })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Cancel proposal" })
    ).not.toBeInTheDocument();
  });

  it("shows Pending cancellation only to the proposing team's current manager", async () => {
    const fetchImpl = baseFetch((path) => {
      if (path === `/api/v1/leagues/${leagueId}/trades/${tradeId}`) {
        return envelope({
          code: "TRADE_PROPOSAL_FOUND",
          proposal: {
            id: tradeId,
            leagueId,
            seasonId,
            proposingTeam: { id: teamA, name: "Managed Team" },
            receivingTeam: { id: teamB, name: "Other Team" },
            proposingUserId: "user-1",
            status: "Pending",
            storageStatus: "proposed",
            createdAtMs: 1,
            expiresAtMs: 99,
            tradeDeadlineAtMs: null,
            effectiveDeadlineAtMs: 99,
            respondedAtMs: null,
            completedAtMs: null,
            commissionerCompletionReference: null,
            version: 1,
            assets: [],
            history: [],
          },
        });
      }
      throw new Error(`Unexpected request: ${path}`);
    });

    renderPage(
      `/leagues/${leagueId}/trades/${tradeId}`,
      "/leagues/:leagueId/trades/:tradeId",
      <TradeDetailPage />,
      fetchImpl
    );

    expect(
      await screen.findByRole("button", { name: "Cancel proposal" })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Preview acceptance" })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Decline" })
    ).not.toBeInTheDocument();
  });

  it("prevents commissioner completion of a legacy Future Considerations offer", async () => {
    let approvalRequests = 0;
    let approved = false;
    const proposal = () => ({
      id: tradeId,
      leagueId,
      seasonId,
      proposingTeam: { id: teamB, name: "Other Team" },
      receivingTeam: { id: teamA, name: "Managed Team" },
      proposingUserId: "user-2",
      status: approved ? "Accepted" : "Awaiting Commissioner Approval",
      storageStatus: approved ? "completed" : "awaiting_commissioner_approval",
      createdAtMs: 1,
      expiresAtMs: 99,
      tradeDeadlineAtMs: null,
      effectiveDeadlineAtMs: 99,
      respondedAtMs: 2,
      completedAtMs: approved ? 3 : null,
      commissionerCompletionReference: approved ? correctionId : null,
      version: approved ? 3 : 2,
      assets: [{
        id: assetId,
        type: "future_consideration_instruction",
        sourceTeamId: teamB,
        snapshot: {
          type: "future_consideration_instruction",
          description: "Conditional 2027 consideration",
        },
      }],
      history: [{
        id: correctionId,
        actorUserId: "user-1",
        type: "proposal_accepted_awaiting_commissioner_approval",
        reason: null,
        metadata: {},
        occurredAtMs: 2,
      }],
    });
    const fetchImpl = baseFetch(async (path, options) => {
      if (path === `/api/v1/leagues/${leagueId}/trades/${tradeId}`) {
        return envelope({ code: "TRADE_PROPOSAL_FOUND", proposal: proposal() });
      }
      if (path.endsWith("/acceptance-preview")) {
        return envelope({
          code: "TRADE_ACCEPTANCE_PREVIEWED",
          proposal: { id: tradeId },
          assets: [],
          teams: [{
            teamId: teamA,
            rosterCounts: {},
            cap: {
              salaryCapCents: 10_000,
              usageCents: 5_000,
              spaceCents: 5_000,
            },
            retentionSlots: 0,
            issues: [],
            generallyIllegal: false,
          }, {
            teamId: teamB,
            rosterCounts: {},
            cap: {
              salaryCapCents: 10_000,
              usageCents: 0,
              spaceCents: 10_000,
            },
            retentionSlots: 0,
            issues: [],
            generallyIllegal: false,
          }],
          generallyIllegal: false,
        });
      }
      if (path.endsWith("/approve") && options.method === "POST") {
        approvalRequests += 1;
        approved = true;
        return envelope({
          code: "TRADE_APPROVED",
          replayed: false,
          proposal: { id: tradeId },
        });
      }
      throw new Error(`Unexpected request: ${path}`);
    }, "commissioner", null);
    const view = renderPage(
      `/leagues/${leagueId}/trades/${tradeId}`,
      "/leagues/:leagueId/trades/:tradeId",
      <TradeDetailPage />,
      fetchImpl
    );

    expect(
      await screen.findByRole("alert")
    ).toHaveTextContent("no longer supported");
    expect(
      screen.queryByRole("button", { name: "Approve and complete trade" })
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Preview commissioner approval" })).not.toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("no longer supported");
    expect(approvalRequests).toBe(0);
    expect(view.container).not.toHaveTextContent("Approve and complete trade");
  });

  it("groups requested retention with its player contract while keeping draft picks separate", async () => {
    const retentionAssetId = correctionId;
    const draftPickId = ownershipId;
    const fetchImpl = baseFetch((path) => {
      if (path === `/api/v1/leagues/${leagueId}/trades/${tradeId}`) {
        return envelope({
          code: "TRADE_PROPOSAL_FOUND",
          proposal: {
            id: tradeId,
            leagueId,
            seasonId,
            proposingTeam: { id: teamA, name: "Managed Team" },
            receivingTeam: { id: teamB, name: "Other Team" },
            proposingUserId: "user-1",
            status: "Pending",
            storageStatus: "proposed",
            createdAtMs: 1,
            expiresAtMs: 99,
            tradeDeadlineAtMs: null,
            effectiveDeadlineAtMs: 99,
            respondedAtMs: null,
            completedAtMs: null,
            commissionerCompletionReference: null,
            version: 1,
            assets: [
              {
                id: assetId,
                type: "contract",
                sourceTeamId: teamA,
                snapshot: {
                  type: "contract",
                  player: { name: "Adam Pelech" },
                  contract: {
                    id: assetId,
                    aavCents: 200,
                    originalTermYears: 1,
                  },
                  ownership: { rosterCategory: "Active" },
                },
              },
              {
                id: retentionAssetId,
                type: "requested_retention",
                sourceTeamId: teamA,
                snapshot: {
                  type: "requested_retention",
                  contractId: assetId,
                  retainedAavCents: 100,
                },
              },
              {
                id: draftPickId,
                type: "draft_pick",
                sourceTeamId: teamA,
                snapshot: {
                  type: "draft_pick",
                  targetSeasonLabel: "2027-28",
                  roundNumber: 1,
                  positionNumber: 4,
                },
              },
            ],
            history: [
              {
                id: retentionAssetId,
                actorUserId: "user-1",
                type: "proposal_created",
                reason: null,
                metadata: {},
                occurredAtMs: 1,
              },
            ],
          },
        });
      }
      throw new Error(`Unexpected request: ${path}`);
    });

    renderPage(
      `/leagues/${leagueId}/trades/${tradeId}`,
      "/leagues/:leagueId/trades/:tradeId",
      <TradeDetailPage />,
      fetchImpl
    );

    const contract = await screen.findByText("Adam Pelech");
    const contractCard = contract.closest("article");
    expect(contractCard).not.toBeNull();
    expect(within(contractCard).getByText("Player", { exact: true })).toBeInTheDocument();
    const contractDetails = within(contractCard).getByRole("group", { name: "Contract details" });
    expect(contractDetails).toHaveTextContent("$2.00 × 1");
    expect(within(contractDetails).getByTitle("$2.00 salary · 1 original term years")).toBeInTheDocument();
    expect(within(contractCard).getByText("$1.00 retained", { exact: true }).className).toMatch(/retentionBadge/);
    expect(within(contractCard).getByText("Active", { exact: true })).toBeInTheDocument();
    expect(
      screen.queryByText("Requested salary retention")
    ).not.toBeInTheDocument();
    const outgoing = screen.getByRole("region", { name: "Managed Team sends" });
    const draftPick = within(outgoing).getByRole("article", { name: "2027-28 Round 1" });
    expect(draftPick).toHaveTextContent("2027-281st RoundPick TBD");
    expect(within(outgoing).getAllByRole("article")).toHaveLength(2);
  });

  it("renders commissioner correction attribution, scope, result, and reason without raw metadata", async () => {
    const occurredAtMs = Date.parse("2026-07-25T18:30:00.000Z");
    const fetchImpl = baseFetch((path) => {
      if (path === `/api/v1/leagues/${leagueId}/activity`) return envelope({
        code: "LEAGUE_ACTIVITY_FOUND",
        activity: [{
          id: assetId,
          leagueId,
          seasonId,
          type: "commissioner_roster_corrected",
          actor: {
            userId: actorUserId,
            authority: "commissioner",
            displayName: "Commissioner Casey",
          },
          teamId: teamA,
          playerId: playerSearchId,
          team: { id: teamA, name: "Managed Team" },
          player: { id: playerSearchId, name: "Current Player Name" },
          related: {
            type: "player_ownership",
            id: ownershipId,
          },
          summary: "Commissioner corrected a roster assignment.",
          reason: "Manual release acceptance correction",
          metadata: {
            correctionId,
            actorMembershipId,
            before: {
              rosterCategory: "Active",
              positionGroup: "F",
              slotNumber: 1,
              privateNote: "hidden before-state note",
            },
            after: {
              rosterCategory: "Bench",
              positionGroup: "F",
              slotNumber: null,
              privateNote: "hidden result-state note",
            },
            warnings: [{
              code: "TEAM_ROSTER_ILLEGAL",
              privateMessage: "hidden warning details",
            }],
            unsafeDiagnostic: "hidden operational detail",
          },
          occurredAtMs,
        }],
        page: { limit: 25, nextCursor: null },
      });
      throw new Error(`Unexpected request: ${path}`);
    });
    renderPage(`/leagues/${leagueId}/activity`, "/leagues/:leagueId/activity", <ActivityPage />, fetchImpl);
    const entry = (
      await screen.findByText(
        "Commissioner corrected Current Player Name’s roster assignment."
      )
    ).closest("li");
    const audit = within(entry);

    expect(entry).toHaveTextContent("Commissioner corrected Current Player Name’s roster assignment. · Managed Team");
    expect(audit.getByRole("link", { name: "Commissioner corrected Current Player Name’s roster assignment." })).toHaveAttribute("aria-haspopup", "dialog");
    expect(entry.querySelector("details")).not.toHaveAttribute("open");
    expect(audit.getByText(/By Commissioner Casey/)).toBeInTheDocument();
    expect(audit.queryByText("Technical record")).not.toBeInTheDocument();
    expect(audit.queryByText("Authority")).not.toBeInTheDocument();
    expect(audit.queryByText("Activity ID")).not.toBeInTheDocument();
    expect(entry).toHaveClass("hl-activity-entry--commissioner");
    expect(audit.getByText(/Active · F · Slot 1 → Bench · F · Slot None/)).toBeInTheDocument();
    expect(audit.queryByText("TEAM ROSTER ILLEGAL")).not.toBeInTheDocument();
    expect(audit.queryByText("Before")).not.toBeInTheDocument();
    expect(audit.queryByText("Result")).not.toBeInTheDocument();
    expect(
      audit.getByText("Manual release acceptance correction")
    ).toBeInTheDocument();
    expect(entry.querySelector("time")).toHaveAttribute(
      "dateTime",
      new Date(occurredAtMs).toISOString()
    );
    for (const hiddenValue of [
      actorUserId,
      leagueId,
      seasonId,
      teamA,
      playerSearchId,
      correctionId,
      ownershipId,
      actorMembershipId,
      "hidden before-state note",
      "hidden result-state note",
      "hidden warning details",
      "hidden operational detail",
      "unsafeDiagnostic",
    ]) {
      expect(entry).not.toHaveTextContent(hiddenValue);
    }
  });

  it("gives saved contract buyouts their buyout styling and readable title", async () => {
    const fetchImpl = baseFetch((path) => {
      if (path === `/api/v1/leagues/${leagueId}/activity`) return envelope({
        code: "LEAGUE_ACTIVITY_FOUND", activity: [{
          id: assetId, leagueId, seasonId, type: "contract_bought_out",
          summary: "Contract bought out.", actor: { userId: actorUserId, authority: "manager" },
          teamId: teamA, playerId: playerSearchId,
          team: { id: teamA, name: "Managed Team" },
          player: { id: playerSearchId, name: "Bought Out Player" },
          related: { type: "buyout_obligation", id: correctionId },
          reason: null, metadata: {}, occurredAtMs: 1,
        }], page: { limit: 25, nextCursor: null },
      });
      throw new Error(`Unexpected ${path}`);
    });
    const { user } = renderPage(`/leagues/${leagueId}/activity`, "/leagues/:leagueId/activity", <ActivityPage />, fetchImpl);
    const entry = (await screen.findByText("Managed Team bought out Bought Out Player.")).closest("li");
    expect(entry).toHaveClass("hl-activity-entry--buyout");
    expect(entry).not.toHaveClass("hl-activity-entry--other");
    await user.selectOptions(screen.getByLabelText("Event type"), "buyout");
    await waitFor(() => expect(fetchImpl.mock.calls.some(([url]) => new URL(url).searchParams.get("category") === "buyout")).toBe(true));
  });


  it("labels the trade outcome separately from the original offer direction, including edited offers", async () => {
    const events = [
      [assetId, "trade_proposal_created", "Offered Trade", "offered"],
      [actorMembershipId, "trade_proposal_rejected", "Declined", "declined"],
      [auctionId, "trade_proposal_cancelled", "Cancelled", "cancelled"],
      [tradeId, "trade_completed", "Accepted", "accepted"],
      [correctionId, "trade_proposal_edited", "Edited offer", "offered"],
      [ownershipId, "trade_participant_accepted", "Partially accepted", "pending"],
      [playerSearchId, "trade_proposal_expired", "Expired", "expired"],
    ];
    const fetchImpl = baseFetch(path => {
      if (!path.endsWith("/activity")) throw new Error(path);
      return envelope({
        code: "LEAGUE_ACTIVITY_FOUND", page: { limit: 25, nextCursor: null },
        activity: events.map(([id, type]) => ({
          id, leagueId, seasonId, type, actor: { userId: actorUserId, authority: "manager" },
          teamId: teamA, playerId: null, related: { type: "trade", id: tradeId },
          tradeTeams: [{ id: teamB, name: "Sending Club" }, { id: teamA, name: "Receiving Club" }],
          summary: "Trade updated.", reason: null, occurredAtMs: 1,
          metadata: { proposalId: tradeId, originalTermsSuperseded: true },
        })),
      });
    });
    renderPage(`/leagues/${leagueId}/activity`, "/leagues/:leagueId/activity", <ActivityPage />, fetchImpl);
    for (const [, , label, tone] of events) {
      const status = await screen.findByText(label);
      expect(status).toHaveAttribute("data-tone", tone);
      const row = status.closest("li");
      expect(row).toHaveTextContent(/Sending Club.*→.*Receiving Club/);
      expect(within(row).queryByText("Details")).not.toBeInTheDocument();
    }
    expect(fetchImpl.mock.calls.every(([, options]) => !options?.method || options.method === "GET")).toBe(true);
  });

  it.each(["executionSnapshot", "proposalSnapshot", "snapshot"])(
    "attaches retained amounts to the correct players using %s without writes", async (snapshotKey) => {
      const asset = (type, sourceTeamId, destinationTeamId, snapshot) => ({
        assetType: type, sourceTeamId, destinationTeamId, [snapshotKey]: snapshot,
      });
      const assets = [
        asset("requested_retention", teamB, teamA, { contractId: "hall", retainedAavCents: 100 }),
        asset("contract", teamB, teamA, { player: { name: "Taylor Hall" }, contract: { id: "hall" } }),
        asset("contract", teamB, teamA, { player: { name: "Brandon Montour" }, contract: { id: "montour" } }),
        asset("contract", teamA, teamB, { player: { fullName: "Sam Rinzel" }, contract: { id: "rinzel" } }),
        asset("requested_retention", teamA, teamB, { contractId: "rinzel", retainedAavCents: 50 }),
        asset("draft_pick", teamB, teamA, { targetSeasonLabel: "2027", roundNumber: 2 }),
      ];
      const original = structuredClone(assets);
      const fetchImpl = baseFetch(path => {
        if (path.endsWith("/activity")) return envelope({
          code: "LEAGUE_ACTIVITY_FOUND", activity: [{
            id: assetId, leagueId, seasonId, type: "trade_completed",
            actor: { userId: actorUserId, authority: "manager" }, teamId: teamA, playerId: null,
            summary: "Trade completed.", reason: null, related: { type: "trade", id: tradeId },
            metadata: { proposingTeamId: teamB, receivingTeamId: teamA, assets }, occurredAtMs: 1,
          }], page: { limit: 25, nextCursor: null },
        });
        throw new Error(`Unexpected request: ${path}`);
      });
      renderPage(`/leagues/${leagueId}/activity`, "/leagues/:leagueId/activity", <ActivityPage />, fetchImpl);
      const entry = (await screen.findByText("Accepted")).closest("li");
      expect(entry).toHaveTextContent(/Other Team.*→.*Managed Team/);
      expect(entry).toHaveTextContent("Managed Team receives: Taylor Hall ($1.00 retained per season by Other Team), Brandon Montour, 2027-28 Round 2 pick");
      expect(entry).toHaveTextContent("Other Team receives: Sam Rinzel ($0.50 retained per season by Managed Team)");
      expect(entry).not.toHaveTextContent(/requested retention/i);
      expect(assets).toEqual(original);
      expect(fetchImpl.mock.calls.every(([, options]) => !options?.method || options.method === "GET")).toBe(true);
    }
  );

  it("combines team and event filters across pages and clears either independently", async () => {
    const requests = [];
    const fetchImpl = baseFetch((path, _options, url) => {
      if (path !== `/api/v1/leagues/${leagueId}/activity`) throw new Error(path);
      const params = Object.fromEntries(url.searchParams);
      requests.push(params);
      const { teamId, category, cursor } = params;
      const empty = teamId === teamA && category === "trade";
      return envelope({
        code: "LEAGUE_ACTIVITY_FOUND",
        activity: empty ? [] : [{
          id: assetId, leagueId, seasonId, type: "trade_completed",
          actor: { userId: actorUserId, authority: "manager" },
          teamId: teamA, playerId: null, related: { type: "trade", id: tradeId },
          summary: "Trade completed.", reason: null, occurredAtMs: 1,
          metadata: { proposingTeamId: teamA, receivingTeamId: teamB, assets: [] },
        }],
        page: { limit: 25, nextCursor: empty || cursor ? null : "older" },
      });
    });
    const { user } = renderPage(
      `/leagues/${leagueId}/activity`, "/leagues/:leagueId/activity", <ActivityPage />, fetchImpl
    );
    const team = await screen.findByRole("combobox", { name: "Team" });
    const events = screen.getByRole("combobox", { name: "Event type" });
    await within(team).findByRole("option", { name: "Other Team" });
    expect(team).toHaveValue("");
    expect(requests.at(-1)).toEqual({ limit: "25", category: "all" });

    await user.selectOptions(team, teamB);
    expect((await screen.findByText("Accepted")).closest("li")).toHaveTextContent(/Managed Team.*→.*Other Team/);
    expect(requests.at(-1)).toEqual({ limit: "25", category: "all", teamId: teamB });
    await user.click(screen.getByRole("button", { name: "Next page" }));
    await screen.findByRole("button", { name: "First page" });
    expect(requests.at(-1)).toEqual({ limit: "25", category: "all", teamId: teamB, cursor: "older" });

    await user.selectOptions(events, "trade");
    expect(team).toHaveValue(teamB);
    await screen.findByRole("button", { name: "Next page" });
    expect(requests.at(-1)).toEqual({ limit: "25", category: "trade", teamId: teamB });
    await user.click(screen.getByRole("button", { name: "Next page" }));
    await screen.findByRole("button", { name: "First page" });
    expect(requests.at(-1)).toEqual({ limit: "25", category: "trade", teamId: teamB, cursor: "older" });

    await user.selectOptions(team, teamA);
    await screen.findByText("No matching events");
    expect(requests.at(-1)).toEqual({ limit: "25", category: "trade", teamId: teamA });
    expect(screen.queryByRole("button", { name: "First page" })).not.toBeInTheDocument();
    await user.selectOptions(team, "");
    expect((await screen.findByText("Accepted")).closest("li")).toHaveTextContent(/Managed Team.*→.*Other Team/);
    expect(events).toHaveValue("trade");
    expect(requests.at(-1)).toEqual({ limit: "25", category: "trade" });
    await user.selectOptions(team, teamA);
    await user.selectOptions(events, "all");
    expect(team).toHaveValue(teamA);
    await waitFor(() => expect(requests.at(-1)).toEqual({ limit: "25", category: "all", teamId: teamA }));
  });

  it("summarizes trade participants and moved assets, then filters by event type", async () => {
    const fetchImpl = baseFetch((path, _options, parsedUrl) => {
      if (path === `/api/v1/leagues/${leagueId}/activity`) return envelope({
        code: "LEAGUE_ACTIVITY_FOUND",
        activity: [
          {
            id: assetId,
            leagueId,
            seasonId,
            type: "trade_completed",
            actor: { userId: actorUserId, authority: "manager" },
            teamId: teamA,
            playerId: null,
            related: { type: "trade", id: tradeId },
            summary: "Trade completed.",
            reason: null,
            metadata: {
              proposingTeamId: teamB,
              receivingTeamId: teamA,
              assets: [{
                id: ownershipId,
                assetType: "contract",
                sourceTeamId: teamB,
                destinationTeamId: teamA,
                executionSnapshot: { player: { name: "Current Player Name" } },
              }],
            },
            occurredAtMs: 1,
          },
          {
            id: correctionId,
            leagueId,
            seasonId,
            type: "trade_awaiting_commissioner_approval",
            actor: { userId: actorUserId, authority: "manager" },
            teamId: teamA,
            playerId: null,
            related: { type: "trade", id: tradeId },
            summary: "Trade awaiting commissioner approval.",
            reason: null,
            metadata: {
              proposingTeamId: teamB,
              receivingTeamId: teamA,
              assets: [],
            },
            occurredAtMs: 2,
          },
          {
            id: actorMembershipId,
            leagueId,
            seasonId,
            type: "trade_proposal_automatically_cancelled",
            actor: { userId: null, authority: "system" },
            teamId: teamB,
            playerId: null,
            related: { type: "trade", id: tradeId },
            summary: "Conflicting proposal cancelled.",
            reason: null,
            metadata: {
              proposingTeamId: teamB,
              receivingTeamId: teamA,
              assets: [],
            },
            occurredAtMs: 3,
          },
          {
            id: auctionId,
            leagueId,
            seasonId,
            type: "auction_resolved",
            actor: { userId: null, authority: "system" },
            teamId: null,
            playerId: playerSearchId,
            related: { type: "auction", id: auctionId },
            summary: "Auction won and contract assigned.",
            reason: null,
            metadata: null,
            occurredAtMs: 4,
          },
        ].filter((item) => {
          const category = parsedUrl.searchParams.get("category") || "all";
          return category === "all" || item.type.includes(category);
        }),
        page: { limit: 25, nextCursor: null },
      });
      throw new Error(`Unexpected request: ${path}`);
    });
    const view = renderPage(
      `/leagues/${leagueId}/activity`,
      "/leagues/:leagueId/activity",
      <ActivityPage />,
      fetchImpl
    );

    const trade = await screen.findByText("Accepted");
    expect(trade.closest("li")).toHaveClass("hl-activity-entry--trade");
    expect(
      screen.getByText("Managed Team receives:")
    ).toBeInTheDocument();
    expect(screen.getByText(/Current Player Name/)).toBeInTheDocument();
    expect(screen.getByText("Awaiting commissioner approval").closest("li")).toHaveTextContent(/Other Team.*→.*Managed Team/);
    expect(screen.getByText("Cancelled").closest("li")).toHaveTextContent(/Other Team.*→.*Managed Team.*Conflicting offer/);

    await view.user.selectOptions(
      screen.getByRole("combobox", { name: "Event type" }),
      "auction"
    );
    expect(screen.queryByText("Accepted")).not.toBeInTheDocument();
    expect(screen.getByText("Auction won and contract assigned.")).toBeInTheDocument();
    expect(
      screen.getByText("Auction won and contract assigned.").closest("li")
    ).toHaveClass("hl-activity-entry--auction");
  });
  it("shows only the awarded contract for FAD and ordinary auction results", async () => {
    const common = {
      leagueId, seasonId, actor: { userId: null, authority: "system" },
      teamId: teamA, playerId: playerSearchId,
      team: { id: teamA, name: "Managed Team" },
      player: { id: playerSearchId, name: "Auction Winner" },
      related: { type: "auction_resolution", id: auctionId },
      reason: null, occurredAtMs: 1,
    };
    const fetchImpl = baseFetch((path) => {
      if (path === `/api/v1/leagues/${leagueId}/activity`) return envelope({
        code: "LEAGUE_ACTIVITY_FOUND", activity: [
          { ...common, id: assetId, type: "free_agent_draft_player_awarded",
            summary: "Auction Winner signed through Free Agent Draft auction.",
            metadata: { winner: { submittedAavCents: 1050, submittedTermYears: 1,
              submittedTotalValueCents: 1050, finalAavCents: 625, finalTermYears: 1, finalTotalValueCents: 625 },
              rankedBids: [{ privateDiagnostic: "hidden bid diagnostic" }] } },
          { ...common, id: correctionId, type: "auction_signing_completed",
            player: { id: playerSearchId, name: "Weekly Winner" },
            summary: "Weekly Winner signed through auction.",
            metadata: { submittedWinningAavCents: 500, submittedWinningTermYears: 1,
              submittedWinningTotalValueCents: 500, finalAavCents: 425, finalTotalValueCents: 850 } },
          { ...common, id: ownershipId, type: "auction_signing_completed",
            player: { id: playerSearchId, name: "Legacy Winner" },
            summary: "Legacy Winner signed through auction.",
            metadata: { submittedWinningAavCents: 1200, submittedWinningTermYears: 1,
              submittedWinningTotalValueCents: 1200 } },
          { ...common, id: actorMembershipId, type: "free_agent_draft_player_awarded",
            related: { type: "free_agent_draft", id: auctionId },
            summary: "Direct allocation.", metadata: { winner: { submittedAavCents: 999,
              submittedTermYears: 1, submittedTotalValueCents: 999 } } },
        ], page: { limit: 25, nextCursor: null },
      });
      throw new Error(`Unexpected ${path}`);
    });
    renderPage(`/leagues/${leagueId}/activity`, "/leagues/:leagueId/activity", <ActivityPage />, fetchImpl);
    const fad = (await screen.findByText("Managed Team won Auction Winner in auction for $6.25 AAV × 1 year.")).closest("li");
    expect(fad).toHaveClass("hl-activity-entry--auction");
    expect(fad.querySelector("details")).toBeNull();
    expect(fad).not.toHaveTextContent("$10.50");
    expect(fad).not.toHaveTextContent("hidden bid diagnostic");
    const weekly = screen.getByText("Managed Team won Weekly Winner in auction for $4.25 AAV × 2 years.").closest("li");
    expect(weekly.querySelector("details")).toBeNull();
    expect(weekly).not.toHaveTextContent("$8.50");
    expect(weekly).not.toHaveTextContent("$5.00");
    const legacy = screen.getByText("Managed Team won Legacy Winner in auction.").closest("li");
    expect(legacy.querySelector("details")).toBeNull();
    expect(legacy).not.toHaveTextContent("$12.00");
    expect(legacy).not.toHaveTextContent("Contract awarded:");
    expect(screen.queryByText(/Winning bid:/)).not.toBeInTheDocument();
    expect(screen.getByText(/^Direct allocation\./).closest("li")).not.toHaveTextContent("Contract awarded:");
  });


});
