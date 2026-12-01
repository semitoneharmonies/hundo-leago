import { describe, expect, it } from "vitest";
import { dailyGameSelection, recommendedManagers, roomAuctionDetails } from "./dailyRoomOptions.js";

describe("Daily room game selection", () => {
  const now = Date.parse("2026-11-30T19:00:00Z");
  const closesAt = Date.parse("2026-11-30T23:00:00Z");
  const game = { startsAtMs: closesAt, gameState: "FUT" };

  it("includes a future game at the exact roster lock, but excludes earlier starts", () => {
    expect(dailyGameSelection(game, closesAt, now).included).toBe(true);
    expect(dailyGameSelection({ ...game, startsAtMs: closesAt - 1 }, closesAt, now)).toEqual({ included: false, reason: "Starts before rosters lock" });
  });
  it.each(["LIVE", "CRIT", "FINAL", "OFF", "PPD"])("excludes %s games even if their scheduled time remains in the future", gameState => {
    expect(dailyGameSelection({ ...game, gameState }, closesAt, now).included).toBe(false);
  });
  it("does not call future games included until a start is selected, and still identifies past games", () => {
    expect(dailyGameSelection(game, null, now).included).toBeNull();
    expect(dailyGameSelection({ ...game, startsAtMs: now }, null, now)).toEqual({ included: false, reason: "Already started" });
    expect(dailyGameSelection({ ...game, startsAtMs: null }, closesAt, now).included).toBe(false);
  });
  it.each([[0, null], [1, 6], [2, 6], [3, 8], [4, 8], [5, 10], [7, 10], [8, 12], [10, 12], [11, 16], [13, 16], [14, 18], [16, 18]])(
    "recommends %s games → %s managers", (games, expected) => expect(recommendedManagers(games)).toBe(expected));
  it("keeps legacy rooms Standard and uses the saved duration fields", () => {
    expect(roomAuctionDetails({})).toMatchObject({ label: "Standard", minutes: 30, playerSeconds: 120 });
    expect(roomAuctionDetails({ auctionFormat: "rapid", auctionDurationMinutes: 10, playerAuctionSeconds: 60 }))
      .toMatchObject({ label: "Rapid", minutes: 10, playerSeconds: 60 });
  });
});
