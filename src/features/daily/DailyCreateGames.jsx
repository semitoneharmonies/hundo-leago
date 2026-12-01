import { formatTime } from "./dailyApi.js";
import { dailyGameSelection } from "./dailyRoomOptions.js";
import "./DailyCreateGames.css";

export function DailyCreateGames({ games, closesAt, now }) {
  if (!Array.isArray(games)) return <p className="hds-preview-note">Game details are unavailable for this day.</p>;
  if (!games.length) return <p className="hds-preview-note">No NHL games are scheduled for this day.</p>;
  const ordered = [...games].sort((a, b) => (a.startsAtMs ?? Infinity) - (b.startsAtMs ?? Infinity)
    || String(a.id).localeCompare(String(b.id)));
  const included = ordered.filter(game => dailyGameSelection(game, closesAt, now).included).length;
  return <section className="hds-create-games" aria-label="Game selection">
    <p>{Number.isFinite(closesAt) ? `${included} of ${games.length} games included` : "Choose an auction start time to see which games are included."}</p>
    <table>
      <caption>NHL games for this day</caption>
      <thead><tr><th scope="col">Game</th><th scope="col">Puck drop</th><th scope="col">Status</th></tr></thead>
      <tbody>{ordered.map(game => {
        const selection = dailyGameSelection(game, closesAt, now);
        return <tr key={game.id} data-included={selection.included === null ? "pending" : selection.included}>
          <th scope="row">{game.awayTeam} <span>@</span> {game.homeTeam}</th>
          <td>{Number.isSafeInteger(game.startsAtMs) ? <time dateTime={new Date(game.startsAtMs).toISOString()}>{formatTime(game.startsAtMs)}</time> : "—"}</td>
          <td>{selection.reason}</td>
        </tr>;
      })}</tbody>
    </table>
  </section>;
}
