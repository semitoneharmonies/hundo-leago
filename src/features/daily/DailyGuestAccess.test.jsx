import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { SessionContext } from "../session/sessionContext.js";
import { createHttpClient } from "../../shared/api/httpClient.js";
import { DailyPage } from "./DailyPage.jsx";

vi.mock("./DailyHeader.jsx", () => ({ DailyHeader: () => null }));
vi.mock("./DailyAudio.jsx", () => ({ DailyAudioProvider: ({ children }) => children, DailyLobbyAudio: () => null, DailySoundToggle: () => null }));
vi.mock("./DailyAuctionBoard.jsx", () => ({ AuctionBoard: () => null }));
vi.mock("./DailyAuctionOpeningBanner.jsx", () => ({ DailyAuctionOpeningBanner: () => null }));
vi.mock("./DailyChat.jsx", () => ({ DailyChat: () => null }));

let client;
afterEach(() => { cleanup(); client.clear(); vi.unstubAllGlobals(); });

function mount({ existing = false, account = false, path = "/daily/rooms/one" } = {}) {
  const apiOrigin = "https://api.example.test";
  const guest = { user: { id: "daily-guest:123", displayName: "Mia (Guest)" }, csrfToken: "in-memory" };
  const room = { id: "one", name: "First game", phase: "waiting", date: "2030-10-01",
    auctionStartsAt: "2030-10-01T23:00:00Z", firstGameAt: "2030-10-01T23:30:00Z", members: [],
    memberCount: 1, capacity: 2, joined: false, commissionerName: "Host" };
  const replies = { "/rooms?compactStarts=1": { rooms: [room] }, "/reminders": { reminders: [] },
    "/rooms/one": { room }, "/rooms/one/join": { room: { ...room, joined: true } } };
  const calls = [];
  const fetchMock = vi.fn(async (url, options) => {
    const route = url.slice(apiOrigin.length);
    calls.push({ route, ...options, body: options.body && JSON.parse(options.body) });
    const data = route === "/api/v1/daily/guest/session"
      ? (options.method === "POST" || (options.method === "GET" && existing)) ? guest : { user: null }
      : replies[route.replace(account ? "/api/v1/daily" : "/api/v1/daily/guest", "")];
    return new Response(JSON.stringify({ data, meta: { requestId: "test", serverNowMs: Date.now() } }));
  });
  vi.stubGlobal("fetch", fetchMock);
  const session = { status: account ? "authenticated" : "unauthenticated", user: account ? { id: "account" } : null,
    httpClient: createHttpClient({ apiOrigin, getCsrfToken: () => "account-csrf" }) };
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<MemoryRouter initialEntries={[path]}><QueryClientProvider client={client}><SessionContext.Provider value={session}>
    <Routes><Route path="/daily/rooms/:roomId" element={<DailyPage/>}/>
      <Route path="/daily/profile" element={<DailyPage screen="profile"/>}/></Routes>
  </SessionContext.Provider></QueryClientProvider></MemoryRouter>);
  return calls;
}

it("keeps an invited room, plays under a chosen name, and uses guest-only credentials until sign-out", async () => {
  const calls = mount();
  expect(screen.getByRole("link", { name: "Sign in or create an account" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Play as a guest" })).toBeDisabled();
  expect(screen.getByText(/won’t count on the leaderboard/)).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Guest name"), { target: { value: " Mia " } });
  const start = screen.getByRole("button", { name: "Play as a guest" });
  await waitFor(() => expect(start).toBeEnabled());
  fireEvent.click(start);
  expect(await screen.findByText("Mia (Guest)")).toBeVisible();
  expect(calls.find(call => call.method === "POST").body).toEqual({ name: "Mia" });
  fireEvent.click(await screen.findByRole("button", { name: "Join room" }));
  await waitFor(() => expect(calls.some(call => call.route.endsWith("/rooms/one/join"))).toBe(true));
  expect(calls.find(call => call.route.endsWith("/join")).headers.get("X-CSRF-Token")).toBe("in-memory");
  expect(calls.every(call => call.route.startsWith("/api/v1/daily/guest/") && call.credentials === "include")).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Leave guest mode" }));
  fireEvent.click(screen.getByRole("button", { name: "End session" }));
  expect(await screen.findByLabelText("Guest name")).toBeVisible();
  expect(calls.find(call => call.method === "DELETE").headers.get("X-CSRF-Token")).toBe("in-memory");
  expect(client.getQueryData(["daily", "daily-guest:123", "/rooms/one"])).toBeUndefined();
});

it("resumes a guest without creating a second identity", async () => {
  const calls = mount({ existing: true });
  expect(await screen.findByRole("button", { name: "Join room" })).toBeEnabled();
  expect(calls.every(call => call.method === "GET")).toBe(true);
});

it("keeps a signed-in player on their real account", async () => {
  const calls = mount({ account: true });
  expect(await screen.findByRole("button", { name: "Join room" })).toBeEnabled();
  expect(calls.every(call => !call.route.includes("/guest"))).toBe(true);
});

it("keeps profile settings account-only", () => {
  const calls = mount({ path: "/daily/profile" });
  expect(screen.queryByLabelText("Guest name")).toBeNull();
  expect(calls).toHaveLength(0);
});
