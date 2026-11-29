import { describe, expect, it } from "vitest";
import { dailyBidAvailability } from "./dailyBidAvailability.js";

const start = Date.parse("2026-11-28T20:00:00Z");
const at = seconds => new Date(start + seconds * 1000).toISOString();
const forward = { id:"f", position:"F" };
const defense = { id:"d", position:"D" };
const room = overrides => ({ phase:"auction", joined:true, auctionEndsAt:at(1800), availablePlayers:[forward,defense], auctions:[],
  rules:{minBid:1}, bidLimits:{F:{maxAmount:10},D:{maxAmount:10}}, ...overrides });

describe("Daily additional-bid availability", () => {
  it("uses authoritative position limits without deriving capacity from roster length or cash", () => {
    const limits = { F:{maxAmount:0,reason:"Forward and flex spots are committed."}, D:{maxAmount:4} };
    expect(dailyBidAvailability(room({bidLimits:limits}), start).canBidAdditional).toBe(true);
    expect(dailyBidAvailability(room({bidLimits:limits,availablePlayers:[forward]}), start).canBidAdditional).toBe(false);
    expect(dailyBidAvailability(room({bidLimits:undefined}), start).canBidAdditional).toBe(false);
    expect(dailyBidAvailability(room({availablePlayers:[]}), start).canBidAdditional).toBe(false);
  });

  it("counts every sealed commitment and keeps closing lots committed until server settlement", () => {
    const auctions = [{...forward, ownBid:5,bidCount:4,endsAt:at(10)}, {...defense,ownBid:7,bidCount:2,endsAt:at(200)}];
    const full = room({ availablePlayers:[], auctions, bidLimits:{F:{maxAmount:0},D:{maxAmount:0}} });
    expect(dailyBidAvailability(full,start + 20_000)).toEqual({count:2,open:true,canBidAdditional:false});
    expect(dailyBidAvailability({...full,auctions:auctions.map(player=>({...player,bidCount:player.bidCount+1}))},start + 20_000).count).toBe(2);
    expect(dailyBidAvailability({...full,auctions:auctions.slice(1)},start + 20_000).count).toBe(1);
  });

  it("allows another frozen-price lot below the rising pool minimum but excludes expired and already-bid lots", () => {
    const cheap = {...forward,id:"cheap",ownBid:null,minimumBid:1,endsAt:at(170)};
    const rising = room({biddingVersion:"minute-floor-v1",nominationMinimum:1,nominationMinimumIncreasesAt:at(60),
      availablePlayers:[forward], auctions:[cheap], bidLimits:{F:{maxAmount:2},D:{maxAmount:0}}});
    expect(dailyBidAvailability(rising,start + 150_000).canBidAdditional).toBe(true);
    expect(dailyBidAvailability(rising,start + 170_000).canBidAdditional).toBe(false);
    expect(dailyBidAvailability({...rising,auctions:[{...cheap,ownBid:1}]},start + 150_000).canBidAdditional).toBe(false);
  });

  it.each([
    [{joined:false},false],
    [{phase:"waiting"},false],
    [{phase:"locked"},false],
    [{auctionEndsAt:at(0)},false],
  ])("does not allow an additional bid outside a joined open auction: %j", (overrides,expected) => {
    expect(dailyBidAvailability(room(overrides),start).canBidAdditional).toBe(expected);
  });
});
