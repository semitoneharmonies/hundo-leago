import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, ArrowUpDown, Trophy } from "lucide-react";
import { dailyRead } from "./dailyApi.js";
import "./DailyLobbyResults.css";

const columns = [
  { key: "username", label: "Manager" },
  { key: "wins", label: "Wins" },
  { key: "participations", label: "Played", title: "Completed Daily rooms" },
  { key: "winPercentage", label: "Win %" },
  { key: "averageTeamSalary", label: "Avg salary", title: "Average total team salary in completed Daily rooms" },
];
const money = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD", minimumFractionDigits: 0, maximumFractionDigits: 2 });

export function DailyLeaderboard({ session }) {
  const [sort, setSort] = useState({ key: "wins", direction: "desc" });
  const result = useQuery({
    ...dailyRead(session, `/leaderboard?sort=${sort.key}&direction=${sort.direction}`),
    staleTime: 30_000, refetchInterval: 60_000,
  });
  function changeSort(key) {
    setSort(current => ({ key, direction: current.key === key ? (current.direction === "desc" ? "asc" : "desc") : key === "username" ? "asc" : "desc" }));
  }
  const entries = result.data?.entries ?? [];
  return <section className="hd-results-panel hd-leaderboard-panel" aria-label="Daily Leaderboard">
    <header className="hd-results-heading"><Trophy size={19} aria-hidden="true"/><h2>Leaderboard</h2>
      <small title="Completed regular Daily rooms only. Practice and cancelled rooms do not count.">Top 10</small></header>
    <div className="hd-leaderboard-scroll" tabIndex={0} role="region" aria-label="Sortable Daily leaderboard">
      <table className="hd-leaderboard-table" aria-label="Daily leaderboard" aria-busy={result.isFetching}>
        <thead><tr>{columns.map(({ key, label, title }) => <th key={key} scope="col"
          aria-sort={sort.key === key ? (sort.direction === "desc" ? "descending" : "ascending") : "none"}>
          <button type="button" onClick={() => changeSort(key)} title={title} aria-label={`Sort by ${label}`}>
            {label}{sort.key === key ? (sort.direction === "desc" ? <ArrowDown aria-hidden="true"/> : <ArrowUp aria-hidden="true"/>) : <ArrowUpDown aria-hidden="true"/>}
          </button>
        </th>)}</tr></thead>
        <tbody>{entries.slice(0, 10).map(entry => <tr key={entry.userId} data-viewer={entry.userId === session.user.id}>
          <th scope="row">{entry.username}</th><td className="hd-leaderboard-wins">{entry.wins}</td><td>{entry.participations}</td>
          <td>{entry.winPercentage.toFixed(1)}%</td><td>{money.format(entry.averageTeamSalary)}</td>
        </tr>)}</tbody>
      </table>
    </div>
    {result.isPending && <p className="hd-results-message" role="status">Loading leaderboard…</p>}
    {result.isError && <p className="hd-results-message hd-error" role="alert">Couldn’t load the leaderboard.{" "}
      <button type="button" className="hd-action" onClick={() => result.refetch()}>Try again</button></p>}
    {!result.isPending && !result.isError && !entries.length && <p className="hd-results-message">The first finished Daily room starts the leaderboard.</p>}
  </section>;
}
