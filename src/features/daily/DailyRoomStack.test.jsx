import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { DailyPage } from "./DailyPage.jsx";
import { DailyLobbyScreen } from "./HundoDailyRoomScreens.jsx";

vi.mock("../session/sessionContext.js", () => ({ useSession: () => ({ status: "authenticated", user: { id: "viewer" } }) }));
vi.mock("./DailyHeader.jsx", () => ({ DailyHeader: () => null }));
vi.mock("./DailyRoom.jsx", () => ({ DailyRoom: ({ roomId, primary }) => <article aria-label={roomId} data-primary={primary}/> }));
vi.mock("./DailyReminders.jsx", () => ({ DailyReminders: () => null }));
vi.mock("./DailyRecentWinners.jsx", () => ({ DailyRecentWinners: () => null }));
vi.mock("./DailyHistory.jsx", () => ({ DailyHistory: () => null }));
vi.mock("./DailyLeaderboard.jsx", () => ({ DailyLeaderboard: () => null }));
vi.mock("./DailyAudio.jsx", () => ({ DailyAudioProvider: ({ children }) => children, DailyLobbyAudio: () => null, DailySoundToggle: () => null }));
vi.mock("./HundoDailyRoomScreens.jsx", () => ({ DailyLobbyScreen: vi.fn(() => null), DailyCreateScreen: () => null }));

const clients = [];
afterEach(() => { cleanup(); clients.splice(0).forEach(client => client.clear()); vi.clearAllMocks(); });
const room = (id, auctionStartsAt, changes = {}) => ({ id, name: id, auctionStartsAt, date: "2026-12-03", phase: "waiting", joined: true, ...changes });
const earlier = room("earlier", "2026-12-03T06:30:00Z");
const selected = room("selected", "2026-12-03T07:30:00Z");
const later = room("later", "2026-12-03T20:30:00Z");
function show(rooms, selectedRoom = selected, extra = {}, roomId = selectedRoom.id) {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
  clients.push(client);
  client.setQueryData(["daily", "viewer", "/rooms"], { rooms, slateOptions: [{ day: "today", date: "2026-12-02", status: "open" }], ...extra });
  if (roomId) client.setQueryData(["daily", "viewer", "/rooms/" + roomId], { room: selectedRoom });
  render(<MemoryRouter initialEntries={[roomId ? "/daily/rooms/" + roomId : "/daily"]}><QueryClientProvider client={client}>
    <Routes><Route path="/daily" element={<DailyPage/>}/><Route path="/daily/rooms/:roomId" element={<DailyPage/>}/></Routes>
  </QueryClientProvider></MemoryRouter>);
}

describe("Daily joined-room stack", () => {
  it("orders joined rooms by auction start without pinning the clicked room and divides Pacific auction days", () => {
    show([later, room("spectator", "2026-12-03T05:30:00Z", { joined: false }), selected, earlier,
      room("closed", "2026-12-03T05:00:00Z", { phase: "closed" }), room("void", "2026-12-03T05:00:00Z", { phase: "void" })]);
    expect(screen.getAllByRole("article").map(element => element.getAttribute("aria-label"))).toEqual(["earlier", "selected", "later"]);
    expect(screen.getByRole("article", { name: "selected" })).toHaveAttribute("data-primary", "true");
    expect(screen.getByRole("article", { name: "earlier" })).toHaveAttribute("data-primary", "false");
    const dividers = screen.getAllByRole("separator");
    expect(dividers.map(element => element.querySelector("time").dateTime)).toEqual(["2026-12-02", "2026-12-03"]);
    expect(dividers[0].compareDocumentPosition(screen.getByRole("article", { name: "earlier" })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole("article", { name: "earlier" }).compareDocumentPosition(dividers[1]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("uses refreshed membership for a just-joined selected room before the lobby refresh completes", () => {
    show([later, { ...selected, joined: false }, earlier]);
    expect(screen.getAllByRole("article").map(element => element.getAttribute("aria-label"))).toEqual(["earlier", "selected", "later"]);
  });

  it("keeps an unjoined direct view standalone even if the lobby has stale membership", () => {
    show([selected, earlier], { ...selected, joined: false });
    expect(screen.getAllByRole("article")).toHaveLength(1);
    expect(screen.getByRole("article", { name: "selected" })).toHaveAttribute("data-primary", "true");
  });

  it("preserves a selected historical room absent from the current lobby as a standalone view", () => {
    const historical = room("historical", "2026-12-01T20:00:00Z", { date: "2026-12-01", phase: "finished" });
    show([earlier, later], historical);
    expect(screen.getAllByRole("article")).toHaveLength(1);
    expect(screen.getByRole("article", { name: "historical" })).toBeVisible();
  });

  it.each(["void", "closed"])("keeps a direct %s view standalone", phase => {
    show([earlier, later], { ...selected, phase });
    expect(screen.getAllByRole("article")).toHaveLength(1);
  });

  it("passes full day schedules to the lobby without changing creation options", () => {
    const slateOptions = [{ day: "today", date: "2026-12-02", games: [{ id: "future-game" }] }];
    const roomSchedules = [{ date: "2026-12-01", games: [{ id: "ongoing-game" }] }];
    show([], selected, { slateOptions, roomSchedules }, null);
    expect(DailyLobbyScreen.mock.calls[0][0].slateOptions).toEqual([...slateOptions, ...roomSchedules]);
    expect(slateOptions).toHaveLength(1);
  });
});
