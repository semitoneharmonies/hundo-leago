import { dailyNow } from "./dailyApi.js";
import { playerMinimum } from "./dailyBidMinimum.js";

export function dailyBidAvailability(room, now = dailyNow()) {
  const endsAt = Date.parse(room.auctionEndsAt);
  const open = room.phase === "auction" && (!Number.isFinite(endsAt) || now < endsAt);
  // A closing lot remains committed until the server settles and removes it.
  const count = room.auctions.filter(player => player.ownBid != null).length;
  const canBidAdditional = room.joined && open && [...room.availablePlayers, ...room.auctions].some(player => {
    if (player.ownBid != null || (player.endsAt && Date.parse(player.endsAt) <= now)) return false;
    const group = player.position === "D" ? "D" : "F";
    const maximum = room.bidLimits?.[group]?.maxAmount;
    return Number.isFinite(maximum) && maximum >= playerMinimum(room, player, now);
  });
  return { count, open, canBidAdditional: Boolean(canBidAdditional) };
}
