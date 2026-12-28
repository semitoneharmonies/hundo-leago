import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import { TeamMark } from "../../components/HundoUi.jsx";
import { routePaths } from "../../app/routePaths.js";
import { fantasyPoints } from "../../shared/hundoFormat.js";
import { useCurrentTime } from "../../shared/useCurrentTime.js";
import { dateTimeFormatter } from "../../shared/vancouverTime.js";
import { matchupWeeksQuery } from "./competitionQueries.js";
import "./TeamMatchupHistory.css";

const monthDay = dateTimeFormatter("en-US", { month: "short", day: "numeric" });

function WeekDates({ week }) {
  // Week ends are exclusive. The final millisecond still belongs to the last playing day.
  const lastDay = Math.max(week.startsAtMs, week.endsAtMs - 1);
  return <td className="hl-team-history-dates">
    <span>{monthDay.format(week.startsAtMs)}</span> – <span>{monthDay.format(lastDay)}</span>
  </td>;
}

function historyRows(teamId, results, weeks) {
  const rows = new Map();
  for (const result of results) {
    const matchup = result.matchup;
    if (![matchup.homeTeam.id, matchup.awayTeam.id].includes(teamId)) continue;
    rows.set(matchup.id, { week: result.week, matchup, result });
  }
  for (const week of weeks) {
    if (week.status === "cancelled" || week.weekKey?.startsWith("playoff-")) continue;
    for (const matchup of week.matchups) {
      if ([matchup.homeTeam.id, matchup.awayTeam.id].includes(teamId) && !rows.has(matchup.id)) {
        rows.set(matchup.id, { week, matchup });
      }
    }
    if (week.byes.some(({ team }) => team.id === teamId)) rows.set("bye-" + week.id, { week, bye: true });
  }
  return [...rows.values()].sort((a, b) => a.week.sequence - b.week.sequence);
}

export function TeamMatchupHistory({ teamId, teamName, leagueId, seasonId, results, teams, httpClient, id }) {
  const weeks = useQuery(matchupWeeksQuery(httpClient, leagueId, seasonId));
  const navigate = useNavigate();
  const nowMs = useCurrentTime();
  const rows = historyRows(teamId, results, weeks.data?.weeks || []);
  return <section id={id} className="hl-team-matchup-history" aria-label={teamName + " matchup history"}>
    <h3>{teamName} · matchup history</h3>
    {weeks.isPending && <p role="status">Loading the season schedule…</p>}
    {weeks.isError && <p role="alert">The rest of the schedule could not be loaded. Available final results are shown below.</p>}
    {!rows.length ? <p>No matchups recorded for this team yet.</p> : <table className="hl-team-history-table">
      <thead><tr><th scope="col">Week</th><th scope="col">Dates</th><th scope="col">Opponent</th><th scope="col">Final score</th><th scope="col" title={teamName + " FP minus opponent FP"}>Diff</th><th scope="col">Result</th></tr></thead>
      <tbody>{rows.map(({ week, matchup, result, bye }) => {
        if (bye) return <tr key={"bye-" + week.id}><th scope="row">Week {week.sequence}</th><WeekDates week={week} /><td>Bye</td><td>—</td><td>—</td><td>No matchup</td></tr>;
        const home = matchup.homeTeam.id === teamId;
        const originalOpponent = home ? matchup.awayTeam : matchup.homeTeam;
        const opponent = teams.get(originalOpponent.id) || originalOpponent;
        const ownScore = result ? (home ? result.homeScoreHundredths : result.awayScoreHundredths) : null;
        const opponentScore = result ? (home ? result.awayScoreHundredths : result.homeScoreHundredths) : null;
        const diff = result ? ownScore - opponentScore : null;
        const status = result ? diff > 0 ? "Win" : diff < 0 ? "Loss" : "Tie"
          : week.startsAtMs > nowMs ? "Scheduled" : week.endsAtMs <= nowMs ? "Not finalized" : "In progress";
        const to = routePaths.leagueMatchups(leagueId) + "?" + new URLSearchParams({ season: seasonId, week: week.id, matchup: matchup.id });
        return <tr key={matchup.id} className="hl-team-history-matchup" data-result={status.toLowerCase()} onClick={event => {
          if (!event.target.closest("a,button")) navigate(to);
        }}>
          <th scope="row">Week {week.sequence}</th>
          <WeekDates week={week} />
          <td><Link to={to} aria-label={`View week ${week.sequence} matchup: ${teamName} vs ${opponent.name}`}>
            <TeamMark team={opponent} logoUrl={opponent.logoReference ? httpClient.resourceUrl(opponent.logoReference) : null} />
            <span>{opponent.name}</span>
          </Link></td>
          <td className="is-mono">{result ? fantasyPoints(ownScore) + " – " + fantasyPoints(opponentScore) : "—"}</td>
          <td className="is-mono">{diff === null ? "—" : (diff > 0 ? "+" : "") + fantasyPoints(diff)}</td>
          <td><span className="hl-team-history-result">{status}</span></td>
        </tr>;
      })}</tbody>
    </table>}
  </section>;
}
