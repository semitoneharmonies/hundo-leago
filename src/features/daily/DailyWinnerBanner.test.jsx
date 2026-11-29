import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DailyWinnerBanner } from "./DailyWinnerBanner.jsx";

const winner = { id: "winner", name: "Harbour Lights", points: 41.8, comment: "As if their ego needed another boost." };

describe("Daily winner banner", () => {
  it("shows the server-assigned comment next to its winner with the final score", () => {
    render(<DailyWinnerBanner winners={[winner]}/>);
    const banner = screen.getByRole("status");
    expect(banner).toHaveAttribute("aria-atomic", "true");
    expect(within(banner).getByText("Room winner")).toBeVisible();
    const name = within(banner).getByText(winner.name);
    const comment = within(banner).getByText(winner.comment);
    expect(name).toBeVisible();
    expect(comment).toBeVisible();
    expect(name.nextElementSibling).toBe(comment);
    expect(name.parentElement).toHaveClass("hds-winner-banner__entry");
    expect(within(banner).getByText("41.80 FP")).toBeVisible();
    expect(banner.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });

  it("preserves the assigned comment through new snapshots and remounts without choosing a client line", () => {
    const random = vi.spyOn(Math, "random");
    const view = render(<DailyWinnerBanner winners={[winner]}/>);
    view.rerender(<DailyWinnerBanner winners={[{ ...winner, points: 42.5 }]}/>);
    expect(screen.getByText(winner.comment)).toBeVisible();
    expect(screen.getByText("42.50 FP")).toBeVisible();
    view.unmount();
    render(<DailyWinnerBanner winners={[{ ...winner }]}/>);
    expect(screen.getByText(winner.comment)).toBeVisible();
    expect(random).not.toHaveBeenCalled();
  });

  it("uses the returned comment verbatim when the server sends a different assignment", () => {
    const view = render(<DailyWinnerBanner winners={[winner]}/>);
    const comment = "A saved comment supplied by the server.";
    view.rerender(<DailyWinnerBanner winners={[{ ...winner, comment }]}/>);
    expect(screen.getByText(comment)).toBeVisible();
    expect(screen.queryByText(winner.comment)).not.toBeInTheDocument();
  });

  it("keeps each tied winner beside their own assigned comment", () => {
    const other = { id: "other", name: "Bench Warmers", points: winner.points, comment: "Congratu-fucking-lations." };
    render(<DailyWinnerBanner winners={[winner, other]}/>);
    const banner = screen.getByRole("status");
    expect(within(banner).getByText("Joint winners")).toBeVisible();
    const entries = banner.querySelectorAll(".hds-winner-banner__entry");
    expect(entries).toHaveLength(2);
    for (const [index, assigned] of [winner, other].entries()) {
      expect(within(entries[index]).getByText(assigned.name)).toBeVisible();
      expect(within(entries[index]).getByText(assigned.comment)).toBeVisible();
      expect(entries[index].querySelector("strong").nextElementSibling.textContent).toBe(assigned.comment);
    }
    expect(within(entries[0]).queryByText(other.comment)).not.toBeInTheDocument();
    expect(within(banner).getAllByText("41.80 FP")).toHaveLength(1);
  });

  it("supports a prominent room name and a caller-provided history link", () => {
    render(<DailyWinnerBanner winners={[winner]} roomName="Pacific Ice"><a href="/daily/history?room=pacific">View standings</a></DailyWinnerBanner>);
    const banner = screen.getByRole("status");
    expect(within(banner).getByRole("heading", { name: "Pacific Ice", level: 2 })).toBeVisible();
    const link = within(banner).getByRole("link", { name: "View standings" });
    expect(link).toHaveAttribute("href", "/daily/history?room=pacific");
    expect(link.parentElement).toHaveClass("hds-winner-banner__details");
  });

  it.each([undefined, null, "", "   "])("omits missing legacy comments (%j) without inventing a replacement", comment => {
    render(<DailyWinnerBanner winners={[{ ...winner, comment }]}/>);
    const banner = screen.getByRole("status");
    expect(within(banner).getByText(winner.name)).toBeVisible();
    expect(within(banner).getByText("41.80 FP")).toBeVisible();
    expect(banner.querySelector(".hds-winner-banner__line")).toBeNull();
    expect(banner.querySelector(".hds-winner-banner__details")).toBeNull();
    expect(within(banner).queryByRole("heading")).not.toBeInTheDocument();
  });

  it("renders no winner status for an empty result", () => {
    const view = render(<DailyWinnerBanner winners={[]} roomName="Pacific Ice"/>);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    view.rerender(<DailyWinnerBanner/>);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("disables the decorative shimmer for reduced motion", () => {
    const winnerBannerCss = readFileSync(resolve("src/features/daily/DailyWinnerBanner.css"), "utf8");
    expect(winnerBannerCss).toMatch(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{\s*\.hds-winner-banner::before\s*\{[^}]*animation:\s*none;[^}]*display:\s*none;/);
  });
});
