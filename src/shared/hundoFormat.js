import { dateTimeFormatter } from './vancouverTime.js';

// Display only: season identifiers, calendar years and request values stay raw.
export function formatSeason(value, fallback = "—") {
  const label = typeof value === "string" ? value.trim()
    : Number.isSafeInteger(value) ? String(value) : "";
  if (!label) return fallback;
  const match = /^(\d{4})(?:(\d{4})|\s*[-–—]\s*(\d{2}|\d{4}))?$/.exec(label);
  if (!match) return label;
  const start = Number(match[1]);
  const end = match[2] || match[3];
  if (start < 1000 || start >= 9999 || (end && Number(end) !== (end.length === 2 ? (start + 1) % 100 : start + 1))) return label;
  return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
}

export function formatActivitySummary(item) {
  if (item.type !== "season_rolled_over" || typeof item.summary !== "string") return item.summary;
  const match = /^Season (.+) completed; (.+) is now active\.$/.exec(item.summary);
  return match ? `Season ${formatSeason(match[1])} completed; ${formatSeason(match[2])} is now active.` : item.summary;
}

export function money(cents) {
  if (!Number.isSafeInteger(cents)) return "—";
  return new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency: "CAD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

export function fantasyPoints(hundredths) {
  if (!Number.isSafeInteger(hundredths)) return "—";
  return (hundredths / 100).toFixed(2);
}

export function dateRange(startMs, endMs) {
  if (!Number.isSafeInteger(startMs) || !Number.isSafeInteger(endMs)) {
    return "Dates unavailable";
  }
  const formatter = dateTimeFormatter("en-CA", {
    month: "short",
    day: "numeric",
    timeZone: "America/Vancouver",
  });
  return `${formatter.format(startMs)} – ${formatter.format(endMs)}`;
}

export function relativeTime(targetMs, now = Date.now()) {
  if (!Number.isSafeInteger(targetMs)) return "Time unavailable";
  const difference = targetMs - now;
  const absolute = Math.abs(difference);
  const formatter = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  if (absolute >= 86_400_000) {
    return formatter.format(Math.round(difference / 86_400_000), "day");
  }
  if (absolute >= 3_600_000) {
    return formatter.format(Math.round(difference / 3_600_000), "hour");
  }
  return formatter.format(Math.round(difference / 60_000), "minute");
}

export function leagueDateTime(value, timeZone) {
  if (
    !Number.isSafeInteger(value) ||
    typeof timeZone !== "string" ||
    timeZone.trim() !== timeZone ||
    timeZone === ""
  ) {
    return "Time unavailable";
  }
  try {
    const formatted = dateTimeFormatter("en-CA", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZone,
      timeZoneName: "short",
    }).format(new Date(value));
    return `${formatted} (${timeZone})`;
  } catch {
    return "Time unavailable";
  }
}

export function shortLeagueDateTime(value, timeZone, includeYear = false) {
  if (
    !Number.isSafeInteger(value) ||
    typeof timeZone !== "string" ||
    timeZone.trim() !== timeZone ||
    timeZone === ""
  ) {
    return "Time unavailable";
  }
  try {
    return dateTimeFormatter("en-CA", {
      ...(includeYear ? { year: "numeric" } : {}),
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZone,
    }).format(new Date(value));
  } catch {
    return "Time unavailable";
  }
}
