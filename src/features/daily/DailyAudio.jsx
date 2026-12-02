import { useContext, useEffect, useMemo, useSyncExternalStore } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { DailyAudioContext, useDailyRoomAudio } from "./dailyAudioContext.js";
import { createDailyAudio } from "./dailyAuctionSounds.js";
import { dailyNow } from "./dailyApi.js";

export function DailyAudioProvider({ userId, children }) {
  const audio = useMemo(() => createDailyAudio({ userId, now: dailyNow }), [userId]);
  useEffect(() => audio.connect(), [audio]);
  return <DailyAudioContext.Provider value={audio}>{children}</DailyAudioContext.Provider>;
}

function LobbyRoomAudio({ room, viewerId }) {
  useDailyRoomAudio(room, viewerId);
  return null;
}

// Lobby summaries include the scheduled deadlines, so the five-second cues do
// not depend on opening a room or on the lobby's slower refresh interval.
export function DailyLobbyAudio({ rooms, viewerId }) {
  return rooms.filter(room => room.joined).map(room =>
    <LobbyRoomAudio key={room.id} room={room} viewerId={viewerId}/>);
}

export function DailySoundToggle({ auctioneer = false }) {
  const audio = useContext(DailyAudioContext);
  const settings = useSyncExternalStore(audio.subscribe, audio.getSnapshot, audio.getSnapshot);
  const enabled = auctioneer ? settings.auctioneerEnabled : settings.enabled;
  const { available } = settings;
  const needsActivation = enabled && available && settings.audioReady === false;
  const label = auctioneer ? "Auctioneer" : "Sound FX";
  const Icon = enabled && available ? Volume2 : VolumeX;
  return <button type="button" className="hd-action hd-sound-toggle" aria-pressed={enabled && available && !needsActivation}
    disabled={!available} title={!available ? "Auction audio isn’t supported in this browser"
      : auctioneer ? (settings.auctioneerStatus === "error" ? "Recording couldn’t load. Turn auctioneer off and on to retry."
        : "Quiet auctioneer loop during live auctions; begins after your first interaction")
        : "Chat, bid, countdown and result sounds; the pre-start countdown also plays while you are on another tab"}
    onClick={() => needsActivation ? audio.unlock() : auctioneer ? audio.setAuctioneerEnabled(!enabled) : audio.setEnabled(!enabled)}>
    <Icon size={16} aria-hidden="true"/>{label + (available ? needsActivation ? " · tap to enable" : " " + (enabled ? "on" : "off") : " unavailable")}
  </button>;
}
