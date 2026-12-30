import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { CalendarDays, Swords } from "lucide-react";
import { routePaths } from "../../app/routePaths.js";
import { LoadingBlock } from "../../components/HundoUi.jsx";
import { NhlGames } from "../../components/NhlGames.jsx";
import { nhlGamesQuery } from "./nhlGamesQuery.js";
import { matchupDateLabel } from "./matchupDaySelection.js";
import "./LeagueNhlGames.css";

export function MatchupViewSwitch() {
  const [params, setParams] = useSearchParams();
  const games = params.get("view") === "games";
  function change(showGames) {
    if (showGames === games) return;
    const next = new URLSearchParams(params);
    if (showGames) next.set("view", "games");
    else next.delete("view");
    next.delete("game");
    setParams(next, { replace: true, preventScrollReset: true });
  }
  return <div role="group" className="hl-nhl-switch" aria-label="Matchup view">
    <button type="button" aria-pressed={!games} onClick={() => change(false)}>
      <Swords size={16} aria-hidden="true"/>Matchups
    </button>
    <button type="button" aria-pressed={games} onClick={() => change(true)}>
      <CalendarDays size={16} aria-hidden="true"/>NHL Games
    </button>
  </div>;
}

export function LeagueNhlGames({ leagueId, httpClient, dashboard = false }) {
  const [params, setParams] = useSearchParams();
  const { data, isPending, isError, isFetching, refetch } = useQuery(nhlGamesQuery(httpClient, leagueId));
  const open = dashboard ? null : params.get("game");
  const selected = open && data?.games.some(game => game.id === open);
  const container = useRef(null);
  const arrival = useRef(open);

  // A dashboard link may target the last game on a busy night. Reveal it once,
  // after the list mounts, without moving the reader on subsequent score updates.
  useEffect(() => {
    if (!selected || arrival.current !== open) return;
    const row = container.current?.querySelector('button[aria-expanded="true"]');
    if (!row) return;
    const frame = requestAnimationFrame(() => {
      arrival.current = null;
      const rect = row.getBoundingClientRect();
      if (rect.top < 90 || rect.bottom > window.innerHeight - 140) row.scrollIntoView?.({ block: "center" });
    });
    return () => cancelAnimationFrame(frame);
  }, [selected, open]);

  function select(gameId) {
    arrival.current = null;
    const next = new URLSearchParams(params);
    if (gameId) next.set("game", gameId);
    else next.delete("game");
    setParams(next, { replace: true, preventScrollReset: true });
  }
  const gameLink = gameId => routePaths.leagueMatchups(leagueId) + "?view=games&game=" + encodeURIComponent(gameId);
  if (isPending) return <LoadingBlock>Loading NHL games…</LoadingBlock>;
  if (!data || data.status === "unavailable") return <p className="hl-nhl-message" role="status">
    NHL games are temporarily unavailable.{" "}
    <button className="hl-button hl-button--quiet" type="button" disabled={isFetching} onClick={() => refetch()}>Retry</button>
  </p>;
  return <section ref={container} className="hl-nhl-board" aria-label="Today's NHL games">
    <header>
      <time dateTime={data.date}>{matchupDateLabel(data.date)}</time>
      <span>Pacific time</span>
    </header>
    {(isError || data.status === "stale") && <p className="hl-nhl-message" role="status">NHL updates are delayed.</p>}
    {open && !selected && <p className="hl-nhl-message" role="status">That game is no longer on today’s schedule.</p>}
    {!data.games.length ? <p className="hl-nhl-message">No NHL games scheduled today.</p> :
      <NhlGames games={data.games} label="NHL games" now={data.updatedAtMs} open={open} includeScheduled
        gameLink={dashboard ? gameLink : undefined} onSelect={dashboard ? undefined : select}/>}
  </section>;
}
