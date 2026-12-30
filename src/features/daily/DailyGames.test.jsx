import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { DailyScoreboard } from "./HundoDailyRoomScreens.jsx";

const goal = { id: "65", team: "VAN", scorer: "First Scorer", assists: ["One Assist", "Two Assist"],
  period: 1, timeInPeriod: "06:01", awayScore: 1, homeScore: 0 };
const equalizer = { id: "90", team: "SEA", scorer: "Second Scorer", assists: [], period: 2,
  timeInPeriod: "01:22", awayScore: 1, homeScore: 1 };
const live = { status: "live", period: 2, periodType: "REG", timeRemaining: "18:45", awayScore: 1, homeScore: 0, goals: [goal] };
const game = { id: "1", awayTeam: "VAN", homeTeam: "SEA", result: live };
const late = { id: "2", awayTeam: "CGY", homeTeam: "EDM", gameState: "FUT", startsAtMs: Date.parse("2099-12-31T02:30:00Z") };
const viewer = { id: "one" };
const room = { name: "Room", date: "2026-12-29", phase: "locked", members: [{ id: "one", name: "Manager", roster: [], points: 2 }] };
const show = (games, changes) => <MemoryRouter><DailyScoreboard room={{ ...room, games, ...changes }} viewer={viewer}/></MemoryRouter>;
const button = name => screen.getByRole("button", { name });
const click = name => fireEvent.click(button(name));

describe("Daily Games", () => {
  it("keeps the roster and restores the expanded manager when switching views", () => {
    render(show([game, late]));
    expect(button("Standings")).toHaveAttribute("aria-pressed", "true");
    click("Manager (you)");
    click("Games");
    expect(button("Games")).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByRole("table", { name: "Manager rankings" })).toBeNull();
    expect(screen.getByRole("region", { name: "Your roster" })).toBeVisible();
    expect(screen.getByText("7:30 pm PT")).toBeVisible();
    expect(screen.queryByRole("button", { name: /CGY/ })).toBeNull();
    expect(screen.getAllByText("@")).toHaveLength(2);
    const row = button(/VAN 1 at SEA 0/);
    expect(within(row).getByTitle("Away")).toHaveTextContent("VAN");
    expect(within(row).getByTitle("Home")).toHaveTextContent("SEA");
    expect(row).toHaveTextContent("1 @ 0");
    expect(within(row).getByText("Live")).toBeVisible();
    click(/VAN 1 at SEA 0/);
    const log = screen.getByRole("list", { name: "Goals in order" });
    expect(log).toHaveTextContent("First Scorer");
    expect(log).toHaveTextContent("Assists · One Assist, Two Assist");
    expect(log).toHaveTextContent("P1 06:01");
    expect(log).toHaveTextContent("1–0");
    click("Standings");
    expect(button("Manager (you)")).toHaveAttribute("aria-expanded", "true");
    click("Games");
    expect(button(/VAN/)).toHaveAttribute("aria-expanded", "true");
    click(/VAN/);
    expect(screen.queryByText("First Scorer")).toBeNull();
  });

  it("separates only changes of scoring period as the open game updates", () => {
    const view = render(show([game]));
    click("Games");
    click(/VAN 1 at SEA 0/);
    const breaks = () => Array.from(screen.getByRole("list", { name: "Goals in order" }).children,
      row => row.dataset.periodBreak === "true");
    expect(breaks()).toEqual([false]);
    const third = { ...goal, id: "99", period: 2, awayScore: 2, homeScore: 1 };
    const fourth = { ...equalizer, id: "112", period: 3, awayScore: 2, homeScore: 2 };
    view.rerender(show([{ ...game, result: { ...live, period: 3, awayScore: 2, homeScore: 2,
      goals: [goal, equalizer, third, fourth] } }]));
    expect(breaks()).toEqual([false, true, false, true]);
    view.rerender(show([{ ...game, result: { ...live, period: 3, homeScore: 1,
      goals: [goal, { ...equalizer, period: 3 }] } }]));
    expect(breaks()).toEqual([false, true]);
  });

  it("replaces an open log through updates, corrections and a shootout without double-counting", () => {
    const view = render(show([game]));
    const update = (result, changes) => view.rerender(show([{ ...game, result: { ...live, ...result } }], changes));
    click("Games");
    click(/VAN 1 at SEA 0.*P2 · 18:45/);
    update({ homeScore: 1, goals: [goal, equalizer], inIntermission: true }, { live: { status: "stale", updatedAtMs: null } });
    expect(button(/VAN 1 at SEA 1.*INT/)).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Live updates delayed")).toBeVisible();
    expect(screen.getByText("Unassisted")).toBeVisible();
    update({ goals: [goal] });
    expect(screen.queryByText("Second Scorer")).toBeNull();
    update({ awayScore: 2, homeScore: 1, goals: [goal, equalizer], shootoutWinner: "VAN", periodType: "SO", status: "final" },
      { phase: "finished", winners: [{ id: "one", name: "Manager", points: 2 }] });
    expect(button(/VAN 2 at SEA 1.*Final.*SO/)).toHaveAttribute("aria-expanded", "true");
    expect(screen.queryByText("Live")).toBeNull();
    expect(screen.getByText("Room winner")).toBeVisible();
    const rows = within(screen.getByRole("list", { name: "Goals in order" })).getAllByRole("listitem");
    expect(rows).toHaveLength(3);
    expect(rows[2]).toHaveTextContent("Shootout winner");
    expect(rows[2]).toHaveAttribute("data-period-break", "true");
    expect(rows[2]).toHaveTextContent("2–1");
  });

  it("distinguishes zero goals, incomplete logs and missing scores, with one open game at a time", () => {
    render(show([{ ...game, result: { ...live, awayScore: 0, goals: [] } },
      { ...late, result: { ...live, goals: null } }, { id: "3", homeTeam: "BOS", awayTeam: "DET", gameState: "OFF" }]));
    click("Games");
    click(/VAN 0 at SEA 0/);
    expect(screen.getByText("No goals yet.")).toBeVisible();
    click(/CGY/);
    expect(screen.getByText("Goal details are pending.")).toBeVisible();
    expect(button(/VAN/)).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText("Score unavailable")).toBeVisible();
    expect(screen.queryByRole("button", { name: /DET/ })).toBeNull();
  });

  it("does not call a game final based on the room finishing alone", () => {
    render(show([{ ...late, gameState: null }], { phase: "finished" }));
    click("Games");
    expect(screen.getByText("Score unavailable")).toBeVisible();
    expect(screen.queryByText("Final")).toBeNull();
  });

  it("shows overtime and the room's game date, and handles an empty schedule", () => {
    const view = render(show([{ ...game, result: { ...live, status: "final", periodType: "OT", goals: [{ ...goal, period: 4 }] } }]));
    click("Games");
    expect(screen.getByText(/Tuesday, Dec/)).toBeVisible();
    click(/Final.*OT/);
    expect(screen.getByText("06:01").parentElement).toHaveTextContent("OT 06:01");
    view.rerender(show([]));
    expect(screen.getByText("No NHL games in this room.")).toBeVisible();
  });
});
