import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { DailyRecentWinners } from "./DailyRecentWinners.jsx";

vi.mock("./dailyApi.js", async importOriginal => ({ ...(await importOriginal()), dailyNow: () => Date.now() }));
const now = Date.parse("2026-11-29T20:00:00Z"), day = 86_400_000;
const iso = time => new Date(time).toISOString();
const recent = (id, finishedAt = now - 23 * 3_600_000, changes = {}) => ({
  id, name: id, mode: "scheduled", finishedAt: iso(finishedAt), expiresAt: iso(finishedAt + day),
  winners: [{ id: "winner", name: "Winner", points: 35.64, comment: "Put it on your résumé." }], ...changes,
});
const clients = [];
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(now); });
afterEach(() => { cleanup(); clients.splice(0).forEach(client => client.clear()); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
async function settle(ms = 10) { await act(async () => { await vi.advanceTimersByTimeAsync(ms); }); }
function setup(respond) {
  const request = vi.fn(async () => ({ data: await respond(), meta: { serverNowMs: Date.now() } }));
  const session = { user: { id: "viewer" }, httpClient: { request } };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  clients.push(client);
  const view = render(<QueryClientProvider client={client}>
    <DailyRecentWinners session={session}/><section id="daily-history" tabIndex={-1} aria-label="Hundo Daily History">Saved history</section>
  </QueryClientProvider>);
  return { request, client, ...view };
}

describe("24-hour Daily lobby winners", () => {
  it("shows yesterday’s recent and archived winners with room name and assigned comment, excluding expired/future results", async () => {
    const { request } = setup(() => ({ rooms: [recent("Yesterday’s ice", undefined, { archived: true }),
      recent("Expired", now - day), recent("Future", now + 1000), recent("No winner", undefined, { winners: [] })] }));
    await settle();
    const banner = screen.getByRole("status");
    expect(within(banner).getByText("Yesterday’s ice")).toBeVisible();
    expect(within(banner).getByText("Winner")).toBeVisible();
    expect(within(banner).getByText("Put it on your résumé.")).toBeVisible();
    expect(screen.queryByText("Expired")).not.toBeInTheDocument();
    expect(screen.queryByText("Future")).not.toBeInTheDocument();
    expect(screen.queryByText("No winner")).not.toBeInTheDocument();
    expect(request).toHaveBeenCalledWith("/api/v1/daily/recent-winners", expect.objectContaining({ authenticated: true }));
    expect(request.mock.calls.every(([, options]) => !options.method || options.method === "GET")).toBe(true);
  });

  it("expires exactly at the stored deadline between polls, while history remains available", async () => {
    const { request } = setup(() => ({ rooms: [recent("Ending soon", now - day + 1000)] }));
    await settle();
    expect(screen.getByText("Ending soon")).toBeVisible();
    await settle(989);
    expect(screen.getByText("Ending soon")).toBeVisible();
    await settle(1);
    expect(screen.queryByText("Ending soon")).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Hundo Daily History" })).toBeVisible();
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("moves keyboard focus to lobby history and respects reduced-motion scrolling", async () => {
    setup(() => ({ rooms: [recent("Practice ice", undefined, { mode: "practice" })] }));
    await settle();
    const history = screen.getByRole("region", { name: "Hundo Daily History" });
    history.scrollIntoView = vi.fn();
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true })));
    expect(screen.getByText("Practice ice · Practice")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "View Daily history" }));
    expect(history).toHaveFocus();
    expect(history.scrollIntoView).toHaveBeenCalledWith({ behavior: "auto", block: "start" });
  });

  it("retries failed reads and keeps an empty winner feed unobtrusive", async () => {
    let fail = true;
    const { client } = setup(() => { if (fail) throw new Error("Unavailable"); return { rooms: [] }; });
    await settle();
    expect(screen.getByRole("alert")).toHaveTextContent("Recent winners couldn’t load.");
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await settle();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    await act(async () => { client.setQueryData(["daily", "viewer", "/recent-winners"], { rooms: [recent("New winner")] }); });
    await settle();
    expect(screen.getByText("New winner")).toBeVisible();
  });
});
