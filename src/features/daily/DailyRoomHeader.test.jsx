import { cleanup, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DailyRoom } from "./DailyRoom.jsx";

vi.mock("./dailyApi.js", async importOriginal => ({ ...(await importOriginal()),
  dailyNow: () => Date.parse("2026-11-29T18:00:00Z"),
}));
vi.mock("./DailyAuctionBoard.jsx", () => ({ AuctionBoard: () => <div>Auction controls</div> }));
vi.mock("./DailyChat.jsx", () => ({ DailyChat: () => null }));
vi.mock("./HundoDailyRoomScreens.jsx", () => ({ DailyScoreboard: () => <div>Final standings</div> }));

const clients = [];
afterEach(() => { cleanup(); clients.splice(0).forEach(client => client.clear()); });
const base = { id: "room", name: "Sunday ice", phase: "waiting", joined: true,
  auctionStartsAt: "2026-11-29T18:30:00Z", auctionEndsAt: "2026-11-29T19:00:00Z", firstGameAt: "2026-11-29T19:00:00Z",
  memberCount: 2, capacity: 8, commissionerId: "host", commissionerName: "Host", capBonusRatePercent: 0.25,
  members: [{ id: "host", name: "Host" }, { id: "guest", name: "Guest" }],
  games: [{ id: "game", awayTeam: "VAN", homeTeam: "SEA" }], rules: { minBid: 1 },
};
function show(changes = {}) {
  const room = { ...base, ...changes };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  clients.push(client);
  client.setQueryData(["daily", "host", "/rooms/room"], { room });
  return render(<MemoryRouter><QueryClientProvider client={client}>
    <DailyRoom session={{ user: { id: "host" } }} roomId="room" primary />
  </QueryClientProvider></MemoryRouter>);
}

describe("compact waiting and auction room header", () => {
  it.each(["waiting", "auction"])("keeps %s identity, countdown and timing together above the games strip", phase => {
    const { container } = show({ phase });
    const header = container.querySelector(".hd-room-bar");
    expect(within(header).getByRole("heading", { name: "Sunday ice" })).toBeVisible();
    expect(header).toHaveTextContent("Commish Host");
    expect(header).toHaveTextContent("2/8 managers");
    expect(header).toHaveTextContent(phase === "waiting" ? "Opens in" : "Ends in");
    expect(header).toHaveTextContent("Cap savings bonus 0.25%per $1 saved");
    const schedule = within(header).getByRole("group", { name: "Auction schedule" });
    expect(schedule).toHaveTextContent("Auction: Sunday - 11:30am PT");
    expect(schedule).toHaveTextContent("Puck Drop: Sunday - 12:00pm PT");
    expect([...schedule.querySelectorAll("time")].map(time => time.dateTime)).toEqual([base.auctionStartsAt, base.firstGameAt]);
    const games = screen.getByRole("group", { name: "Games in this room’s slate" });
    expect(header.nextElementSibling).toContainElement(games);
    expect(games).toHaveTextContent(/VAN\s*@\s*SEA/);
    expect(container.querySelector(".hd-waiting")).toBeNull();
    expect(screen.queryByText(/Auction opens|Rosters lock|Reminder 10 minutes|Cap bonus:/)).not.toBeInTheDocument();
  });

  it("labels the auction and puck drop on their own weekday across midnight", () => {
    show({ auctionStartsAt: "2026-11-30T06:45:00Z", auctionEndsAt: "2026-11-30T07:15:00Z", firstGameAt: "2026-11-30T07:30:00Z" });
    const schedule = screen.getByRole("group", { name: "Auction schedule" });
    expect(schedule).toHaveTextContent("Auction: Sunday - 11:45pm PT");
    expect(schedule).toHaveTextContent("Puck Drop: Monday - 12:30am PT");
  });

  it("keeps practice auction timing separate from earlier puck drop and retains the roster-lock explanation", () => {
    show({ mode: "practice", phase: "auction", auctionStartsAt: "2026-11-30T06:45:00Z", auctionEndsAt: "2026-11-30T07:15:00Z" });
    const schedule = screen.getByRole("group", { name: "Auction schedule" });
    expect(schedule).toHaveTextContent("Auction: Sunday - 11:45pm PT");
    expect(schedule).toHaveTextContent("Puck Drop: Sunday - 12:00pm PT");
    expect(screen.getByText("Practice auction ends")).toBeVisible();
    expect(screen.getByText(/Practice scoring includes stats from the full day/)).toBeVisible();
  });

  it("leaves final screens without auction schedule or an opening slot", () => {
    const { container } = show({ phase: "finished", winners: [] });
    expect(screen.getByText("Final standings")).toBeVisible();
    expect(container.querySelector(".hd-room-status")).toHaveTextContent("Final");
    expect(screen.queryByRole("group", { name: "Auction schedule" })).not.toBeInTheDocument();
    expect(container.querySelector(".hd-opening-slot")).toBeNull();
    expect(container.querySelector(".hd-room-slate")).toBeNull();
  });
});
