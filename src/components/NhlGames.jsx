import { useId } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, ChevronRight } from "lucide-react";
import { nhlTeamColours } from "../features/players/nhlTeamColours.js";
import { dateTimeFormatter } from "../shared/vancouverTime.js";
import { GameScore, LiveLabel } from "./GameLabels.jsx";
import "./NhlGames.css";

const puckTime = dateTimeFormatter("en-CA", { hour: "numeric", minute: "2-digit", hour12: true });

function periodLabel(period) {
  return period > 3 ? (period === 4 ? "OT" : (period - 3) + "OT") : period ? "P" + period : "";
}

function gameLabel(game, finished, now) {
  const { result, startsAtMs, gameState } = game;
  if (result?.status === "final") {
    return ["Final", ["OT", "SO"].includes(result.periodType) ? result.periodType : ""];
  }
  if (result?.status === "live") {
    const period = result.periodType === "SO" ? "SO" : periodLabel(result.period);
    const clock = result.inIntermission ? "INT" : period === "SO" ? "" : result.timeRemaining;
    return ["Live", [period, clock].filter(Boolean).join(" · ")];
  }
  if (["FINAL", "OFF"].includes(gameState)) return ["Final", "Score unavailable"];
  if (finished) return ["Score unavailable", ""];
  if (["LIVE", "CRIT"].includes(gameState)) return ["Live", "Score pending"];
  if (!Number.isSafeInteger(startsAtMs)) return ["Time TBD", ""];
  const time = puckTime.format(startsAtMs).replaceAll(".", "").replace(/\s+/g, " ").toLowerCase();
  return [time + " PT", startsAtMs <= now ? "Score pending" : ""];
}

function Club({ team, title }) {
  return <span className="hdg-team" title={title} style={nhlTeamColours(team)}>{team}</span>;
}

function Goals({ result }) {
  const { goals, shootoutWinner, awayScore, homeScore } = result;
  if (!goals || (!goals.length && !shootoutWinner && (awayScore || homeScore))) {
    return <p className="hdg-note">Goal details are pending.</p>;
  }
  if (!goals.length && !shootoutWinner) return <p className="hdg-note">No goals yet.</p>;
  return <ol className="hdg-log" aria-label="Goals in order">
    {goals.map((goal, index) => <li key={goal.id}
      data-period-break={index > 0 && goals[index - 1].period !== goal.period}>
      <Club team={goal.team}/>
      <span className="hdg-player"><b>{goal.scorer}</b>
        <small>{goal.assists.length ? (goal.assists.length === 1 ? "Assist" : "Assists") + " · " + goal.assists.join(", ") : "Unassisted"}</small>
      </span>
      <span className="hdg-time">{periodLabel(goal.period)} <b>{goal.timeInPeriod}</b></span>
      <strong>{goal.awayScore}–{goal.homeScore}</strong>
    </li>)}
    {shootoutWinner && <li data-period-break={goals.length > 0}><Club team={shootoutWinner}/><b>Shootout winner</b>
      <span className="hdg-time">SO</span><strong>{awayScore}–{homeScore}</strong></li>}
  </ol>;
}

function Game({ game, finished, now, expanded, toggle, to }) {
  const id = useId();
  const { awayTeam, homeTeam, result } = game;
  const [label, detail] = gameLabel(game, finished, now);
  const teams = result ? awayTeam + " " + result.awayScore + " at " + homeTeam + " " + result.homeScore : awayTeam + " at " + homeTeam;
  const name = [teams, label, detail, result ? "Goals" : "Game details"].filter(Boolean).join(" · ");
  const row = <>
    <span className="hdg-status"><b>{label === "Live" ? <LiveLabel/> : label}</b>{detail && <small>{detail}</small>}</span>
    <span className="hdg-match">
      <Club team={awayTeam} title="Away"/><GameScore result={result}/><Club team={homeTeam} title="Home"/>
    </span>
    <span className="hdg-toggle">{to ? <ChevronRight size={17} aria-hidden="true"/> : toggle &&
      <><span>{result ? "Goals" : "Details"}</span><ChevronDown size={17} aria-hidden="true"/></>}</span>
  </>;
  if (to) return <Link className="hdg-row" to={to} aria-label={name}>{row}</Link>;
  if (!toggle) return <div className="hdg-row">{row}</div>;
  return <>
    <button type="button" className="hdg-row" aria-expanded={expanded} aria-controls={id} onClick={toggle} aria-label={name}>
      {row}
    </button>
    <div id={id} hidden={!expanded}>{expanded && (result ? <Goals result={result}/> :
      <p className="hdg-note">{game.gameState === "FUT" ? "Goals will appear here after puck drop." : "Goal details are unavailable."}</p>)}</div>
  </>;
}

export function NhlGames({ games, now, finished, label, open, onSelect, gameLink, includeScheduled = false }) {
  return <ul className="hdg-games" aria-label={label}>
    {games.map(game => <li key={game.id} data-state={game.result?.status}>
      <Game game={game} now={now} finished={finished} to={gameLink?.(game.id)} expanded={open === game.id}
        toggle={onSelect && (game.result || includeScheduled) ? () => onSelect(open === game.id ? null : game.id) : null}/>
    </li>)}
  </ul>;
}
