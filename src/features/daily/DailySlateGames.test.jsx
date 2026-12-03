import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DailySlateGames } from "./DailySlateGames.jsx";

describe("Daily game row", () => {
  it("renders all sixteen games in one list with an optional label and a day-specific accessible name", () => {
    const games = Array.from({ length: 16 }, (_, index) => ({ id: index + 1, awayTeam: "VAN", homeTeam: "SEA", gameState: "FUT", statsCollected: false }));
    render(<DailySlateGames games={games} label={null} ariaLabel="Wednesday games"/>);
    const group = screen.getByRole("group", { name: "Wednesday games" });
    expect(within(group).getAllByRole("list")).toHaveLength(1);
    expect(within(group).getAllByRole("listitem")).toHaveLength(16);
    expect(group.style.getPropertyValue("--hd-game-count")).toBe("16");
    expect(screen.queryByText("Games")).not.toBeInTheDocument();
  });

  it.each([
    ["FUT", false, "upcoming"], ["PRE", false, "upcoming"], [null, false, "upcoming"],
    ["LIVE", false, "awaiting"], ["CRIT", false, "awaiting"],
    ["FINAL", false, "awaiting"], ["OFF", false, "awaiting"],
    ["FINAL", true, "collected"], ["OFF", true, "collected"],
    ["LIVE", true, "awaiting"], ["FUT", true, "upcoming"], ["FINAL", "true", "awaiting"],
  ])("maps %s with collected=%s to %s without guessing collection", (gameState, statsCollected, status) => {
    render(<DailySlateGames games={[{ id: "game", awayTeam: "VAN", homeTeam: "SEA", gameState, statsCollected }]}/>);
    const game = screen.getByRole("listitem");
    expect(game).toHaveAttribute("data-game-status", status);
    expect(game).toHaveAccessibleName("VAN at SEA: " + ({ upcoming: "Upcoming", awaiting: "Stats being collected", collected: "Stats collected" })[status]);
  });

  it("renders nothing when the slate is empty", () => {
    const { container } = render(<DailySlateGames games={[]}/>);
    expect(container).toBeEmptyDOMElement();
  });
});
