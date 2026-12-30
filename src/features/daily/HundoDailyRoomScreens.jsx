import { useEffect, useId, useRef, useState } from "react";
import { DailySlateGames } from "./DailySlateGames.jsx";
import { DailyGames } from "./DailyGames.jsx";
import { CalendarDays, Gavel, ListOrdered, Plus } from "lucide-react";
import { Link } from "react-router-dom";
import { routePaths } from "../../app/routePaths.js";
import { DailyScoreRoster, StatsCollectionLegend } from "./DailyScoreRoster.jsx";
import { DailyStandingsTable } from "./DailyStandingsTable.jsx";
import { DailyWinnerBanner } from "./DailyWinnerBanner.jsx";
import { dailyNow, formatDay, formatRoomTimeParts, formatTime, phaseLabels } from "./dailyApi.js";
import { dailyStartTimes } from "./dailyStartTimes.js";
import { auctionFormatDetails, capRateText, dailyGameSelection, recommendedManagers } from "./dailyRoomOptions.js";
import { DailyFormatBadge } from "./DailyFormatBadge.jsx";
import { DailyCapBonusBadge } from "./DailyCapBonusBadge.jsx";
import { DailyManagersBadge } from "./DailyManagersBadge.jsx";
import { defaultDailyRoomName } from "./dailyRoomName.js";
import { DailyCreateGames } from "./DailyCreateGames.jsx";
import { DailyCreateConfirmation } from "./DailyCreateConfirmation.jsx";
import { DailyLiveScoring } from './DailyLiveScoring.jsx';
import "./HundoDailyRoomScreens.css";

const dayStatus = {
  no_games: "No NHL games are scheduled for this day.",
  locked: "No future auction start times remain for this game day.",
  unavailable: "The NHL schedule for this day is temporarily unavailable.",
};

function gameDayLabel(slate) {
  const prefix = { today: "Today", tomorrow: "Tomorrow", next: "Next game day" }[slate.day];
  const day = formatDay(slate.date + "T12:00:00Z");
  return prefix ? prefix + " · " + day : day;
}

const auctionTimeLabel = value => formatDay(value) + " · " + formatTime(value);
const slateDayFormat = new Intl.DateTimeFormat("en-CA", { weekday: "long", month: "short", day: "numeric", timeZone: "UTC" });
const slateDayLabel = date => /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date + "T12:00:00Z"))
  ? slateDayFormat.format(new Date(date + "T12:00:00Z")) : "Game day unavailable";

export function RoomCard({ room, slate, viewer, pending, onJoin, outlineColour }) {
  const headingId = useId();
  const canJoin = !room.joined && room.memberCount < room.capacity && ["waiting", "auction"].includes(room.phase);
  const owner = room.commissionerName || room.members?.find(member => member.id === room.commissionerId)?.name ||
    (viewer?.id === room.commissionerId ? viewer.displayName : null);
  const otherDay = !slate || room.date !== slate.date || formatDay(room.auctionStartsAt) !== formatDay(room.firstGameAt);
  const auctionTime = formatRoomTimeParts(room.auctionStartsAt);
  const rapid = room.auctionFormat === "rapid";
  const afterAuction = ["locked", "finished"].includes(room.phase);
  const scored = (room.members || []).filter(member => Number.isFinite(member.points));
  const leadPoints = Math.max(...scored.map(member => member.points));
  const leaders = room.leaders || (room.winners?.length ? room.winners : scored.filter(member => member.points === leadPoints));
  return <li className="hds-room-card" data-room-outline={room.outlineColour || outlineColour} data-auction-format={rapid ? "rapid" : "standard"}>
    <div className="hds-room-name"><h3 id={headingId}>{room.name}</h3>
      {room.joined && <small className="hds-your-room">Your room</small>}
      {room.phase !== "void" && room.winners?.length ? <small>Winner{room.winners.length > 1 ? "s" : ""} · {room.winners.map(w => w.name).join(" & ")}</small>
        : (room.mode === "practice" || !["waiting", "locked"].includes(room.phase)) && <small>{[room.mode === "practice" && "Practice room", room.phase !== "locked" && phaseLabels[room.phase]].filter(Boolean).join(" · ")}</small>}
      {canJoin && <button type="button" className="hds-button hds-card-join" disabled={pending} aria-label={"Join " + room.name} onClick={() => onJoin(room.id)}>Join room</button>}
      {!canJoin && !room.joined && <small className="hds-room-availability">{room.memberCount >= room.capacity && ["waiting", "auction"].includes(room.phase) ? "Full" : "Joining closed"}</small>}
    </div>
    <div className="hds-auction-ticket">
      <div className="hds-ticket-stub"><Gavel aria-hidden="true"/><span>Auction</span></div>
      <div className="hds-ticket-copy">
        <time dateTime={room.auctionStartsAt} aria-label={"Auction: " + auctionTimeLabel(room.auctionStartsAt)}>
          <span className="hds-ticket-day">{otherDay ? formatDay(room.auctionStartsAt) : auctionTime.weekday}</span>
          <strong className="hds-ticket-time">{auctionTime.clock}{" "}<span>{auctionTime.period} PT</span></strong>
        </time>
        <div className="hds-ticket-details"><DailyFormatBadge room={room}/><DailyCapBonusBadge rate={room.capBonusRatePercent ?? 0}/></div>
      </div>
    </div>
    <div className="hds-room-cell hds-room-commish"><span>{afterAuction ? "Leader" : "Commish"}</span><strong>{afterAuction ? leaders.map(member => member.name).join(" & ") || "—" : owner || "—"}</strong></div>
    <DailyManagersBadge room={room}/>
    <Link className="hds-room-link" aria-describedby={headingId} to={routePaths.dailyRoom(room.id)}>View room</Link>
  </li>;
}

