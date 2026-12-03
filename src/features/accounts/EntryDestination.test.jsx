import { useState } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SessionContext } from "../session/sessionContext.js";
import { EntryDestination } from "./EntryDestination.jsx";
import { useRememberEntryContext } from "./useRememberEntryContext.js";
import { areaFromPath, readEntryPreference, readLastLeaguePreference, rememberEntryPreference } from "./entryPreference.js";

beforeEach(() => localStorage.clear());

function renderEntry({ userId = "alice", leagues = [{ id: "league-a" }], entry = "/", explicitDestination } = {}) {
  const request = vi.fn(async () => ({ data: { leagues } }));
  const session = { status: "authenticated", user: { id: userId }, httpClient: { request } };
  function Pages() {
    useRememberEntryContext();
    const [other, setOther] = useState(false);
    return <><Link to="/daily/rooms/a-room">Visit Daily room</Link><Link to="/">Home</Link>
      <button onClick={() => setOther(true)}>Change account</button>
      {other ? <SessionContext.Provider value={{ ...session, user: { id: "bob" } }}><EntryDestination /></SessionContext.Provider>
        : <Routes><Route path="/" element={<EntryDestination explicitDestination={explicitDestination} />} />
          <Route path="/leagues" element={<h1>League selection</h1>} />
          <Route path="/leagues/league-a" element={<h1>My team dashboard</h1>} />
          <Route path="/leagues/league-a/trades/trade-one" element={<h1>Specific trade</h1>} />
          <Route path="/daily" element={<h1>Daily lobby</h1>} />
          <Route path="/daily/rooms/a-room" element={<h1>Specific room</h1>} /></Routes>}
    </>;
  }
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <SessionContext.Provider value={session}><MemoryRouter initialEntries={[entry]}><Pages /></MemoryRouter></SessionContext.Provider>
  </QueryClientProvider>);
  return request;
}

describe("remembered normal entry", () => {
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
  it("never uses another account's saved destination", async () => {
    rememberEntryPreference("alice", { product: "daily" });
    renderEntry({ userId: "bob" });
    expect(await screen.findByRole("heading", { name: "League selection" })).toBeInTheDocument();
    expect(readEntryPreference("alice")).toEqual({ product: "daily" });
    expect(readEntryPreference("bob")).toBeNull();
  });
  it("falls back when the remembered league is no longer authorized", async () => {
    rememberEntryPreference("alice", { product: "leago", leagueId: "former-league" });
    renderEntry();
    expect(await screen.findByRole("heading", { name: "League selection" })).toBeInTheDocument();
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
