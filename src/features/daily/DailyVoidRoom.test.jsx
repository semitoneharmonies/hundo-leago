import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { DailyScoreboard, RoomCard } from "./HundoDailyRoomScreens.jsx";

const member = { id: "manager", name: "Manager", spent: 12, points: 6,
  roster: [{ id: "player", name: "Drafted Skater", team: "VAN", position: "F", price: 12, points: 6 }] };
const room = { id: "void-room", name: "Quiet ice", phase: "void", voidReason: "insufficient_participation",
  date: "2026-11-30", auctionStartsAt: "2026-11-30T18:30:00Z", firstGameAt: "2026-11-30T19:00:00Z",
  memberCount: 1, capacity: 8, commissionerId: member.id, commissionerName: member.name,
  members: [member], winners: [], games: [{ id: "game", awayTeam: "VAN", homeTeam: "SEA" }] };

describe("Daily void rooms", () => {
  it.each([
    ["no players drafted", [{ ...member, roster: [], spent: 0, points: null }]],
    ["only one member", [member]],
    ["only one rostered manager", [member, { id: "other", name: "Other", roster: [], spent: 0, points: null }]],
  ])("explains the authoritative participation reason for %s without showing results", (_label, members) => {
    render(<DailyScoreboard room={{ ...room, members, memberCount: members.length }} viewer={{ id: member.id }}/>);
    const notice = screen.getByRole("status");
    expect(notice).toHaveTextContent("Room voided. At least two managers must each draft a player.");
    expect(notice).toHaveTextContent("No winner was awarded. This room does not count in history or the leaderboard.");
    expect(screen.queryByRole("table", { name: "Manager rankings" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /Final standings|Room standings/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/Room winner|Joint winners|Won by|Tied for first/)).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Your roster" })).toBeVisible();
  });

  it.each([undefined, "legacy_reason"])("keeps an unknown reason %s generic and retains the drafted roster", voidReason => {
    render(<DailyScoreboard room={{ ...room, voidReason, winners: [{ id: member.id, name: member.name, points: 6 }] }} viewer={{ id: member.id }}/>);
    const notice = screen.getByRole("status");
    expect(notice).toHaveTextContent(/^Room voided\. No winner was awarded\. This room does not count in history or the leaderboard\.$/);
    expect(notice).not.toHaveTextContent(/two managers|slate was cancelled/i);
    expect(screen.queryByText("Room winner")).not.toBeInTheDocument();
    expect(within(screen.getByRole("table", { name: "Your roster slots" })).getByText("Drafted Skater")).toBeVisible();
  });

  it("does not infer void status from a single manager when the server still says locked", () => {
    render(<DailyScoreboard room={{ ...room, phase: "locked", voidReason: undefined }} viewer={{ id: member.id }}/>);
    expect(screen.getByRole("table", { name: "Manager rankings" })).toBeVisible();
    expect(screen.queryByText(/Room voided/)).not.toBeInTheDocument();
  });

  it("labels a void lobby card without winner or join claims while keeping its room link", () => {
    render(<MemoryRouter><ul><RoomCard room={{ ...room, winners: [{ id: member.id, name: member.name, points: 6 }] }}/></ul></MemoryRouter>);
    expect(screen.getByText("Room voided")).toBeVisible();
    expect(screen.queryByText(/^Winner/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Join/ })).not.toBeInTheDocument();
    expect(screen.getByText("Joining closed")).toBeVisible();
    expect(screen.getByRole("link", { name: "View room" })).toHaveAttribute("href", "/daily/rooms/void-room");
  });
});
