import { useState } from "react";
import { NhlGames } from "../../components/NhlGames.jsx";
import "./DailyGames.css";

export function DailyGames({ games = [], finished, now }) {
  const [open, setOpen] = useState(null);
  if (!games.length) return <p className="hds-empty">No NHL games in this room.</p>;
  return <NhlGames games={games} now={now} finished={finished} label="NHL games in this room" open={open} onSelect={setOpen}/>;
}
