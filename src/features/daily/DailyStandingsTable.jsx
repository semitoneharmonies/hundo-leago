import { Fragment, useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { SCORING_CATEGORIES } from "../../shared/scoringCategories.js";
import { dailyNow } from "./dailyApi.js";
import { DailyUserStripes } from "./DailyUserStripes.jsx";
import { StandingsRosterRows, StatsCollection } from "./DailyScoreRoster.jsx";
import { bonusPercentText, bonusPointsText, salaryText, scoreText, statText } from "./dailyScorePresentation.js";
import "./DailyStandings.css";

export function DailyStandingsTable({ room, viewer, detailed = true, ariaLabel = "Manager rankings" }) {
  const [expanded, setExpanded] = useState([]);
  const prefix = useId();
  const now = dailyNow();
  const members = [...(room.members || [])].sort((a, b) => (b.points ?? -Infinity) - (a.points ?? -Infinity));
  const ranks = new Map();
  members.forEach((member, index) => { if (!ranks.has(member.points)) ranks.set(member.points, index + 1); });
  const capBonus = room.capBonusRatePercent > 0;
  return <div className="hds-table-scroll hds-standings-scroll" role="region" aria-label="Standings and player stats" tabIndex={0}>
    <table className={"hds-standings-table hds-contiguous" + (detailed ? "" : " hds-standings-compact")} aria-label={ariaLabel}>
      <thead><tr><th scope="col">Rank</th><th scope="col" className="hds-status-column">Stats</th><th scope="col">Manager / Player</th>
        {detailed && SCORING_CATEGORIES.map(({ key, abbreviation, label }) => <th key={key} scope="col" title={label}>{abbreviation}</th>)}
        <th scope="col" title="Fantasy points before cap bonus">FP</th><th scope="col" className="hds-salary-column">Salary</th><th scope="col" className="hds-cap-column">Cap bonus</th><th scope="col" title="Fantasy points">Total FP</th>
      </tr></thead>
      {members.map((member, index) => {
        const open = expanded.includes(member.id);
        const rosterId = `${prefix}-roster-${index}`;
        const accent = room.phase === "finished" ? room.winners?.some(winner => winner.id === member.id) : viewer?.id === member.id;
        return <Fragment key={member.id}>
          <tbody><tr className="hds-manager-row" data-accent={Boolean(accent)}>
            <td data-label="Rank">{Number.isFinite(member.points) ? ranks.get(member.points) : "—"}</td>
            <td className="hds-status-column" data-label="Stats"><StatsCollection row={member} room={room} now={now}/></td>
            <th scope="row" className="hd-user-stripe-cell"><DailyUserStripes appearance={member.dailyAppearance}/><button type="button" className="hds-score-name" aria-expanded={open} aria-controls={rosterId}
              onClick={() => setExpanded(current => current.includes(member.id) ? current.filter(id => id !== member.id) : [...current, member.id])}>
              <ChevronDown aria-hidden="true"/>{member.name}{member.id === viewer?.id && " (you)"}</button></th>
            {detailed && SCORING_CATEGORIES.map(({ key, abbreviation }) => <td key={key} data-label={abbreviation}>{statText(member, key)}</td>)}
            <td className="hds-base-fp" data-label="FP">{scoreText(member.hockeyPoints)}</td>
            <td className="hds-salary-total" data-label="Salary">{salaryText(member.spent)}{capBonus && <small className="hds-salary-bonus">{bonusPercentText(member.capBonusPercent)}</small>}</td>
            <td className="hds-cap-bonus" data-label="Cap bonus">{capBonus ? bonusPointsText(member.capBonusPoints) : "—"}</td>
            <td className="hds-fp" data-label="Total FP">{scoreText(member.points)}</td>
          </tr></tbody>
          <tbody id={rosterId} className="hds-roster-rows" hidden={!open}>
            {open && <StandingsRosterRows member={member} detailed={detailed} room={room} now={now}/>}
          </tbody>
        </Fragment>;
      })}
    </table>
  </div>;
}
