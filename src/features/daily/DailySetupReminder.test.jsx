import { StrictMode, useRef } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DailySetupReminder } from "./DailySetupReminder.jsx";
import { dailyKey } from "./dailyApi.js";
import { dailySetupDay, dailySetupEligibility, dailySetupStorageKey } from "./dailySetupReminder.js";

const chosen = { patternTemplate: "even-two", primaryColour: "#123456", secondaryColour: "#abcdef", tertiaryColour: null };
const flag = () => screen.queryByRole("complementary", { name: "Daily setup reminder" });
const advance = ms => act(() => vi.advanceTimersByTime(ms));
let sequence = 0, userId, clients;

function Header({ session, installed, open }) {
  const accountButtonRef = useRef(null), notificationRef = useRef(null);
  return <header className="hd-app-header"><div>
    <button ref={notificationRef}>Notifications</button><button ref={accountButtonRef}>Account</button>
    <DailySetupReminder key={session.user.id} session={session} installed={installed}
      accountButtonRef={accountButtonRef} notificationRef={notificationRef} accountOpen={open}/>
  </div></header>;
}

function setup({ appearance = null, configured = false, installed = false, ready = true, request, id = userId } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  clients.push(client);
  if (ready) {
    client.setQueryData(dailyKey(id, "/profile"), { profile: { appearance } });
    client.setQueryData(dailyKey(id, "/notification-settings"), { preferences: { enabled: false }, configured });
  }
  const session = { status: "authenticated", user: { id }, httpClient: { request: request || vi.fn(async path => ({
    data: path.endsWith("/profile") ? { profile: { appearance } } : { preferences: { enabled: false }, configured },
    meta: { serverNowMs: Date.now() },
  })) } };
  const tree = (props = {}) => <StrictMode><QueryClientProvider client={client}><Header session={session} installed={installed} {...props}/></QueryClientProvider></StrictMode>;
  return { client, session, tree, ...render(tree()) };
}

beforeEach(() => {
  userId = `daily-setup-${++sequence}`;
  clients = [];
  localStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 2, 10));
});
afterEach(() => { cleanup(); clients.forEach(client => client.clear()); vi.useRealTimers(); vi.restoreAllMocks(); });

