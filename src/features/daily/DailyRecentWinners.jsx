import { useEffect, useReducer } from "react";
import { useQuery } from "@tanstack/react-query";
import { dailyNow, dailyRead } from "./dailyApi.js";
import { DailyWinnerBanner } from "./DailyWinnerBanner.jsx";
import "./DailyRecentWinners.css";

function showHistory() {
  const history = document.getElementById("daily-history");
  if (!history) return;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  history.scrollIntoView?.({ behavior: reduced ? "auto" : "smooth", block: "start" });
  history.focus({ preventScroll: true });
}

export function DailyRecentWinners({ session }) {
  const result = useQuery({ ...dailyRead(session, "/recent-winners"), refetchInterval: 15_000 });
  const [, tick] = useReducer(value => value + 1, 0);
  const now = dailyNow();
  useEffect(() => {
    const refresh = () => tick();
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  useEffect(() => {
    const deadlines = (result.data?.rooms ?? []).map(room => Date.parse(room.expiresAt)).filter(time => time > now);
    if (!deadlines.length) return;
    // Remove an expired banner even between API polls, including across midnight.
    const wait = Math.min(60_000, Math.max(1, Math.min(...deadlines) - dailyNow()));
    const timer = setTimeout(tick, wait);
    return () => clearTimeout(timer);
  }, [result.data, now]);
  const rooms = (result.data?.rooms ?? []).filter(room => room.winners?.length && Date.parse(room.finishedAt) <= now && Date.parse(room.expiresAt) > now);
  if (result.isError && !rooms.length) return <p className="hd-recent-winners-error" role="alert">Recent winners couldn’t load.{" "}
    <button type="button" className="hd-action" onClick={() => result.refetch()}>Try again</button></p>;
  if (!rooms.length) return null;
  return <section className="hd-recent-winners hds-skin" aria-label="Daily winners from the last 24 hours">
    {rooms.map(room => <DailyWinnerBanner key={room.id} winners={room.winners}
      roomName={room.name + (room.mode === "practice" ? " · Practice" : "")}>
      <button type="button" className="hd-winner-history-link" onClick={showHistory}>View Daily history</button>
    </DailyWinnerBanner>)}
  </section>;
}
