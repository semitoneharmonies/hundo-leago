import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

beforeEach(() => {
  vi.stubGlobal("matchMedia", (media) => ({
    media,
    matches: media === "(min-width: 1024px)",
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
});
afterEach(() => vi.unstubAllGlobals());

import { ResponseContractError } from "../../shared/api/responseContracts.js";
import { ApiError } from "../../shared/api/ApiError.js";
import { renderWithProviders } from "../../test/render.jsx";
import { SCORING_CATEGORIES, EXPANDED_SCORING_VERSION } from "../../shared/scoringCategories.js";
import { TeamRosterPage } from "./TeamRosterPage.jsx";
import { validatePublicRosterResponse } from "./publicRosterContracts.js";

const leagueId = "11111111-1111-4111-8111-111111111111";
const seasonId = "22222222-2222-4222-8222-222222222222";
const teamId = "33333333-3333-4333-8333-333333333333";
const activePlayerId = "44444444-4444-4444-8444-444444444444";
const prospectPlayerId = "55555555-5555-4555-8555-555555555555";
const activeOwnershipId = "66666666-6666-4666-8666-666666666666";
const secondActiveOwnershipId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const secondActivePlayerId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const activeDefenceOwnershipId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const activeDefencePlayerId = "ffffffff-ffff-4fff-8fff-ffffffffffff";
const benchOwnershipId = "12121212-1212-4121-8121-121212121212";
const benchPlayerId = "34343434-3434-4343-8343-343434343434";
const benchContractId = "56565656-5656-4565-8565-565656565656";
const prospectOwnershipId = "77777777-7777-4777-8777-777777777777";
const contractId = "88888888-8888-4888-8888-888888888888";
const pickId = "99999999-9999-4999-8999-999999999999";
const laterPickId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const managerTeamId = "abababab-abab-4aba-8aba-abababababab";

it.each([
  ["lock with expiry", new ApiError({ status: 409, code: "BUYOUT_LOCK_ACTIVE",
    message: "Old backend wording", details: { buyoutLockExpiresAtMs: Date.parse("2026-09-22T01:25:13.364Z") } }),
    "This player cannot be bought out during the 14-day window after signing.", /Sep 21, 2026.*6:25.*p\.m\..*PDT/],
  ["lock from older backend", new ApiError({ status: 409, code: "BUYOUT_LOCK_ACTIVE", message: "Old backend wording" }),
    "This player cannot be bought out during the 14-day window after signing.", /eligible for buyout once 14 days have passed/],
  ["stale contract", new ApiError({ status: 409, code: "ROSTER_ACTION_CONFLICT", message: "The roster changed before this action could be completed." }),
    "The roster changed before this action could be completed.", /Refresh the roster/],
  ["unexpected failure", new Error("Private database detail"),
    "The roster action could not be completed.", /Refresh the roster/],
])("explains a rejected buyout: %s", async (_name, error, message, recovery) => {
  const data = workspace();
  const confirm = vi.spyOn(globalThis, "confirm").mockReturnValue(true);
  const httpClient = { request: vi.fn().mockRejectedValue(error), resourceUrl: reference => reference };
  try {
    renderWithProviders(<TeamRosterPage workspace={data} teams={[data.team]} onTeamChange={() => {}} httpClient={httpClient} />);
    await screen.getByRole("button", { name: "Buy out Active Player" }).click();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(message);
    expect(alert).toHaveTextContent(recovery);
    expect(alert).toHaveTextContent("The roster remains unchanged.");
    expect(alert).not.toHaveTextContent("Private database detail");
    expect(screen.getByRole("rowheader", { name: "Active Player" })).toBeInTheDocument();
    expect(httpClient.request).toHaveBeenCalledTimes(1);
  } finally { confirm.mockRestore(); }
});

it("renders expanded roster stats, including a negative FP total, and explains the categories", () => {
  const data = workspace();
  data.players[0].statistics = { gamesPlayed: 1, goals: 0, assists: 0, nhlPoints: 0, fantasyPointsHundredths: -50,
    scoringRuleVersion: EXPANDED_SCORING_VERSION,
    scoringStats: { ...Object.fromEntries(SCORING_CATEGORIES.map(({ key }) => [key, 0])), giveaways: 1, penaltiesTaken: 2 } };
  renderWithProviders(<TeamRosterPage workspace={data} teams={[data.team]} onTeamChange={() => {}}
    httpClient={{ request: async () => ({ data: {} }), resourceUrl: reference => reference }} />);
  const table = screen.getByRole("region", { name: "Active roster table" });
  for (const { abbreviation } of SCORING_CATEGORIES) expect(within(table).getByRole("button", { name: `Sort roster by ${abbreviation}` })).toBeInTheDocument();
  const row = screen.getByRole("rowheader", { name: "Active Player" }).closest("tr");
  expect(within(row).getAllByText("-0.50")).toHaveLength(2);
  expect(within(row).getByTitle("Penalties taken")).toHaveTextContent("2");
  expect(screen.getAllByText("Scoring stat key").length).toBeGreaterThan(0);
});

function mockPointerTarget(element) {
  const descriptor = Object.getOwnPropertyDescriptor(
    document,
    "elementFromPoint"
  );
  Object.defineProperty(document, "elementFromPoint", {
    configurable: true,
    value: vi.fn(() => element),
  });
  return () => {
    if (descriptor) {
      Object.defineProperty(document, "elementFromPoint", descriptor);
    } else {
      delete document.elementFromPoint;
    }
  };
}

function publicRoster() {
  return {
    league: { id: leagueId, name: "Hundo League" },
    season: { id: seasonId, label: "2026-27" },
    team: {
      id: teamId,
      name: "Target Owls",
      primaryColour: "#112233",
      secondaryColour: "#aabbcc",
      logoReference: null,
    },
    players: [
      {
        playerReference: activePlayerId,
        name: "Active Player",
        normalizedPosition: "F",
        rosterCategory: "Active",
        aavCents: 500,
        remainingContractYears: 2,
        age: 26,
        seasonStatistics: {
          gamesPlayed: 10,
          goals: 4,
          assists: 6,
          nhlPoints: 10,
          fantasyPointsHundredths: 1250,
        },
      },
      {
        playerReference: prospectPlayerId,
        name: "Prospect Player",
        normalizedPosition: "D",
        rosterCategory: "Prospect",
        aavCents: null,
        remainingContractYears: 0,
        age: null,
        seasonStatistics: null,
      },
    ],
    cap: {
      capLimitCents: 1000,
      capUsageCents: 1500,
      capSpaceCents: -500,
      retainedSalaryTotalCents: 200,
      buyoutPenaltyTotalCents: 100,
    },
    updatedAt: 1,
  };
}

function workspace() {
  return {
    code: "TEAM_WORKSPACE_FOUND",
    canManage: true,
    orderVersion: 0,
    league: { id: leagueId, name: "Hundo League" },
    season: { id: seasonId, label: "2026-27" },
    team: {
      id: teamId,
      name: "Target Owls",
      primaryColour: "#112233",
      secondaryColour: "#aabbcc",
      logoReference: null,
      version: 1,
    },
    players: [
      {
        ownershipId: activeOwnershipId,
        ownershipVersion: 1,
        playerId: activePlayerId,
        name: "Active Player",
        normalizedPosition: "F",
        rosterCategory: "Active",
        ownershipKind: "Contract",
        nhlTeamAbbreviation: "MTL",
        slotNumber: 1,
        displayOrder: 1,
        age: 26,
        contract: {
          id: contractId,
          version: 1,
          type: "Standard",
          originalTotalValueCents: 1000,
          originalTermYears: 2,
          aavCents: 500,
          remainingYears: 2,
        },
        statistics: {
          gamesPlayed: 10,
          goals: 4,
          assists: 6,
          nhlPoints: 10,
          fantasyPointsHundredths: 1250,
        },
      },
      {
        ownershipId: prospectOwnershipId,
        ownershipVersion: 1,
        playerId: prospectPlayerId,
        name: "Prospect Player",
        normalizedPosition: "D",
        rosterCategory: "Prospect",
        ownershipKind: "Prospect Right",
        slotNumber: null,
        displayOrder: null,
        age: null,
        contract: null,
        statistics: null,
      },
      {
        ownershipId: "90909090-9090-4090-8090-909090909090",
        ownershipVersion: 3,
        playerId: "91919191-9191-4191-8191-919191919191",
        name: "Injured Player",
        normalizedPosition: "F",
        rosterCategory: "Injured Reserve",
        ownershipKind: "Contract",
        slotNumber: 1,
        displayOrder: null,
        age: 29,
        injuredReserveEligible: true,
        contract: {
          id: "92929292-9292-4292-8292-929292929292",
          version: 2,
          type: "Standard",
          originalTotalValueCents: 600,
          originalTermYears: 2,
          aavCents: 300,
          remainingYears: 2,
        },
        statistics: null,
      },
    ],
    cap: {
      limitCents: 1000,
      usageCents: 800,
      spaceCents: 200,
      activePlayerCents: 500,
      retainedSalaryCents: 200,
      buyoutPenaltyCents: 100,
      retentionSlotsUsed: 1,
      retentionSlotLimit: 3,
      complete: true,
      issues: [],
    },
    draftPicks: [
      {
        id: laterPickId,
        version: 1,
        targetSeason: {
          id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
          label: "2027-28",
        },
        round: 2,
        position: 3,
        originalTeam: { id: teamId, name: "Target Owls" },
      },
      {
        id: pickId,
        version: 1,
        targetSeason: { id: seasonId, label: "2026-27" },
        round: 1,
        position: 3,
        originalTeam: { id: teamId, name: "Target Owls" },
      },
    ],
    tradeAssets: {
      contracts: [],
      prospects: [],
      draftPicks: [],
      retentions: [],
      buyouts: [],
      futureConsiderations: [],
    },
  };
}

describe("public roster response contract", () => {
  it("accepts only the exact approved public fields", () => {
    expect(
      validatePublicRosterResponse({
        code: "PUBLIC_ROSTER_FOUND",
        roster: publicRoster(),
      })
    ).toBe(true);
    expect(() =>
      validatePublicRosterResponse({
        code: "PUBLIC_ROSTER_FOUND",
        roster: { ...publicRoster(), membership: { id: "private" } },
      })
    ).toThrow(ResponseContractError);
  });

  it("rejects duplicate players and cap totals that do not reconcile", () => {
    const duplicate = publicRoster();
    duplicate.players.push({ ...duplicate.players[0] });
    expect(() =>
      validatePublicRosterResponse({
        code: "PUBLIC_ROSTER_FOUND",
        roster: duplicate,
      })
    ).toThrow(/duplicate players/i);
    const badCap = publicRoster();
    badCap.cap.capSpaceCents = 0;
    expect(() =>
      validatePublicRosterResponse({
        code: "PUBLIC_ROSTER_FOUND",
        roster: badCap,
      })
    ).toThrow(/do not reconcile/i);
  });
});

describe("authoritative team roster page", () => {
  it("offers repair beside an illegal flag only with authority and blocks competing roster actions during apply", async () => {
    const data = workspace();
    data.legality = { legal: false, reasons: [{ code: "SALARY_CAP_EXCEEDED" }] };
    data.canManage = false;
    let finish;
    const httpClient = { resourceUrl: value => value, request: vi.fn(async (path, options) => {
      const result = path.endsWith("repair-preview") ? {
        code: "ROSTER_REPAIR_PREVIEW", leagueId, teamId, seasonId, revision: "a".repeat(64), status: "ready", canApply: true,
        strategy: "legality_only", timing: "no_week", week: null, message: "These moves repair the current roster.", blockers: [],
        moves: [{ ownershipId: activeOwnershipId, playerId: activePlayerId, name: "Active Player", from: "Active", to: "Bench", scheduledGames: null }],
        before: { capUsageCents: 1100, capLimitCents: 1000, scheduledGames: null }, after: { capUsageCents: 600, capLimitCents: 1000, scheduledGames: null },
      } : await new Promise(resolve => { finish = resolve; });
      options.validateData?.(result);
      return { data: result };
    }) };
    const element = value => <TeamRosterPage workspace={value} teams={[value.team]} onTeamChange={() => {}} httpClient={httpClient} />;
    const view = renderWithProviders(element(data));
    expect(screen.getByRole("alert")).toHaveTextContent("Illegal roster");
    expect(screen.queryByRole("button", { name: "Suggest a fix" })).not.toBeInTheDocument();
    view.unmount();
    const managerView = renderWithProviders(element({ ...data, canManage: true }));
    await managerView.user.click(screen.getByRole("button", { name: "Suggest a fix" }));
    await managerView.user.click(await screen.findByRole("button", { name: "Apply these moves" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Buy out Active Player" })).toBeDisabled());
    expect(screen.getByRole("button", { name: "Move to bench Active Player" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Drag to reorder Active Player" })).not.toBeInTheDocument();
    finish({ code: "ROSTER_REPAIR_APPLIED", leagueId, teamId, seasonId, moved: 1, legality: { legal: true }, lateLock: { status: "not_applicable" } });
    expect(await screen.findByRole("status")).toHaveTextContent("Roster fixed. 1 player was moved.");
    expect(httpClient.request.mock.calls).toHaveLength(2);
  });

  it.each(["Active", "Bench", "Injured Reserve"])(
    "shows only net salary for a retained %s player without changing cap totals",
    (rosterCategory) => {
      const data = workspace();
      data.players[0].rosterCategory = rosterCategory;
      data.players[0].contract.aavCents = 150;
      data.players[0].contract.retainedAavCents = 50;
      const original = structuredClone(data);
      renderWithProviders(
        <TeamRosterPage workspace={data} teams={[data.team]}
          onTeamChange={() => {}} httpClient={{ request: vi.fn() }} />
      );
      const row = screen.getByRole("rowheader", { name: "Active Player" }).closest("tr");
      const salary = within(row).getByText("$1.00", { exact: true });
      expect(salary).not.toHaveAttribute("title");
      expect(row).not.toHaveTextContent(/retained|\$0\.50/);
      expect(within(row).queryByText("$1.50", { exact: true })).not.toBeInTheDocument();
      expect(data).toEqual(original);
    }
  );

  it("uses the bold team title as the accessible roster selector", async () => {
    const data = workspace();
    const onTeamChange = vi.fn();
    const view = renderWithProviders(<TeamRosterPage workspace={data}
      teams={[data.team, { ...data.team, id: managerTeamId, name: "Other Team" }]}
      managerName="League Manager" onTeamChange={onTeamChange}
      httpClient={{ request: vi.fn(), resourceUrl: (value) => value }} />);
    const heading = screen.getByRole("heading", { name: data.team.name, level: 1 });
    const selector = screen.getByRole("combobox", { name: "Choose a team roster" });
    expect(heading.parentElement).toBe(selector.parentElement);
    expect(screen.queryByText("Viewing team")).not.toBeInTheDocument();
    expect(heading.closest("header")).not.toHaveTextContent("League Manager");
    expect(heading.closest("header")).not.toHaveTextContent(data.league.name);
    await view.user.selectOptions(selector, managerTeamId);
    expect(onTeamChange).toHaveBeenCalledWith(managerTeamId);
  });


  it("keeps Candidate Card workflows and results out of the team roster", () => {
    const data = workspace();
    const httpClient = {
      request: vi.fn(async () => {
        throw new Error("The roster must not request draft navigation.");
      }),
      resourceUrl: vi.fn((value) => value),
    };
    renderWithProviders(
      <TeamRosterPage
        workspace={data}
        teams={[data.team]}
        managerName="League Manager"
        onTeamChange={() => {}}
        httpClient={httpClient}
      />
    );

    expect(screen.queryByText("Season Candidate Card")).toBeNull();
    expect(screen.queryByRole("link", { name: /Candidate Card/i })).toBeNull();
    expect(httpClient.request).not.toHaveBeenCalled();
  });

  it("shows readable cap components, roster views, and owned picks", async () => {
    const data = workspace();
    data.team.logoReference = "/api/v1/team-logos/target-owls";
    data.players.splice(1, 0, {
      ...data.players[0],
      ownershipId: benchOwnershipId,
      playerId: benchPlayerId,
      name: "Bench Player",
      rosterCategory: "Bench",
      slotNumber: 1,
      displayOrder: null,
      contract: {
        ...data.players[0].contract,
        id: benchContractId,
        aavCents: 300,
      },
    });
    const view = renderWithProviders(
      <TeamRosterPage
        workspace={data}
        teams={[data.team]}
        managerName="League Manager"
        onTeamChange={() => {}}
        httpClient={{
          request: async () => ({ data: {} }),
          resourceUrl: (reference) => `https://api.example.test${reference}`,
        }}
      />
    );

    expect(
      screen.getByRole("heading", { name: "Target Owls" })
    ).toBeInTheDocument();
    expect(screen.queryByText("Manager: League Manager")).not.toBeInTheDocument();
    expect(screen.queryByText("Viewing team")).not.toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Choose a team roster" })).toBeInTheDocument();
    for (const heading of [
      "Active roster",
      "Bench",
      "Injured reserve",
      "Prospects",
      "Salary cap",
    ]) {
      expect(
        screen.getByRole("heading", { name: heading })
      ).toBeInTheDocument();
    }
    expect(screen.getByText(/1\/18 used/)).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "Active roster table" })
    ).toHaveAttribute("tabindex", "0");
    expect(
      screen.getByRole("rowheader", { name: "Active Player" })
    ).toBeInTheDocument();
    for (const heading of ["GP", "G", "A", "P", "FP", "FPG"]) {
      expect(
        screen.getAllByRole("button", {
          name: `Sort roster by ${heading}`,
        }).length
      ).toBeGreaterThan(0);
    }
    const activeTable = screen.getByRole("region", {
      name: "Active roster table",
    });
    expect(
      within(activeTable)
        .getAllByRole("columnheader")
        .map(({ textContent }) => textContent)
    ).toEqual([
      "Order",
      "Pos",
      "Player",
      "Salary / FA",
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
    const gpSort = within(activeTable).getByRole("button", {
      name: "Sort roster by GP",
    });
    expect(gpSort.closest("th")).not.toHaveAttribute("aria-sort");
    await view.user.click(gpSort);
    expect(gpSort.closest("th")).toHaveAttribute(
      "aria-sort",
      "descending"
    );
    const activeRow = screen
      .getByRole("rowheader", { name: "Active Player" })
      .closest("tr");
    expect(within(activeRow).getAllByText("10")).toHaveLength(2);
    expect(within(activeRow).getByText("MTL")).toBeInTheDocument();
    expect(within(activeRow).getByText("12.50")).toBeInTheDocument();
    expect(within(activeRow).getByText("1.25")).toBeInTheDocument();
    expect(screen.queryByText("Limit")).not.toBeInTheDocument();
    expect(screen.getByText("1/3 slots used")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Owned draft picks" })
    ).toBeInTheDocument();
    const draftPickRegion = screen.getByRole("region", {
      name: "Owned draft picks",
    });
    expect(
      within(draftPickRegion).getAllByRole("link", {
        name: /pick 3, originally Target Owls/i,
      })
    ).toHaveLength(2);
    expect(
      within(draftPickRegion)
        .getAllByRole("columnheader")
        .map(({ textContent }) => textContent)
    ).toEqual(["Round", "2026-27", "2027-28"]);
    expect(
      within(draftPickRegion)
        .getAllByRole("rowheader")
        .map(({ textContent }) => textContent)
    ).toEqual(["R1", "R2", "R3", "R4"]);
    expect(draftPickRegion.querySelectorAll("img")).toHaveLength(2);

    expect(screen.queryByRole("button", { name: /Hockey lines/ })).not.toBeInTheDocument();
    expect(within(screen.getByRole("group", { name: "Roster view" })).getAllByRole("button").map(button => button.textContent.trim())).toEqual(["Table", "Cap outlook", "Schedule"]);
    expect(screen.getByRole("button", { name: "Drag Active Player to reorder" })).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Bench table" })).getByText("Bench Player")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Prospects table" })).toBeInTheDocument();
  });

  it("distinguishes commissioner roster actions from manager actions", () => {
    const data = workspace();
    const commissionerTeam = {
      ...data.team,
      currentManager: {
        userId: "manager-user",
        displayName: "League Manager",
        version: 1,
      },
    };

    renderWithProviders(
      <TeamRosterPage
        workspace={data}
        teams={[commissionerTeam]}
        currentUserId="commissioner-user"
        managerName="League Manager"
        onTeamChange={() => {}}
        httpClient={{ request: vi.fn() }}
      />
    );

    const notice = screen.getByRole("note", {
      name: "Commissioner action mode",
    });
    expect(notice).toHaveTextContent(
      "Roster changes on this team are recorded under commissioner authority"
    );
    expect(notice).toHaveTextContent(
      "not as actions by this team's manager"
    );
    expect(
      screen.queryByRole("button", {
        name: "Sign ELC and keep in prospects Prospect Player",
      })
    ).not.toBeInTheDocument();
  });

  it("does not label a manager's own roster actions as commissioner actions", () => {
    const data = workspace();
    const managerTeam = {
      ...data.team,
      currentManager: {
        userId: "manager-user",
        displayName: "League Manager",
        version: 1,
      },
    };

    renderWithProviders(
      <TeamRosterPage
        workspace={data}
        teams={[managerTeam]}
        currentUserId="manager-user"
        managerName="League Manager"
        onTeamChange={() => {}}
        httpClient={{ request: vi.fn() }}
      />
    );

    expect(
      screen.queryByRole("note", { name: "Commissioner action mode" })
    ).not.toBeInTheDocument();
  });

  it("starts requested-player and requested-pick trades from another roster", async () => {
    const data = workspace();
    data.canManage = false;
    const managerTeam = {
      id: managerTeamId,
      leagueId,
      name: "Manager Falcons",
      primaryColour: "#102a43",
      secondaryColour: "#f97316",
      tertiaryColour: null,
      logoReference: null,
      version: 1,
      currentManager: {
        userId: "user-1",
        displayName: "League Manager",
        version: 1,
      },
    };
    renderWithProviders(
      <TeamRosterPage
        workspace={data}
        teams={[data.team, managerTeam]}
        currentUserId="user-1"
        managerName="Other Manager"
        onTeamChange={() => {}}
        httpClient={{ request: vi.fn() }}
      />
    );

    const playerRequest = screen.getByRole("link", {
      name: "Request Active Player in a trade",
    });
    expect(playerRequest.getAttribute("href")).toContain(
      `assetDirection=requested`
    );
    expect(playerRequest.getAttribute("href")).toContain(
      `proposingTeamId=${managerTeamId}`
    );
    expect(playerRequest.getAttribute("href")).toContain(
      `sourceTeamId=${teamId}`
    );
    expect(screen.getByRole("link", {
      name: "Request Prospect Player in a trade",
    })).toBeInTheDocument();
    expect(
      screen.getByRole("link", {
        name: /2026-27 round 1, pick 3, originally Target Owls/i,
      }).getAttribute("href")
    ).toContain("assetType=draft_pick");

    expect(
      screen.getByRole("link", {
        name: "Request Active Player in a trade",
      })
    ).toBeInTheDocument();
  });

  it("sends one direct Bench-to-IR command for an injured bench player", async () => {
    const data = workspace();
    data.players[0].rosterCategory = "Bench";
    data.players[0].contract.aavCents = 400;
    data.players[0].injuredReserveEligible = true;
    const httpClient = { request: vi.fn(async () => ({ data: {} })) };
    renderWithProviders(
      <TeamRosterPage workspace={data} teams={[data.team]} managerName="League Manager"
        onTeamChange={() => {}} httpClient={httpClient} />
    );
    fireEvent.click(screen.getByRole("button", { name: "Move Active Player to injured reserve" }));
    await waitFor(() => expect(httpClient.request).toHaveBeenCalledWith(
      expect.stringContaining(`/roster/${activeOwnershipId}/move`),
      expect.objectContaining({ method: "POST", body: {
        confirmedIllegal: false, destinationCategory: "Injured Reserve", expectedVersion: 1,
      } })
    ));
    expect(httpClient.request.mock.calls.filter(([url]) => url.endsWith("/move"))).toHaveLength(1);
  });

  it("offers compact roster actions and sends authoritative commands", async () => {
    const data = workspace();
    data.players[0].injuredReserveEligible = true;
    data.players[0].onTradeBlock = false;
    data.players[1].injuredReserveEligible = false;
    data.players[1].onTradeBlock = false;
    const httpClient = {
      request: vi.fn(async () => ({ data: {} })),
    };
    const confirm = vi.spyOn(globalThis, "confirm").mockReturnValue(true);
    renderWithProviders(
      <TeamRosterPage
        workspace={data}
        teams={[data.team]}
        managerName="League Manager"
        onTeamChange={() => {}}
        httpClient={httpClient}
      />
    );
    const activeRow = screen
      .getByRole("rowheader", { name: "Active Player" })
      .closest("tr");
    const injuredRow = screen
      .getByRole("rowheader", { name: "Injured Player" })
      .closest("tr");
    expect(
      within(activeRow).getByRole("button", {
        name: "Buy out Active Player",
      })
    ).toBeEnabled();
    expect(
      within(activeRow).getByRole("button", {
        name: "Move Active Player to injured reserve",
      })
    ).toBeEnabled();
    expect(
      within(activeRow).getByRole("button", {
        name: "Move to bench Active Player",
      })
    ).toBeEnabled();
    expect(
      within(activeRow).getByRole("link", {
        name: "Add Active Player to a trade",
      })
    ).toHaveAttribute(
      "href",
      expect.stringContaining(`assetId=${contractId}`)
    );
    expect(
      within(activeRow).getByRole("button", {
        name: "Add Active Player to the trade block",
      })
    ).toBeEnabled();
    expect(
      within(injuredRow).getByRole("button", {
        name: "Move to bench Injured Player",
      })
    ).toHaveAttribute(
      "title",
      "Move to bench Injured Player"
    );

    await within(injuredRow)
      .getByRole("button", { name: "Move to bench Injured Player" })
      .click();
    await waitFor(() =>
      expect(httpClient.request).toHaveBeenCalledWith(
        expect.stringContaining(
          "/roster/90909090-9090-4090-8090-909090909090/move"
        ),
        expect.objectContaining({
          method: "POST",
          body: {
            confirmedIllegal: false,
            destinationCategory: "Bench",
            expectedVersion: 3,
          },
        })
      )
    );

    await within(activeRow)
      .getByRole("button", {
        name: "Add Active Player to the trade block",
      })
      .click();
    await waitFor(() =>
      expect(httpClient.request).toHaveBeenCalledWith(
        expect.stringContaining(
          `/roster/${activeOwnershipId}/trade-block`
        ),
        expect.objectContaining({
          method: "PUT",
          body: { blocked: true, expectedVersion: 1 },
        })
      )
    );

    await within(activeRow)
      .getByRole("button", {
        name: "Move Active Player to injured reserve",
      })
      .click();
    await waitFor(() =>
      expect(httpClient.request).toHaveBeenCalledWith(
        expect.stringContaining(
          `/roster/${activeOwnershipId}/move`
        ),
        expect.objectContaining({
          method: "POST",
          body: {
            confirmedIllegal: false,
            destinationCategory: "Injured Reserve",
            expectedVersion: 1,
          },
        })
      )
    );

    await within(activeRow)
      .getByRole("button", {
        name: "Move to bench Active Player",
      })
      .click();
    await waitFor(() =>
      expect(httpClient.request).toHaveBeenCalledWith(
        expect.stringContaining(
          `/roster/${activeOwnershipId}/move`
        ),
        expect.objectContaining({
          method: "POST",
          body: {
            confirmedIllegal: false,
            destinationCategory: "Bench",
            expectedVersion: 1,
          },
        })
      )
    );

    await within(activeRow)
      .getByRole("button", { name: "Buy out Active Player" })
      .click();
    await waitFor(() =>
      expect(httpClient.request).toHaveBeenCalledWith(
        expect.stringContaining(`/contracts/${contractId}/buyout`),
        expect.objectContaining({
          method: "POST",
          body: {
            confirmed: true,
            expectedContractVersion: 1,
            expectedOwnershipVersion: 1,
          },
        })
      )
    );
    expect(confirm).toHaveBeenCalledOnce();
    confirm.mockRestore();
  });

  it("lets the team manager sign, decline, or release an unsigned prospect by keyboard-accessible commands", async () => {
    const data = workspace();
    data.players[1].injuredReserveEligible = true;
    data.team.currentManager = {
      userId: "manager-user",
      displayName: "League Manager",
      version: 1,
    };
    const httpClient = {
      request: vi.fn(async () => ({
        data: {
          automaticallyCancelledTradeIds: [
            "10101010-1010-4010-8010-101010101010",
          ],
        },
      })),
    };
    const confirm = vi.spyOn(globalThis, "confirm").mockReturnValue(true);
    const view = renderWithProviders(
      <TeamRosterPage
        workspace={data}
        teams={[data.team]}
        currentUserId="manager-user"
        managerName="League Manager"
        onTeamChange={() => {}}
        httpClient={httpClient}
      />
    );

    expect(screen.queryByText(/Before signing, confirm/)).not.toBeInTheDocument();
    const keepButton = screen.getByRole("button", {
      name: "Sign ELC and keep in prospects Prospect Player",
    });
    expect(keepButton).toBeEnabled();
    for (const destination of [
      "active",
      "bench",
      "injured reserve",
    ]) {
      expect(
        screen.getByRole("button", {
          name: `Sign ELC and move to ${destination} Prospect Player`,
        })
      ).toBeEnabled();
    }
    keepButton.focus();
    expect(keepButton).toHaveFocus();
    await view.user.keyboard("{Enter}");
    await waitFor(() =>
      expect(httpClient.request).toHaveBeenCalledWith(
        expect.stringContaining(`/prospects/${prospectPlayerId}/sign`),
        expect.objectContaining({
          method: "POST",
          body: {
            destinationCategory: "Prospect",
            expectedVersion: 1,
          },
        })
      )
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "1 pending trade proposal was automatically cancelled"
    );

    await view.user.click(
      screen.getByRole("button", {
        name: "Decline ELC for Prospect Player",
      })
    );
    await waitFor(() =>
      expect(httpClient.request).toHaveBeenCalledWith(
        expect.stringContaining(`/prospects/${prospectPlayerId}/decline`),
        expect.objectContaining({
          method: "POST",
          body: { confirmed: true, expectedVersion: 1 },
        })
      )
    );

    const releaseButton = screen.getByRole("button", {
      name: "Release unsigned prospect rights for Prospect Player",
    });
    releaseButton.focus();
    await view.user.keyboard("{Enter}");
    await waitFor(() =>
      expect(httpClient.request).toHaveBeenCalledWith(
        expect.stringContaining(
          `/prospect-rights/${prospectPlayerId}`
        ),
        expect.objectContaining({
          method: "DELETE",
          body: { confirmed: true, expectedVersion: 1 },
        })
      )
    );
    expect(confirm).toHaveBeenCalledTimes(3);
    for (const [message] of confirm.mock.calls) {
      expect(message).toContain("pending trade proposals");
      expect(message).toContain("automatically cancelled");
    }
    confirm.mockRestore();
  });

  it("keeps a signed ELC prospect cap-exempt until an explicit accessible promotion", async () => {
    const data = workspace();
    data.team.currentManager = {
      userId: "manager-user",
      displayName: "League Manager",
      version: 1,
    };
    data.players[1] = {
      ...data.players[1],
      ownershipVersion: 2,
      ownershipKind: "Prospect Right",
      injuredReserveEligible: false,
      contract: {
        id: "78787878-7878-4787-8787-787878787878",
        version: 1,
        type: "fantasy_elc",
        originalTotalValueCents: 300,
        originalTermYears: 3,
        aavCents: 100,
        remainingYears: 3,
      },
    };
    const httpClient = {
      request: vi.fn(async () => ({
        data: {
          automaticallyCancelledTradeIds: [
            "10101010-1010-4010-8010-101010101010",
          ],
        },
      })),
    };
    const view = renderWithProviders(
      <TeamRosterPage
        workspace={data}
        teams={[data.team]}
        currentUserId="manager-user"
        managerName="League Manager"
        onTeamChange={() => {}}
        httpClient={httpClient}
      />
    );

    expect(
      screen.getByRole("rowheader", { name: "Prospect Player" })
    ).toBeInTheDocument();
    const tradeLink = screen.getByRole("link", {
      name: "Add Prospect Player to a trade",
    });
    expect(tradeLink.getAttribute("href")).toContain(
      "assetType=prospect_right"
    );
    expect(tradeLink.getAttribute("href")).toContain(
      `assetId=${prospectPlayerId}`
    );
    expect(httpClient.request).not.toHaveBeenCalled();
    expect(
      screen.queryByRole("button", {
        name: "Sign ELC and keep in prospects Prospect Player",
      })
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: "Move to injured reserve Prospect Player",
      })
    ).toBeDisabled();

    const benchButton = screen.getByRole("button", {
      name: "Move to bench Prospect Player",
    });
    benchButton.focus();
    expect(benchButton).toHaveFocus();
    await view.user.keyboard("{Enter}");
    await waitFor(() =>
      expect(httpClient.request).toHaveBeenCalledWith(
        expect.stringContaining(`/roster/${prospectOwnershipId}/move`),
        expect.objectContaining({
          method: "POST",
          body: {
            confirmedIllegal: false,
            destinationCategory: "Bench",
            expectedVersion: 2,
          },
        })
      )
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "1 pending trade proposal was automatically cancelled"
    );
  });

  it("saves same-position pointer drag ordering", async () => {
    const data = workspace();
    data.players.splice(1, 0, {
      ...data.players[0],
      ownershipId: secondActiveOwnershipId,
      playerId: secondActivePlayerId,
      name: "Second Forward",
      slotNumber: 2,
      displayOrder: 2,
    });
    let savedInput = null;
    const httpClient = {
      request: vi.fn(async (_path, options) => {
        savedInput = options.body;
        return { data: { orderVersion: 1 } };
      }),
    };
    renderWithProviders(
      <TeamRosterPage
        workspace={data}
        teams={[data.team]}
        managerName="League Manager"
        onTeamChange={() => {}}
        httpClient={httpClient}
      />
    );

    const source = screen.getByRole("button", {
      name: "Drag Active Player to reorder",
    });
    const target = screen.getByText("Second Forward").closest("tr");
    const restorePointerTarget = mockPointerTarget(target);
    fireEvent.pointerDown(source, {
      pointerId: 1,
      pointerType: "mouse",
      button: 0,
      clientX: 10,
      clientY: 10,
    });
    fireEvent.pointerMove(source, {
      pointerId: 1,
      pointerType: "mouse",
      buttons: 1,
      clientX: 40,
      clientY: 40,
    });
    fireEvent.pointerUp(source, {
      pointerId: 1,
      pointerType: "mouse",
      button: 0,
      clientX: 40,
      clientY: 40,
    });
    restorePointerTarget();

    await waitFor(() => {
      expect(savedInput?.forwardOwnerships.map(({ id }) => id)).toEqual([
        secondActiveOwnershipId,
        activeOwnershipId,
      ]);
    });
    expect(await screen.findByText("Roster order saved.")).toBeInTheDocument();
  });

  it.each([4, 5])("swaps Suzuki with the target row %i without shifting other players", async (targetIndex) => {
    const data = workspace();
    data.orderVersion = 1;
    const names = ["Left Wing One", "Nick Suzuki", "Right Wing One", "Left Wing Two", "Rupe Hintz", "Right Wing Two"];
    const players = names.map((name, index) => ({
      ...data.players[0],
      name,
      ownershipId: `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
      playerId: `00000000-0000-4000-8000-${String(index + 101).padStart(12, "0")}`,
      slotNumber: index + 1,
      displayOrder: index + 1,
    }));
    data.players = players;
    const httpClient = { request: vi.fn(async () => ({ data: { orderVersion: 2 } })) };
    const view = renderWithProviders(
      <TeamRosterPage workspace={data} teams={[data.team]} managerName="League Manager"
        onTeamChange={() => {}} httpClient={httpClient} />
    );
    const source = screen.getByRole("button", { name: "Drag Nick Suzuki to reorder" });
    const target = screen.getByText(names[targetIndex]).closest("tr");
    const restorePointerTarget = mockPointerTarget(target);
    fireEvent.pointerDown(source, { pointerId: 1, pointerType: "mouse", button: 0, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(source, { pointerId: 1, pointerType: "mouse", buttons: 1, clientX: 40, clientY: 40 });
    fireEvent.pointerUp(source, { pointerId: 1, pointerType: "mouse", button: 0, clientX: 40, clientY: 40 });
    restorePointerTarget();
    const expected = players.map(({ ownershipId }) => ownershipId);
    [expected[1], expected[targetIndex]] = [expected[targetIndex], expected[1]];
    await waitFor(() => expect(httpClient.request).toHaveBeenCalledTimes(1));
    expect(httpClient.request.mock.calls[0][1].body.forwardOwnerships.map(({ id }) => id)).toEqual(expected);
    expect(await screen.findByText("Roster order saved.")).toBeInTheDocument();
    const rendered = [...view.container.querySelectorAll('[data-roster-category="Active"] .hl-roster-player-name')].map((node) => node.textContent);
    const expectedNames = [...names];
    [expectedNames[1], expectedNames[targetIndex]] = [expectedNames[targetIndex], expectedNames[1]];
    expect(rendered).toEqual(expectedNames);
  });

  it("moves a Bench player to Active by drag and drop", async () => {
    const data = workspace();
    data.players.splice(1, 0, {
      ...data.players[0],
      ownershipId: benchOwnershipId,
      playerId: benchPlayerId,
      name: "Bench Player",
      rosterCategory: "Bench",
      slotNumber: 1,
      displayOrder: null,
      contract: {
        ...data.players[0].contract,
        id: benchContractId,
        aavCents: 300,
      },
    });
    const httpClient = {
      request: vi.fn(async () => ({ data: {} })),
    };
    renderWithProviders(
      <TeamRosterPage
        workspace={data}
        teams={[data.team]}
        managerName="League Manager"
        onTeamChange={() => {}}
        httpClient={httpClient}
      />
    );

    const source = screen.getByRole("button", {
      name: "Drag Bench Player to reorder",
    });
    const target = screen
      .getByRole("rowheader", { name: "Active Player" })
      .closest("tr");
    const dataTransfer = {
      effectAllowed: "",
      dropEffect: "",
      setData: vi.fn(),
      getData: vi.fn(() => benchOwnershipId),
    };
    fireEvent.dragStart(source, { dataTransfer });
    fireEvent.dragOver(target, { dataTransfer });
    fireEvent.drop(target, { dataTransfer });

    await waitFor(() =>
      expect(httpClient.request).toHaveBeenCalledWith(
        expect.stringContaining(`/roster/${benchOwnershipId}/move`),
        expect.objectContaining({
          method: "POST",
          body: {
            confirmedIllegal: false,
            destinationCategory: "Active",
            expectedVersion: 1,
          },
        })
      )
    );
  });

  it("defaults to AAV order within position groups and saves table drag ordering", async () => {
    const data = workspace();
    data.players[0].displayOrder = null;
    data.players.splice(1, 0, {
      ...data.players[0],
      ownershipId: secondActiveOwnershipId,
      playerId: secondActivePlayerId,
      name: "Higher AAV Forward",
      contract: { ...data.players[0].contract, aavCents: 700 },
    });
    data.players.splice(2, 0, {
      ...data.players[0],
      ownershipId: activeDefenceOwnershipId,
      playerId: activeDefencePlayerId,
      name: "Highest AAV Defence",
      normalizedPosition: "D",
      contract: { ...data.players[0].contract, aavCents: 900 },
    });
    let savedInput = null;
    const view = renderWithProviders(
      <TeamRosterPage
        workspace={data}
        teams={[data.team]}
        managerName="League Manager"
        onTeamChange={() => {}}
        httpClient={{
          request: vi.fn(async (_path, options) => {
            savedInput = options.body;
            return { data: { orderVersion: 1 } };
          }),
        }}
      />
    );

    const activeRoster = screen.getByRole("region", {
      name: "Active roster",
    });
    expect(
      within(activeRoster)
        .getAllByRole("rowheader")
        .map(({ textContent }) => textContent)
    ).toEqual([
      "Higher AAV Forward",
      "Active Player",
      "Highest AAV Defence",
    ]);

    const source = within(activeRoster).getByRole("button", {
      name: "Drag Active Player to reorder",
    });
    const target = within(activeRoster)
      .getByRole("rowheader", { name: "Higher AAV Forward" })
      .closest("tr");
    const dataTransfer = {
      effectAllowed: "",
      dropEffect: "",
      setData: vi.fn(),
      getData: vi.fn(() => activeOwnershipId),
    };
    fireEvent.dragStart(source, { dataTransfer });
    fireEvent.dragOver(target, { dataTransfer });
    fireEvent.drop(target, { dataTransfer });

    await waitFor(() => {
      expect(savedInput?.forwardOwnerships.map(({ id }) => id)).toEqual([
        activeOwnershipId,
        secondActiveOwnershipId,
      ]);
    });
    expect(await screen.findByText("Roster order saved.")).toBeInTheDocument();

    const pointerSource = within(activeRoster).getByRole("button", {
      name: "Drag Active Player to reorder",
    });
    const pointerTarget = within(activeRoster)
      .getByRole("rowheader", { name: "Higher AAV Forward" })
      .closest("tr");
    const restorePointerTarget = mockPointerTarget(pointerTarget);
    fireEvent.pointerDown(pointerSource, {
      pointerId: 2,
      pointerType: "touch",
      button: 0,
      clientX: 10,
      clientY: 10,
    });
    fireEvent.pointerMove(pointerSource, {
      pointerId: 2,
      pointerType: "touch",
      clientX: 40,
      clientY: 40,
    });
    fireEvent.pointerUp(pointerSource, {
      pointerId: 2,
      pointerType: "touch",
      clientX: 40,
      clientY: 40,
    });
    restorePointerTarget();

    await waitFor(() => {
      expect(savedInput?.forwardOwnerships.map(({ id }) => id)).toEqual([
        secondActiveOwnershipId,
        activeOwnershipId,
      ]);
    });
    expect(view).toBeDefined();
  });
});
