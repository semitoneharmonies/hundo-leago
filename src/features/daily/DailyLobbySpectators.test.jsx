import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { DailyLobbyScreen, RoomCard } from "./HundoDailyRoomScreens.jsx";

const makeRoom = (id, date, changes = {}) => ({ id, name: id, date, firstGameAt: date + "T23:00:00Z",
  auctionStartsAt: "2026-11-24T20:00:00Z", capacity: 4, memberCount: 4, phase: "auction", joined: false,
  commissionerName: "Host", ...changes });
function LocationProbe() { return <output aria-label="Current route">{useLocation().pathname}</output>; }

describe("Daily slate groups and spectator links", () => {
  it.each([["empty", []], ["populated", [makeRoom("Available room", "2026-11-25")]]])("keeps Open A Room in the Rooms header before %s content", (_state, rooms) => {
    render(<MemoryRouter><DailyLobbyScreen rooms={rooms} viewer={{ id: "me" }} onJoin={vi.fn()}/></MemoryRouter>);
    const lobby = screen.getByRole("region", { name: "Daily rooms" });
    const heading = within(lobby).getByRole("heading", { name: "Rooms", level: 1 });
    const create = within(lobby).getByRole("link", { name: "Open A Room" });
    expect(create).toHaveAttribute("href", "/daily/create");
    expect(heading.closest("header")).toContainElement(create);
    const content = rooms.length ? within(lobby).getByRole("heading", { name: "Available room", level: 3 })
      : within(lobby).getByText("No rooms are open yet. Open a room to get started.");
    expect(create.compareDocumentPosition(content) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("groups by the NHL slate date, keeping incoming order within each day even for auctions the night before", () => {
    const rooms = [makeRoom("Wednesday newer", "2026-11-25"), makeRoom("Tuesday", "2026-11-24"),
      makeRoom("Wednesday joined", "2026-11-25", { joined: true })];
    render(<MemoryRouter><DailyLobbyScreen rooms={rooms} viewer={{ id: "me" }} onJoin={vi.fn()}/></MemoryRouter>);
    expect(screen.getAllByRole("heading", { level: 2 }).map(el => el.textContent)).toEqual([
      "Tuesday, Nov 24", "Wednesday, Nov 25",
    ]);
    const wednesday = screen.getByRole("region", { name: "Wednesday, Nov 25 games" });
    expect(within(wednesday).getAllByRole("heading", { level: 3 }).map(el => el.textContent)).toEqual(["Wednesday newer", "Wednesday joined"]);
    expect(within(wednesday).getByText("Your room")).toBeVisible();
    expect(within(screen.getByRole("heading", { name: "Wednesday newer" }).closest("li")).getByRole("link", { name: "View room" })).toHaveAttribute("href", "/daily/rooms/Wednesday%20newer");
  });

  it.each(["waiting", "auction", "locked", "finished"])("lets a nonmember view a full %s room without a join action", phase => {
    const onJoin = vi.fn();
    render(<MemoryRouter><RoomCard room={makeRoom("full-room", "2026-11-25", { phase })} viewer={{ id: "viewer" }} onJoin={onJoin}/></MemoryRouter>);
    expect(screen.getByRole("link", { name: "View room" })).toHaveAttribute("href", "/daily/rooms/full-room");
    expect(screen.queryByRole("button", { name: /Join/ })).not.toBeInTheDocument();
    expect(onJoin).not.toHaveBeenCalled();
  });

  it("offers joining and watching separately when a seat is available", () => {
    render(<MemoryRouter><RoomCard room={makeRoom("open-room", "2026-11-25", { memberCount: 1 })} viewer={{ id: "viewer" }} onJoin={vi.fn()}/></MemoryRouter>);
    expect(screen.getByRole("button", { name: "Join open-room" })).toBeEnabled();
    expect(screen.getByRole("link", { name: "View room" })).toBeVisible();
  });

  it("shows all managers on hover, focus and tap without joining or navigating", () => {
    const members = Array.from({ length: 16 }, (_, index) => ({ id: String(index), name: "Manager " + (index + 1) }));
    const onJoin = vi.fn();
    render(<MemoryRouter><RoomCard room={makeRoom("Busy room", "2026-11-25", { members, memberCount: 16, capacity: 20 })} onJoin={onJoin}/><LocationProbe/></MemoryRouter>);
    const count = screen.getByRole("button", { name: "16 of 20 managers" });
    fireEvent.mouseEnter(count.parentElement);
    expect(within(screen.getByRole("tooltip")).getAllByRole("listitem")).toHaveLength(16);
    expect(screen.getByRole("tooltip")).toHaveTextContent("Manager 16");
    fireEvent.mouseLeave(count.parentElement);
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    fireEvent.click(count);
    expect(screen.getByRole("tooltip")).toBeVisible();
    expect(screen.getByLabelText("Current route")).toHaveTextContent("/");
    expect(onJoin).not.toHaveBeenCalled();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    act(() => count.focus());
    fireEvent.mouseLeave(count.parentElement);
    expect(screen.getByRole("tooltip")).toBeVisible();
    fireEvent.keyDown(count, { key: "Escape" });
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("keeps joining separate from the named native room link", () => {
    const onJoin = vi.fn();
    render(<MemoryRouter><RoomCard room={makeRoom("Open room", "2026-11-25", { memberCount: 1 })} onJoin={onJoin}/><LocationProbe/></MemoryRouter>);
    fireEvent.click(screen.getByRole("button", { name: "Join Open room" }));
    expect(onJoin).toHaveBeenCalledWith("Open room");
    expect(screen.getByLabelText("Current route")).toHaveTextContent("/");
    const link = screen.getByRole("link", { name: "View room" });
    expect(link).toHaveAccessibleDescription("Open room");
    fireEvent.click(link);
    expect(screen.getByLabelText("Current route")).toHaveTextContent("/daily/rooms/Open%20room");
  });

  it("shows each day's schedule beside the date instead of an empty games label", () => {
    const games = [{ id: "g1", awayTeam: "VAN", homeTeam: "SEA", gameState: "FUT", statsCollected: false }];
    render(<MemoryRouter><DailyLobbyScreen rooms={[makeRoom("Room", "2026-11-25")]} slateOptions={[{ date: "2026-11-25", games }]} onJoin={vi.fn()}/></MemoryRouter>);
    const day = screen.getByRole("region", { name: "Wednesday, Nov 25 games" });
    expect(within(day).getByRole("group", { name: "Wednesday, Nov 25 NHL games" })).toHaveTextContent(/VAN\s*@\s*SEA/);
    expect(within(day).getByRole("heading", { level: 2 })).toHaveTextContent("Wednesday, Nov 25");
  });
});