export function DailyLobbyScreen({ rooms = [], outlineColours, slate, slateOptions = [], viewer, pending = false, onJoin }) {
  const byDate = new Map();
  for (const room of rooms) {
    const date = room.date || "";
    if (!byDate.has(date)) byDate.set(date, []);
    byDate.get(date).push(room);
  }
  const groups = [...byDate].sort(([a], [b]) => (a || "9999").localeCompare(b || "9999"));
  const gamesByDate = new Map(slateOptions.map(option => [option.date, option.games || []]));
  return <section className="hds-lobby hds-skin" aria-label="Daily rooms">
    <header className="hds-titleband hds-lobby-heading">
      <div><h1>Rooms</h1><p>Choose a room to play or watch.</p></div>
      <Link className="hds-button hds-open-room" to={routePaths.dailyCreate}><Plus size={22} aria-hidden="true"/>Open A Room</Link>
    </header>
    {groups.map(([date, list]) => <section key={date} className="hds-room-group" aria-label={slateDayLabel(date) + " games"}>
      <header className="hds-day-heading"><h2>{slateDayLabel(date)}</h2><DailySlateGames games={gamesByDate.get(date) || []} ariaLabel={slateDayLabel(date) + " NHL games"}/></header>
      <ul className="hds-room-cards">{list.map(room => <RoomCard key={room.id} room={room} slate={slate} viewer={viewer} pending={pending} onJoin={onJoin} outlineColour={outlineColours?.get(room.id)}/>)}</ul>
    </section>)}
    {!rooms.length && <p className="hds-empty">No rooms are open yet. Open a room to get started.</p>}
  </section>;
}

