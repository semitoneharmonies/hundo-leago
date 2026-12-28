import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLocation } from "react-router-dom";
import { ArrowRight, UserRound } from "lucide-react";
import { createHttpClient } from "../../shared/api/httpClient.js";
import { observeRecoveryEpoch } from "../../shared/api/recoveryIntent.js";
import { PlayerCardContext } from "../players/playerCardContext.js";
import "./DailyGuestAccess.css";

const guestPath = "/api/v1/daily/guest/session";
const guestKey = ["daily-guest-session"];

// Daily only. Keep account credentials and the global session context untouched.
function DailyGuest({ httpClient, guest, children }) {
  const client = useQueryClient();
  const [confirm, setConfirm] = useState(false);
  // Wait until the room observers detach. Clearing while they're mounted can
  // start a fresh poll with the previous visitor's identity during sign-out.
  useEffect(() => () => {
    client.removeQueries({ queryKey: ["daily", guest.user.id] });
  }, [client, guest.user.id]);
  const session = useMemo(() => {
    function forget() {
      client.setQueryData(guestKey, current => current?.user?.id === guest.user.id ? { user: null } : current);
    }
    return {
      status: "guest", user: guest.user, forget,
      httpClient: createHttpClient({
        apiOrigin: new URL(httpClient.resourceUrl("/")).origin,
        getCsrfToken: () => guest.csrfToken,
        onUnauthorized: forget,
        onRecoveryEpoch: observeRecoveryEpoch,
      }),
    };
  }, [client, guest, httpClient]);
  const end = useMutation({
    mutationFn: () => session.httpClient.request(guestPath, { method: "DELETE", body: {}, authenticated: true, dataKind: "object" }),
    onSuccess: session.forget,
  });
  return <>
    <aside className="hd-guest-bar" aria-label="Daily guest session">
      <strong><UserRound size={16} aria-hidden="true"/>{guest.user.displayName}</strong>
      {confirm ? <>
        <span>Ending this visit permanently gives up access to your guest teams.</span>
        <button type="button" className="hd-action" disabled={end.isPending} onClick={() => setConfirm(false)}>Keep playing</button>
        <button type="button" className="hd-action hd-danger" disabled={end.isPending} onClick={() => end.mutate()}>End session</button>
      </> : <>
        <span>Room results only · Unranked</span>
        <button type="button" className="hd-action" onClick={() => setConfirm(true)}>Leave guest mode</button>
      </>}
      {end.isError && <span role="alert">{end.error.message}</span>}
    </aside>
    {/* Keep in-room stats and tooltips. Full player cards use account-only endpoints. */}
    <PlayerCardContext.Provider value={null}>{children(session)}</PlayerCardContext.Provider>
  </>;
}

export function DailyGuestAccess({ httpClient, children }) {
  const client = useQueryClient();
  const { pathname } = useLocation();
  const [name, setName] = useState("");
  const guest = useQuery({
    queryKey: guestKey,
    queryFn: async ({ signal }) => (await httpClient.request(guestPath, { signal, dataKind: "object" })).data,
    retry: false, gcTime: 0, meta: { private: true, suppressGlobalError: true },
  });
  const start = useMutation({
    mutationFn: async () => (await httpClient.request(guestPath, {
      method: "POST", body: { name: name.trim() }, dataKind: "object",
    })).data,
    onSuccess: async data => {
      await client.cancelQueries({ queryKey: guestKey });
      client.setQueryData(guestKey, data);
      setName("");
    },
    onError: error => { if (error.code === "DAILY_GUEST_ACTIVE") void guest.refetch(); },
  });
  if (guest.data?.user) return <DailyGuest key={guest.data.user.id} guest={guest.data} httpClient={httpClient}>
    {children}
  </DailyGuest>;
  return <main className="hd-content"><section className="hd-account hd-guest-entry">
    <h1>Hundo Daily</h1>
    <p>Join a free auction and draft a team for the day.</p>
    <form onSubmit={event => { event.preventDefault(); if (name.trim() && !start.isPending) start.mutate(); }}>
      <label htmlFor="hd-guest-name">Guest name</label>
      <div className="hd-guest-row">
        <input id="hd-guest-name" autoComplete="nickname" placeholder="Name shown in the room"
          aria-describedby="hd-guest-note" value={name} required maxLength={24}
          onChange={event => { setName(event.target.value); if (start.isError) start.reset(); }} />
        <button type="submit" className="hd-action hd-primary" disabled={!name.trim() || guest.isPending || start.isPending}>
          {start.isPending ? "Joining…" : "Play as a guest"}<ArrowRight size={16} aria-hidden="true"/>
        </button>
      </div>
      <p id="hd-guest-note">Return on this browser for up to 30 days. You can win a room, but your results won’t count on the leaderboard.</p>
      {guest.isPending && <small role="status">Checking for a guest session…</small>}
      {guest.isError && <p className="hd-error" role="alert">Couldn’t check your guest session.{" "}
        <button className="hd-action" type="button" onClick={() => guest.refetch()}>Try again</button></p>}
      {start.isError && <p className="hd-error" role="alert">{start.error.message}</p>}
    </form>
    <Link className="hd-action" to="/#account-access" state={{ dailyReturnTo: pathname }}>Sign in or create an account</Link>
  </section></main>;
}
