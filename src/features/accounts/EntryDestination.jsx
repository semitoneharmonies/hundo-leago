import { useQuery } from "@tanstack/react-query";
import { Link, Navigate, useLocation } from "react-router-dom";
import { routePaths } from "../../app/routePaths.js";
import { ErrorBlock, Surface } from "../../components/HundoUi.jsx";
import { visibleLeaguesQuery } from "../leagues/leagueQueries.js";
import { useSession } from "../session/sessionContext.js";
import { readEntryPreference, readLastLeaguePreference } from "./entryPreference.js";

// Home, sign-in and the old /leagues entry restore the user's workspace.
// Explicit room, league and account-action URLs keep their existing handling.
export function EntryDestination({ explicitDestination }) {
  const session = useSession();
  const location = useLocation();
  const area = readEntryPreference(session.user?.id);
  const switchingToLeago = ["daily", "tourno"].includes(location.state?.hundoBrandFrom);
  const productHome = !switchingToLeago && (area?.product === "daily" || area?.product === "tourno")
    ? routePaths[area.product] : null;
  const leagues = useQuery({ ...visibleLeaguesQuery(session.httpClient),
    enabled: session.status === "authenticated" && !explicitDestination && !productHome, retry: false });
  if (session.status === "unknown") return <p role="status">Checking secure session…</p>;
  if (session.status !== "authenticated") return <Navigate to={routePaths.home} replace />;
  if (explicitDestination) return <Navigate to={explicitDestination} replace />;
  if (productHome) return <Navigate to={productHome} replace />;
  if (leagues.isPending) return <p role="status">Opening your dashboard…</p>;
  if (leagues.isError) return <main className="hl-page hl-page--narrow"><Surface>
    <ErrorBlock error={leagues.error} fallback="The league request could not be completed."
      impact="Your league access could not be checked."
      recovery="Try again, or open the Daily lobby."
      action={<><button className="hl-button" type="button" onClick={() => leagues.refetch()}>Try again</button>
        <Link className="hl-button" to={routePaths.daily}>Open Daily lobby</Link></>} />
  </Surface></main>;
  const lastLeagueId = readLastLeaguePreference(session.user?.id);
  const league = leagues.data?.find(({ id }) => id === lastLeagueId) || leagues.data?.[0];
  const fallback = switchingToLeago ? routePaths.leagueAccess : routePaths.daily;
  return <Navigate to={league ? routePaths.league(league.id) : fallback}
    replace state={location.state} />;
}
