import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { ChevronDown, ChevronLeft, CircleHelp, Download, LogOut, X } from "lucide-react";
import { routePaths } from "../../app/routePaths.js";
import { AccountMiniGamesLinks } from "../../components/AccountMiniGamesLinks.jsx";
import { useSession } from "../session/sessionContext.js";
import { dailyRead } from "../daily/dailyApi.js";
import { DailyChat } from "../daily/DailyChat.jsx";
import { notificationKeys } from "../notifications/notificationQueries.js";
import { createOperationId } from "../../shared/api/idempotency.js";
import { TournoNotificationBell } from "./TournoNotificationBell.jsx";
import { ScoreDesk } from "./ScoreDesk.jsx";
import { Lobby, Rules, WorldJuniorsBanner } from "./game/App.jsx";
import { Room } from "./game/Room.jsx";
import { RosterPage } from "./game/Rosters.jsx";
import { lineups } from "./game/lineups.mjs";
import { ManagerIdentity } from "./game/ManagerIdentity.jsx";
import "./game/style.css";
import "./Tourno.css";
import { HundoBrand } from "../../components/HundoBrand.jsx";
import { TournoGuide } from "./game/TournoGuide.jsx";
import { inviteCode } from "./game/invite.mjs";
import "./game/guide.css";
import "./game/invite.css";

function Account({ session, appearance }) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [warning, setWarning] = useState("");
  const menu = useRef(null), trigger = useRef(null);
  const close = () => setOpen(false);
  const name = session.user.displayName;
  useEffect(() => {
    if (!open) return;
    function dismiss(e) {
      if (!menu.current?.contains(e.target)) setOpen(false);
    }
    function escape(e) {
      if (e.key !== "Escape") return;
      setOpen(false);
      trigger.current?.focus();
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  async function signOut() {
    setPending(true);
    try { await session.signOut(); }
    catch { setWarning("Server sign-out could not be confirmed. Please try again."); }
    finally { setPending(false); }
  }
  return <div className="ht-account">
    <TournoNotificationBell session={session} onInteract={close} />
    <div ref={menu} onBlur={e => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) close(); }}>
      <button type="button" ref={trigger} className="hl-account-trigger" aria-label="Account menu"
        aria-describedby="ht-user" aria-expanded={open} aria-controls={open ? "ht-menu" : undefined} onClick={() => setOpen(!open)}>
        <span className="hl-account-trigger__avatar" aria-hidden="true">{Array.from(name).slice(0, 2).join("").toUpperCase()}</span>
        <span className="hl-account-trigger__identity"><strong id="ht-user">{name}</strong><small>Hundo Tourno</small></span>
        <ChevronDown aria-hidden="true" />
      </button>
      {open && <div id="ht-menu" className="hl-account-menu">
        <div className="hl-account-menu__identity"><ManagerIdentity name={name} appearance={appearance}/></div>
        <Link to={routePaths.account}>Account and team settings</Link>
        <Link to={routePaths.dailyProfile}>Daily stripes</Link>
        <Link to={routePaths.daily}>Hundo Daily</Link>
        <Link to={routePaths.leagues} state={{ hundoBrandFrom: "tourno" }}>Hundo Leago</Link>
        <AccountMiniGamesLinks onSelect={close} />
        <Link to={routePaths.install}><Download aria-hidden="true" /> Download App</Link>
        <button type="button" className="hl-account-menu__signout" disabled={pending} onClick={signOut}>
          <LogOut aria-hidden="true" />{pending ? "Signing out…" : "Sign out"}
        </button>
        {warning && <p role="alert">{warning}</p>}
      </div>}
    </div>
  </div>;
}

function Brand() {
  return <HundoBrand mode="tourno" homeTarget={routePaths.tourno} />;
}

async function request(session, path, options) {
  const response = await session.httpClient.request("/api/v1/tourno/" + path,
    { authenticated: true, dataKind: "object", ...options });
  return response.data;
}

function ManagerChat({ session, room }) {
  const { code, title, me } = room;
  const channel = {
    scope: "tourno", viewer: me, modal: true, newKey: createOperationId,
    read: {
      queryKey: ["tourno", session.user.id, "chat", code],
      meta: { private: true }, gcTime: 0,
      queryFn: ({ signal }) => request(session, "chat?code=" + encodeURIComponent(code), { signal }),
    },
    write: (input, idempotencyKey) => request(session, "chat", {
      method: "POST", body: { code, ...input }, idempotencyKey,
    }),
  };
  return <DailyChat session={session} channel={channel}
    room={{ id: code, name: title, phase: room.complete ? "finished" : room.phase }} />;
}

