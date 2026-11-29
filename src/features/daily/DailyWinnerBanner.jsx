import { Trophy } from "lucide-react";
import { scoreText } from "./dailyScorePresentation.js";
import "./DailyWinnerBanner.css";

export function DailyWinnerBanner({ winners = [], roomName, children }) {
  if (!winners.length) return null;
  const tied = winners.length > 1;

  return <div className="hds-winner-banner" role="status" aria-atomic="true">
    <Trophy className="hds-winner-banner__trophy" aria-hidden="true"/>
    <div className="hds-winner-banner__copy">
      <span className="hds-winner-banner__label">{tied ? "Joint winners" : "Room winner"}</span>
      {roomName && <h2 className="hds-winner-banner__room">{roomName}</h2>}
      {winners.map(winner => <div key={winner.id} className="hds-winner-banner__entry">
        <strong className="hds-winner-banner__names">{winner.name}</strong>{" "}
        {typeof winner.comment === "string" && winner.comment.trim() && <span className="hds-winner-banner__line">{winner.comment}</span>}
      </div>)}
    </div>
    <div className="hds-winner-banner__score">
      <span>Total FP</span>
      <b>{scoreText(winners[0].points)} FP</b>
    </div>
    {children != null && <div className="hds-winner-banner__details">{children}</div>}
  </div>;
}
