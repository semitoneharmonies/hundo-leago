import { hasProvisionalStats } from './dailyLiveScoring.js';

export const scoreText = points => Number.isFinite(points) ? points.toFixed(2) : "—";
export const salaryText = spent => Number.isSafeInteger(spent) && spent >= 0 ? "$" + spent : "—";
export const bonusPercentText = percent => Number.isFinite(percent) && percent >= 0 ? `+${percent}%` : "—";
export const bonusPointsText = points => Number.isFinite(points) && points >= 0 ? `+${scoreText(points)}` : "—";

export const collectionLabels = Object.freeze({
  notStarted: "Game not started",
  collecting: "Stats being collected",
  collected: "Stats collected",
  unavailable: "Stats unavailable",
});

export function collectionStatus(row, { games = [], firstGameAt } = {}, now = Date.now()) {
  if (hasProvisionalStats(row) || row?.statsStatus === "partial") return "collecting";
  if (row?.statsStatus === "collected") return "collected";
  if (row?.statsStatus !== "pending") return "unavailable";
  const teams = new Set(row.team ? [row.team] : (row.roster || []).map(player => player.team));
  const relevant = games.filter(game => teams.has(game.awayTeam) || teams.has(game.homeTeam));
  if (relevant.length && relevant.every(game => Number.isFinite(game.startsAtMs) && game.startsAtMs > now)) return "notStarted";
  // Older room responses lack individual game times. Only a future first game proves pregame status.
  if (!relevant.some(game => Number.isFinite(game.startsAtMs) && game.startsAtMs <= now) && Date.parse(firstGameAt) > now) return "notStarted";
  return "collecting";
}

export function statText(row, key) {
  if (!hasProvisionalStats(row) && !["partial", "collected"].includes(row?.statsStatus)) return "—";
  const value = row.scoringStats?.[key];
  return Number.isFinite(value) ? value : "—";
}
