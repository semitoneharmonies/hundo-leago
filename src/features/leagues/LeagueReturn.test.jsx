import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Link, MemoryRouter, Route, Routes, useParams } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SessionContext } from "../session/sessionContext.js";
import { DailyHeader } from "../daily/DailyHeader.jsx";
import { readLastLeaguePreference, rememberEntryPreference } from "../accounts/entryPreference.js";
import { useRememberEntryContext } from "../accounts/useRememberEntryContext.js";
import { LeagueSelectionPage } from "./LeaguePages.jsx";

vi.mock("../../components/QuoteTicker.jsx", () => ({ default: () => null }));

const leagues = ["league-a", "league-b"].map(id => ({
  id, name: id, membership: { effectiveAuthority: "manager" },
}));
const clients = [];
beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal("matchMedia", vi.fn(query => ({
    matches: query === "(prefers-reduced-motion: reduce)",
    addEventListener: vi.fn(), removeEventListener: vi.fn(),
  })));
});
afterEach(() => {
  clients.splice(0).forEach(client => client.clear());
  localStorage.clear();
  vi.unstubAllGlobals();
});

function Dashboard() {
  const { leagueId } = useParams();
  return <><h1>{leagueId} dashboard</h1><Link to="/daily">Visit Daily</Link>
    <Link to="/leagues/league-b/teams/a-team/roster">View league B roster</Link></>;
}

function renderReturn({ entry = "/daily", userId = "alice", visibleLeagues = leagues, leagueRequest } = {}) {
  const request = vi.fn(async path => {
    if (path === "/api/v1/leagues") return leagueRequest ? leagueRequest() : { data: { leagues: visibleLeagues } };
    if (path === "/api/v1/admin/users") throw new Error("Administrator access unavailable");
    return { data: { notifications: [], unreadCount: 0, page: { nextCursor: null } }, meta: { serverNowMs: Date.now() } };
  });
  const session = { status: "authenticated", user: { id: userId, displayName: userId }, httpClient: { request } };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  clients.push(client);
  function Pages() {
    useRememberEntryContext();
    return <Routes>
      <Route path="/daily" element={<DailyHeader />} />
      <Route path="/leagues" element={<LeagueSelectionPage />} />
      <Route path="/leagues/:leagueId/*" element={<Dashboard />} />
    </Routes>;
  }
  render(<QueryClientProvider client={client}><SessionContext.Provider value={session}>
    <MemoryRouter initialEntries={[entry]}><Pages /></MemoryRouter>
  </SessionContext.Provider></QueryClientProvider>);
  return request;
}

describe("Daily return to Leago", () => {
  it("returns to the last league dashboard after visiting two different leagues", async () => {
    const request = renderReturn({ entry: "/leagues/league-a" });
    await waitFor(() => expect(readLastLeaguePreference("alice")).toBe("league-a"));
    fireEvent.click(screen.getByRole("link", { name: "Visit Daily" }));
    fireEvent.click(screen.getByRole("link", { name: "Switch to Hundo Leago" }));
    expect(await screen.findByRole("heading", { name: "league-a dashboard" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("link", { name: "View league B roster" }));
    await waitFor(() => expect(readLastLeaguePreference("alice")).toBe("league-b"));
    fireEvent.click(screen.getByRole("link", { name: "Visit Daily" }));
    fireEvent.click(screen.getByRole("link", { name: "Switch to Hundo Leago" }));
    expect(await screen.findByRole("heading", { name: "league-b dashboard" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Your leagues" })).not.toBeInTheDocument();
    expect(request.mock.calls.every(([, options]) => !options?.method || options.method === "GET")).toBe(true);
  });

  it("waits for access without flashing the chooser when the switch is clicked immediately", async () => {
    rememberEntryPreference("alice", { product: "leago", leagueId: "league-b" });
    let finish;
    const pending = new Promise(resolve => { finish = resolve; });
    renderReturn({ leagueRequest: () => pending });
    fireEvent.click(screen.getByRole("link", { name: "Switch to Hundo Leago" }));
    expect(await screen.findByText("Opening your dashboard…")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Your leagues" })).not.toBeInTheDocument();
    finish({ data: { leagues } });
    expect(await screen.findByRole("heading", { name: "league-b dashboard" })).toBeInTheDocument();
  });

  it("does not reuse another account's saved league or the old shared preference", async () => {
    rememberEntryPreference("alice", { product: "leago", leagueId: "league-b" });
    localStorage.setItem("hundo:league-preference:v1", "league-b");
    renderReturn({ userId: "bob" });
    fireEvent.click(screen.getByRole("link", { name: "Switch to Hundo Leago" }));
    expect(await screen.findByRole("link", { name: "league-a" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "league-b" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /dashboard$/ })).not.toBeInTheDocument();
    expect(readLastLeaguePreference("bob")).toBeNull();
  });

  it.each([null, "former-league"])("opens the sole accessible league when the saved league is %s", async remembered => {
    if (remembered) rememberEntryPreference("alice", { product: "leago", leagueId: remembered });
    renderReturn({ visibleLeagues: [leagues[1]] });
    fireEvent.click(screen.getByRole("link", { name: "Switch to Hundo Leago" }));
    expect(await screen.findByRole("heading", { name: "league-b dashboard" })).toBeInTheDocument();
  });

  it("does not choose an arbitrary league when remembered access was removed", async () => {
    rememberEntryPreference("alice", { product: "leago", leagueId: "former-league" });
    const request = renderReturn();
    fireEvent.click(screen.getByRole("link", { name: "Switch to Hundo Leago" }));
    expect(await screen.findByRole("link", { name: "league-a" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "league-b" })).toBeInTheDocument();
    expect(request.mock.calls.some(([path]) => path.includes("former-league"))).toBe(false);
  });

  it("keeps the explicit league management page available", async () => {
    rememberEntryPreference("alice", { product: "leago", leagueId: "league-b" });
    renderReturn({ entry: "/leagues" });
    expect(await screen.findByRole("link", { name: "league-a" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "league-b" })).toBeInTheDocument();
  });

  it("preserves the zero-membership state", async () => {
    rememberEntryPreference("alice", { product: "leago", leagueId: "former-league" });
    renderReturn({ visibleLeagues: [] });
    fireEvent.click(screen.getByRole("link", { name: "Switch to Hundo Leago" }));
    expect(await screen.findByRole("heading", { name: "No league memberships yet" })).toBeInTheDocument();
  });

  it("shows an access lookup failure without navigating to a remembered league", async () => {
    rememberEntryPreference("alice", { product: "leago", leagueId: "league-b" });
    renderReturn({ leagueRequest: () => Promise.reject(new Error("Network unavailable")) });
    fireEvent.click(screen.getByRole("link", { name: "Switch to Hundo Leago" }));
    expect(await screen.findByText("The league request could not be completed.")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /dashboard$/ })).not.toBeInTheDocument();
  });
});
