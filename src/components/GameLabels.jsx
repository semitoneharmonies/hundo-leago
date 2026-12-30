import "./GameLabels.css";

export function LiveLabel({ children = "Live" }) {
  return <span className="hl-game-live">{children}</span>;
}

export function GameScore({ result }) {
  const at = <span className="hl-game-at" title="Away @ Home">@</span>;
  return <strong>{result ? <>{result.awayScore} {at} {result.homeScore}</> : at}</strong>;
}
