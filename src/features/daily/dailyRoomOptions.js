export const DAILY_AUCTION_FORMATS = Object.freeze({
  standard: { label: "Standard", minutes: 30, playerSeconds: 120, intervalMinutes: 15 },
  rapid: { label: "Rapid", minutes: 10, playerSeconds: 60, intervalMinutes: 5 },
});

export function auctionFormatDetails(value) {
  return DAILY_AUCTION_FORMATS[value] ?? DAILY_AUCTION_FORMATS.standard;
}

export function recommendedManagers(gameCount) {
  if (!Number.isSafeInteger(gameCount) || gameCount < 1) return null;
  if (gameCount <= 2) return 6;
  if (gameCount <= 4) return 8;
  if (gameCount <= 7) return 10;
  if (gameCount <= 10) return 12;
  if (gameCount <= 13) return 16;
  return 18;
}

export function dailyGameSelection(game, closesAt, now) {
  const start = game.startsAtMs;
  if (!Number.isSafeInteger(start)) return { included: false, reason: "Start time unavailable" };
  if (["FINAL", "OFF"].includes(game.gameState)) return { included: false, reason: "Finished" };
  if (["LIVE", "CRIT"].includes(game.gameState) || start <= now) return { included: false, reason: "Already started" };
  if (!["FUT", "PRE"].includes(game.gameState)) return { included: false, reason: "Unavailable" };
  if (!Number.isFinite(closesAt)) return { included: null, reason: "Choose a start time" };
  return start >= closesAt ? { included: true, reason: "Included" }
    : { included: false, reason: "Starts before rosters lock" };
}

export function roomAuctionDetails(room) {
  const defaults = auctionFormatDetails(room.auctionFormat);
  return { ...defaults,
    minutes: room.auctionDurationMinutes ?? defaults.minutes,
    playerSeconds: room.playerAuctionSeconds ?? defaults.playerSeconds };
}

export const capRateText = rate => Number(Number(rate).toFixed(2)).toString();
