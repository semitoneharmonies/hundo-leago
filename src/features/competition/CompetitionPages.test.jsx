import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("socket.io-client", () => ({
  io: () => ({ onAny() {}, offAny() {}, disconnect() {} }),
}));

import { renderWithProviders } from "../../test/render.jsx";
import { SCORING_CATEGORIES, EXPANDED_SCORING_VERSION } from "../../shared/scoringCategories.js";
import { writeLeaguePreference } from "../leagues/leaguePreference.js";
import {
  CommissionerCompetitionPage,
  LegacyMatchupsRedirect,
  LegacyPlayersRedirect,
  LegacyStandingsRedirect,
  LeagueMatchupsPage,
  LeagueStandingsPage,
} from "./CompetitionPages.jsx";

const leagueId = "11111111-1111-4111-8111-111111111111";
const otherLeagueId = "11111111-1111-4111-8111-111111111112";
const seasonId = "22222222-2222-4222-8222-222222222222";
const historicalSeasonId = "22222222-2222-4222-8222-222222222223";
const weekId = "33333333-3333-4333-8333-333333333333";
const futureWeekId = "33333333-3333-4333-8333-333333333335";
const historicalWeekId = "33333333-3333-4333-8333-333333333334";
const matchupId = "44444444-4444-4444-8444-444444444444";
const secondMatchupId = "44444444-4444-4444-8444-444444444445";
const historicalMatchupId = "44444444-4444-4444-8444-444444444446";
const resultId = "44444444-4444-4444-8444-444444444447";
const homeId = "55555555-5555-4555-8555-555555555555";
const awayId = "66666666-6666-4666-8666-666666666666";
const secondHomeId = "55555555-5555-4555-8555-555555555556";
const secondAwayId = "66666666-6666-4666-8666-666666666667";
const identityId = "77777777-7777-4777-8777-777777777777";
const homePlayerId = "88888888-8888-4888-8888-888888888888";
const awayPlayerId = "99999999-9999-4999-8999-999999999999";
const config = { appEnv: "local", apiOrigin: "http://localhost:4000", socketOrigin: "http://localhost:4000", buildId: null };

