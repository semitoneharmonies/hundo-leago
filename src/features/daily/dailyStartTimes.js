import { dailyNow } from "./dailyApi.js";
import { auctionFormatDetails, dailyGameSelection } from "./dailyRoomOptions.js";

export const DAILY_AUCTION_MS = 30 * 60_000;

function expandStartRange(range, intervalMinutes) {
  if (!range || typeof range !== "object" || Array.isArray(range) || range.stepMinutes !== intervalMinutes ||
      typeof range.first !== "string" || typeof range.last !== "string") return [];
  const first = Date.parse(range.first), last = Date.parse(range.last), step = intervalMinutes * 60_000;
  if (!Number.isSafeInteger(first) || !Number.isSafeInteger(last) || last < first ||
      last - first > 8 * 86_400_000 || first % step !== 0 || last % step !== 0) return [];
  return Array.from({ length: (last - first) / step + 1 }, (_, index) => new Date(first + index * step).toISOString());
}

export function dailyStartTimes(slate, now = dailyNow(), format = "standard") {
  if (slate?.status !== "open") return [];
  const { minutes, intervalMinutes } = auctionFormatDetails(format);
  const duration = minutes * 60_000;
  const timestamp = value => typeof value === "number" ? value : Date.parse(value);
  const latest = timestamp(slate.firstGameAt) - duration;
  // Prefer the bounded range; older servers retain their arrays/default.
  const rangeKey = format === "rapid" ? "rapidAuctionStartRange" : "auctionStartRange";
  const candidates = Object.hasOwn(slate, rangeKey) ? expandStartRange(slate[rangeKey], intervalMinutes)
    : format === "rapid" ? (slate.rapidAuctionStartOptions ?? [])
    : Array.isArray(slate.auctionStartOptions) ? slate.auctionStartOptions : [slate.auctionStartsAt];
  return [...new Set(candidates.map(value => typeof value === "number" && Number.isFinite(value) ? new Date(value).toISOString() : value))].filter(value => {
    const time = Date.parse(value);
    const eligible = Array.isArray(slate.games)
      ? slate.games.some(game => dailyGameSelection(game, time + duration, now).included)
      : time <= latest;
    return Number.isFinite(time) && time > now && eligible && time % (intervalMinutes * 60_000) === 0;
  }).sort((a,b) => Date.parse(a) - Date.parse(b));
}
