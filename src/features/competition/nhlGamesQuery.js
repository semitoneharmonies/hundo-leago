import { queryOptions } from "@tanstack/react-query";
import { ResponseContractError } from "../../shared/api/responseContracts.js";
import { validMatchupDate } from "./matchupDaySelection.js";

const count = value => Number.isSafeInteger(value) && value >= 0;
const timestamp = value => count(value) && value <= 8.64e15;
const clock = value => typeof value === "string" && /^(?:[01]\d:[0-5]\d|20:00)$/.test(value);
const team = value => typeof value === "string" && /^[A-Z]{2,3}$/.test(value);
const name = value => typeof value === "string" && value.trim().length > 0;

function validate(condition) {
  if (!condition) throw new ResponseContractError("NHL game details are unavailable.");
}

function validateResult({ result, awayTeam, homeTeam, gameState }) {
  const { goals, awayScore, homeScore, shootoutWinner } = result;
  validate(["live", "final"].includes(result.status) && gameState === result.status.toUpperCase());
  validate(count(awayScore) && count(homeScore) && timestamp(result.updatedAtMs));
  validate(result.period === null || (count(result.period) && result.period > 0));
  validate([null, "REG", "OT", "SO"].includes(result.periodType) && typeof result.inIntermission === "boolean");
  validate(result.timeRemaining === null || clock(result.timeRemaining));
  validate(shootoutWinner === null || (result.status === "final" && [awayTeam, homeTeam].includes(shootoutWinner)));
  if (goals === null) return;
  validate(Array.isArray(goals));
  let away = 0, home = 0;
  const ids = new Set();
  for (const goal of goals) {
    validate(name(goal?.id) && !ids.has(goal.id) && name(goal.scorer) && [awayTeam, homeTeam].includes(goal.team));
    ids.add(goal.id);
    validate(Array.isArray(goal.assists) && goal.assists.length <= 2 && goal.assists.every(name));
    validate(count(goal.period) && goal.period > 0 && clock(goal.timeInPeriod));
    if (goal.team === awayTeam) away++;
    else home++;
    validate(goal.awayScore === away && goal.homeScore === home);
  }
  validate(away + Number(shootoutWinner === awayTeam) === awayScore && home + Number(shootoutWinner === homeTeam) === homeScore);
}

export function validateNhlGames(data) {
  validate(validMatchupDate(data?.date) && ["available", "stale", "unavailable"].includes(data.status));
  validate((data.updatedAtMs === null || timestamp(data.updatedAtMs)) && Array.isArray(data.games));
  const ids = new Set();
  for (const game of data.games) {
    validate(typeof game?.id === "string" && /^\d{10}$/.test(game.id) && !ids.has(game.id));
    ids.add(game.id);
    validate(team(game.awayTeam) && team(game.homeTeam) && game.awayTeam !== game.homeTeam);
    validate((game.startsAtMs === null || timestamp(game.startsAtMs)) && [null, "FUT", "LIVE", "FINAL"].includes(game.gameState));
    if (game.result != null) validateResult(game);
  }
}

// Both screens observe the same private query, including goal details. Opening
// the Matchups page can render the selected game before a background refresh.
export function nhlGamesQuery(httpClient, leagueId) {
  return queryOptions({
    queryKey: ["league", leagueId, "nhl-games"],
    queryFn: async ({ signal }) => (await httpClient.request(`/api/v1/leagues/${encodeURIComponent(leagueId)}/nhl-games`, {
      authenticated: true, dataKind: "object", validateData: validateNhlGames, signal,
    })).data,
    meta: { private: true, leagueId },
    staleTime: 25_000,
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  });
}