function envelope(data, status = 200) {
  return new Response(JSON.stringify({ data, meta: { requestId: "request-1" } }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function session() {
  return {
    csrfToken: "D".repeat(43),
    session: { id: identityId, userId: identityId, status: "active", createdAtMs: 1, lastUsedAtMs: 1, idleExpiresAtMs: 2, absoluteExpiresAtMs: 3, version: 1 },
    user: { id: identityId, displayName: "Manager", status: "active", version: 1 },
  };
}

function league(
  permissionCategory = "manager",
  id = leagueId,
  name = "Test League",
  effectiveAuthority = permissionCategory
) {
  return {
    id,
    name,
    status: "active",
    timezone: "America/Vancouver",
    currentSeason: { id: seasonId, label: "2026-27", status: "active", version: 1 },
    membership: {
      effectiveAuthority,
      id: identityId,
      permissionCategory,
      status: "active",
      version: 1,
    },
    version: 1,
  };
}

function matchupSummary() {
  return {
    id: matchupId,
    leagueId,
    seasonId,
    weekId,
    homeTeam: { id: homeId, name: "Home Team" },
    awayTeam: { id: awayId, name: "Away Team" },
    status: "live",
    version: 2,
  };
}

function leagueTeam(id, name, primaryColour, secondaryColour, tertiaryColour = null) {
  return {
    id,
    leagueId,
    name,
    status: "active",
    primaryColour,
    secondaryColour,
    tertiaryColour,
    logoReference: null,
    createdAtMs: 1,
    updatedAtMs: 1,
    version: 1,
    currentManager: null,
  };
}

function secondMatchupSummary() {
  return {
    id: secondMatchupId,
    leagueId,
    seasonId,
    weekId,
    homeTeam: { id: secondHomeId, name: "Third Team" },
    awayTeam: { id: secondAwayId, name: "Fourth Team" },
    status: "scheduled",
    version: 2,
  };
}

function week({
  id = weekId,
  season = seasonId,
  key = "2026-W01",
  sequence = 1,
  status = "live",
  matchups = [matchupSummary()],
} = {}) {
  return {
    id,
    leagueId,
    seasonId: season,
    weekKey: key,
    sequence,
    startsAtMs: 1,
    baselineAtMs: 2,
    locksAtMs: 3,
    endsAtMs: 99,
    rollsOverAtMs: 100,
    status,
    version: 2,
    matchups,
    byes: [],
  };
}

function seasonList(includeHistorical = false) {
  const listed = [
    {
      id: seasonId,
      label: "2026-27",
      nhlSeasonKey: "20262027",
      status: "active",
      regularSeasonStartsAtMs: 1,
      regularSeasonEndsAtMs: 100,
      fantasyPlayoffsStartAtMs: null,
      fantasyPlayoffsEndAtMs: null,
      version: 1,
    },
  ];
  if (includeHistorical) {
    listed.push({
      id: historicalSeasonId,
      label: "2025-26",
      nhlSeasonKey: "20252026",
      status: "completed",
      regularSeasonStartsAtMs: 1,
      regularSeasonEndsAtMs: 100,
      fantasyPlayoffsStartAtMs: null,
      fantasyPlayoffsEndAtMs: null,
      version: 1,
    });
  }
  return { code: "LEAGUE_SEASONS_FOUND", leagueId, seasons: listed };
}

function playerScore({
  playerId,
  fullName,
  positionGroup = "F",
  slotNumber = 1,
  goals = 0,
  assists = 0,
  scoreHundredths = 0,
  dataStatus = "available",
}) {
  return {
    playerId,
    fullName,
    positionGroup,
    slotNumber,
    gamesPlayedDelta: goals || assists ? 1 : 0,
    goalDelta: goals,
    assistDelta: assists,
    pointDelta: goals + assists,
    scoreHundredths,
    dataStatus,
  };
}

function teamScore(teamId, players = []) {
  return {
    teamId,
    legal: true,
    scoreHundredths: players.reduce(
      (total, player) => total + player.scoreHundredths,
      0
    ),
    players,
  };
}

function matchupDetail(
  summary,
  {
    homePlayers = [],
    awayPlayers = [],
    scoringStatus = "fresh",
    mode = "live",
  } = {}
) {
  const home = teamScore(summary.homeTeam.id, homePlayers);
  const away = teamScore(summary.awayTeam.id, awayPlayers);
  return {
    code: "MATCHUP_FOUND",
    matchup: {
      ...summary,
      week: {
        id: summary.weekId,
        weekKey: "2026-W01",
        sequence: 1,
        startsAtMs: 1,
        locksAtMs: 3,
        endsAtMs: 99,
        status: summary.status,
        version: 2,
      },
      liveScore:
        mode === "live"
          ? {
              matchupId: summary.id,
              status: summary.status,
              source: {
                refreshId: identityId,
                completedAtMs: 10,
                ageMs: 20,
                freshnessStatus: scoringStatus,
              },
              home,
              away,
            }
          : null,
      scoring: { mode, home, away },
      result: null,
      health: {
        scoring: { status: scoringStatus, completedAtMs: 10, ageMs: 20 },
      },
    },
  };
}

function health(status = "stale") {
  return { statistics: { status, completedAtMs: 10, ageMs: 20 } };
}

function standingsRow({
  teamId = homeId,
  teamDisplayName = "Home Team",
  rank = 1,
  gamesPlayed = 1,
  wins = 1,
  losses = 0,
  ties = 0,
  standingsPoints = 2,
  fantasyPointsForHundredths = 725,
  fantasyPointsAgainstHundredths = 600,
} = {}) {
  return {
    teamId,
    teamDisplayName,
    rank,
    gamesPlayed,
    wins,
    losses,
    ties,
    standingsPoints,
    pointsPercentageHundredths:
      gamesPlayed === 0 ? 0 : Math.round((standingsPoints * 10_000) / (gamesPlayed * 2)),
    fantasyPointsForHundredths,
    fantasyPointsAgainstHundredths,
    fantasyPointsDifferentialHundredths:
      fantasyPointsForHundredths - fantasyPointsAgainstHundredths,
  };
}

function officialResult() {
  return {
    id: resultId,
    version: 3,
    versionNumber: 3,
    status: "official",
    week: {
      id: weekId,
      sequence: 1,
      startsAtMs: Date.parse("2026-10-12T07:00:00.000Z"),
      endsAtMs: Date.parse("2026-10-19T07:00:00.000Z"),
    },
    matchup: {
      id: matchupId,
      homeTeam: { id: homeId, name: "Home Team" },
      awayTeam: { id: awayId, name: "Away Team" },
    },
    homeScoreHundredths: 725,
    awayScoreHundredths: 600,
    outcome: "home_win",
  };
}

function renderPage(path, route, element, fetchImpl) {
  return renderWithProviders(<Routes><Route path={route} element={element} /></Routes>, {
    initialEntries: [path], enableSession: true, config, sessionOptions: { fetchImpl },
  });
}

function baseFetch(
  extra,
  permission = "manager",
  visibleLeagues = [league(permission)]
) {
  return vi.fn(async (url, options = {}) => {
    const path = new URL(url).pathname;
    if (path === "/api/v1/session") return envelope(session());
    if (path === "/api/v1/leagues") {
      return envelope({ code: "LEAGUES_FOUND", leagues: visibleLeagues });
    }
    if (path === `/api/v1/leagues/${leagueId}/settings`) return envelope({ code: "LEAGUE_SETTINGS_FOUND", settings: { leagueId, tradeDeadlineAtMs: Date.parse("2027-03-01T08:00:00Z"), version: 1 } });
    if (path === `/api/v1/leagues/${leagueId}/scoring`) {
      const weights=Object.fromEntries(['F','D'].map(p=>[p,Object.fromEntries(SCORING_CATEGORIES.map(c=>[c.key,c.hundredths+(p==='D'&&['hits','blockedShots'].includes(c.key)?15:0)]))]));
      return envelope({leagueId,seasonId,current:{version:'expanded-2026-v1',weights},defaults:weights,currentWeekSequence:1,serverNowMs:10,weeks:[],rules:[]});
    }
    if (path === `/api/v1/leagues/${leagueId}/calendar/auction-schedule`) return envelope({ leagueId, timeZone: 'America/Vancouver',
      serverNowMs: Date.parse('2026-09-29T12:00:00Z'), revision: 0, openAuctionCount: 0, schedule: null, legacyDaily: false,
      window: { opensAtMs: 1, newAuctionCutoffAtMs: 2, bidClosesAtMs: 3, scheduledResolutionAtMs: 3, nextOpensAtMs: 4, canStart: true }, history: [] });
    if (path === `/api/v1/leagues/${leagueId}/calendar/season`) return envelope({ leagueId, seasonId, timeZone: 'America/Vancouver',
      serverNowMs: Date.parse('2026-09-29T12:00:00Z'), calendar: null, weeks: [], weekStatus: [], history: [] });
    if (path === `/api/v1/leagues/${leagueId}/calendar/workspace`) return envelope({ leagueId, seasonId, timeZone: 'America/Vancouver',
      serverNowMs: Date.now(), expectedVersion: 'a'.repeat(64), calendar: null, weeks: [], weekStatus: [],
      events: [], breaks: [], drafts: [], auctions: [], schedule: {}, trade: {} });
    if (path === `/api/v1/leagues/${leagueId}/calendar/trade-deadline`) return envelope({ leagueId, seasonId, timeZone: 'America/Vancouver',
      tradeDeadlineAtMs: Date.parse('2027-03-01T08:00:00Z'), serverNowMs: Date.parse('2026-09-01T12:00:00Z'), canEdit: true, blockedReason: null, history: [] });
    if (path === `/api/v1/leagues/${leagueId}/free-agent-drafts/readiness`) return envelope({
      leagueId, seasonId, operationId: null, operationVersion: null, status: "not_triggered",
      triggerKind: null, entryDraftId: null, exemptionId: null, serverNowMs: Date.now(),
      timeZone: "America/Vancouver", observedSeasonVersion: null, firstMatchupWeekBefore: null,
      firstMatchupWeekAfter: null, candidateDeadlineAtMs: null, reminderAtMs: null, helpOpensAtMs: null,
      initialRollovers: [], priorSeasonRollover: null, participatingTeamCount: 0, teamProjections: [],
      blockers: [], warnings: [], resultFadId: null,
      retryReadiness: { allowed: false, reasonCode: "RECOVERY_NOT_AVAILABLE" },
    });
    return extra(path, options);
  });
}

async function fillScheduleCalendar() {
  const dates = {
    "NHL regular season starts": "2026-10-04T00:00",
    "NHL regular season ends": "2027-04-12T00:00",
    "Fantasy playoffs start": "2027-03-15T00:00",
    "Fantasy playoffs end": "2027-04-12T00:00",
    "Week 1 starts": "2026-10-05T00:00",
    "Candidate Card deadline": "2026-09-28T00:00",
  };
  for (const [label, value] of Object.entries(dates)) {
    fireEvent.change(await screen.findByLabelText(label), { target: { value } });
  }
}

describe("M6-12 authenticated competition pages", () => {
  beforeEach(() => {
    vi.spyOn(Date, "now").mockReturnValue(Date.parse("2026-09-01T12:00:00Z"));
  });
  it("starts current-season reads together and reveals controls with the score, retaining them on refresh", async () => {
    let releaseSeasons;
    let releaseScore;
    const seasonWait = new Promise(resolve => { releaseSeasons = resolve; });
    let scoreWait = new Promise(resolve => { releaseScore = resolve; });
    const matchupWeek = week();
    const fetchImpl = baseFetch(async path => {
      if (path.endsWith("/teams")) return envelope({ code: "TEAMS_FOUND", teams: [] });
      if (path.endsWith("/seasons")) { await seasonWait; return envelope(seasonList()); }
      if (path.endsWith("/matchup-weeks")) return envelope({ code: "MATCHUP_WEEKS_FOUND", health: health(), weeks: [matchupWeek] });
      if (path.endsWith("/matchup-weeks/current")) return envelope({ code: "CURRENT_MATCHUP_WEEK_FOUND", health: health(), week: matchupWeek });
      if (path.endsWith(`/matchup-weeks/${weekId}`)) return envelope({ code: "MATCHUP_WEEK_FOUND", week: matchupWeek });
      if (path.endsWith(`/matchups/${matchupId}`)) { await scoreWait; return envelope(matchupDetail(matchupSummary())); }
      throw new Error(`Unexpected request: ${path}`);
    });
    const view = renderPage(`/leagues/${leagueId}/matchups`, "/leagues/:leagueId/matchups", <LeagueMatchupsPage />, fetchImpl);
    await waitFor(() => expect(fetchImpl.mock.calls.some(([url]) => url.endsWith(`/matchups/${matchupId}`))).toBe(true));
    expect(screen.queryByRole("combobox", { name: "Season" })).not.toBeInTheDocument();
    await act(async () => releaseSeasons());
    expect(screen.getByText("Loading matchups…")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Home Team vs Away Team" })).not.toBeInTheDocument();
    await act(async () => releaseScore());
    expect(await screen.findByRole("heading", { name: "Home Team vs Away Team" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Season" })).toBeInTheDocument();
    scoreWait = new Promise(resolve => { releaseScore = resolve; });
    await view.user.click(screen.getByRole("button", { name: "Refresh", exact: true }));
    expect(screen.getByRole("heading", { name: "Home Team vs Away Team" })).toBeInTheDocument();
    expect(screen.queryByText("Loading matchups…")).not.toBeInTheDocument();
    await act(async () => releaseScore());
    expect(fetchImpl.mock.calls.every(([, options]) => !options.method || options.method === "GET")).toBe(true);
  });

  it("reports a season-list failure rather than waiting for disabled dependent reads", async () => {
    const fetchImpl = baseFetch(path => {
      if (path.endsWith("/teams")) return envelope({ code: "TEAMS_FOUND", teams: [] });
      if (path.endsWith("/seasons")) return envelope({ code: "SEASONS_UNAVAILABLE" }, 404);
      throw new Error(`Unexpected request: ${path}`);
    });
    renderPage(`/leagues/${leagueId}/matchups?season=${historicalSeasonId}`, "/leagues/:leagueId/matchups", <LeagueMatchupsPage />, fetchImpl);
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.queryByText("Loading matchups…")).not.toBeInTheDocument();
    expect(fetchImpl.mock.calls.some(([url]) => url.includes("/matchup-weeks"))).toBe(false);
  });
  it.each(["local", "staging", "production"])("limits the read-only sample to review environments (%s)", async (appEnv) => {
    const fetchImpl = baseFetch((path) => {
      if (path.endsWith("/teams")) return envelope({ code: "TEAMS_FOUND", teams: [] });
      if (path.endsWith("/seasons")) return envelope(seasonList());
      if (path.endsWith("/matchup-weeks")) return envelope({ code: "MATCHUP_WEEKS_FOUND", health: health(), weeks: [] });
      if (path.endsWith("/matchup-weeks/current")) return envelope({ code: "CURRENT_MATCHUP_WEEK_FOUND", health: health(), week: null });
      throw new Error(`Unexpected sample request: ${path}`);
    });
    renderWithProviders(<Routes><Route path="/leagues/:leagueId/matchups" element={<LeagueMatchupsPage />} /></Routes>, {
      initialEntries: [`/leagues/${leagueId}/matchups?sample=completed-week`],
      enableSession: true, config: { ...config, appEnv }, sessionOptions: { fetchImpl },
    });
    if (appEnv === "production") {
      expect(await screen.findByText("No matchup schedule has been generated yet.")).toBeInTheDocument();
      expect(screen.queryByText("Sample completed week")).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Preview sample completed week" })).not.toBeInTheDocument();
    } else {
      expect(await screen.findByRole("heading", { name: "Sample completed week" })).toBeInTheDocument();
      expect(screen.getByText(/Fictional teams and stats/)).toBeInTheDocument();
      for (const name of ["North Stars", "Harbour Wolves"]) {
        const players = screen.getAllByRole("article", { name: new RegExp(`^${name}:`) });
        expect(players).toHaveLength(18);
        for (const player of players) {
          for (const { abbreviation } of SCORING_CATEGORIES) expect(within(player).getByText(abbreviation)).toBeInTheDocument();
          expect(within(player).getByText("GP")).toBeInTheDocument();
        }
        expect(within(players[0]).getByText("-0.50")).toBeInTheDocument();
      }
      fireEvent.click(screen.getByRole("button", { name: "Back to league matchups" }));
      expect(await screen.findByText("No matchup schedule has been generated yet.")).toBeInTheDocument();
      expect(screen.queryByText("North Stars")).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Preview sample completed week" }));
      expect(screen.getByRole("heading", { name: "Sample completed week" })).toBeInTheDocument();
    }
    expect(fetchImpl.mock.calls.every(([, options]) => !options?.method || options.method === "GET")).toBe(true);
  });

  it("shows labelled scoring stats for each team's player, including signed points and defence weights", async () => {
    const stats = Object.fromEntries(SCORING_CATEGORIES.map(({ key }) => [key, 0]));
    const home = { ...playerScore({ playerId: homePlayerId, fullName: "Defence Example", positionGroup: "D", slotNumber: 1, scoreHundredths: 85 }),
      nhlTeamAbbreviation: "VAN", gamesPlayedDelta: 1, scoringRuleVersion: EXPANDED_SCORING_VERSION, scoringStats: { ...stats, hits: 2, blockedShots: 1, penaltiesTaken: 1 } };
    const away = { ...playerScore({ playerId: awayPlayerId, fullName: "Forward Example", scoreHundredths: -50 }),
      gamesPlayedDelta: 1, scoringRuleVersion: EXPANDED_SCORING_VERSION, scoringStats: { ...stats, giveaways: 1, penaltiesTaken: 2 } };
    const detail = matchupDetail(matchupSummary(), { homePlayers: [home], awayPlayers: [away] });
    detail.matchup.scoring.home.scoringRuleVersion = EXPANDED_SCORING_VERSION;
    detail.matchup.scoring.away.scoringRuleVersion = EXPANDED_SCORING_VERSION;
    const prefix = `/api/v1/leagues/${leagueId}/seasons/${seasonId}`;
    const matchupWeek = week({ matchups: [matchupSummary()] });
    const fetchImpl = baseFetch(path => {
      if (path.endsWith("/teams")) return envelope({ code: "TEAMS_FOUND", teams: [] });
      if (path === `/api/v1/leagues/${leagueId}/seasons`) return envelope(seasonList());
      if (path === `${prefix}/matchup-weeks`) return envelope({ code: "MATCHUP_WEEKS_FOUND", health: health(), weeks: [matchupWeek] });
      if (path === `${prefix}/matchup-weeks/current`) return envelope({ code: "CURRENT_MATCHUP_WEEK_FOUND", health: health(), week: matchupWeek });
      if (path === `${prefix}/matchup-weeks/${weekId}`) return envelope({ code: "MATCHUP_WEEK_FOUND", week: matchupWeek });
      if (path.endsWith(`/matchups/${matchupId}`)) return envelope(detail);
      if (path.endsWith("/game-progress")) return envelope({ code: "GAME_PROGRESS_UNAVAILABLE" }, 404);
      throw new Error(`Unexpected request: ${path}`);
    });
    renderPage(`/leagues/${leagueId}/matchups`, "/leagues/:leagueId/matchups", <LeagueMatchupsPage />, fetchImpl);
    const homePlayer = await screen.findByRole("article", { name: "Home Team: Defence Example" });
    expect(within(homePlayer).getByTitle("NHL team")).toHaveTextContent("VAN");
    expect(within(homePlayer).getByTitle("Defence")).toHaveTextContent(/^D$/);
    expect(within(homePlayer).queryByText("D1")).not.toBeInTheDocument();
    for (const { abbreviation } of SCORING_CATEGORIES) expect(within(homePlayer).getByText(abbreviation)).toBeInTheDocument();
    expect(within(homePlayer).getByTitle("Hits: 2 × 0.35 = 0.70 FP")).toHaveTextContent("2 HIT");
    expect(within(homePlayer).getByTitle("Even-strength goals: 0 × 3.00 = 0.00 FP")).toHaveTextContent("0 EVG");
    expect(within(homePlayer).getByText("0.85")).toBeInTheDocument();
    const awayPlayer = screen.getByRole("article", { name: "Away Team: Forward Example" });
    expect(within(awayPlayer).getByTitle("NHL team")).toHaveTextContent("—");
    expect(within(awayPlayer).getByTitle("Forward")).toHaveTextContent(/^F$/);
    expect(within(awayPlayer).getByText("-0.50")).toBeInTheDocument();
    const empty = screen.getByRole("article", { name: "Home Team: Empty F slot 1" });
    expect(within(empty).getByTitle("Hits: stat unavailable")).toHaveTextContent("— HIT");
  });
  it("redirects a signed-out protected route without waiting on a disabled league query", async () => {
    const fetchImpl = vi.fn(async () => envelope({ code: "SESSION_MISSING" }, 401));
    renderWithProviders(
      <Routes>
        <Route path="/" element={<p>Sign in required</p>} />
        <Route path="/leagues/:leagueId/standings" element={<LeagueStandingsPage />} />
      </Routes>,
      {
        initialEntries: [`/leagues/${leagueId}/standings`],
        enableSession: true,
        config,
        sessionOptions: { fetchImpl },
      }
    );
    expect(await screen.findByText("Sign in required")).toBeInTheDocument();
    expect(screen.queryByText("Checking secure league access…")).not.toBeInTheDocument();
  });

  it("renders canonical player scoring and switches between same-week matchups", async () => {
    const prefix = `/api/v1/leagues/${leagueId}/seasons/${seasonId}`;
    const homePlayer = playerScore({
      playerId: homePlayerId,
      fullName: "Connor Example",
      goals: 1,
      assists: 1,
      scoreHundredths: 225,
    });
    const awayPlayer = playerScore({
      playerId: awayPlayerId,
      fullName: "Jamie Missing",
      dataStatus: "missing",
    });
    const fetchImpl = baseFetch((path) => {
      if (path === `/api/v1/leagues/${leagueId}/teams`) {
        return envelope({
          code: "TEAMS_FOUND",
          teams: [
            leagueTeam(homeId, "Home Team", "#112233", "#ddeeff", "#cc3300"),
            leagueTeam(awayId, "Away Team", "#334455", "#ffffff"),
            leagueTeam(secondHomeId, "Third Team", "#123456", "#abcdef"),
            leagueTeam(secondAwayId, "Fourth Team", "#654321", "#fedcba"),
          ],
        });
      }
      if (path === `/api/v1/leagues/${leagueId}/seasons`) {
        return envelope(seasonList());
      }
      const matchupWeek = week({
        matchups: [matchupSummary(), secondMatchupSummary()],
      });
      const futureWeek = week({
        id: futureWeekId,
        key: "2026-W02",
        sequence: 2,
        status: "scheduled",
        matchups: [],
      });
      if (path === `${prefix}/matchup-weeks`) {
        return envelope({
          code: "MATCHUP_WEEKS_FOUND",
          leagueId,
          seasonId,
          health: health(),
          weeks: [matchupWeek, futureWeek],
        });
      }
      if (path === `${prefix}/matchup-weeks/current`) {
        return envelope({
          code: "CURRENT_MATCHUP_WEEK_FOUND",
          leagueId,
          seasonId,
          health: health(),
          week: matchupWeek,
        });
      }
      if (path === `${prefix}/matchup-weeks/${weekId}`) {
        return envelope({ code: "MATCHUP_WEEK_FOUND", week: matchupWeek });
      }
      if (path === `${prefix}/matchup-weeks/${futureWeekId}`) {
        return envelope({ code: "MATCHUP_WEEK_FOUND", week: futureWeek });
      }
      if (path === `${prefix}/matchup-weeks/${weekId}/matchups/${matchupId}`) {
        return envelope(
          matchupDetail(matchupSummary(), {
            homePlayers: [homePlayer],
            awayPlayers: [awayPlayer],
            scoringStatus: "stale",
          })
        );
      }
      if (path === `${prefix}/matchup-weeks/${weekId}/matchups/${secondMatchupId}`) {
        const detail = matchupDetail(secondMatchupSummary());
        return envelope({
          ...detail,
          matchup: {
            ...detail.matchup,
            liveScore: null,
            scoring: null,
          },
        });
      }
      throw new Error(`Unexpected request: ${path}`);
    });
    const view = renderPage(
      `/leagues/${leagueId}/matchups`,
      "/leagues/:leagueId/matchups",
      <LeagueMatchupsPage />,
      fetchImpl
    );
    expect(await screen.findByRole("heading", { name: "Home Team vs Away Team" })).toBeInTheDocument();
    expect(
      screen.getByRole("combobox", { name: "Week" })
    ).toHaveValue(weekId);
    expect(
      within(screen.getByRole("combobox", { name: "Week" }))
        .getAllByRole("option")
    ).toHaveLength(2);
    expect(document.querySelector(".hl-matchup-score__team b")).toHaveTextContent(/^2\.25$/);
    const scoringList = screen.getByRole("list", { name: "Home Team versus Away Team player scoring" });
    expect(within(scoringList).getAllByRole("article")).toHaveLength(36);
    const homePlayerCard = within(scoringList).getByRole("article", { name: "Home Team: Connor Example" });
    expect(within(homePlayerCard).getByText("GP")).toBeInTheDocument();
    expect(within(homePlayerCard).getByText("2.25")).toHaveClass("hl-matchup-player-fp");
    const missingPlayer = within(scoringList).getByRole("article", { name: "Away Team: Jamie Missing — data unavailable" });
    expect(within(missingPlayer).getByTitle("Goals: stat unavailable")).toHaveTextContent("— G");
    const scoreHeader = document.querySelector(".hl-matchup-score");
    const scoreCenter = scoreHeader.querySelector(".hl-matchup-score__center");
    expect(scoreCenter).toContainElement(
      within(scoreHeader).getByText("Live", { exact: true })
    );
    expect(within(scoreCenter).getByText("VS")).toBeInTheDocument();
    expect(
      screen.queryByText(/Authoritative head-to-head scoring/i)
    ).toBeNull();
    const homeScore = within(scoreHeader)
      .getByText("Home Team")
      .closest(".hl-matchup-score__team");
    const awayScore = within(scoreHeader)
      .getByText("Away Team")
      .closest(".hl-matchup-score__team");
    expect(homeScore).toHaveClass("has-team-pattern");
    expect(awayScore).toHaveClass("has-team-pattern");
    expect(
      homeScore.style.getPropertyValue("--team-pattern-image")
    ).toContain("#cc3300");
    expect(
      awayScore.style.getPropertyValue("--team-pattern-image")
    ).not.toContain("#cc3300");
    expect(within(homePlayerCard).getByRole('link', { name: 'Connor Example' })).toHaveAttribute('aria-haspopup', 'dialog');
    expect(screen.getByText("Jamie Missing — data unavailable")).toBeInTheDocument();
    expect(screen.getAllByText("Empty F slot 2")).toHaveLength(2);
    expect(
      screen.getAllByText(
        "Scores may be delayed because the latest statistics are not current."
      ).length
    ).toBeGreaterThan(0);
    expect(screen.queryByText(/Data health:/)).not.toBeInTheDocument();
    expect(fetchImpl).toHaveBeenCalledTimes(8);

    await view.user.click(screen.getByRole("button", { name: "Refresh" }));
    await waitFor(() => expect(fetchImpl).toHaveBeenCalledTimes(9));

    await view.user.click(
      screen.getByRole("button", { name: "Third Team vs Fourth Team" })
    );
    expect(
      await screen.findByRole("heading", {
        name: "Third Team vs Fourth Team",
      })
    ).toBeInTheDocument();
    expect(screen.getByText("Scoring will appear once this matchup week begins.")).toBeInTheDocument();
    const scheduledCenter = document.querySelector(
      ".hl-matchup-score__center"
    );
    expect(within(scheduledCenter).getByText("Scheduled")).toBeInTheDocument();
    expect(within(scheduledCenter).getByText("VS")).toBeInTheDocument();
    expect(fetchImpl).toHaveBeenCalledTimes(10);

    await view.user.selectOptions(
      screen.getByRole("combobox", { name: "Week" }),
      futureWeekId
    );
    expect(
      await screen.findByRole("heading", { name: /Week 2:/ })
    ).toBeInTheDocument();
    expect(screen.getByText("No pairings in this week.")).toBeInTheDocument();
    expect(fetchImpl).toHaveBeenCalledTimes(11);
  });

  it("loads a historical matchup after an explicit season selection", async () => {
    const currentPrefix = `/api/v1/leagues/${leagueId}/seasons/${seasonId}`;
    const historicalPrefix =
      `/api/v1/leagues/${leagueId}/seasons/${historicalSeasonId}`;
    const historicalSummary = {
      id: historicalMatchupId,
      leagueId,
      seasonId: historicalSeasonId,
      weekId: historicalWeekId,
      homeTeam: { id: homeId, name: "Historical Home" },
      awayTeam: { id: awayId, name: "Historical Away" },
      status: "final",
      version: 3,
    };
    const historicalWeek = week({
      id: historicalWeekId,
      season: historicalSeasonId,
      key: "2025-W01",
      matchups: [historicalSummary],
    });
    const fetchImpl = baseFetch((path) => {
      if (path === `/api/v1/leagues/${leagueId}/seasons`) {
        const seasons = seasonList(true);
        seasons.seasons.forEach(season => { season.label = season.nhlSeasonKey.slice(0, 4); });
        return envelope(seasons);
      }
      if (path.endsWith("/teams")) return envelope({ code: "TEAMS_FOUND", teams: [] });
      if (path === `${currentPrefix}/matchup-weeks`) {
        return envelope({
          code: "MATCHUP_WEEKS_FOUND",
          leagueId,
          seasonId,
          health: health("fresh"),
          weeks: [],
        });
      }
      if (path === `${currentPrefix}/matchup-weeks/current`) {
        return envelope({
          code: "CURRENT_MATCHUP_WEEK_FOUND",
          leagueId,
          seasonId,
          health: health("fresh"),
          week: null,
        });
      }
      if (path === `${historicalPrefix}/matchup-weeks`) {
        return envelope({
          code: "MATCHUP_WEEKS_FOUND",
          leagueId,
          seasonId: historicalSeasonId,
          health: health("fresh"),
          weeks: [historicalWeek],
        });
      }
      if (path === `${historicalPrefix}/matchup-weeks/current`) {
        return envelope({
          code: "CURRENT_MATCHUP_WEEK_FOUND",
          leagueId,
          seasonId: historicalSeasonId,
          health: health("fresh"),
          week: historicalWeek,
        });
      }
      if (path === `${historicalPrefix}/matchup-weeks/${historicalWeekId}`) {
        return envelope({
          code: "MATCHUP_WEEK_FOUND",
          week: historicalWeek,
        });
      }
      if (
        path ===
        `${historicalPrefix}/matchup-weeks/${historicalWeekId}/matchups/${historicalMatchupId}`
      ) {
        return envelope(
          matchupDetail(historicalSummary, {
            mode: "final",
            scoringStatus: "not_live",
            homePlayers: [
              playerScore({
                playerId: homePlayerId,
                fullName: "Past Player",
                goals: 1,
                scoreHundredths: 125,
              }),
            ],
          })
        );
      }
      throw new Error(`Unexpected request: ${path}`);
    });
    const view = renderPage(
      `/leagues/${leagueId}/matchups`,
      "/leagues/:leagueId/matchups",
      <LeagueMatchupsPage />,
      fetchImpl
    );
    expect(
      await screen.findByText("No matchup schedule has been generated yet.")
    ).toBeInTheDocument();
    const seasonSelector = screen.getByRole("combobox", { name: "Season" });
    expect(within(seasonSelector).getByRole("option", { name: "2026-27" })).toHaveValue(seasonId);
    expect(within(seasonSelector).getByRole("option", { name: "2025-26" })).toHaveValue(historicalSeasonId);
    await view.user.selectOptions(seasonSelector, historicalSeasonId);
    expect(
      await screen.findByRole("heading", {
        name: "Historical Home vs Historical Away",
      })
    ).toBeInTheDocument();
    expect(
      fetchImpl.mock.calls.some(
        ([url]) => new URL(url).pathname.startsWith(historicalPrefix)
      )
    ).toBe(true);
  });

  it.each([
    [
      "players",
      "/free-agents",
      LegacyPlayersRedirect,
      "/leagues/:leagueId/players",
      "Canonical players",
    ],
    [
      "standings",
      "/standings",
      LegacyStandingsRedirect,
      "/leagues/:leagueId/standings",
      "Canonical standings",
    ],
    [
      "matchups",
      "/matchups",
      LegacyMatchupsRedirect,
      "/leagues/:leagueId/matchups",
      "Canonical matchups",
    ],
  ])(
    "redirects the legacy %s URL to the only visible league",
    async (_feature, legacyPath, LegacyRedirect, canonicalPath, heading) => {
      const fetchImpl = baseFetch((path) => {
        throw new Error(`Unexpected request: ${path}`);
      });
      renderWithProviders(
        <Routes>
          <Route path={legacyPath} element={<LegacyRedirect />} />
          <Route path={canonicalPath} element={<p>{heading}</p>} />
        </Routes>,
        {
          initialEntries: [legacyPath],
          enableSession: true,
          config,
          sessionOptions: { fetchImpl },
        }
      );
      expect(await screen.findByText(heading)).toBeInTheDocument();
    }
  );

  it("sends a multi-league legacy URL to league selection without a preference", async () => {
    globalThis.localStorage.clear();
    const visibleLeagues = [
      league("manager", leagueId, "First League"),
      league("manager", otherLeagueId, "Second League"),
    ];
    const fetchImpl = baseFetch(
      (path) => {
        throw new Error(`Unexpected request: ${path}`);
      },
      "manager",
      visibleLeagues
    );

    renderWithProviders(
      <Routes>
        <Route path="/standings" element={<LegacyStandingsRedirect />} />
        <Route path="/leagues" element={<p>Choose a league</p>} />
      </Routes>,
      {
        initialEntries: ["/standings"],
        enableSession: true,
        config,
        sessionOptions: { fetchImpl },
      }
    );

    expect(await screen.findByText("Choose a league")).toBeInTheDocument();
  });

  it("uses an authorized remembered league for a multi-league legacy URL", async () => {
    globalThis.localStorage.clear();
    expect(writeLeaguePreference(otherLeagueId)).toBe(true);
    const visibleLeagues = [
      league("manager", leagueId, "First League"),
      league("manager", otherLeagueId, "Second League"),
    ];
    const fetchImpl = baseFetch(
      (path) => {
        throw new Error(`Unexpected request: ${path}`);
      },
      "manager",
      visibleLeagues
    );

    try {
      renderWithProviders(
        <Routes>
          <Route path="/free-agents" element={<LegacyPlayersRedirect />} />
          <Route
            path={`/leagues/${otherLeagueId}/players`}
            element={<p>Remembered league players</p>}
          />
        </Routes>,
        {
          initialEntries: ["/free-agents"],
          enableSession: true,
          config,
          sessionOptions: { fetchImpl },
        }
      );

      expect(
        await screen.findByText("Remembered league players")
      ).toBeInTheDocument();
    } finally {
      globalThis.localStorage.clear();
    }
  });

  it("renders every approved standings column from authoritative rows", async () => {
    const prefix = `/api/v1/leagues/${leagueId}/seasons/${seasonId}`;
    const fetchImpl = baseFetch((path) => {
      if (path === `${prefix}/standings`) return envelope({
        code: "MATCHUP_STANDINGS_FOUND", leagueId, seasonId, finalizedResultCount: 1,
        sourceResultVersion: 1,
        results: [],
        rows: [{
          teamId: homeId,
          teamDisplayName: "Original Team Name",
          rank: 1,
          gamesPlayed: 1,
          wins: 1,
          losses: 0,
          ties: 0,
          standingsPoints: 2,
          pointsPercentageHundredths: 10_000,
          fantasyPointsForHundredths: 725,
          fantasyPointsAgainstHundredths: 600,
          fantasyPointsDifferentialHundredths: 125,
        }],
        health: health("fresh"),
      });
      if (path === `/api/v1/leagues/${leagueId}/teams`) return envelope({
        code: "TEAMS_FOUND",
        teams: [leagueTeam(homeId, "Current Team Name", "#112233", "#ddeeff")],
      });
      throw new Error(`Unexpected request: ${path}`);
    });
    renderPage(`/leagues/${leagueId}/standings`, "/leagues/:leagueId/standings", <LeagueStandingsPage />, fetchImpl);
    const row = await screen.findByRole("row", { name: /Current Team Name/ });
    expect(screen.queryByText("Original Team Name")).not.toBeInTheDocument();
    expect(row).toHaveStyle({
      "--team-primary": "#112233",
      "--team-secondary": "#ddeeff",
    });
    expect(row).toHaveClass("has-team-pattern");
    expect(within(row).getByText("1", { selector: ".hl-standings-rank" })).toHaveAttribute("data-rank", "1");
    expect(
      screen.getByRole("region", { name: "League standings" })
    ).toHaveAttribute("tabindex", "0");
    for (const heading of ["Rank", "Team", "GP", "W", "L", "T", "PTS", "PCT", "PF", "PA", "DIFF"]) {
      expect(screen.getByRole("columnheader", { name: heading })).toBeInTheDocument();
    }
    expect(row).toHaveTextContent("100.00%");
    expect(row).toHaveTextContent("7.25");
    expect(row).toHaveTextContent("1.25");
    expect(screen.getByText("Ranked by wins, then total matchup FP (PF). Scores updated weekly.")).toBeInTheDocument();
    expect(screen.queryByText("Official W-L-T league table from finalized results.")).not.toBeInTheDocument();
  });

  it("expands team history with final scores, byes and exact matchup links using read-only schedule data", async () => {
    vi.spyOn(Date, "now").mockReturnValue(Date.parse("2027-01-05T12:00:00Z"));
    const prefix = `/api/v1/leagues/${leagueId}/seasons/${seasonId}`;
    const pending = { ...matchupSummary(), id: secondMatchupId, weekId: futureWeekId };
    const pendingWeek = { ...week({ id: futureWeekId, sequence: 2, matchups: [pending] }),
      startsAtMs: Date.parse("2026-12-07T07:00:00Z"), endsAtMs: Date.parse("2026-12-14T07:00:00Z") };
    const byeWeek = { ...week({ id: historicalWeekId, sequence: 3, matchups: [] }),
      startsAtMs: Date.parse("2026-12-28T07:00:00Z"), endsAtMs: Date.parse("2027-01-04T07:00:00Z"),
      byes: [{ id: identityId, team: { id: homeId, name: "Home Team" } }] };
    const fetchImpl = baseFetch(path => {
      if (path === `${prefix}/standings`) return envelope({
        code: "MATCHUP_STANDINGS_FOUND", leagueId, seasonId, finalizedResultCount: 1,
        sourceResultVersion: 3, results: [officialResult()],
        rows: [standingsRow(), standingsRow({ teamId: awayId, teamDisplayName: "Away Team", rank: 2, wins: 0, losses: 1 })], health: health("fresh"),
      });
      if (path.endsWith("/teams")) return envelope({ code: "TEAMS_FOUND", teams: [leagueTeam(homeId, "Home Team", "#112233", "#ddeeff"), leagueTeam(awayId, "Away Team", "#334455", "#ffffff")] });
      if (path.endsWith("/matchup-weeks")) return envelope({ code: "MATCHUP_WEEKS_FOUND", health: health(), weeks: [week(), pendingWeek, byeWeek] });
      throw new Error(`Unexpected request: ${path}`);
    });
    const { user } = renderPage(`/leagues/${leagueId}/standings`, "/leagues/:leagueId/standings", <LeagueStandingsPage />, fetchImpl);
    const homeToggle = await screen.findByRole("button", { name: "Home Team" });
    expect(fetchImpl.mock.calls.some(([url]) => url.includes("matchup-weeks"))).toBe(false);
    await user.click(homeToggle);
    const homeHistory = screen.getByRole("region", { name: "Home Team matchup history" });
    expect(await within(homeHistory).findByText("Bye")).toBeVisible();
    expect(within(homeHistory).getByRole("columnheader", { name: "Dates" })).toBeVisible();
    expect(within(homeHistory).getByRole("cell", { name: "Oct 12 – Oct 18" })).toBeVisible();
    expect(within(homeHistory).getByText("7.25 – 6.00")).toBeVisible();
    expect(within(homeHistory).getByRole("columnheader", { name: "Diff" })).toBeVisible();
    expect(within(homeHistory).getByText("+1.25")).toBeVisible();
    expect(within(homeHistory).getByText("Win").closest("tr")).toHaveAttribute("data-result", "win");
    expect(within(homeHistory).queryByText(/Scores show|Only finalized matchups/)).not.toBeInTheDocument();
    const unfinished = within(homeHistory).getByRole("row", { name: /Week 2/ });
    expect(unfinished).toHaveTextContent("Not finalized");
    expect(unfinished.cells[1]).toHaveTextContent("Dec 7 – Dec 13");
    expect(unfinished).not.toHaveTextContent("0.00");
    expect(unfinished.cells[4]).toHaveTextContent("—");
    const bye = within(homeHistory).getByRole("row", { name: /Week 3/ });
    expect(bye).toHaveTextContent("No matchup");
    expect(bye.cells[1]).toHaveTextContent("Dec 28 – Jan 3");
    expect(bye.cells[4]).toHaveTextContent("—");
    expect(within(homeHistory).getByRole("link", { name: /View week 1 matchup/ })).toHaveAttribute("href", `/leagues/${leagueId}/matchups?season=${seasonId}&week=${weekId}&matchup=${matchupId}`);
    await user.click(screen.getByRole("button", { name: "Away Team" }));
    const awayHistory = screen.getByRole("region", { name: "Away Team matchup history" });
    expect(within(awayHistory).getByText("6.00 – 7.25")).toBeVisible();
    expect(within(awayHistory).getByText("-1.25")).toBeVisible();
    expect(within(awayHistory).getByText("Loss").closest("tr")).toHaveAttribute("data-result", "loss");
    expect(within(awayHistory).queryByText("Bye")).not.toBeInTheDocument();
    await user.click(homeToggle);
    expect(homeToggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("region", { name: "Home Team matchup history" })).not.toBeInTheDocument();
    expect(fetchImpl.mock.calls.every(([, options]) => !options?.method || options.method === "GET")).toBe(true);
  });

  it("renders an explicit no-participant standings state safely", async () => {
    const prefix = `/api/v1/leagues/${leagueId}/seasons/${seasonId}`;
    const fetchImpl = baseFetch((path) => {
      if (path === `${prefix}/standings`) return envelope({
        code: "MATCHUP_STANDINGS_FOUND", leagueId, seasonId, finalizedResultCount: 0,
        sourceResultVersion: 0, results: [], rows: [], health: health("fresh"),
      });
      if (path === `/api/v1/leagues/${leagueId}/teams`) return envelope({
        code: "TEAMS_FOUND",
        teams: [],
      });
      throw new Error(`Unexpected request: ${path}`);
    });
    renderPage(`/leagues/${leagueId}/standings`, "/leagues/:leagueId/standings", <LeagueStandingsPage />, fetchImpl);
    expect(await screen.findByText("No teams are registered for this season.")).toBeInTheDocument();
    expect(screen.getByText("Ranked by wins, then total matchup FP (PF). Scores updated weekly.")).toBeInTheDocument();
  });

  it("lets a commissioner preview a recognizable result correction and confirms the standings update", async () => {
    const requests = [];
    const prefix = `/api/v1/leagues/${leagueId}/seasons/${seasonId}`;
    const currentRows = [
      standingsRow(),
      standingsRow({
        teamId: awayId,
        teamDisplayName: "Away Team",
        rank: 2,
        wins: 0,
        losses: 1,
        standingsPoints: 0,
        fantasyPointsForHundredths: 600,
        fantasyPointsAgainstHundredths: 725,
      }),
    ];
    const projectedRows = [
      standingsRow({
        teamId: awayId,
        teamDisplayName: "Away Team",
        rank: 1,
        wins: 1,
        losses: 0,
        standingsPoints: 2,
        fantasyPointsForHundredths: 800,
        fantasyPointsAgainstHundredths: 550,
      }),
      standingsRow({
        teamId: homeId,
        teamDisplayName: "Home Team",
        rank: 2,
        wins: 0,
        losses: 1,
        standingsPoints: 0,
        fantasyPointsForHundredths: 550,
        fantasyPointsAgainstHundredths: 800,
      }),
    ];
    const fetchImpl = baseFetch((path, options) => {
      if (path === `${prefix}/standings`) {
        return envelope({
          code: "MATCHUP_STANDINGS_FOUND",
          leagueId,
          seasonId,
          finalizedResultCount: 1,
          sourceResultVersion: 3,
          results: [officialResult()],
          rows: currentRows,
          health: health("fresh"),
        });
      }
      if (path === `/api/v1/leagues/${leagueId}/teams`) {
        return envelope({
          code: "TEAMS_FOUND",
          teams: [
            leagueTeam(homeId, "Home Team", "#112233", "#ddeeff"),
            leagueTeam(awayId, "Away Team", "#334455", "#ffffff"),
          ],
        });
      }
      if (path === `${prefix}/matchup-results/${resultId}/corrections`) {
        const body = JSON.parse(options.body);
        requests.push({ body, headers: options.headers });
        if (!body.confirmed) {
          return envelope({
            code: "MATCHUP_RESULT_CORRECTION_PREVIEWED",
            preview: {
              resultId,
              expectedVersion: 3,
              weekId,
              matchupId,
              week: officialResult().week,
              matchup: officialResult().matchup,
              currentVersion: {
                id: identityId,
                versionNumber: 3,
                homeScoreHundredths: 725,
                awayScoreHundredths: 600,
                outcome: "home_win",
              },
              proposedVersion: {
                homeScoreHundredths: 550,
                awayScoreHundredths: 800,
                outcome: "away_win",
              },
              standingsImpact: {
                currentRows,
                projectedRows,
                changedTeamIds: [homeId, awayId],
              },
            },
          });
        }
        return envelope({
          code: "MATCHUP_RESULT_CORRECTED",
          result: { id: resultId },
        }, 201);
      }
      throw new Error(`Unexpected request: ${path}`);
    }, "commissioner");
    const view = renderPage(
      `/leagues/${leagueId}/standings`,
      "/leagues/:leagueId/standings",
      <LeagueStandingsPage />,
      fetchImpl
    );

    await view.user.click(await screen.findByRole("button", {
      name: "Edit Home Team vs Away Team result",
    }));
    const editor = screen.getByRole("region", {
      name: "Edit Home Team vs Away Team result",
    });
    const homeScore = within(editor).getByRole("textbox", {
      name: "Home Team score",
    });
    const awayScore = within(editor).getByRole("textbox", {
      name: "Away Team score",
    });
    expect(within(editor).getByRole("heading", {
      name: "Home Team vs Away Team",
    })).toHaveFocus();
    await view.user.clear(homeScore);
    await view.user.type(homeScore, "5.50");
    await view.user.clear(awayScore);
    await view.user.type(awayScore, "8.00");
    await view.user.type(within(editor).getByRole("textbox", {
      name: "Note (optional)",
    }), "Corrected official score");
    await view.user.click(within(editor).getByRole("button", {
      name: "Preview correction",
    }));

    const preview = await screen.findByRole("region", {
      name: "Result correction preview",
    });
    expect(preview).toHaveTextContent("Home Team 7.25 - 6.00 Away Team");
    expect(preview).toHaveTextContent("Home Team 5.50 - 8.00 Away Team");
    expect(preview).toHaveTextContent("Projected standings after correction");
    expect(preview).not.toHaveTextContent(resultId);
    expect(preview).not.toHaveTextContent("Version");

    await view.user.click(within(preview).getByRole("button", {
      name: "Confirm correction and update standings",
    }));
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Result corrected. Standings updated."
    );
    expect(requests.map(({ body }) => body)).toEqual([
      {
        confirmed: false,
        homeScoreHundredths: 550,
        awayScoreHundredths: 800,
        reason: "Corrected official score",
      },
      {
        confirmed: true,
        homeScoreHundredths: 550,
        awayScoreHundredths: 800,
        reason: "Corrected official score",
      },
    ]);
    expect(requests[1].headers.get("If-Match")).toBe('"3"');
    expect(requests[1].headers.get("X-CSRF-Token")).toBe("D".repeat(43));
  });

  it("requires commissioner authority before rendering any recovery controls", async () => {
    const fetchImpl = baseFetch((path) => { throw new Error(`Unexpected request: ${path}`); });
    renderPage(`/leagues/${leagueId}/commissioner/calendar`, "/leagues/:leagueId/commissioner/:section", <CommissionerCompetitionPage />, fetchImpl);
    expect(await screen.findByRole("alert")).toHaveTextContent("Current commissioner authority is required.");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("does not mount FAD readiness without an authoritative current season", async () => {
    const noSeasonLeague = {
      ...league("commissioner"),
      currentSeason: null,
    };
    const fetchImpl = baseFetch(
      (path) => {
        throw new Error(`Unexpected request: ${path}`);
      },
      "commissioner",
      [noSeasonLeague]
    );
    renderPage(
      `/leagues/${leagueId}/commissioner/calendar`,
      "/leagues/:leagueId/commissioner/:section",
      <CommissionerCompetitionPage />,
      fetchImpl
    );

    expect(
      await screen.findByText("No active season is configured for this league.")
    ).toBeInTheDocument();
    expect(
      fetchImpl.mock.calls.some(([url]) =>
        new URL(url).pathname.includes("/free-agent-drafts/readiness")
      )
    ).toBe(false);
  });

  it("renders recovery controls for inherited platform-administrator authority", async () => {
    const prefix = `/api/v1/leagues/${leagueId}/seasons/${seasonId}`;
    const fetchImpl = baseFetch(
      (path) => {
        if (path === `${prefix}/matchup-weeks`) {
          return envelope({
            code: "MATCHUP_WEEKS_FOUND",
            weeks: [week({ status: "scheduled" })],
            health: health("fresh"),
          });
        }
        throw new Error(`Unexpected request: ${path}`);
      },
      "member",
      [
        league(
          "member",
          leagueId,
          "Test League",
          "platform_administrator"
        ),
      ]
    );
    renderPage(
      `/leagues/${leagueId}/commissioner/calendar`,
      "/leagues/:leagueId/commissioner/:section",
      <CommissionerCompetitionPage />,
      fetchImpl
    );

    expect(
      await screen.findByRole("link", {
        name: "View schedule",
      })
    ).toHaveAttribute("href", `/leagues/${leagueId}/matchups`);
    expect(screen.getByText(/This season already has a schedule/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Preview schedule generation" })).not.toBeInTheDocument();
    const weekSelector = await screen.findByRole("combobox", { name: "Matchup week" });
    expect(within(weekSelector).getByRole("option")).toHaveTextContent("Week 1:");
    expect(screen.queryByRole("heading", { name: "Result correction" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Standings rebuild" })).not.toBeInTheDocument();
    expect(screen.queryByText(weekId)).not.toBeInTheDocument();
  });

  it("transitions only a valid week selected by its human label", async () => {
    const requests = [];
    const prefix = `/api/v1/leagues/${leagueId}/seasons/${seasonId}`;
    const fetchImpl = baseFetch((path, options) => {
      if (path === `${prefix}/matchup-weeks`) {
        return envelope({
          code: "MATCHUP_WEEKS_FOUND",
          weeks: [
            week({ status: "final" }),
            week({
              id: futureWeekId,
              key: "2026-W02",
              sequence: 2,
              status: "scheduled",
              matchups: [],
            }),
          ],
          health: health("fresh"),
        });
      }
      if (path === `${prefix}/matchup-weeks/${futureWeekId}`) {
        requests.push({ body: JSON.parse(options.body), method: options.method });
        return envelope({
          code: "MATCHUP_WEEK_TRANSITION_PREVIEWED",
          preview: {
            expectedVersion: 2,
            currentStatus: "scheduled",
            effectiveAtMs: 100,
          },
        });
      }
      throw new Error(`Unexpected request: ${path}`);
    }, "commissioner");
    const view = renderPage(
      `/leagues/${leagueId}/commissioner/calendar`,
      "/leagues/:leagueId/commissioner/:section",
      <CommissionerCompetitionPage />,
      fetchImpl
    );

    const weekSelector = await screen.findByRole("combobox", { name: "Matchup week" });
    expect(within(weekSelector).getAllByRole("option")).toHaveLength(2);
    expect(within(weekSelector).getByRole("option", { name: /Week 2:/ })).toHaveValue(futureWeekId);
    await view.user.selectOptions(weekSelector, futureWeekId);
    await view.user.click(screen.getByRole("button", {
      name: "Preview advance matchup week",
    }));

    expect(await screen.findByRole("region", {
      name: "Advance matchup week preview",
    })).toHaveTextContent("Scheduled");
    expect(requests).toEqual([{ body: { confirmed: false }, method: "PATCH" }]);
  });

  it("loads approved defaults for an unconfigured new season and previews without applying them", async () => {
    vi.spyOn(Date, "now").mockReturnValue(Date.parse("2026-09-01T00:00:00Z"));
    vi.spyOn(Date, "now").mockReturnValue(Date.parse("2026-09-01T12:00:00Z"));
    const requests = [];
    const prefix = `/api/v1/leagues/${leagueId}/seasons/${seasonId}`;
    const fetchImpl = baseFetch((path, options) => {
      if (path === `/api/v1/leagues/${leagueId}/seasons`) return envelope({ code: "LEAGUE_SEASONS_FOUND", leagueId, seasons: [{ id: seasonId, label: "2026-27", nhlSeasonKey: "20262027", status: "planned", version: 1, regularSeasonStartsAtMs: null, regularSeasonEndsAtMs: null, fantasyPlayoffsStartAtMs: null, fantasyPlayoffsEndAtMs: null }] });
      if (path === `${prefix}/matchup-weeks`) return envelope({ code: "MATCHUP_WEEKS_FOUND", weeks: [], health: health("fresh") });
      if (path === `${prefix}/matchup-schedules`) { requests.push(JSON.parse(options.body)); return envelope({ code: "MATCHUP_SCHEDULE_PREVIEWED", preview: { seasonId, expectedSeasonVersion: 1, participantCount: 2, weekCount: 22, matchupCount: 22, byeCount: 0, weeks: [{ sequence: 1, startsAtMs: Date.parse("2026-09-29T07:00:00Z"), endsAtMs: Date.parse("2026-10-05T07:00:00Z") }] } }); }
      throw new Error(`Unexpected request: ${path}`);
    }, "commissioner");
    const view = renderPage(`/leagues/${leagueId}/commissioner/calendar`, "/leagues/:leagueId/commissioner/:section", <CommissionerCompetitionPage />, fetchImpl);
    await waitFor(() => expect(screen.getByLabelText("Week 1 starts")).toHaveValue("2026-09-29T00:00"));
    expect(screen.getByLabelText("NHL regular season ends")).toHaveValue("2027-04-11T00:00");
    expect(requests).toHaveLength(0);
    await view.user.click(screen.getByRole("button", { name: "Preview schedule generation" }));
    await screen.findByText("Review every matchup week");
    expect(requests).toEqual([{ confirmed: false, nhlRegularSeasonStartsAtMs: Date.parse("2026-09-29T07:00:00Z"), nhlRegularSeasonEndsAtMs: Date.parse("2027-04-11T07:00:00Z"), fantasyPlayoffsStartAtMs: Date.parse("2027-03-15T07:00:00Z"), fantasyPlayoffsEndAtMs: Date.parse("2027-04-11T07:00:00Z"), firstWeekStartsAtMs: Date.parse("2026-09-29T07:00:00Z"), draftTiming: {
      candidateDeadlineAtMs: Date.parse("2026-09-22T07:00:00Z"),
      auctionCreationCutoffMinutes: 60,
      rolloverTimesAtMs: Array.from({ length: 7 }, (_, i) => Date.parse("2026-09-23T07:00:00Z") + i * 86400000),
    } }]);
    expect(screen.getByLabelText("Candidate Card deadline")).toHaveValue("2026-09-22T00:00");
    fireEvent.change(screen.getByLabelText("Candidate Card deadline"), { target: { value: "2026-10-01T00:00" } });
    expect(screen.getByLabelText("Week 1 starts")).toHaveValue("2026-09-29T00:00");
    expect(screen.getByRole("button", { name: "Preview schedule generation" })).toBeDisabled();
    expect(screen.queryByText("Review every matchup week")).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Week 1 starts"), { target: { value: "2026-11-02T00:00" } });
    expect(screen.getByLabelText("Candidate Card deadline")).toHaveValue("2026-10-01T00:00");
    fireEvent.change(screen.getByLabelText("Candidate Card deadline"), { target: { value: "2020-01-01T00:00" } });
    expect(screen.getByRole("button", { name: "Preview schedule generation" })).toBeDisabled();
    expect(requests).toHaveLength(1);
  });

  it("previews and confirms schedule generation with CSRF and the preview version", async () => {
    const requests = [];
    const prefix = `/api/v1/leagues/${leagueId}/seasons/${seasonId}`;
    const fetchImpl = baseFetch((path, options) => {
      if (path === `${prefix}/matchup-weeks`) {
        return envelope({
          code: "MATCHUP_WEEKS_FOUND",
          weeks: [],
          health: health("fresh"),
        });
      }
      if (path === `${prefix}/matchup-schedules`) {
        const body = JSON.parse(options.body);
        requests.push({ body, headers: options.headers });
        if (!body.confirmed) {
          return envelope({
            code: "MATCHUP_SCHEDULE_PREVIEWED",
            preview: {
              expectedSeasonVersion: 3,
              participantCount: 6,
              weekCount: 22,
              matchupCount: 66,
              byeCount: 0,
              firstWeekStartsAtMs: Date.parse("2026-10-12T07:00:00.000Z"),
              lastWeekEndsAtMs: Date.parse("2027-03-15T07:00:00.000Z"),
            },
          });
        }
        return envelope({ code: "MATCHUP_SCHEDULE_GENERATED", result: { weekCount: 22 } }, 201);
      }
      throw new Error(`Unexpected request: ${path}`);
    }, "commissioner");
    const view = renderPage(
      `/leagues/${leagueId}/commissioner/calendar`,
      "/leagues/:leagueId/commissioner/:section",
      <CommissionerCompetitionPage />,
      fetchImpl
    );
    await fillScheduleCalendar();
    await view.user.click(await screen.findByRole("button", { name: "Preview schedule generation" }));
    const preview = await screen.findByRole("region", {
      name: "Schedule generation preview",
    });
    expect(preview).toHaveTextContent("Teams included");
    expect(preview).toHaveTextContent("Scheduled matchups");
    expect(preview).toHaveTextContent("66");
    expect(preview).not.toHaveTextContent("Current season version");
    expect(preview).not.toHaveTextContent("expectedVersion");
    expect(preview.querySelector("pre")).toBeNull();
    await view.user.click(screen.getByRole("button", { name: "Confirm schedule generation" }));
    await waitFor(() => expect(requests).toHaveLength(2));
    const expectedCalendar = {
      nhlRegularSeasonStartsAtMs: Date.parse("2026-10-04T07:00:00Z"),
      nhlRegularSeasonEndsAtMs: Date.parse("2027-04-12T07:00:00Z"),
      fantasyPlayoffsStartAtMs: Date.parse("2027-03-15T07:00:00Z"),
      fantasyPlayoffsEndAtMs: Date.parse("2027-04-12T07:00:00Z"),
      firstWeekStartsAtMs: Date.parse("2026-10-05T07:00:00Z"),
      draftTiming: {
        candidateDeadlineAtMs: Date.parse("2026-09-28T07:00:00Z"),
        auctionCreationCutoffMinutes: 60,
      rolloverTimesAtMs: Array.from({ length: 7 }, (_, i) => Date.parse("2026-09-29T07:00:00Z") + i * 86400000),
      },
    };
    expect(requests.map(({ body }) => body)).toEqual([{ ...expectedCalendar, confirmed: false }, { ...expectedCalendar, confirmed: true }]);
    expect(requests[1].headers.get("If-Match")).toBe('"3"');
    expect(requests[1].headers.get("X-CSRF-Token")).toBe("D".repeat(43));
    expect(requests[1].headers.get("Idempotency-Key")).toBeTruthy();
  });

  it.each([
    ["playoff_length", "requires 28 full days for playoffs"],
    ["week_one_outside_season", "change the Candidate Card deadline instead of the NHL calendar"],
  ])("explains the public calendar issue %s without exposing server details", async (calendarIssue, expected) => {
    const prefix = `/api/v1/leagues/${leagueId}/seasons/${seasonId}`;
    const fetchImpl = baseFetch((path) => {
      if (path === `${prefix}/matchup-weeks`) return envelope({ code: "MATCHUP_WEEKS_FOUND", weeks: [], health: health("fresh") });
      if (path === `${prefix}/matchup-schedules`) return new Response(JSON.stringify({ error: {
        code: "MATCHUP_INPUT_INVALID", message: "private server detail", details: { calendarIssue }, requestId: "private-request",
      } }), { status: 400, headers: { "Content-Type": "application/json" } });
      throw new Error(`Unexpected request: ${path}`);
    }, "commissioner");
    const view = renderPage(`/leagues/${leagueId}/commissioner/calendar`, "/leagues/:leagueId/commissioner/:section", <CommissionerCompetitionPage />, fetchImpl);
    await fillScheduleCalendar();
    await view.user.click(await screen.findByRole("button", { name: "Preview schedule generation" }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Check the season calendar.");
    expect(alert).toHaveTextContent(expected);
    expect(alert).not.toHaveTextContent("private");
  });

  it("lets the commissioner choose five rounds, edit final-day times and review the exact timetable", async () => {
    const requests = [];
    const prefix = `/api/v1/leagues/${leagueId}/seasons/${seasonId}`;
    const fetchImpl = baseFetch((path, options) => {
      if (path === `${prefix}/matchup-weeks`) return envelope({ code: "MATCHUP_WEEKS_FOUND", weeks: [], health: health("fresh") });
      if (path === `${prefix}/matchup-schedules`) {
        const body = JSON.parse(options.body); requests.push(body);
        return envelope({ code: "MATCHUP_SCHEDULE_PREVIEWED", preview: { expectedSeasonVersion: 3, participantCount: 4,
          weekCount: 20, matchupCount: 40, byeCount: 0, draftTiming: body.draftTiming } });
      }
      throw new Error(`Unexpected request: ${path}`);
    }, "commissioner");
    const view = renderPage(`/leagues/${leagueId}/commissioner/calendar`, "/leagues/:leagueId/commissioner/:section", <CommissionerCompetitionPage />, fetchImpl);
    await fillScheduleCalendar();
    fireEvent.change(screen.getByLabelText("Candidate Card deadline"), { target: { value: "2026-10-03T12:00" } });
    fireEvent.change(screen.getByLabelText("Total rapid-auction rounds"), { target: { value: "5" } });
    expect(screen.queryByLabelText("Round 6 rolls over")).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Round 4 rolls over"), { target: { value: "2026-10-04T22:00" } });
    await view.user.click(screen.getByRole("button", { name: "Preview schedule generation" }));
    expect(await screen.findByRole("region", { name: "Free Agent Draft timetable" })).toHaveTextContent("5 rapid-auction rounds");
    expect(requests[0].draftTiming.rolloverTimesAtMs[3]).toBe(Date.parse("2026-10-05T05:00:00Z"));
    expect(requests[0].draftTiming.candidateDeadlineAtMs).toBe(Date.parse("2026-10-03T19:00:00Z"));
    fireEvent.change(screen.getByLabelText("Week 1 starts"), { target: { value: "2026-10-06T00:00" } });
    expect(screen.getByLabelText("Candidate Card deadline")).toHaveValue("2026-10-03T12:00");
    expect(screen.getByLabelText("Round 4 rolls over")).toHaveValue("2026-10-04T22:00");
    expect(screen.queryByRole("button", { name: "Confirm schedule generation" })).not.toBeInTheDocument();
    expect(requests).toHaveLength(1);
    fireEvent.change(screen.getByLabelText("Round 4 rolls over"), { target: { value: "2026-10-04T13:00" } });
    expect(screen.getByRole("button", { name: "Preview schedule generation" })).toBeDisabled();
    expect(screen.getByText("Round 4 must end after round 3.")).toBeVisible();
  });

  it("reviews and confirms Goon's one-hour card deadline and independently chosen rollovers", async () => {
    vi.spyOn(Date, "now").mockReturnValue(Date.parse("2026-10-14T06:00:00Z"));
    const goonId = "48e59cfb-b12d-4dfb-ae1a-4d8b3512ef03";
    const requests = [];
    const base = baseFetch((path, options) => {
      if (path.endsWith("/seasons")) return envelope({ code: "LEAGUE_SEASONS_FOUND", leagueId: goonId,
        seasons: [{ id: seasonId, label: "2026-27", nhlSeasonKey: "20262027", status: "active", version: 1,
          regularSeasonStartsAtMs: null, regularSeasonEndsAtMs: null, fantasyPlayoffsStartAtMs: null, fantasyPlayoffsEndAtMs: null }] });
      if (path.endsWith("/matchup-weeks")) return envelope({ code: "MATCHUP_WEEKS_FOUND", weeks: [], health: health("fresh") });
      if (path.endsWith("/matchup-schedules")) {
        const body = JSON.parse(options.body); requests.push(body);
        return envelope(body.confirmed ? { code: "MATCHUP_SCHEDULE_GENERATED", result: { weekCount: 21 } }
          : { code: "MATCHUP_SCHEDULE_PREVIEWED", preview: { expectedSeasonVersion: 1, participantCount: 8,
            weekCount: 21, matchupCount: 84, byeCount: 0, draftTiming: body.draftTiming } });
      }
      throw new Error(`Unexpected request: ${path}`);
    }, "commissioner", [league("commissioner", goonId, "Goon Spoons")]);
    const fetchImpl = async (url, options) => {
      const response = await base(String(url).replace(goonId, leagueId), options);
      return new Response((await response.text()).replaceAll(leagueId, goonId), { status: response.status, headers: response.headers });
    };
    const view = renderPage(`/leagues/${goonId}/commissioner/calendar`, "/leagues/:leagueId/commissioner/:section", <CommissionerCompetitionPage />, fetchImpl);
    await fillScheduleCalendar();
    fireEvent.change(screen.getByLabelText("Week 1 starts"), { target: { value: "2026-10-19T00:00" } });
    fireEvent.change(screen.getByLabelText("Candidate Card deadline"), { target: { value: "2026-10-14T00:00" } });
    fireEvent.change(screen.getByLabelText("Total rapid-auction rounds"), { target: { value: "3" } });
    const dates = ["2026-10-14T20:00", "2026-10-15T21:30", "2026-10-17T19:00"];
    dates.forEach((value, i) => fireEvent.change(screen.getByLabelText(`Round ${i + 1} rolls over`), { target: { value } }));
    expect(requests).toHaveLength(0);
    await view.user.click(screen.getByRole("button", { name: "Preview schedule generation" }));
    expect(await screen.findByRole("region", { name: "Free Agent Draft timetable" })).toHaveTextContent("3 rapid-auction rounds");
    expect(requests[0].draftTiming).toEqual({ candidateDeadlineAtMs: Date.parse("2026-10-14T07:00:00Z"),
      auctionCreationCutoffMinutes: 0, rolloverTimesAtMs: dates.map(value => Date.parse(value + ":00-07:00")) });
    await view.user.click(screen.getByRole("button", { name: "Confirm schedule generation" }));
    await waitFor(() => expect(requests).toHaveLength(2));
    expect(requests[1]).toEqual({ ...requests[0], confirmed: true });
  });

  it("explains schedule prerequisites without exposing internal error details and offers a retry", async () => {
    let scheduleAttempts = 0;
    const prefix = `/api/v1/leagues/${leagueId}/seasons/${seasonId}`;
    const fetchImpl = baseFetch((path) => {
      if (path === `${prefix}/matchup-weeks`) {
        return envelope({
          code: "MATCHUP_WEEKS_FOUND",
          weeks: [],
          health: health("fresh"),
        });
      }
      if (path === `${prefix}/matchup-schedules`) {
        scheduleAttempts += 1;
        return new Response(JSON.stringify({
          error: {
            code: "MATCHUP_CONFLICT",
            message: "The matchup request conflicts with current state.",
            details: { internalReason: "MATCHUP_SCHEDULE_CALENDAR_INVALID" },
            requestId: "request-schedule-secret",
          },
        }), { status: 409, headers: { "Content-Type": "application/json" } });
      }
      throw new Error(`Unexpected request: ${path}`);
    }, "commissioner");
    const view = renderPage(
      `/leagues/${leagueId}/commissioner/calendar`,
      "/leagues/:leagueId/commissioner/:section",
      <CommissionerCompetitionPage />,
      fetchImpl
    );

    await fillScheduleCalendar();
    await view.user.click(await screen.findByRole("button", {
      name: "Preview schedule generation",
    }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("The schedule preview is not ready.");
    expect(alert).toHaveTextContent(/every league team.*NHL regular-season calendar.*Week 1 date/i);
    expect(alert).not.toHaveTextContent("MATCHUP_SCHEDULE_CALENDAR_INVALID");
    expect(alert).not.toHaveTextContent("request-schedule-secret");
    await view.user.click(within(alert).getByRole("button", {
      name: "Try the preview again",
    }));
    await waitFor(() => expect(scheduleAttempts).toBe(2));
  });
});
