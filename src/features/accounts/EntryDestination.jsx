import { useQuery } from "@tanstack/react-query";
import { Navigate } from "react-router-dom";
import { routePaths } from "../../app/routePaths.js";
import { visibleLeaguesQuery } from "../leagues/leagueQueries.js";
import { useSession } from "../session/sessionContext.js";
import { readEntryPreference } from "./entryPreference.js";

// Only the ordinary home/sign-in entry uses this resolver. Explicit URLs stay
// with their existing route, permission checks, and account-action handling.
export function EntryDestination({ explicitDestination }) {
  const session = useSession();
  const area = readEntryPreference(session.user?.id);
  const restoreLeague = !explicitDestination && area?.product === "leago";
  const leagues = useQuery({ ...visibleLeaguesQuery(session.httpClient),
    enabled: session.status === "authenticated" && restoreLeague, retry: false });
  if (explicitDestination) return <Navigate to={explicitDestination} replace />;
  if (area?.product === "daily") return <Navigate to={routePaths.daily} replace />;
  if (restoreLeague && leagues.isPending) return <p role="status">Opening your dashboard…</p>;
  const authorized = restoreLeague && leagues.data?.some(league => league.id === area.leagueId);
  return <Navigate to={authorized ? routePaths.league(area.leagueId) : routePaths.leagues} replace />;
}
