import { dailyGameDate, isDailyHistoryRoom } from "./dailyHistory.js";

const auctionTime = room => {
  const time = Date.parse(room.auctionStartsAt);
  return Number.isFinite(time) ? time : Infinity;
};

export function dailyRoomStack(rooms, roomId, selectedRoom, today) {
  if (!roomId) return [];
  const selected = selectedRoom ?? rooms.find(room => room.id === roomId) ?? { id: roomId };
  if (!selected.joined || ["void", "closed"].includes(selected.phase) || isDailyHistoryRoom(selected, today)) return [selected];
  const joined = rooms.filter(room => room.id !== roomId && room.joined &&
    !["void", "closed"].includes(room.phase) && !isDailyHistoryRoom(room, today));
  return [...joined, selected].sort((a, b) => auctionTime(a) - auctionTime(b) || a.id.localeCompare(b.id));
}

export function dailyRoomStackGroups(rooms) {
  const groups = [];
  for (const room of rooms) {
    const time = auctionTime(room);
    const date = Number.isFinite(time) ? dailyGameDate(time) : null;
    if (!groups.length || groups.at(-1).date !== date) groups.push({ date, rooms: [] });
    groups.at(-1).rooms.push(room);
  }
  return groups;
}
