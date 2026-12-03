export function roomOrdinal(value) {
  const number = Number.isSafeInteger(value) && value > 0 ? value : 1;
  const lastTwo = number % 100;
  const suffix = lastTwo >= 11 && lastTwo <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" }[number % 10] || "th");
  return number + suffix;
}

export function defaultDailyRoomName(viewer, ordinal = 1, format = "standard") {
  const username = (viewer?.username || viewer?.displayName || "Your").trim();
  const suffix = "'s " + (ordinal > 1 ? roomOrdinal(ordinal) + " " : "") + "Room " + (format === "rapid" ? "⚡" : "☕");
  return username.slice(0, Math.max(0, 60 - suffix.length)) + suffix;
}
