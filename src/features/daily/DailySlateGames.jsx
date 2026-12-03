import "./DailySlateGames.css";

function gameStatus(game) {
  if (["FINAL", "OFF"].includes(game.gameState)) return game.statsCollected === true ? "collected" : "awaiting";
  return ["LIVE", "CRIT"].includes(game.gameState) ? "awaiting" : "upcoming";
}

const statusLabels = { upcoming: "Upcoming", awaiting: "Stats being collected", collected: "Stats collected" };

export function DailySlateGames({ games = [], label = "Games", ariaLabel = "Games in this room’s slate" }) {
  if (!games.length) return null;
  return <div className="hd-slate-games" role="group" aria-label={ariaLabel} style={{ "--hd-game-count": games.length }}>
    {label && <span className="hd-slate-label">{label}</span>}
    <ul>{games.map(game => {
      const status = gameStatus(game);
      return <li key={game.id ?? `${game.awayTeam}-${game.homeTeam}`} data-game-status={status}
        aria-label={`${game.awayTeam} at ${game.homeTeam}: ${statusLabels[status]}`}>
        {game.awayTeam}<span aria-hidden="true">@</span>{game.homeTeam}
      </li>;
    })}</ul>
  </div>;
}
