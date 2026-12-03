import { SCORING_CATEGORIES } from "../../shared/scoringCategories.js";
import { bonusPercentText, collectionLabels, collectionStatus, salaryText, scoreText, statText } from "./dailyScorePresentation.js";
import { DailyPlayerName } from "./DailyPlayerName.jsx";
import "./DailyStandings.css";

const slotNames = ["F1", "F2", "F3", "D1", "D2", "Flex 1", "Flex 2"];
export function StatsCollection({ row, room, now }) {
  const status = collectionStatus(row, room, now);
  const label = collectionLabels[status];
  const games = Number.isInteger(row?.gamesCollected) && Number.isInteger(row?.gamesExpected)
    ? ` (${row.gamesCollected} of ${row.gamesExpected} games)` : "";
  return <span className="hds-stats-status hds-collection-dot" data-status={status} role="img" aria-label={label + games} title={label + games}/>;
}

export function StatsCollectionLegend() {
  return <div className="hds-stats-legend" role="group" aria-label="Stats collection legend">
    {["notStarted", "collecting", "collected"].map(status => <span key={status}><i className="hds-stats-status hds-collection-dot" data-status={status} aria-hidden="true"/>{collectionLabels[status]}</span>)}
  </div>;
}

function rosterSlots(roster = []) {
  const slots = Array(7).fill(null);
  // Keep the same natural-then-flex assignment and signed order as the auction board.
  for (const player of roster) {
    const group = player.position === "D" ? "D" : "F";
    const index = slots.findIndex((occupant, i) => !occupant && (i >= 5 || slotNames[i][0] === group));
    if (index >= 0) slots[index] = player;
  }
  return slots;
}

function RosterPlayer({ player }) {
  return player ? <><strong><DailyPlayerName player={player}/></strong><small>{player.team} · {player.position === "D" ? "D" : "F"}</small></> : <span className="hds-empty-slot">Empty slot</span>;
}

export function MobileStandingsStats({ name, row, detailed, rank, slot, rowHeaderId }) {
  const stats = [
    slot ? { label: "Slot", value: slot } : { label: "Rank", value: rank },
    ...(detailed ? SCORING_CATEGORIES.map(({ key, abbreviation, label }) => ({ label: abbreviation, title: label, value: row ? statText(row, key) : "—" })) : []),
    ...(!slot ? [{ label: "FP", title: "Fantasy points before cap bonus", value: scoreText(row?.hockeyPoints) }] : []),
  ];
  return <td className="hds-mobile-stat-strip" headers={rowHeaderId}>
    <div className="hds-mobile-stats-scroll" role="group" aria-label={`${name} statistics`} tabIndex={0}>
      <dl className="hds-mobile-stats">{stats.map(({ label, title, value }) => <div key={label}><dt title={title}>{label}</dt><dd>{value}</dd></div>)}</dl>
    </div>
  </td>;
}

export function StandingsRosterRows({ member, detailed = true, room, now, headerPrefix, rosterId }) {
  return rosterSlots(member.roster).map((player, index) => <tr key={slotNames[index]} className="hds-player-row">
    <td className="hds-roster-slot" headers={`${rosterId}-player-${index}`} data-label="Slot">{slotNames[index]}</td>
    <td className="hds-status-column" headers={`${rosterId}-player-${index} ${headerPrefix}-stats`} data-label="Stats">{player ? <StatsCollection row={player} room={room} now={now}/> : "—"}</td>
    <th scope="row" id={`${rosterId}-player-${index}`} className="hds-roster-player"><RosterPlayer player={player}/></th>
    {detailed && SCORING_CATEGORIES.map(({ key, abbreviation }) => <td key={key} headers={`${rosterId}-player-${index} ${headerPrefix}-${key}`} className="hds-category-stat" data-label={abbreviation}>{player ? statText(player, key) : "—"}</td>)}
    <td className="hds-base-fp" headers={`${rosterId}-player-${index} ${headerPrefix}-fp`} data-label="FP">{player ? scoreText(player.points) : "—"}</td>
    <td className="hds-salary-total" headers={`${rosterId}-player-${index} ${headerPrefix}-salary`} data-label="Salary">{salaryText(player?.price)}</td><td className="hds-player-cap-spacer" aria-hidden="true"/>
    <MobileStandingsStats name={player?.name || slotNames[index]} row={player} detailed={detailed} slot={slotNames[index]} rowHeaderId={`${rosterId}-player-${index}`}/>
    <td className="hds-fp" headers={`${rosterId}-player-${index} ${headerPrefix}-total`} data-label="Total FP">{player ? scoreText(player.points) : "—"}</td>
  </tr>);
}

export function ScoreRosterTable({ member, detailed = false, capBonusRatePercent = 0, room, now }) {
  const capBonus = capBonusRatePercent > 0;
  return <table className={"hds-roster-table" + (detailed ? " hds-roster-table-detailed" : "")}>
    <caption className="hds-visually-hidden">{detailed ? "Roster for " + member.name : "Your roster slots"}</caption>
    <thead><tr><th scope="col">Slot</th><th scope="col">Player</th>
      {detailed && SCORING_CATEGORIES.map(({ key, abbreviation, label }) => <th key={key} scope="col" title={label}>{abbreviation}</th>)}
      <th scope="col" title="Stats collection">Stats</th><th scope="col">Salary</th><th scope="col" title="Fantasy points">FP</th>
    </tr></thead>
    <tbody>{rosterSlots(member.roster).map((player, index) => <tr key={slotNames[index]}>
      <th scope="row">{slotNames[index]}</th>
      <td className="hds-roster-player"><RosterPlayer player={player}/></td>
      {detailed && SCORING_CATEGORIES.map(({ key }) => <td key={key}>{player ? statText(player, key) : "—"}</td>)}
      <td>{player ? <StatsCollection row={player} room={room} now={now}/> : "—"}</td>
      <td>{salaryText(player?.price)}</td>
      <td className="hds-fp">{player ? scoreText(player.points) : "—"}</td>
    </tr>)}</tbody>
    <tfoot><tr><th scope="row" colSpan={detailed ? SCORING_CATEGORIES.length + 3 : 3}>Team total</th>
      <td className="hds-salary-total">{salaryText(member.spent)}{capBonus && <small className="hds-salary-bonus">{bonusPercentText(member.capBonusPercent)}</small>}</td>
      <td className={detailed ? "hds-fp" : "hds-team-total"}>{scoreText(member.points)} {detailed ? "FP" : <small>FP</small>}</td></tr></tfoot>
  </table>;
}

export function DailyScoreRoster({ member, capBonusRatePercent = 0, room, now }) {
  return <section className="hds-own-roster hds-pane" aria-label="Your roster">
    <h2>Your roster</h2>
    {member ? <div className="hds-table-scroll" role="region" aria-label="Your roster details" tabIndex={0}><ScoreRosterTable member={member} capBonusRatePercent={capBonusRatePercent} room={room} now={now}/></div>
      : <p className="hds-empty">You aren’t a participant in this room, so you don’t have a roster here.</p>}
  </section>;
}