export function DailyCreateScreen({ options = [], initialDate, today, creationDefaults, practice = false, practiceSlate, viewer, pending, onCreate, onCancel }) {
  const fieldId = useId();
  const [customName, setCustomName] = useState(null);
  const [capacity, setCapacity] = useState(null);
  const [customCapacity, setCustomCapacity] = useState(false);
  const [date, setDate] = useState(initialDate || "");
  const [startsAt, setStartsAt] = useState("");
  const [auctionFormat, setAuctionFormat] = useState("standard");
  const name = customName ?? defaultDailyRoomName(viewer, creationDefaults?.ordinal, auctionFormat);
  const [allowSpectatorChat, setAllowSpectatorChat] = useState(false);
  const [capBonusRatePercent, setCapBonusRatePercent] = useState(0.25);
  const [confirmation, setConfirmation] = useState(null);
  const [now, setNow] = useState(dailyNow);
  const intent = useRef(null);
  useEffect(() => {
    const timer = setInterval(() => setNow(dailyNow()), 1000);
    return () => clearInterval(timer);
  }, []);
  const slate = practice ? practiceSlate : options.find(item => item.date === date);
  const available = slate?.date === date && slate?.status === (practice ? "available" : "open");
  const format = auctionFormatDetails(auctionFormat);
  const startOptions = dailyStartTimes(slate, now, auctionFormat);
  const startGroups = new Map();
  for (const time of startOptions) {
    const day = formatDay(time);
    if (!startGroups.has(day)) startGroups.set(day, []);
    startGroups.get(day).push(time);
  }
  const selectedStart = startOptions.includes(startsAt) ? startsAt : "";
  const closesAt = selectedStart ? Date.parse(selectedStart) + format.minutes * 60_000 : null;
  const endsAt = closesAt === null ? null : new Date(closesAt).toISOString();
  const includedCount = selectedStart && Array.isArray(slate?.games)
    ? slate.games.filter(game => dailyGameSelection(game, closesAt, now).included).length : null;
  const recommendation = practice ? null : recommendedManagers(includedCount);
  const count = capacity === null ? recommendation ?? 8 : Number(capacity);
  const validCapacity = Number.isSafeInteger(count) && count >= 1;
  const valid = available && name.trim() && validCapacity && (practice || (selectedStart && includedCount !== 0));
  const schedule = !available ? (dayStatus[slate?.status] || "Select an available game day.")
    : practice ? "Bidding starts immediately and lasts 30 minutes. Points include plays from the full day’s games."
    : selectedStart ? "Auction opens " + auctionTimeLabel(selectedStart) + " · Auction ends " + auctionTimeLabel(endsAt)
      : startOptions.length ? "Only games starting at or after the auction ends are included. Games already started are excluded."
        : "No future auction start times remain for this game day. Choose another day.";
  function create() {
    if (!valid || pending || (!practice && Date.parse(selectedStart) <= dailyNow())) { setConfirmation(null); return; }
    const body = { name: name.trim(), capacity: count, slateDate: date, allowSpectatorChat, capBonusRatePercent, auctionFormat,
      ...(customName === null ? { nameIsDefault: true } : {}),
      ...(practice ? { mode: "practice" } : {auctionStartsAt:selectedStart}) };
    const signature = JSON.stringify(body);
    if (intent.current?.signature !== signature) intent.current = { signature, key: crypto.randomUUID() };
    onCreate(body, intent.current.key);
    setConfirmation(null);
  }
  function submit(event) {
    event.preventDefault();
    if (!valid || pending) return;
    if (!practice && (slate.day === "tomorrow" || date > today)) setConfirmation({date,startsAt:selectedStart,tomorrow:slate.day === "tomorrow",durationMinutes:format.minutes});
    else create();
  }
  return <section className="hds-create-screen hds-skin">
    <header className="hds-titleband"><h1>{practice ? "Practice with today’s games" : "Open a room"}</h1></header>
    <div className="hds-create-columns">
      <form className="hds-form hds-pane" onSubmit={submit}>
        <div className="hds-form-row"><label htmlFor={fieldId + "-name"}>Room name</label>
          <input id={fieldId + "-name"} autoFocus required maxLength={60} value={name} disabled={pending} onChange={e => setCustomName(e.target.value)}/></div>
        <div className="hds-form-row"><label htmlFor={fieldId + "-day"}>Game day</label>
          {practice ? <output id={fieldId + "-day"}>{slate?.date ? gameDayLabel(slate) : "Unavailable"}</output> :
          <select id={fieldId + "-day"} value={slate ? date : ""} disabled={pending} aria-describedby={fieldId + "-schedule"} onChange={e => { setDate(e.target.value); setStartsAt(""); }}>
            {!slate && <option value="">Choose a game day</option>}
            {options.map(item => <option key={item.date} value={item.date}>{gameDayLabel(item)}</option>)}</select>}
        </div>
        {!practice && <fieldset className="hds-format-choice hds-form-row" disabled={pending}>
          <legend>Auction format</legend>
          <div>{["standard", "rapid"].map(value => {
            const details = auctionFormatDetails(value);
            return <label key={value} data-selected={auctionFormat === value} data-format={value}>
              <input type="radio" name={fieldId + "-format"} value={value} checked={auctionFormat === value}
                aria-label={details.label} onChange={() => { setAuctionFormat(value); setStartsAt(""); }}/>
              <span><strong>{details.label}</strong><small>{details.minutes}-minute room · {details.playerSeconds}s player auctions</small></span>
            </label>;
          })}</div>
        </fieldset>}
        {!practice && <div className="hds-form-row"><label htmlFor={fieldId + "-start"}>Auction start time</label>
          <select id={fieldId + "-start"} required value={selectedStart} disabled={pending || !available || !startOptions.length}
            aria-describedby={fieldId + "-schedule"} onChange={event => setStartsAt(event.target.value)}>
            <option value="">Choose a start time</option>
            {[...startGroups].map(([day, times]) => <optgroup key={day} label={day}>
              {times.map(time => <option key={time} value={time}>{auctionTimeLabel(time)}</option>)}
            </optgroup>)}
          </select><small>{format.intervalMinutes}-minute intervals · {format.minutes}-minute auction</small>
        </div>}
        <div className="hds-form-row"><label htmlFor={fieldId + "-seats"}>Maximum managers</label>
          <select id={fieldId + "-seats"} value={customCapacity ? "custom" : String(count)} disabled={pending}
            aria-describedby={fieldId + "-seats-help"} onChange={event => {
              setCustomCapacity(event.target.value === "custom");
              setCapacity(event.target.value === "custom" ? String(count) : event.target.value);
            }}>
            {Array.from({ length: 18 }, (_, index) => index + 1).map(value => <option key={value} value={value}>{value}</option>)}
            <option value="custom">Custom…</option>
          </select>
          {customCapacity && <><label htmlFor={fieldId + "-custom-seats"}>Custom maximum managers</label>
            <input id={fieldId + "-custom-seats"} type="number" min="1" step="1" required value={capacity} disabled={pending} onChange={event => setCapacity(event.target.value)}/></>}
          <small id={fieldId + "-seats-help"}>{recommendation ? `Recommended: ${recommendation} for ${includedCount} included ${includedCount === 1 ? "game" : "games"}.`
            : practice ? "Choose how many managers can join." : "Choose an auction time for a manager recommendation."}</small>
        </div>
        <div className="hds-form-row">
          <label htmlFor={fieldId + "-cap-bonus"}>Cap savings bonus</label>
          <select id={fieldId + "-cap-bonus"} value={capBonusRatePercent} disabled={pending} aria-describedby={fieldId + "-cap-help"}
            onChange={event => setCapBonusRatePercent(Number(event.target.value))}>
            {Array.from({ length: 11 }, (_, index) => index / 20).map(rate => <option key={rate} value={rate}>{rate === 0 ? "Off · 0%" : capRateText(rate) + "%"}</option>)}
          </select>
          <small id={fieldId + "-cap-help"}>% per $1 unspent, added to positive team FP. Fixed once the room is created.</small>
        </div>
        <div className="hds-form-row hds-chat-choice">
          <label htmlFor={fieldId + "-spectator-chat"}><input type="checkbox" id={fieldId + "-spectator-chat"}
            checked={allowSpectatorChat} disabled={pending} aria-describedby={fieldId + "-chat-help"}
            onChange={event => setAllowSpectatorChat(event.target.checked)}/>Allow spectators in chat</label>
          <small id={fieldId + "-chat-help"}>Let signed-in spectators read and post in this room’s chat. Otherwise, chat stays members-only.</small>
        </div>
        <div className="hds-form-actions"><button type="submit" className="hds-button hds-button-solid" disabled={pending || !valid}>{practice ? "Start practice room" : "Create room"}</button>
          <button type="button" className="hds-cancel" disabled={pending} onClick={onCancel}>Cancel</button></div>
      </form>
      <aside className="hds-preview hds-pane" aria-label="Room preview">
        <h2>Room preview</h2><h3>{name.trim() || "Your room"}</h3>
        <div className="hds-preview-meta"><p><b>Commish</b> {viewer?.displayName || "You"}</p><p><b>Managers</b> <strong>1/{validCapacity ? count : "—"}</strong></p></div>
        <p className="hds-preview-note"><strong>Chat</strong> · {allowSpectatorChat ? "Members and spectators" : "Members only"}</p>
        {available && <dl className="hds-preview-times"><div><dt>Auction opens</dt><dd>{practice ? "Immediately" : selectedStart ? auctionTimeLabel(selectedStart) : "Choose a time"}</dd></div>
          <div><dt>Auction ends</dt><dd>{practice ? "In 30 minutes" : endsAt ? auctionTimeLabel(endsAt) : format.minutes + " minutes after opening"}</dd></div>
          {!practice && <div><dt>First included puck drop</dt><dd>{selectedStart && Array.isArray(slate.games)
            ? includedCount ? auctionTimeLabel(Math.min(...slate.games.filter(game => dailyGameSelection(game, closesAt, now).included).map(game => game.startsAtMs))) : "No games included"
            : selectedStart ? auctionTimeLabel(slate.firstGameAt) : "Choose a time"}</dd></div>}</dl>}
        {!practice && <DailyCreateGames games={slate?.games} closesAt={closesAt} now={now}/>}
        <p id={fieldId + "-schedule"} className="hds-preview-note">{schedule}</p>
        <p className="hds-preview-note"><strong>Rising minimum</strong> · New players start at $1, then $1 more every {auctionFormat === "rapid" ? "30 seconds" : "minute"}. Each player keeps the minimum from when their auction opened. Save enough cap for later picks.</p>
        <p className="hds-preview-note"><strong>Cap savings bonus · {capBonusRatePercent > 0 ? capRateText(capBonusRatePercent) + "%/$1" : "Off"}</strong> · {capBonusRatePercent > 0
          ? `Every $1 unspent adds ${capRateText(capBonusRatePercent)}% to positive team FP. A $60 roster gets a ${capRateText(40 * capBonusRatePercent)}% boost.`
          : "Team score uses hockey FP only. Unspent cap adds no bonus."}</p>
        {available && !practice && selectedStart && <p className="hds-preview-note">{Date.parse(selectedStart) - 600_000 > now
          ? "Reminder at " + auctionTimeLabel(Date.parse(selectedStart) - 600_000) : "Starts within 10 minutes — participants receive a reminder as they join."}</p>}
      </aside>
    </div>
    {confirmation && <DailyCreateConfirmation {...confirmation} onCancel={() => setConfirmation(null)} onConfirm={create}/>}
  </section>;
}

