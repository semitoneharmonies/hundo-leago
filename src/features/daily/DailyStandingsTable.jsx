import { Fragment, useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { SCORING_CATEGORIES } from "../../shared/scoringCategories.js";
import { dailyNow } from "./dailyApi.js";
import { DailyUserStripes } from "./DailyUserStripes.jsx";
import { MobileStandingsStats, StandingsRosterRows, StatsCollection } from "./DailyScoreRoster.jsx";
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
      <thead><tr><th scope="col" id={`${prefix}-rank`}>Rank</th><th scope="col" id={`${prefix}-stats`} className="hds-status-column">Stats</th><th scope="col">Manager / Player</th>
        {detailed && SCORING_CATEGORIES.map(({ key, abbreviation, label }) => <th key={key} id={`${prefix}-${key}`} scope="col" title={label}>{abbreviation}</th>)}
        <th scope="col" id={`${prefix}-fp`} title="Fantasy points before cap bonus">FP</th><th scope="col" id={`${prefix}-salary`} className="hds-salary-column">Salary</th><th scope="col" id={`${prefix}-bonus`} className="hds-cap-column">Cap bonus</th><th scope="col" id={`${prefix}-total`} title="Fantasy points">Total FP</th>
      </tr></thead>
      {members.map((member, index) => {
        const open = expanded.includes(member.id);
        const rosterId = `${prefix}-roster-${index}`;
        const rank = Number.isFinite(member.points) ? ranks.get(member.points) : "—";
        const name = member.name + (member.id === viewer?.id ? " (you)" : "");
        const accent = room.phase === "finished" ? room.winners?.some(winner => winner.id === member.id) : viewer?.id === member.id;
        return <Fragment key={member.id}>
          <tbody><tr className="hds-manager-row" data-accent={Boolean(accent)}>
            <td className="hds-rank" headers={`${rosterId}-manager ${prefix}-rank`} data-label="Rank">{rank}</td>
            <td className="hds-status-column" headers={`${rosterId}-manager ${prefix}-stats`} data-label="Stats"><StatsCollection row={member} room={room} now={now}/></td>
            <th scope="row" id={`${rosterId}-manager`} className="hd-user-stripe-cell"><DailyUserStripes appearance={member.dailyAppearance}/><button type="button" className="hds-score-name" aria-expanded={open} aria-controls={rosterId}
              onClick={() => setExpanded(current => current.includes(member.id) ? current.filter(id => id !== member.id) : [...current, member.id])}>
              <ChevronDown aria-hidden="true"/><span className="hds-score-name-text" title={name}>{name}</span></button></th>
            {detailed && SCORING_CATEGORIES.map(({ key, abbreviation }) => <td key={key} headers={`${rosterId}-manager ${prefix}-${key}`} className="hds-category-stat" data-label={abbreviation}>{statText(member, key)}</td>)}
            <td className="hds-base-fp" headers={`${rosterId}-manager ${prefix}-fp`} data-label="FP">{scoreText(member.hockeyPoints)}</td>
            <td className="hds-salary-total" headers={`${rosterId}-manager ${prefix}-salary`} data-label="Salary">{salaryText(member.spent)}{capBonus && <small className="hds-salary-bonus">{bonusPercentText(member.capBonusPercent)}</small>}</td>
            <td className="hds-cap-bonus" headers={`${rosterId}-manager ${prefix}-bonus`} data-label="Cap bonus">{capBonus ? bonusPointsText(member.capBonusPoints) : "—"}</td>
            <MobileStandingsStats name={member.name} row={member} detailed={detailed} rank={rank} rowHeaderId={`${rosterId}-manager`}/>
            <td className="hds-fp" headers={`${rosterId}-manager ${prefix}-total`} data-label="Total FP">{scoreText(member.points)}</td>
          </tr></tbody>
          <tbody id={rosterId} className="hds-roster-rows" hidden={!open}>
            {open && <StandingsRosterRows member={member} detailed={detailed} room={room} now={now} headerPrefix={prefix} rosterId={rosterId}/>}
          </tbody>
        </Fragment>;
      })}
    </table>
  </div>;
}
