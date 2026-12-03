import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { hasObservedInstallation, isInstalled, startInstallSupport } from "./installClient.js";
import { useObservedInstallation } from "./useInstalledApp.js";

beforeAll(() => startInstallSupport());
beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
  window.dispatchEvent(new Event("beforeinstallprompt", { cancelable: true }));
});
afterEach(() => vi.unstubAllGlobals());

function Status() { return <p>{useObservedInstallation() ? "Already installed" : "Installation available"}</p>; }

it("updates reminders on an observed installation without claiming the browser is an app window", () => {
  render(<Status/>);
  expect(screen.getByText("Installation available")).toBeInTheDocument();
  act(() => window.dispatchEvent(new Event("appinstalled")));
  expect(screen.getByText("Already installed")).toBeInTheDocument();
  expect(Boolean(isInstalled())).toBe(false);
  expect(localStorage.getItem("hundo:observed-install:v1")).toBe("installed");
  act(() => window.dispatchEvent(new Event("beforeinstallprompt", { cancelable: true })));
  expect(screen.getByText("Installation available")).toBeInTheDocument();
});

it("recognizes a stored installation observation or the current standalone window", () => {
  localStorage.setItem("hundo:observed-install:v1", "installed");
  expect(hasObservedInstallation()).toBe(true);
  localStorage.clear();
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true })));
  expect(hasObservedInstallation()).toBe(true);
});

it("keeps an observed install usable when browser storage is blocked", () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
  expect(hasObservedInstallation()).toBe(false);
  window.dispatchEvent(new Event("appinstalled"));
  expect(hasObservedInstallation()).toBe(true);
});
