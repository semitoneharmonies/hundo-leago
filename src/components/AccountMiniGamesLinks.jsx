import { Gamepad2 } from "lucide-react";
import { Link } from "react-router-dom";
import { routePaths } from "../app/routePaths.js";

export function AccountMiniGamesLinks({ leagueId = null, onSelect }) {
  return <>
    <Link to={leagueId ? routePaths.leagueTipJar(leagueId) : routePaths.publicTipJar} aria-label="Play Tip Jar" onClick={onSelect}>
      <Gamepad2 aria-hidden="true" /> Tip Jar
    </Link>
    <Link to={leagueId ? routePaths.leagueMrBoni(leagueId) : routePaths.publicMrBoni} aria-label="Play Mr. Boni" onClick={onSelect}>
      <Gamepad2 aria-hidden="true" /> Mr. Boni
    </Link>
  </>;
}
