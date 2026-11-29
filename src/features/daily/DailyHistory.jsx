import { Fragment, useId, useState } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { ChevronDown, History } from "lucide-react";
import { Link } from "react-router-dom";
import { routePaths } from "../../app/routePaths.js";
import { dailyKey, dailyRead } from "./dailyApi.js";
import { DailyStandingsTable } from "./DailyStandingsTable.jsx";
import "./DailyLobbyResults.css";

const historyDate = new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const dateLabel = date => /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date))
  ? historyDate.format(new Date(date + "T12:00:00Z")) : "—";

function HistoryStandings({ session, roomId }) {
  const result = useQuery({ ...dailyRead(session, `/history/${encodeURIComponent(roomId)}`), staleTime: 60_000 });
  if (result.isPending) return <p className="hd-results-message" role="status">Loading standings…</p>;
  if (result.isError) return <p className="hd-results-message hd-error" role="alert">Couldn’t load this room.{" "}
    <button type="button" className="hd-action" onClick={() => result.refetch()}>Try again</button></p>;
  return <>
    <DailyStandingsTable room={result.data.room} viewer={session.user} detailed={false} ariaLabel={`Final standings for ${result.data.room.name}`} />
    {!result.data.room.archived && result.data.room.id && <div className="hd-history-room-link">
      <Link to={routePaths.dailyRoom(result.data.room.id)}>Open full results</Link>
    </div>}
  </>;
}

function HistoryRow({ room, session }) {
  const [open, setOpen] = useState(false);
  const detailId = useId();
  const toggle = () => setOpen(value => !value);
  return <Fragment>
    <tr className="hd-history-row" data-expanded={open} onClick={event => { if (!event.target.closest("button")) toggle(); }}>
      <th scope="row"><button type="button" className="hd-history-toggle" aria-expanded={open} aria-controls={detailId} onClick={toggle}>
        <ChevronDown size={14} aria-hidden="true"/><span>{room.name}{room.mode === "practice" && <small className="hd-history-practice">Practice</small>}</span>
      </button></th>
      <td><time dateTime={room.date}>{dateLabel(room.date)}</time></td>
      <td className="hd-history-winner">{room.winners.map(winner => winner.name).join(" & ") || "—"}</td>
    </tr>
    <tr className="hd-history-details" hidden={!open}><td colSpan={3}><div id={detailId}>
      {open && <HistoryStandings session={session} roomId={room.id}/>}
    </div></td></tr>
  </Fragment>;
}

export function DailyHistory({ session }) {
  const history = useInfiniteQuery({
    queryKey: dailyKey(session.user.id, "/history"), initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => dailyRead(session, `/history?limit=20&offset=${pageParam}`).queryFn({ signal }),
    getNextPageParam: page => page.nextOffset ?? undefined,
    staleTime: 30_000, refetchInterval: 60_000,
  });
  const rooms = [...new Map((history.data?.pages ?? []).flatMap(page => page.rooms).map(room => [room.id, room])).values()];
  return <section id="daily-history" tabIndex={-1} className="hd-results-panel hd-history-panel hds-skin" aria-label="Hundo Daily History">
    <header className="hd-results-heading"><History size={19} aria-hidden="true"/><h2>Hundo Daily History</h2></header>
    {history.isPending && <p className="hd-results-message" role="status">Loading history…</p>}
    {history.isError && <p className="hd-results-message hd-error" role="alert">Couldn’t load history.{" "}
      <button type="button" className="hd-action" onClick={() => history.isFetchNextPageError ? history.fetchNextPage() : history.refetch()}>Try again</button></p>}
    {!history.isPending && !history.isError && !rooms.length && <p className="hd-results-message">Completed rooms will appear here.</p>}
    {rooms.length > 0 && <table className="hd-history-table" aria-label="Completed Daily rooms">
      <thead><tr><th scope="col">Room</th><th scope="col">Date</th><th scope="col">Winner</th></tr></thead>
      <tbody>{rooms.map(room => <HistoryRow key={room.id} room={room} session={session}/>)}</tbody>
    </table>}
    {history.hasNextPage && <div className="hd-results-footer"><button type="button" className="hd-action" disabled={history.isFetchingNextPage}
      onClick={() => history.fetchNextPage()}>{history.isFetchingNextPage ? "Loading…" : "Show more rooms"}</button></div>}
  </section>;
}
