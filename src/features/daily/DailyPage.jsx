import { Fragment, useContext, useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { routePaths } from "../../app/routePaths.js";
import { useSession } from "../session/sessionContext.js";
import { DailyHeader } from "./DailyHeader.jsx";
import { DailyGuestAccess } from "./DailyGuestAccess.jsx";
import { DailyReminders } from "./DailyReminders.jsx";
import { DailyRoom } from "./DailyRoom.jsx";
import { DailyHistory } from "./DailyHistory.jsx";
import { DailyLeaderboard } from "./DailyLeaderboard.jsx";
import { DailyRecentWinners } from "./DailyRecentWinners.jsx";
import { DailyProfile } from "./DailyProfile.jsx";
import { DailyNotifications } from "./DailyNotifications.jsx";
import { DailyHelp } from "./DailyHelp.jsx";
import { DailyScoringGuide } from "./DailyScoringGuide.jsx";
import { DailyGuideIntroduction } from "./DailyGuideIntroduction.jsx";
import { DailyAudioProvider, DailyLobbyAudio, DailySoundToggle } from "./DailyAudio.jsx";
import { DailyAudioContext } from "./dailyAudioContext.js";
import { useDailyOpeningRefresh } from "./useDailyOpeningRefresh.js";
import { dailyGameDate, isDailyHistoryRoom } from "./dailyHistory.js";
import { DailyCreateScreen, DailyLobbyScreen } from "./HundoDailyRoomScreens.jsx";
import { dailyKey, dailyRead, dailyWrite, formatDay, rememberParticipation, roomPath } from "./dailyApi.js";
import "./daily.css";
import { assignRoomOutlineColours } from "./dailyRoomColours.js";
import { dailyRoomStack, dailyRoomStackGroups } from "./dailyRoomStack.js";
import "./DailyRoomColours.css";
import "./DailyRoomStack.css";

const dayNames = { today: "Today", tomorrow: "Tomorrow", next: "Next game day" };
const slateMessages = {
  no_games: "No NHL games are scheduled for this day.",
  locked: "No future auction start times remain for this day. Choose another game day.",
  unavailable: "The NHL schedule for this day is temporarily unavailable.",
};

function DailyDesk({ session, screen, roomId }) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const audio = useContext(DailyAudioContext);
  const creating = screen === "create" || screen === "practice";
  const practice = screen === "practice";
  const [clockDay, setClockDay] = useState(dailyGameDate);
  const lobby = useQuery({ ...dailyRead(session, "/rooms?compactStarts=1"),
    // Mutations and stacked rooms share this established cache identity.
    queryKey: dailyKey(session.user.id, "/rooms"), refetchInterval: 15_000 });
  const primaryRoom = useQuery({ ...dailyRead(session, roomPath(roomId || "none")), enabled: Boolean(roomId) });
  const mutation = useMutation({
    mutationFn: ({ path, body, key }) => dailyWrite(session, path, body, key),
    onSuccess: async ({ room }, { path }) => {
      if (path === "/rooms") audio.roomCreated(room);
      rememberParticipation(session.user.id, room.auctionStartsAt);
      const key = dailyKey(session.user.id, roomPath(room.id));
      await client.cancelQueries({ queryKey: key });
      client.setQueryData(key, { room });
      void client.invalidateQueries({ queryKey: dailyKey(session.user.id, "/rooms") });
      navigate(routePaths.dailyRoom(room.id));
    },
    onError: () => { void lobby.refetch(); },
  });
  const { rooms = [], slate, practiceSlate, slateOptions, roomSchedules } = lobby.data ?? {};
  const nextOpening = screen === "lobby" ? rooms.filter(room => room.joined && room.phase === "waiting")
    .map(room => room.auctionStartsAt).filter(value => Number.isFinite(Date.parse(value)))
    .sort((a, b) => Date.parse(a) - Date.parse(b))[0] : null;
  useDailyOpeningRefresh(nextOpening, lobby.refetch);
  useEffect(() => {
    const refresh = () => setClockDay(dailyGameDate());
    refresh();
    const timer = setInterval(refresh, 30_000);
    return () => clearInterval(timer);
  }, [lobby.data]);
  const today = slateOptions?.find(option => option.day === "today")?.date ?? practiceSlate?.date ?? clockDay;
  const currentRooms = rooms.filter(room => !["void", "closed"].includes(room.phase) && !isDailyHistoryRoom(room, today));
  const stackedRooms = dailyRoomStack(rooms, roomId, primaryRoom.data?.room, today);
  const roomGroups = dailyRoomStackGroups(stackedRooms);
  const roomOutlines = assignRoomOutlineColours(stackedRooms.map(room => room.id));
  const joinedRoomIds = currentRooms.filter(room => room.joined).map(room => room.id);
  // Preview the same stack each card opens, including joined rooms no longer shown as lobby cards.
  const lobbyRoomOutlines = new Map(screen === "lobby" ? currentRooms.map(room =>
    [room.id, assignRoomOutlineColours([room.id, ...(room.joined ? joinedRoomIds : [])]).get(room.id)]) : []);
  const options = slateOptions ?? (slate ? [{ ...slate, status: "open" }] : []);
  const showAudioControls = Boolean(roomId) && ["auction", "waiting"].includes(
    primaryRoom.data?.room?.phase ?? rooms.find(room => room.id === roomId)?.phase);
  useEffect(() => {
    for (const room of lobby.data?.rooms ?? []) {
      if (room.joined) rememberParticipation(session.user.id, room.auctionStartsAt);
    }
  }, [lobby.data, session.user.id]);
  return <>
    <nav className="hd-nav hd-nav-actions" aria-label="Daily navigation">
      {screen !== "lobby" && <Link className="hd-action hd-back" to={routePaths.daily}>
        <ArrowLeft size={15} aria-hidden="true" />All rooms</Link>}
      <DailyGuideIntroduction userId={session.user.id} enabled={screen === "lobby"}>
        {onOpen => <><DailyHelp onOpen={() => onOpen('overview')} /><DailyScoringGuide onOpen={() => onOpen('scoring')} /></>}
      </DailyGuideIntroduction>
      {showAudioControls && <div className="hd-audio-actions"><DailySoundToggle auctioneer /><DailySoundToggle /></div>}
    </nav>
    <main className="hd-content">
      <DailyReminders inDaily dailySession={session} />
      {lobby.isError && <p className="hd-error" role="alert">{lobby.error.message}{" "}
        <button className="hd-action" onClick={() => lobby.refetch()}>Try again</button></p>}
      {mutation.isError && <p className="hd-error" role="alert">{mutation.error.message}</p>}
      {lobby.isPending && !roomId && <p role="status">Loading rooms…</p>}
      {screen === "lobby" && lobby.data && <>
        <DailyRecentWinners session={session}/>
        <DailyLobbyAudio rooms={currentRooms} viewerId={session.user.id}/>
        <DailyLobbyScreen rooms={currentRooms.filter(room => room.phase !== "finished")} outlineColours={lobbyRoomOutlines} slate={slate} slateOptions={[...options, ...(roomSchedules ?? [])]} viewer={session.user} pending={mutation.isPending}
          onJoin={(id) => mutation.mutate({ path: roomPath(id) + "/join", body: {} })} />
        {!slate && (options.length ? options.map(option => <p className="hd-note" key={option.date} role="status">
          {dayNames[option.day] ? dayNames[option.day] + " · " : ""}{formatDay(option.date + "T12:00:00Z")} · {slateMessages[option.status]}</p>)
          : <p className="hd-note" role="status">{lobby.data.slateUnavailable ? slateMessages.unavailable : "No upcoming NHL games are available."}</p>)}
        <div className="hd-lobby-results"><DailyHistory session={session}/><DailyLeaderboard session={session}/></div>
      </>}
      {screen === "history" && <DailyHistory session={session}/>}
      {screen === "profile" && <DailyProfile session={session}/>}
      {screen === "notifications" && <DailyNotifications session={session}/>}
      {creating && lobby.data && <DailyCreateScreen key={screen} options={options}
        creationDefaults={lobby.data.creationDefaults}
        today={today}
        initialDate={practice ? practiceSlate?.date ?? today : today}
        practice={practice} practiceSlate={practiceSlate} viewer={session.user} pending={mutation.isPending}
        onCreate={(body, key) => mutation.mutate({ path: "/rooms", body, key })}
        onCancel={() => navigate(routePaths.daily)} />}
      {roomId && <div className="hd-room-stack">
        {roomGroups.map(group => <Fragment key={group.date ?? "undated"}>
          {group.date && <div className="hd-room-day-divider" role="separator" aria-label={formatDay(group.date + "T12:00:00Z") + " auctions"}>
            <time dateTime={group.date}>{formatDay(group.date + "T12:00:00Z")}</time>
          </div>}
          {group.rooms.map(room => <DailyRoom key={room.id} session={session} roomId={room.id}
            outlineColour={roomOutlines.get(room.id)} primary={room.id === roomId} />)}
        </Fragment>)}
      </div>}
    </main>
  </>;
}

