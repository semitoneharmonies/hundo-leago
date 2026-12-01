import { describe, expect, it } from "vitest";
import { dailyStartTimes } from "./dailyStartTimes.js";

describe("selectable Daily auction starts", () => {
  const now = Date.parse("2026-11-19T19:00:00Z");
  const slate = {status:"open",firstGameAt:"2026-11-20T00:00:00Z"};
  it("keeps future quarter hours that leave a full 30 minutes before puck drop", () => {
    expect(dailyStartTimes({...slate,auctionStartOptions:[
      "2026-11-19T23:30:00Z", "2026-11-19T19:30:00Z", "2026-11-19T19:30:00Z",
      "2026-11-19T19:00:00Z", "2026-11-19T23:45:00Z", "2026-11-19T19:31:00Z", "bad",
    ]},now)).toEqual(["2026-11-19T19:30:00Z","2026-11-19T23:30:00Z"]);
  });
  it("offers no slots for locked/unavailable days and respects an explicitly empty list", () => {
    for (const status of ["locked","no_games","unavailable"]) {
      expect(dailyStartTimes({...slate,status,auctionStartOptions:["2026-11-19T23:30:00Z"]},now)).toEqual([]);
    }
    expect(dailyStartTimes({...slate,auctionStartOptions:[],auctionStartsAt:"2026-11-19T23:30:00Z"},now)).toEqual([]);
  });
  it("retains the safe default when talking to an older Daily server", () => {
    expect(dailyStartTimes({...slate,auctionStartsAt:"2026-11-19T23:30:00Z"},now)).toEqual(["2026-11-19T23:30:00Z"]);
    expect(dailyStartTimes({...slate,auctionStartsAt:"2026-11-19T23:30:00Z"},Date.parse("2026-11-19T23:30:00Z"))).toEqual([]);
  });
  it("allows tonight's quarter-hour slots for tomorrow's games without confusing the slate date", () => {
    expect(dailyStartTimes({date:"2026-11-20",status:"open",firstGameAt:"2026-11-21T00:00:00Z",auctionStartOptions:[
      "2026-11-20T03:15:00Z", "2026-11-20T18:30:00Z", "2026-11-20T23:30:00Z", "2026-11-20T23:45:00Z",
    ]},Date.parse("2026-11-20T03:08:00Z"))).toEqual([
      "2026-11-20T03:15:00Z", "2026-11-20T18:30:00Z", "2026-11-20T23:30:00Z",
    ]);
  });
  it("accepts the established numeric-millisecond slate contract", () => {
    expect(dailyStartTimes({...slate,firstGameAt:Date.parse(slate.firstGameAt),auctionStartOptions:["2026-11-19T19:30:00.000Z"]},now)).toEqual(["2026-11-19T19:30:00.000Z"]);
    expect(dailyStartTimes({...slate,firstGameAt:Date.parse(slate.firstGameAt),auctionStartsAt:Date.parse("2026-11-19T23:30:00Z")},now)).toEqual(["2026-11-19T23:30:00.000Z"]);
  });
  it("keeps later-game auctions open after an earlier game starts and uses the selected format's grid", () => {
    const current = Date.parse("2026-11-19T20:00:00Z");
    const games = [{ id: "early", startsAtMs: current - 60_000, gameState: "LIVE" },
      { id: "late", startsAtMs: Date.parse("2026-11-20T00:00:00Z"), gameState: "FUT" }];
    const day = { status: "open", firstGameAt: games[0].startsAtMs, games,
      auctionStartOptions: ["2026-11-19T23:30:00Z", "2026-11-19T23:45:00Z"],
      rapidAuctionStartOptions: ["2026-11-19T23:45:00Z", "2026-11-19T23:50:00Z", "2026-11-19T23:55:00Z", "2026-11-19T23:51:00Z"] };
    expect(dailyStartTimes(day, current)).toEqual(["2026-11-19T23:30:00Z"]);
    expect(dailyStartTimes(day, current, "rapid")).toEqual(["2026-11-19T23:45:00Z", "2026-11-19T23:50:00Z"]);
    expect(dailyStartTimes({ ...day, games: games.map(game => ({ ...game, gameState: "LIVE" })) }, current, "rapid")).toEqual([]);
  });
  it("does not invent rapid starts for a legacy server", () => {
    expect(dailyStartTimes({ ...slate, auctionStartsAt: "2026-11-19T23:30:00Z" }, now, "rapid")).toEqual([]);
  });
  it.each([['standard', 15, 'auctionStartOptions', 'auctionStartRange'], ['rapid', 5, 'rapidAuctionStartOptions', 'rapidAuctionStartRange']])(
    "expands compact %s starts exactly like the established array contract", (format, stepMinutes, arrayKey, rangeKey) => {
      const first = Date.parse("2026-11-19T20:00:00Z"), last = Date.parse("2026-11-19T23:00:00Z");
      const starts = Array.from({ length: (last - first) / (stepMinutes * 60_000) + 1 }, (_, index) => new Date(first + index * stepMinutes * 60_000).toISOString());
      const array = dailyStartTimes({ ...slate, [arrayKey]: starts }, now, format);
      const compact = dailyStartTimes({ ...slate, [rangeKey]: { first: starts[0], last: starts.at(-1), stepMinutes } }, now, format);
      expect(compact).toEqual(array);
      expect(compact).toHaveLength(starts.length);
    });
  it.each([
    null,
    { first: "bad", last: "2026-11-19T23:00:00Z", stepMinutes: 15 },
    { first: "2026-11-19T23:00:00Z", last: "2026-11-19T20:00:00Z", stepMinutes: 15 },
    { first: "2026-11-19T20:00:00Z", last: "2026-11-28T20:00:00Z", stepMinutes: 15 },
    { first: "2026-11-19T20:00:00Z", last: "2026-11-19T23:00:00Z", stepMinutes: 0 },
    { first: "2026-11-19T20:00:00Z", last: "2026-11-19T23:00:00Z", stepMinutes: 5 },
    { first: "2026-11-19T20:01:00Z", last: "2026-11-19T23:00:00Z", stepMinutes: 15 },
    { first: "2026-11-19T20:00:00Z", last: "2026-11-19T23:01:00Z", stepMinutes: 15 },
  ])("rejects an empty or malformed compact range without using stale arrays", auctionStartRange => {
    expect(dailyStartTimes({ ...slate, auctionStartRange, auctionStartOptions: ["2026-11-19T20:00:00Z"] }, now)).toEqual([]);
  });
});
