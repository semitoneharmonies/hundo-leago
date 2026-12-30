import { fireEvent, screen } from "@testing-library/react";
import { Route, Routes, useLocation } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { createDesktopNavigationFixture } from "../../test/desktopNavigationFixture.js";
import { renderWithProviders } from "../../test/render.jsx";
import { LeagueDashboard } from "../leagues/LeagueDashboard.jsx";
import { SessionContext } from "../session/sessionContext.js";
import { LeagueMatchupsPage } from "./CompetitionPages.jsx";
import { validateNhlGames } from "./nhlGamesQuery.js";

const now = Date.parse("2026-12-30T02:00:00Z");
const upcoming = { id: "2026020001", awayTeam: "SEA", homeTeam: "VAN", gameState: "FUT", startsAtMs: now + 3600000 };
const live = {
  id: "2026020002", awayTeam: "EDM", homeTeam: "CGY", gameState: "LIVE", startsAtMs: now - 3600000,
  result: {
    status: "live", updatedAtMs: now, awayScore: 1, homeScore: 0, period: 2, periodType: "REG",
    timeRemaining: "07:54", inIntermission: false, shootoutWinner: null,
    goals: [{ id: "12", team: "EDM", scorer: "Test Scorer", assists: ["Test Assist"], period: 1,
      timeInPeriod: "07:43", awayScore: 1, homeScore: 0 }],
  },
};
const slate = { date: "2026-12-29", status: "available", updatedAtMs: now, games: [upcoming, live] };

function Location() {
  return <output data-testid="query">{useLocation().search}</output>;
}

function setup(suffix, data = slate) {
  const { client, session, teams, leagues: [league], weeks: [week] } = createDesktopNavigationFixture();
  const path = "/leagues/" + league.id;
  const original = client.request;
  const gamesRequest = vi.fn(async options => {
    options.validateData(data);
    return { data };
  });
  client.request = (url, options) => url === "/api/v1" + path + "/nhl-games" ? gamesRequest(options) : original(url, options);
  const selection = "?season=" + week.seasonId + "&week=" + week.id + "&matchup=" + week.matchups[1].id;
  renderWithProviders(<SessionContext.Provider value={session}>
    <Location/>
    <Routes>
      <Route path="/leagues/:leagueId" element={<LeagueDashboard league={league} session={session}
        teams={teams.filter(team => team.leagueId === league.id)}/>}/>
      <Route path="/leagues/:leagueId/matchups" element={<LeagueMatchupsPage/>}/>
    </Routes>
  </SessionContext.Provider>, {
    config: { appEnv: "local", apiOrigin: "http://localhost:4000", socketOrigin: "http://localhost:4000", buildId: null },
    initialEntries: [path + (suffix ?? "/matchups" + selection)],
  });
  return { path, selection, gamesRequest };
}

describe("league NHL games", () => {
  it("links from the dashboard to the selected game with the goal list already cached", async () => {
    const { path, gamesRequest } = setup("");
    const gamesButton = await screen.findByRole("button", { name: "NHL Games" });
    expect(gamesRequest).not.toHaveBeenCalled();
    fireEvent.click(gamesButton);
    const link = await screen.findByRole("link", { name: /EDM 1 at CGY 0/ });
    expect(link).toHaveAttribute("href", path + "/matchups?view=games&game=" + live.id);
    expect(screen.queryByRole("button", { name: /EDM 1 at CGY 0/ })).toBeNull();
    expect(screen.queryByText("Test Scorer")).toBeNull();
    expect(screen.queryByText("All matchups")).toBeNull();
    fireEvent.click(link);
    expect(await screen.findByText("Test Scorer")).toBeVisible();
    expect(screen.getByRole("button", { name: /EDM 1 at CGY 0/ })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("button", { name: /SEA at VAN/ })).toHaveAttribute("aria-expanded", "false");
    expect(gamesRequest).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ authenticated: true }));
    fireEvent.click(screen.getByRole("link", { name: "Back to dashboard" }));
    expect(await screen.findByRole("link", { name: /EDM 1 at CGY 0/ })).toBeVisible();
    expect(screen.queryByText("Test Scorer")).toBeNull();
  });

  it("switches between games and returns to the selected fantasy matchup", async () => {
    const { selection, gamesRequest } = setup();
    fireEvent.click(await screen.findByRole("button", { name: "NHL Games" }));
    fireEvent.click(await screen.findByRole("button", { name: /SEA at VAN/ }));
    expect(screen.getByText(/Goals will appear here after puck drop/)).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: /EDM 1 at CGY 0/ }));
    expect(screen.queryByText(/after puck drop/)).toBeNull();
    expect(screen.getByText("Test Scorer")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Matchups" }));
    expect(screen.getByTestId("query").textContent).toBe(selection);
    expect(screen.queryByText("Test Scorer")).toBeNull();
    expect(gamesRequest).toHaveBeenCalledTimes(1);
  });

  it("handles stale scores, an expired link and missing results", async () => {
    setup("/matchups?view=games&game=2026020999", { ...slate, status: "stale", games: [{ ...live, result: null }] });
    expect(await screen.findByText(/no longer on today/)).toBeVisible();
    expect(screen.getByText(/updates are delayed/)).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: /EDM at CGY.*Score pending/ }));
    expect(screen.getByText("Goal details are unavailable.")).toBeVisible();
  });

  it.each([["available", "No NHL games scheduled today."], ["unavailable", /temporarily unavailable/]])(
    "distinguishes empty and unavailable schedules (%s)", async (status, message) => {
      setup("/matchups?view=games", { ...slate, status, games: [] });
      expect(await screen.findByText(message)).toBeVisible();
    }
  );

  it("rejects ambiguous game links and goals that disagree with the score", () => {
    expect(() => validateNhlGames({ ...slate, games: [live, live] })).toThrow();
    expect(() => validateNhlGames({ ...slate, games: [{ ...live, result: { ...live.result, homeScore: 1 } }] })).toThrow();
  });
});
