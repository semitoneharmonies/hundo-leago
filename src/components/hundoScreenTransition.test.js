import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const motionMock = vi.hoisted(() => vi.fn());
vi.mock("./hundoBrandMotion.js", () => ({ animateHundoBrandSwitch: motionMock }));
vi.mock("../features/daily/DailyPage.jsx", () => ({ DailyPage: () => null }));
vi.mock("../features/leagues/LeaguePages.jsx", () => ({}));

let transitionModule, trigger, media, navigate, motions, transitions;
const startingUrl = "/leagues?season=current#overview";
const originalViewTransition = Object.getOwnPropertyDescriptor(document, "startViewTransition");

function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

function event(overrides = {}) {
  return { currentTarget: trigger, button: 0, defaultPrevented: false,
    metaKey: false, ctrlKey: false, shiftKey: false, altKey: false,
    preventDefault: vi.fn(), ...overrides };
}

function switchScreen(click = event(), options = {}) {
  return transitionModule.switchHundoScreen(click, { mode: "leago", to: "/daily", navigate, ...options });
}

function viewTransition() {
  const complete = deferred();
  const ready = deferred();
  const value = { ready: ready.promise, finished: complete.promise, skipTransition: vi.fn(() => complete.resolve()) };
  const holder = { value, complete, ready, update: null };
  transitions.push(holder);
  document.startViewTransition = vi.fn(update => {
    holder.update = update();
    ready.resolve();
    return value;
  });
  return holder;
}

beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetModules();
  motions = []; transitions = [];
  window.history.replaceState({}, "", startingUrl);
  delete document.documentElement.dataset.hundoWave;
  Object.defineProperty(document, "startViewTransition", { configurable: true, writable: true, value: undefined });
  media = new EventTarget();
  media.matches = false;
  vi.stubGlobal("matchMedia", vi.fn(() => media));
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  trigger = document.createElement("a");
  trigger.href = "/daily";
  document.body.append(trigger);
  motionMock.mockReset().mockImplementation(() => {
    const complete = deferred();
    const timer = setTimeout(complete.resolve, 500);
    const motion = { finished: complete.promise, cancel: vi.fn(() => { clearTimeout(timer); complete.resolve(); }) };
    motions.push(motion);
    return motion;
  });
  transitionModule = await import("./hundoScreenTransition.js");
  navigate = vi.fn(() => transitionModule.hundoScreenMounted("daily"));
});