function Desk({ session, code: requestedCode, invitation, invalidInvite, returnTo }) {
  const navigate = useNavigate(), cache = useQueryClient();
  const { search } = useLocation();
  const team = new URLSearchParams(search).get("roster")?.toUpperCase();
  const signedIn = session.status === "authenticated";
  const { id, displayName } = session.user ?? {};
  const eventKey = ["tourno", id, "event"];
  const event = useQuery({ queryKey: eventKey, meta: { private: true }, retry: false, enabled: signedIn,
    queryFn: ({ signal }) => request(session, "event", { signal }), refetchOnMount: "always",
    refetchInterval: query => requestedCode || query.state.data?.featured ? false : 5000 });
  const featured = event.data?.featured;
  const code = featured ? featured.memberCode : requestedCode;
  const watching = !signedIn || Boolean(featured && !code);
  const combined = watching || Boolean(featured);
  const viewingRoster = (combined || !code) && Object.hasOwn(lineups, team);
  // Route navigation remounts the lobby. Retain the draft only in this account's
  // in-memory cache for the trip to the reference page, including browser Back.
  const draftKey = ["tourno", id, "lobbyDraft", invitation, invalidInvite];
  const [draft] = useState(() => cache.getQueryData(draftKey));
  useEffect(() => {
    if (!viewingRoster && draft) cache.removeQueries({ queryKey: ["tourno", id, "lobbyDraft", invitation, invalidInvite], exact: true });
  }, [cache, id, invitation, invalidInvite, viewingRoster, draft]);
  const [rules, showRules] = useState(false);
  const { httpClient } = session;
  const scoreRequest = useCallback(async (method, path, body) => {
    const response = await httpClient.request(path, { authenticated: true, dataKind: "object", method, body });
    return response.data;
  }, [httpClient]);
  const roomKey = watching ? ["tourno", "watch"] : ["tourno", id, "room", code];
  const profile = useQuery({ ...dailyRead(session, "/profile"), enabled: signedIn, refetchInterval: 30_000 });
  const appearance = profile.data?.profile?.appearance;
  const action = useMutation({
    mutationFn: async input => {
      try {
        return await request(session, "command", { method: "POST", body: input });
      } catch (error) {
        if (input.action !== "join") throw error;
        if (error.status === 404) throw new Error("Room unavailable. Check the code with the commissioner.");
        // A seat can predate the recent list or have been claimed in another tab.
        // Resolve it only through the membership-protected room read.
        if (error.status === 400) {
          try { return await request(session, "room?code=" + encodeURIComponent(input.code)); }
          catch (readError) { if (readError.status !== 404) throw readError; }
        }
        throw error;
      }
    },
    retry: false,
    onMutate: () => cache.cancelQueries({ queryKey: roomKey }),
    onError: (_error, input) => {
      if (input.action === "join") void cache.invalidateQueries({ queryKey: eventKey });
    },
  });
  const current = useQuery({
    queryKey: roomKey, enabled: (watching || Boolean(code && event.data)) && !action.isPending, meta: { private: true },
    queryFn: async ({ signal }) => {
      const { room, countries } = watching ? await request(session, "watch", { signal, authenticated: false })
        : await request(session, "room?code=" + encodeURIComponent(code), { signal });
      return { countries, room: room && { ...room, received: Date.now() } };
    },
    retry: false, gcTime: 0, refetchInterval: query => query.state.error?.status === 404 ? false
      : watching ? 15000 : query.state.data?.room?.phase === "locked" ? 5000 : 2200,
  });
  const room = current.data?.room;
  const details = watching ? current.data : event.data;
  const busy = action.isPending;
  const bidError = action.variables?.action === "bid" ? action.error?.message : undefined;
  const resume = item => navigate(routePaths.tournoRoom(item.code), { replace: Boolean(invitation) });
  async function send(input) {
    if (busy || watching) return false;
    // Per-call callbacks are detached on navigation and account changes.
    return action.mutateAsync(code ? { ...input, code } : input, { onSuccess: ({ room: next }) => {
      if (code) cache.setQueryData(roomKey, { room: { ...next, received: Date.now() } });
      else {
        void cache.invalidateQueries({ queryKey: eventKey });
        resume(next);
      }
      const firstBid = input.action === "bid" && !room.lots.length && !room.members.some(m => m.roster.length);
      if (input.action !== "bid" || firstBid) void cache.invalidateQueries({ queryKey: notificationKeys.all });
    } }).then(() => true, () => false);
  }
  const help = room ? "Room rules" : "Tournament rules";
  const failed = signedIn && event.isError && !event.data ? event : current.isError ? current : null;
  const login = <Link className="ht-login" to="/#account-access" state={{ tournoReturnTo: returnTo }}>Sign in</Link>;
  if (!signedIn && current.data && !room) return <main className="ht-entry">
    <Brand/><h1>World Juniors 2027</h1>
    {invitation && <p>Room invite · <strong>{invitation}</strong></p>}
    {invalidInvite && <p role="alert">Invalid invite link. Ask the commissioner for a new one.</p>}
    <Link className="ht-login" to="/#account-access" state={{ tournoReturnTo: returnTo }}>Sign in or create an account</Link>
    <TournoGuide/>
  </main>;
  return <>
    <header className="ht-top">
      <div className="ht-bar">
        <Brand />
        <nav aria-label="Tourno">
          {code && !combined && <Link to={routePaths.tourno} aria-label="Lobby"><ChevronLeft size={17}/><span>Lobby</span></Link>}
          <button type="button" aria-label={help} title={help} onClick={() => showRules(true)}>
            <CircleHelp size={17}/><span>{help}</span></button>
        </nav>
        {signedIn ? <Account session={session} appearance={appearance}/> : login}
      </div>
    </header>
    <div className="ht-game">
      {failed && <div className="alert" role="alert">{failed.error.message}
        <button type="button" onClick={() => failed.refetch()}>Try again</button>
        {code && !combined && <Link to={routePaths.tourno}>Back to lobby</Link>}</div>}
      {action.error && !bidError && <div className="alert" role="alert">{action.error.message}
        <button aria-label="Dismiss" onClick={action.reset}><X size={18}/></button></div>}
      {event.isRefetchError && !code && !combined && <div className="alert" role="status">Room list may be out of date.
        <button onClick={() => event.refetch()}>Retry</button></div>}
      {profile.isError && !code && <div className="alert" role="status">Daily stripes unavailable.
        <button onClick={() => profile.refetch()}>Retry</button></div>}
      {!details || (!watching && code && !room) ? !failed && <main role="status">Opening Tourno…</main> :
        viewingRoster ? <RosterPage team={team} countries={details.countries} combined={combined}/> :
        room ? <Room room={room} event={details} send={send} busy={busy} userId={id}
          banner={combined && <WorldJuniorsBanner countries={details.countries} spectator={watching}>
            {!watching && <ManagerChat key={code} session={session} room={room}/>}
          </WorldJuniorsBanner>}
          bidError={bidError} clearBidError={action.reset}/> :
        watching ? <main role="status">No tournament is available to watch.</main> :
        <Lobby account={{ id, appearance }} name={displayName} event={event.data} recent={event.data.rooms}
          draft={draft} onViewRoster={value => cache.setQueryData(draftKey, value)}
          {...{ send, busy, resume, invitation, invalidInvite }} />}
      {!watching && (!code || combined) && !viewingRoster && event.data?.canScore && <ScoreDesk request={scoreRequest}/>}
      {rules && <Rules room={room} close={() => showRules(false)}/>}
    </div>
  </>;
}

export function TournoPage() {
  const session = useSession();
  const { roomId } = useParams();
  const { pathname, search } = useLocation();
  const invitation = roomId ? "" : inviteCode(search);
  const invalidInvite = !roomId && !invitation && new URLSearchParams(search).has("join");
  const returnTo = invitation ? routePaths.tourno + "?join=" + invitation : pathname;
  useEffect(() => {
    const previous = document.title;
    document.title = "Hundo Tourno";
    return () => { document.title = previous; };
  }, []);
  return <div className="hl-app-shell ht-site">
    {session.status !== "unknown" ?
      <Desk key={(session.user?.id ?? "viewer") + ":" + returnTo + ":" + invalidInvite} session={session}
        code={roomId} invitation={invitation} invalidInvite={invalidInvite} returnTo={returnTo}/> :
      <main className="ht-entry">
        <Brand/>
        <h1>World Juniors 2027</h1>
        {session.bootstrapError ?
          <p role="alert">Account service unavailable. <button onClick={session.retryBootstrap}>Try again</button></p>
          : <p role="status">Checking your Hundo account…</p>}
      </main>}
  </div>;
}
