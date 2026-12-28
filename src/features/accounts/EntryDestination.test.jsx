import { useState } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SessionContext } from "../session/sessionContext.js";
import { EntryDestination } from "./EntryDestination.jsx";
import { useRememberEntryContext } from "./useRememberEntryContext.js";
import { areaFromPath, readEntryPreference, readLastLeaguePreference, rememberEntryPreference } from "./entryPreference.js";

const clients = [];
beforeEach(() => localStorage.clear());
afterEach(() => clients.splice(0).forEach(client => client.clear()));

function renderEntry({ userId = "alice", leagues = [{ id: "league-a" }], entry = "/", explicitDestination, leagueRequest } = {}) {
  const request = vi.fn(async () => leagueRequest ? leagueRequest() : ({ data: { leagues } }));
  const session = { status: "authenticated", user: { id: userId }, httpClient: { request } };
  function Pages() {
    useRememberEntryContext();
    const [other, setOther] = useState(false);
    return <><Link to="/daily/rooms/a-room">Visit Daily room</Link><Link to="/">Home</Link>
      <button onClick={() => setOther(true)}>Change account</button>
      {other ? <SessionContext.Provider value={{ ...session, user: { id: "bob" } }}><EntryDestination /></SessionContext.Provider>
        : <Routes><Route path="/" element={<EntryDestination explicitDestination={explicitDestination} />} />
          <Route path="/leagues" element={<EntryDestination />} />
          <Route path="/leagues/league-a" element={<h1>My team dashboard</h1>} />
          <Route path="/leagues/league-b" element={<h1>Second league dashboard</h1>} />
          <Route path="/leagues/league-a/trades/trade-one" element={<h1>Specific trade</h1>} />
          <Route path="/daily" element={<h1>Daily lobby</h1>} />
          <Route path="/tourno" element={<h1>World Juniors</h1>} />
          <Route path="/tourno/rooms/:roomId" element={<h1>Tournament room</h1>} />
          <Route path="/daily/rooms/a-room" element={<h1>Specific room</h1>} /></Routes>}
    </>;
  }
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  clients.push(client);
  render(<QueryClientProvider client={client}>
    <SessionContext.Provider value={session}><MemoryRouter initialEntries={[entry]}><Pages /></MemoryRouter></SessionContext.Provider>
  </QueryClientProvider>);
  return request;
}