describe("Daily setup reminder", () => {
  it("rotates all eligible prompts within one eight-second deadline", () => {
    setup();
    expect(flag()).toHaveTextContent("Choose your team colours");
    expect(flag()).toHaveAttribute("data-target", "account");
    advance(2667);
    expect(flag()).toHaveTextContent("Download the app");
    advance(2667);
    expect(flag()).toHaveTextContent("Select notifications");
    expect(flag()).toHaveAttribute("data-target", "notifications");
    advance(2665);
    expect(flag()).toBeVisible();
    advance(1);
    expect(flag()).not.toBeInTheDocument();
  });

  it("does not restart across StrictMode, route remounts, account-menu clicks, or focus", () => {
    const first = setup();
    const saved = localStorage.getItem(dailySetupStorageKey(userId));
    advance(2000);
    first.rerender(first.tree({ open: true }));
    expect(flag()).not.toBeInTheDocument();
    advance(2000);
    first.rerender(first.tree({ open: false }));
    expect(flag()).toHaveTextContent("Download the app");
    first.unmount();
    setup();
    fireEvent.focus(window);
    expect(localStorage.getItem(dailySetupStorageKey(userId))).toBe(saved);
    advance(3999);
    expect(flag()).toBeVisible();
    advance(1);
    expect(flag()).not.toBeInTheDocument();
    cleanup();
    setup();
    fireEvent.focus(window);
    expect(flag()).not.toBeInTheDocument();
  });

  it("resumes only the remaining time from a persisted first visit", () => {
    localStorage.setItem(dailySetupStorageKey(userId), JSON.stringify({ day: dailySetupDay(),
      startedAtMs: Date.now() - 6000, expiresAtMs: Date.now() + 2000, prompts: ["colours", "install", "notifications"] }));
    setup();
    expect(flag()).toHaveTextContent("Select notifications");
    advance(1999);
    expect(flag()).toBeVisible();
    advance(1);
    expect(flag()).not.toBeInTheDocument();
  });

  it("omits completed choices including deliberately disabled notifications", () => {
    setup({ appearance: chosen, configured: true });
    expect(flag()).toHaveTextContent("Download the app");
    advance(7999);
    expect(flag()).toHaveTextContent("Download the app");
    advance(1);
    expect(flag()).not.toBeInTheDocument();
  });

  it("omits installation and divides the same deadline among remaining prompts", () => {
    setup({ installed: true });
    expect(flag()).toHaveTextContent("Choose your team colours");
    advance(4000);
    expect(flag()).toHaveTextContent("Select notifications");
    advance(4000);
    expect(flag()).not.toBeInTheDocument();
  });

  it("consumes a day with no unfinished choices and separates accounts", () => {
    const first = setup({ appearance: chosen, configured: true, installed: true });
    expect(flag()).not.toBeInTheDocument();
    act(() => first.client.setQueryData(dailyKey(userId, "/profile"), { profile: { appearance: null } }));
    advance(0);
    expect(flag()).not.toBeInTheDocument();
    first.unmount();
    setup({ id: `${userId}-other` });
    expect(flag()).toHaveTextContent("Choose your team colours");
  });

  it("returns once on a new local day without extending a same-day deadline", () => {
    setup();
    advance(8000);
    expect(flag()).not.toBeInTheDocument();
    act(() => vi.setSystemTime(new Date(2026, 11, 3, 0, 1)));
    fireEvent.focus(window);
    expect(flag()).toHaveTextContent("Choose your team colours");
    advance(4000);
    fireEvent.focus(window);
    advance(4000);
    expect(flag()).not.toBeInTheDocument();
    expect(dailySetupDay(new Date(2026, 2, 8, 23, 59))).toBe("2026-03-08");
    expect(dailySetupDay(new Date(2026, 2, 9, 0, 0))).toBe("2026-03-09");
  });

  it("waits for both reads and visibility before starting the eight seconds", async () => {
    let resolveProfile, resolveSettings;
    const request = vi.fn(path => new Promise(resolve => { if (path.endsWith("/profile")) resolveProfile = resolve; else resolveSettings = resolve; }));
    const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    setup({ ready: false, request });
    advance(20_000);
    expect(flag()).not.toBeInTheDocument();
    await act(async () => { resolveProfile({ data: { profile: { appearance: null } }, meta: { serverNowMs: Date.now() } }); await vi.advanceTimersByTimeAsync(0); });
    expect(flag()).not.toBeInTheDocument();
    await act(async () => { resolveSettings({ data: { configured: false, preferences: {} }, meta: { serverNowMs: Date.now() } }); await vi.advanceTimersByTimeAsync(0); });
    expect(localStorage.getItem(dailySetupStorageKey(userId))).toBeNull();
    visibility.mockReturnValue("visible");
    fireEvent(document, new Event("visibilitychange"));
    expect(flag()).toHaveTextContent("Choose your team colours");
    advance(7999);
    expect(flag()).toBeVisible();
    advance(1);
    expect(flag()).not.toBeInTheDocument();
    expect(request.mock.calls.every(([, options]) => !options.method)).toBe(true);
  });

  it("fails closed on read errors and does not show late prompts after retry", async () => {
    const request = vi.fn(async () => { throw new Error("offline"); });
    const view = setup({ ready: false, request });
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    expect(flag()).not.toBeInTheDocument();
    act(() => {
      view.client.setQueryData(dailyKey(userId, "/profile"), { profile: { appearance: null } });
      view.client.setQueryData(dailyKey(userId, "/notification-settings"), { configured: false });
    });
    advance(1);
    expect(flag()).not.toBeInTheDocument();
  });

  it("keeps time spent in another tab inside the original eight-second window", () => {
    setup();
    advance(2000);
    const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    fireEvent(document, new Event("visibilitychange"));
    expect(flag()).not.toBeInTheDocument();
    advance(3000);
    visibility.mockReturnValue("visible");
    fireEvent(document, new Event("visibilitychange"));
    expect(flag()).toHaveTextContent("Download the app");
    advance(3000);
    expect(flag()).not.toBeInTheDocument();
    visibility.mockReturnValue("hidden");
    fireEvent(document, new Event("visibilitychange"));
    advance(10_000);
    visibility.mockReturnValue("visible");
    fireEvent.focus(window);
    expect(flag()).not.toBeInTheDocument();
  });

  it("does not infer unfinished choices from missing or invalid data", () => {
    expect(dailySetupEligibility(undefined, { configured: false }, false)).toBeNull();
    expect(dailySetupEligibility({ appearance: {} }, { configured: false }, false)).toBeNull();
    expect(dailySetupEligibility({ appearance: null }, { preferences: { enabled: false } }, false)).toBeNull();
  });

  it("removes a newly completed prompt without restarting the timer", () => {
    const view = setup();
    advance(2000);
    act(() => view.client.setQueryData(dailyKey(userId, "/profile"), { profile: { appearance: chosen } }));
    advance(1);
    expect(flag()).toHaveTextContent("Download the app");
    view.rerender(view.tree({ installed: true }));
    expect(flag()).toHaveTextContent("Select notifications");
    advance(5998);
    expect(flag()).toBeVisible();
    advance(1);
    expect(flag()).not.toBeInTheDocument();
  });

  it("preserves the deadline across navigation when storage is blocked", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
    const first = setup();
    advance(5000);
    first.unmount();
    setup();
    expect(flag()).toHaveTextContent("Download the app");
    advance(3000);
    expect(flag()).not.toBeInTheDocument();
    cleanup(); setup();
    expect(flag()).not.toBeInTheDocument();
  });
});