afterEach(async () => {
  motions.forEach(motion => motion.cancel());
  transitions.forEach(transition => { transition.ready.resolve(); transition.complete.resolve(); });
  await vi.runOnlyPendingTimersAsync();
  trigger.remove();
  delete document.documentElement.dataset.hundoWave;
  if (originalViewTransition) Object.defineProperty(document, "startViewTransition", originalViewTransition);
  else delete document.startViewTransition;
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Hundo screen switch navigation", () => {
  it("waits for the 500ms collision before starting the existing wave and keeps its lock until wave cleanup", async () => {
    const native = viewTransition();
    const first = switchScreen();
    expect(trigger).toHaveAttribute("aria-busy", "true");
    expect(motionMock).toHaveBeenCalledWith(trigger, "leago");
    await vi.advanceTimersByTimeAsync(499);
    expect(document.startViewTransition).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
    await switchScreen();
    expect(motionMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    await first;
    await native.update;
    expect(document.startViewTransition).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledExactlyOnceWith("/daily", { state: { hundoBrandFrom: "leago", hundoScreenWave: true } });
    expect(document.documentElement).toHaveAttribute("data-hundo-wave", "daily");
    expect(motions[0].cancel).not.toHaveBeenCalled();
    expect(window.scrollTo).toHaveBeenCalledExactlyOnceWith({ top: 0, left: 0, behavior: "instant" });
    await switchScreen();
    expect(navigate).toHaveBeenCalledTimes(1);
    native.complete.resolve();
    await Promise.resolve();
    expect(motions[0].cancel).toHaveBeenCalledTimes(1);
    expect(trigger).not.toHaveAttribute("aria-busy");
    expect(document.documentElement).not.toHaveAttribute("data-hundo-wave");
  });

  it("still waits for the collision without native view transitions, then releases the lock", async () => {
    const first = switchScreen();
    await vi.advanceTimersByTimeAsync(499);
    expect(navigate).not.toHaveBeenCalled();
    await switchScreen();
    expect(motionMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1); await first;
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(trigger).not.toHaveAttribute("aria-busy");
    expect(document.documentElement).not.toHaveAttribute("data-hundo-wave");
    const second = switchScreen();
    await vi.advanceTimersByTimeAsync(500); await second;
    expect(navigate).toHaveBeenCalledTimes(2);
    expect(motionMock).toHaveBeenCalledTimes(2);
  });

  it.each([{ defaultPrevented: true }, { button: 1 }, { metaKey: true }, { ctrlKey: true }, { shiftKey: true }, { altKey: true }])(
    "preserves native link behavior for %j", async overrides => {
      const click = event(overrides);
      await switchScreen(click);
      expect(click.preventDefault).not.toHaveBeenCalled();
      expect(navigate).not.toHaveBeenCalled();
      expect(motionMock).not.toHaveBeenCalled();
      expect(trigger).not.toHaveAttribute("aria-busy");
    }
  );

  it("navigates immediately with reduced motion and does not start either animation", async () => {
    viewTransition(); media.matches = true;
    await switchScreen();
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(motionMock).not.toHaveBeenCalled();
    expect(document.startViewTransition).not.toHaveBeenCalled();
    expect(trigger).not.toHaveAttribute("aria-busy");
  });

  it("navigates when the tile animation API is unavailable", async () => {
    motionMock.mockReturnValue(null);
    await switchScreen();
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(trigger).not.toHaveAttribute("aria-busy");
  });

  it.each([false, true])("falls back exactly once if the view-transition API throws (update invoked: %s)", async invokesUpdate => {
    document.startViewTransition = vi.fn(update => {
      if (invokesUpdate) void update();
      throw Error("unsupported implementation");
    });
    const pending = switchScreen();
    await vi.advanceTimersByTimeAsync(500); await pending;
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(window.scrollTo).toHaveBeenCalledTimes(1);
    expect(motions[0].cancel).toHaveBeenCalledTimes(1);
    expect(trigger).not.toHaveAttribute("aria-busy");
    expect(document.documentElement).not.toHaveAttribute("data-hundo-wave");
  });

  it.each(["/other", startingUrl + "-changed"])("does not override navigation away during collision (%s)", async path => {
    const pending = switchScreen();
    window.history.replaceState({}, "", path);
    window.dispatchEvent(new PopStateEvent("popstate"));
    await pending;
    expect(motions[0].cancel).toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
    expect(trigger).not.toHaveAttribute("aria-busy");
    window.history.replaceState({}, "", startingUrl);
    const next = switchScreen();
    await vi.advanceTimersByTimeAsync(500); await next;
    expect(navigate).toHaveBeenCalledTimes(1);
  });

  it("does not navigate after the outgoing header unmounts", async () => {
    const pending = switchScreen();
    trigger.remove();
    await vi.advanceTimersByTimeAsync(500); await pending;
    expect(navigate).not.toHaveBeenCalled();
    expect(motions[0].cancel).toHaveBeenCalledTimes(1);
    expect(trigger).not.toHaveAttribute("aria-busy");
  });

  it("cancels collision and navigates without the wave when reduced motion is enabled mid-flight", async () => {
    viewTransition();
    const pending = switchScreen();
    media.matches = true; media.dispatchEvent(new Event("change"));
    await pending;
    expect(motions[0].cancel).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(document.startViewTransition).not.toHaveBeenCalled();
    expect(trigger).not.toHaveAttribute("aria-busy");
  });

  it("waits for the destination header mount before scrolling and bounds a missing mount", async () => {
    const native = viewTransition(); navigate.mockImplementation(() => {});
    const pending = switchScreen();
    await vi.advanceTimersByTimeAsync(500); await pending;
    expect(window.scrollTo).not.toHaveBeenCalled();
    transitionModule.hundoScreenMounted("leago");
    await vi.advanceTimersByTimeAsync(1799);
    expect(window.scrollTo).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1); await native.update;
    expect(window.scrollTo).toHaveBeenCalledTimes(1);
    native.complete.resolve(); await Promise.resolve();
    expect(trigger).not.toHaveAttribute("aria-busy");
  });

  it.each(["escape", "back", "reduced"])("skips an active wave on %s and removes listeners after cleanup", async interruption => {
    const native = viewTransition();
    const pending = switchScreen();
    await vi.advanceTimersByTimeAsync(500); await pending; await native.update;
    const interrupt = () => {
      if (interruption === "escape") document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
      else if (interruption === "back") window.dispatchEvent(new PopStateEvent("popstate"));
      else media.dispatchEvent(new Event("change"));
    };
    interrupt(); await Promise.resolve();
    expect(native.value.skipTransition).toHaveBeenCalledTimes(1);
    expect(trigger).not.toHaveAttribute("aria-busy");
    expect(document.documentElement).not.toHaveAttribute("data-hundo-wave");
    interrupt();
    expect(native.value.skipTransition).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledTimes(1);
  });

  it("cleans up when the native transition rejects", async () => {
    const native = viewTransition();
    const pending = switchScreen();
    await vi.advanceTimersByTimeAsync(500); await pending; await native.update;
    native.complete.reject(Error("view transition interrupted"));
    await Promise.resolve();
    expect(motions[0].cancel).toHaveBeenCalledTimes(1);
    expect(trigger).not.toHaveAttribute("aria-busy");
    expect(document.documentElement).not.toHaveAttribute("data-hundo-wave");
  });
});