describe("remembered normal entry", () => {
  it.each(["/", "/leagues"])("sends a new account without leagues from %s directly to the Daily lobby", async entry => {
    const request = renderEntry({ leagues: [], entry });
    expect(await screen.findByRole("heading", { name: "Daily lobby" })).toBeInTheDocument();
    expect(request.mock.calls.every(([, options]) => !options.method || options.method === "GET")).toBe(true);
  });
  it("opens the sole league dashboard without needing a saved preference", async () => {
    renderEntry();
    expect(await screen.findByRole("heading", { name: "My team dashboard" })).toBeInTheDocument();
  });
  it("opens an authorized dashboard when multiple leagues have never been viewed on this device", async () => {
    renderEntry({ leagues: [{ id: "league-a" }, { id: "league-b" }] });
    expect(await screen.findByRole("heading", { name: "My team dashboard" })).toBeInTheDocument();
  });
  it("opens the last league dashboard when multiple leagues are available", async () => {
    rememberEntryPreference("alice", { product: "leago", leagueId: "league-b" });
    renderEntry({ leagues: [{ id: "league-a" }, { id: "league-b" }] });
    expect(await screen.findByRole("heading", { name: "Second league dashboard" })).toBeInTheDocument();
  });
  it("returns an authorized last league to its team dashboard with read-only access verification", async () => {
    rememberEntryPreference("alice", { product: "leago", leagueId: "league-a" });
    const request = renderEntry();
    expect(await screen.findByRole("heading", { name: "My team dashboard" })).toBeInTheDocument();
    expect(request).toHaveBeenCalledOnce();
    expect(request).toHaveBeenCalledWith("/api/v1/leagues", expect.objectContaining({ authenticated: true }));
    expect(request.mock.calls[0][1].method).toBeUndefined();
  });
  it("remembers a Daily room visit but returns to the lobby on ordinary entry", async () => {
    const request = renderEntry({ entry: "/daily/rooms/a-room" });
    expect(screen.getByRole("heading", { name: "Specific room" })).toBeInTheDocument();
    await waitFor(() => expect(readEntryPreference("alice")).toEqual({ product: "daily" }));
    fireEvent.click(screen.getByRole("link", { name: "Home" }));
    expect(await screen.findByRole("heading", { name: "Daily lobby" })).toBeInTheDocument();
    expect(request).not.toHaveBeenCalled();
  });
  it("remembers Tourno without saving a room code or losing the last league", async () => {
    rememberEntryPreference("alice", { product: "leago", leagueId: "league-b" });
    const request = renderEntry({ entry: "/tourno/rooms/example" });
    await waitFor(() => expect(readEntryPreference("alice")).toEqual({ product: "tourno" }));
    fireEvent.click(screen.getByRole("link", { name: "Home" }));
    expect(await screen.findByRole("heading", { name: "World Juniors" })).toBeInTheDocument();
    expect(readLastLeaguePreference("alice")).toBe("league-b");
    expect(readEntryPreference("bob")).toBeNull();
    expect(request).not.toHaveBeenCalled();
  });
  it("respects an explicit switch from Tourno back to Leago", async () => {
    rememberEntryPreference("alice", { product: "tourno" });
    renderEntry({ entry: { pathname: "/leagues", state: { hundoBrandFrom: "tourno" } } });
    expect(await screen.findByRole("heading", { name: "My team dashboard" })).toBeInTheDocument();
  });
  it("keeps an explicit Daily invitation ahead of a remembered tournament", async () => {
    rememberEntryPreference("alice", { product: "tourno" });
    renderEntry({ explicitDestination: "/daily/rooms/a-room" });
    expect(await screen.findByRole("heading", { name: "Specific room" })).toBeInTheDocument();
    expect(readEntryPreference("alice")).toEqual({ product: "daily" });
    expect(areaFromPath("/tournament")).toBeNull();
  });
  it("never uses another account's saved destination", async () => {
    rememberEntryPreference("alice", { product: "daily" });
    localStorage.setItem("hundo:league-preference:v1", "league-b");
    renderEntry({ userId: "bob" });
    expect(await screen.findByRole("heading", { name: "My team dashboard" })).toBeInTheDocument();
    expect(readEntryPreference("alice")).toEqual({ product: "daily" });
    expect(readEntryPreference("bob")).toEqual({ product: "leago", leagueId: "league-a" });
  });
  it("falls back when the remembered league is no longer authorized", async () => {
    rememberEntryPreference("alice", { product: "leago", leagueId: "former-league" });
    renderEntry();
    expect(await screen.findByRole("heading", { name: "My team dashboard" })).toBeInTheDocument();
  });
  it("returns a former member with no remaining leagues to Daily", async () => {
    rememberEntryPreference("alice", { product: "leago", leagueId: "former-league" });
    renderEntry({ leagues: [] });
    expect(await screen.findByRole("heading", { name: "Daily lobby" })).toBeInTheDocument();
  });
  it("waits for access before deciding that a new account has no leagues", async () => {
    let resolve;
    const pending = new Promise(finish => { resolve = finish; });
    renderEntry({ leagueRequest: () => pending });
    expect(screen.getByRole("status")).toHaveTextContent("Opening your dashboard");
    expect(screen.queryByRole("heading", { name: "Daily lobby" })).not.toBeInTheDocument();
    resolve({ data: { leagues: [] } });
    expect(await screen.findByRole("heading", { name: "Daily lobby" })).toBeInTheDocument();
  });
  it("shows failed membership checks with retry instead of treating a failure as no membership", async () => {
    let fail = true;
    renderEntry({ leagueRequest: async () => {
      if (fail) throw new Error("Network unavailable");
      return { data: { leagues: [{ id: "league-a" }] } };
    } });
    expect(await screen.findByRole("alert")).toHaveTextContent("The league request could not be completed.");
    expect(screen.queryByRole("heading", { name: "Daily lobby" })).not.toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "My team dashboard" })).toBeInTheDocument();
  });
  it("preserves an explicit post-sign-in room destination over remembered Daily lobby", async () => {
    rememberEntryPreference("alice", { product: "daily" });
    renderEntry({ explicitDestination: "/daily/rooms/a-room" });
    expect(await screen.findByRole("heading", { name: "Specific room" })).toBeInTheDocument();
  });
  it("leaves deliberate trade URLs in place and remembers their valid league", async () => {
    rememberEntryPreference("alice", { product: "daily" });
    renderEntry({ entry: "/leagues/league-a/trades/trade-one" });
    expect(screen.getByRole("heading", { name: "Specific trade" })).toBeInTheDocument();
    await waitFor(() => expect(readEntryPreference("alice")).toEqual({ product: "leago", leagueId: "league-a" }));
  });
  it("handles unavailable or malformed storage without unsafe destinations", () => {
    const blocked = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } };
    expect(readEntryPreference("alice", blocked)).toBeNull();
    expect(readLastLeaguePreference("alice", blocked)).toBeNull();
    expect(() => rememberEntryPreference("alice", { product: "daily" }, blocked)).not.toThrow();
    localStorage.setItem("hundo:last-area:v1:alice", JSON.stringify({ product: "leago", leagueId: "//elsewhere" }));
    expect(readEntryPreference("alice")).toBeNull();
    localStorage.setItem("hundo:last-leago:v1:alice", "//elsewhere");
    expect(readLastLeaguePreference("alice")).toBeNull();
    expect(areaFromPath("/leagues/%E0%A4%A")).toBeNull();
    expect(areaFromPath("/reset-password")).toBeNull();
    expect(areaFromPath("/account/leagues")).toBeNull();
  });

  it("preserves an existing account-scoped Leago preference when first entering Daily", () => {
    localStorage.setItem("hundo:last-area:v1:alice", JSON.stringify({ product: "leago", leagueId: "league-a" }));
    expect(readLastLeaguePreference("alice")).toBe("league-a");
    rememberEntryPreference("alice", { product: "daily" });
    expect(readEntryPreference("alice")).toEqual({ product: "daily" });
    expect(readLastLeaguePreference("alice")).toBe("league-a");
    expect(readLastLeaguePreference("bob")).toBeNull();
  });
});
