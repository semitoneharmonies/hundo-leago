import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "react-router-dom";
import { visibleLeaguesQuery } from "../leagues/leagueQueries.js";
import { useSession } from "../session/sessionContext.js";
import { areaFromPath, rememberEntryPreference } from "./entryPreference.js";

export function useRememberEntryContext() {
  const session = useSession();
  const { pathname } = useLocation();
  const area = areaFromPath(pathname);
  const product = area?.product;
  const leagueId = area?.leagueId;
  const userId = session.user?.id;
  const authenticated = session.status === "authenticated";
  const leagues = useQuery({ ...visibleLeaguesQuery(session.httpClient),
    enabled: authenticated && product === "leago" });
  useEffect(() => {
    if (!authenticated) return;
    if (product === "daily" || product === "tourno") rememberEntryPreference(userId, { product });
    else if (product === "leago" && leagues.data?.some(league => league.id === leagueId)) {
      rememberEntryPreference(userId, { product, leagueId });
    }
  }, [authenticated, userId, product, leagueId, leagues.data]);
}
