import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { DailyHistory } from "./DailyHistory.jsx";
import { DailyLeaderboard } from "./DailyLeaderboard.jsx";

const clients = [];
afterEach(() => clients.splice(0).forEach(client => client.clear()));
const member = (id, points) => ({ id, name: id, points, spent: 64, capBonusPercent: 9, capBonusPoints: 2.94,
  statsStatus: "collected", roster: [{ playerId: id + "-player", name: id + " Player", team: "VGK", position: "F", price: 12, points: 6.45, statsStatus: "collected" }] });
const summary = (id, overrides = {}) => ({ id, name: id, date: "2026-11-28", mode: "scheduled", winners: [{ id: "winner", name: "Winner" }], ...overrides });

function setup(Component, respond) {
  const request = vi.fn(async (url, options) => ({ data: await respond(url.replace("/api/v1/daily", ""), options), meta: { serverNowMs: Date.now() } }));
  const session = { user: { id: "viewer" }, httpClient: { request } };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  clients.push(client);
  render(<MemoryRouter><QueryClientProvider client={client}><Component session={session}/></QueryClientProvider></MemoryRouter>);
  return request;
}

describe("Daily lobby history", () => {
  it("loads room details only when expanded, then shows ordered managers and their roster in one table", async () => {
    const request = setup(DailyHistory, path => {
      if (path === "/history?limit=20&offset=0") return { rooms: [summary("Saturday Ice")], totalRooms: 1, nextOffset: null };
      if (path === "/history/Saturday%20Ice") return { room: { id: "Saturday Ice", name: "Saturday Ice", phase: "finished", capBonusRatePercent: .25,
        members: [member("Runner up", 28), member("Winner", 35.64)], winners: [{ id: "Winner" }] } };
      throw new Error("Unexpected read " + path);
    });
    const room = await screen.findByRole("button", { name: "Saturday Ice" });
    expect(request).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("table", { name: /Final standings/ })).not.toBeInTheDocument();
    fireEvent.click(room);
    const standings = await screen.findByRole("table", { name: "Final standings for Saturday Ice" });
    expect(screen.getByRole("link", { name: "Open full results" })).toHaveAttribute("href", "/daily/rooms/Saturday%20Ice");
    expect(within(standings).getAllByRole("button").map(button => button.textContent)).toEqual(["Winner", "Runner up"]);
    expect(standings.querySelectorAll("thead")).toHaveLength(1);
    fireEvent.click(within(standings).getByRole("button", { name: "Winner" }));
    expect(within(standings).getByText("Winner Player")).toBeVisible();
    expect(standings.querySelectorAll("table")).toHaveLength(0);
    expect(within(standings).queryByText(/Roster for/)).not.toBeInTheDocument();
    fireEvent.click(room);
    expect(standings).not.toBeInTheDocument();
    fireEvent.click(room);
    await screen.findByRole("table", { name: "Final standings for Saturday Ice" });
    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.calls.every(([, options]) => !options.method || options.method === "GET")).toBe(true);
  });

  it("paginates without dropping earlier rooms or duplicating an overlapping page and labels practice", async () => {
    const request = setup(DailyHistory, path => path.endsWith("offset=0")
      ? { rooms: [summary("First")], totalRooms: 2, nextOffset: 1 }
      : { rooms: [summary("First"), summary("Practice", { mode: "practice" })], totalRooms: 2, nextOffset: null });
    fireEvent.click(await screen.findByRole("button", { name: "Show more rooms" }));
    await screen.findByRole("button", { name: "PracticePractice" });
    expect(screen.getAllByRole("button", { name: "First" })).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Show more rooms" })).not.toBeInTheDocument();
    expect(request.mock.calls[1][0]).toBe("/api/v1/daily/history?limit=20&offset=1");
  });

  it("can retry a room read without fetching other rosters", async () => {
    let fail = true;
    const request = setup(DailyHistory, path => {
      if (path.includes("?")) return { rooms: [summary("Archive"), summary("Other")], nextOffset: null };
      if (fail) throw new Error("Unavailable");
      return { room: { id: "Archive", name: "Archive", archived: true, phase: "finished", members: [member("Winner", 1)] } };
    });
    fireEvent.click(await screen.findByRole("button", { name: "Archive" }));
    await screen.findByRole("alert");
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByRole("table", { name: "Final standings for Archive" });
    expect(screen.queryByRole("link", { name: "Open full results" })).not.toBeInTheDocument();
    expect(request.mock.calls.some(([url]) => url.endsWith("/history/Other"))).toBe(false);
  });
});

describe("Daily leaderboard", () => {
  const entries = Array.from({ length: 12 }, (_, index) => ({ userId: `user${index}`, username: `Manager ${index}`, wins: 12 - index,
    participations: 20, winPercentage: (12 - index) * 5, averageTeamSalary: 80 + index }));
  it("defaults to wins, limits display to ten and requests both directions for each sortable column", async () => {
    const request = setup(DailyLeaderboard, () => ({ entries, totalParticipants: 12 }));
    await screen.findByText("Manager 0");
    expect(screen.getAllByRole("row")).toHaveLength(11);
    expect(screen.queryByText("Manager 10")).not.toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Wins" })).toHaveAttribute("aria-sort", "descending");
    for (const [label, key] of [["Manager", "username"], ["Played", "participations"], ["Win %", "winPercentage"], ["Avg salary", "averageTeamSalary"], ["Wins", "wins"]]) {
      const firstDirection = key === "username" ? "asc" : "desc";
      fireEvent.click(screen.getByRole("button", { name: `Sort by ${label}` }));
      await waitFor(() => expect(screen.getByRole("columnheader", { name: label })).toHaveAttribute("aria-sort", firstDirection === "asc" ? "ascending" : "descending"));
      await screen.findByText("Manager 0");
      fireEvent.click(screen.getByRole("button", { name: `Sort by ${label}` }));
      const nextDirection = firstDirection === "asc" ? "desc" : "asc";
      await waitFor(() => expect(request.mock.calls.some(([url]) => url.endsWith(`sort=${key}&direction=${nextDirection}`))).toBe(true));
      await screen.findByText("Manager 0");
    }
    expect(request.mock.calls.every(([, options]) => !options.method || options.method === "GET")).toBe(true);
  });

  it("retries an unavailable leaderboard and distinguishes an empty result", async () => {
    let fail = true;
    setup(DailyLeaderboard, () => { if (fail) throw new Error("Unavailable"); return { entries: [], totalParticipants: 0 }; });
    await screen.findByRole("alert");
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByText("The first finished Daily room starts the leaderboard.");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