function standingsMargin(members, viewerId, finished, winners) {
  const leader = members[0];
  const mine = members.find(member => member.id === viewerId);
  if (!Number.isFinite(leader?.points)) return null;
  if (finished) {
    if (winners.length > 1) return "Tied for first";
    if (winners.length === 1 && Number.isFinite(members[1]?.points)) return "Won by " + (winners[0].points - members[1].points).toFixed(2) + " FP";
  } else if (Number.isFinite(mine?.points) && mine.points < leader.points) {
    const ahead = members[1]?.points === leader.points ? "the leaders" : leader.name;
    return (leader.points - mine.points).toFixed(2) + " FP behind " + ahead;
  }
  return null;
}

export function DailyScoreboard({ room, viewer }) {
  const [showGames, setShowGames] = useState(false);
  const panelId = useId();
  const now = dailyNow();
  const members = [...room.members].sort((a,b) => (b.points ?? -Infinity) - (a.points ?? -Infinity));
  const mine = members.find(member => member.id === viewer?.id);
  const finished = room.phase === "finished";
  const winners = room.winners || [];
  const margin = standingsMargin(members, viewer?.id, finished, winners);
  if (room.phase === "void") return <div className="hds-skin"><p className="hds-empty" role="status">Room voided.{" "}
    {room.voidReason === "insufficient_participation" && <>At least two managers must each draft a player.{" "}</>}
    No winner was awarded. This room does not count in history or the leaderboard.</p>
    <DailySlateGames games={room.games}/>
    <DailyScoreRoster member={mine} room={room} now={dailyNow()}/></div>;
  return <div className={"hds-skin hds-results" + (finished ? " hds-final" : "")}>
    {finished && winners.length > 0 && <DailyWinnerBanner winners={winners} roomName={room.name}/>}
    <header className="hds-standings-title">
      <div className="hdg-switch" role="group" aria-label="Room view">
        <button type="button" aria-pressed={!showGames} aria-controls={panelId + "-standings"} onClick={() => setShowGames(false)}>
          <ListOrdered size={17} aria-hidden="true"/>Standings
        </button>
        <button type="button" aria-pressed={showGames} aria-controls={panelId + "-games"} onClick={() => setShowGames(true)}>
          <CalendarDays size={16} aria-hidden="true"/>Games
        </button>
      </div>
      {showGames ? <h2 className="hdg-date">NHL games{room.date && <time dateTime={room.date}>{slateDayLabel(room.date)}</time>}</h2>
        : <>{!finished && <h2 className="hds-visually-hidden">Room standings</h2>}<DailySlateGames games={room.games} label={null}/></>}
    </header>
    {!finished && <DailyLiveScoring live={room.live}/>}
    <div className="hds-scorebook"><section id={panelId + "-standings"} hidden={showGames} className="hds-rankings hds-pane" aria-label={finished ? "Final standings" : "Room standings"}>
      {finished && <h2>Final standings</h2>}
      <StatsCollectionLegend/>
      <DailyStandingsTable room={room} viewer={viewer}/>
      {margin && <p className="hds-margin">{margin}</p>}
    </section>
    <section id={panelId + "-games"} hidden={!showGames} className="hdg-panel hds-pane" aria-label="NHL games">
      <DailyGames games={room.games} finished={finished} now={now}/>
    </section>
    <DailyScoreRoster member={mine} capBonusRatePercent={room.capBonusRatePercent} room={room} now={now}/></div>
  </div>;
}
