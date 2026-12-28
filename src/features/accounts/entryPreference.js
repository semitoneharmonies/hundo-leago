const PREFIX = "hundo:last-area:v1:";
const LEAGUE_PREFIX = "hundo:last-leago:v1:";
const SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;

export function areaFromPath(pathname) {
  if (pathname === "/tourno" || pathname.startsWith("/tourno/")) return { product: "tourno" };
  if (pathname === "/daily" || pathname.startsWith("/daily/")) return { product: "daily" };
  const match = /^\/leagues\/([^/]+)(?:\/|$)/.exec(pathname);
  if (!match) return null;
  try {
    const leagueId = decodeURIComponent(match[1]);
    return SAFE_ID.test(leagueId) ? { product: "leago", leagueId } : null;
  } catch { return null; }
}

export function readEntryPreference(userId, storage) {
  if (!SAFE_ID.test(userId || "")) return null;
  try {
    const value = JSON.parse((storage ?? globalThis.localStorage).getItem(PREFIX + userId));
    if (value?.product === "daily" || value?.product === "tourno") return { product: value.product };
    if (value?.product === "leago" && SAFE_ID.test(value.leagueId || "")) {
      return { product: "leago", leagueId: value.leagueId };
    }
  } catch { /* A missing or blocked preference must not prevent sign-in. */ }
  return null;
}

export function readLastLeaguePreference(userId, storage) {
  if (!SAFE_ID.test(userId || "")) return null;
  try {
    const target = storage ?? globalThis.localStorage;
    const leagueId = target.getItem(LEAGUE_PREFIX + userId);
    if (SAFE_ID.test(leagueId || "")) return leagueId;
    const area = readEntryPreference(userId, target);
    return area?.product === "leago" ? area.leagueId : null;
  } catch { return null; }
}

export function rememberEntryPreference(userId, area, storage) {
  if (!SAFE_ID.test(userId || "") || !area) return;
  const value = area.product === "daily" || area.product === "tourno" ? { product: area.product }
    : area.product === "leago" && SAFE_ID.test(area.leagueId || "")
      ? { product: "leago", leagueId: area.leagueId } : null;
  if (!value) return;
  try {
    const target = storage ?? globalThis.localStorage;
    // Switching products keeps the account's last league available.
    const leagueId = value.product === "leago" ? value.leagueId : readLastLeaguePreference(userId, target);
    if (leagueId && target.getItem(LEAGUE_PREFIX + userId) !== leagueId) {
      target.setItem(LEAGUE_PREFIX + userId, leagueId);
    }
    const serialized = JSON.stringify(value);
    if (target.getItem(PREFIX + userId) !== serialized) target.setItem(PREFIX + userId, serialized);
  } catch { /* Device storage is optional; no server-side browsing log is kept. */ }
}
