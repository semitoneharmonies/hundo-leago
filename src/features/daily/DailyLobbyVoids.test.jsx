import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { DailyPage } from "./DailyPage.jsx";

vi.mock("../session/sessionContext.js", () => ({ useSession: () => ({ status: "authenticated", user: { id: "viewer", displayName: "Viewer" } }) }));
vi.mock("./DailyHeader.jsx", () => ({ DailyHeader: () => null }));
vi.mock("./DailyRoom.jsx", () => ({ DailyRoom: ({ roomId, primary }) => <article aria-label={"Room " + roomId} data-primary={primary}>{roomId}</article> }));
vi.mock("./DailyReminders.jsx", () => ({ DailyReminders: () => null }));
vi.mock("./DailyRecentWinners.jsx", () => ({ DailyRecentWinners: () => null }));
vi.mock("./DailyHistory.jsx", () => ({ DailyHistory: () => null }));
vi.mock("./DailyLeaderboard.jsx", () => ({ DailyLeaderboard: () => null }));
vi.mock("./DailyAudio.jsx", () => ({ DailyAudioProvider: ({ children }) => children, DailyLobbyAudio: () => null, DailySoundToggle: () => null }));

const clients = [];
afterEach(() => { cleanup(); clients.splice(0).forEach(client => client.clear()); });
const room = (phase, date = "2026-11-30") => ({ id: phase, name: phase + " room", phase, date,
  auctionStartsAt: date + "T18:30:00Z", firstGameAt: date + "T19:00:00Z",
  memberCount: 1, capacity: 8, commissionerName: "Host", joined: false, winners: [],
  ...(phase === "void" ? { voidReason: "insufficient_participation" } : {}) });
function show(rooms, roomId) {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
  clients.push(client);
  client.setQueryData(["daily", "viewer", "/rooms"], { rooms, slate: { date: "2026-11-30" },
    slateOptions: [{ day: "today", date: "2026-11-30", status: "open" }] });
  render(<MemoryRouter initialEntries={[roomId ? "/daily/rooms/" + roomId : "/daily"]}><QueryClientProvider client={client}>
    <Routes><Route path="/daily" element={<DailyPage/>}/><Route path="/daily/rooms/:roomId" element={<DailyPage/>}/></Routes>
  </QueryClientProvider></MemoryRouter>);
  return roomId ? screen : within(screen.getByRole("region", { name: "Daily rooms" }));
}

describe("Daily lobby terminal rooms", () => {
  it("keeps an old result projected as void out of open rooms while active phases and creation remain", () => {
    const lobby = show([room("void", "2026-11-29"), room("closed"), room("finished"), room("waiting"), room("auction"), room("locked")]);
    for (const phase of ["void", "closed", "finished"]) expect(lobby.queryByRole("heading", { name: phase + " room" })).not.toBeInTheDocument();
    for (const phase of ["waiting", "auction", "locked"]) expect(lobby.getByRole("heading", { name: phase + " room" })).toBeVisible();
    expect(lobby.getByRole("link", { name: "Open A Room" })).toHaveAttribute("href", "/daily/create");
    expect(lobby.getAllByRole("link", { name: /View room|Watch auction/ })).toHaveLength(3);
  });

  it("shows the empty lobby and creation action when every returned room is terminal", () => {
    const lobby = show([room("void", "2026-11-29"), room("closed"), room("finished")]);
    expect(lobby.getByText("No rooms are open yet. Open a room to get started.")).toBeVisible();
    expect(lobby.queryByRole("list")).not.toBeInTheDocument();
    expect(lobby.getByRole("link", { name: "Open A Room" })).toHaveAttribute("href", "/daily/create");
  });

  it.each(["auction", "void"])("does not stack terminal rooms while preserving the direct %s room route", roomId => {
    show([room("void", "2026-11-29"), room("closed"), room("auction"), room("waiting")]
      .map(value => ({ ...value, joined: true })), roomId);
    expect(screen.getByRole("article", { name: "Room " + roomId })).toHaveAttribute("data-primary", "true");
    if (roomId === "auction") {
      expect(screen.getByRole("article", { name: "Room auction" })).toBeVisible();
      expect(screen.getByRole("article", { name: "Room waiting" })).toBeVisible();
    }
    expect(screen.queryByRole("article", { name: "Room closed" })).not.toBeInTheDocument();
    if (roomId !== "void") expect(screen.queryByRole("article", { name: "Room void" })).not.toBeInTheDocument();
    expect(screen.getAllByRole("article")).toHaveLength(roomId === "void" ? 1 : 2);
  });
});