export function DailyPage({ screen = "lobby" }) {
  const session = useSession();
  const { roomId } = useParams();
  const { pathname } = useLocation();
  useEffect(() => {
    const previous = document.title;
    document.title = "Hundo Daily";
    return () => { document.title = previous; };
  }, []);
  function desk(viewer) {
    return <DailyAudioProvider key={viewer.user.id} userId={viewer.user.id}>
      <DailyDesk key={viewer.user.id + screen} session={viewer} roomId={roomId} screen={roomId ? "room" : screen} />
    </DailyAudioProvider>;
  }
  return <div className="hl-app-shell hd-site">
    <DailyHeader />
    {session.status === "authenticated" ? desk(session)
      : session.status !== "unknown" && !["notifications", "profile"].includes(screen)
        ? <DailyGuestAccess httpClient={session.httpClient}>{desk}</DailyGuestAccess>
        : <main className="hd-content"><section className="hd-account">
          <h1>Hundo Daily</h1>
          {session.status === "unknown" ? (session.bootstrapError ? <p role="alert">Account service unavailable.{" "}
            <button onClick={session.retryBootstrap}>Try again</button></p> : <p role="status">Checking your account…</p>)
            : <><p>Sign in to use your Daily account settings.</p>
              <Link className="hd-primary hd-action" to="/#account-access"
                state={{ dailyReturnTo: pathname }}>Sign in or create an account</Link></>}
        </section></main>}
  </div>;
}
