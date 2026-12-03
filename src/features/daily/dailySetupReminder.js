import { dailyUserStripeStyle } from "./dailyUserStripes.js";

export const DAILY_SETUP_DISPLAY_MS = 8_000;
export const DAILY_SETUP_PROMPTS = Object.freeze({
  colours: { text: "Choose your team colours", target: "account" },
  install: { text: "Download the app", target: "account" },
  notifications: { text: "Select notifications", target: "notifications" },
});

const visits = new Map();
export const dailySetupStorageKey = userId => `hundo:daily-setup:v1:${userId}`;

export function dailySetupDay(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

// Unknown or failed settings must never be treated as an unfinished choice.
export function dailySetupEligibility(profile, settings, installed) {
  if (!profile || !Object.hasOwn(profile, "appearance") ||
      (profile.appearance !== null && Object.keys(dailyUserStripeStyle(profile.appearance)).length === 0) ||
      typeof settings?.configured !== "boolean") return null;
  return [
    ...(profile.appearance === null ? ["colours"] : []),
    ...(!installed ? ["install"] : []),
    ...(!settings.configured ? ["notifications"] : []),
  ];
}

function validVisit(value) {
  return value && typeof value.day === "string" &&
    Number.isFinite(value.startedAtMs) && Number.isFinite(value.expiresAtMs) &&
    value.expiresAtMs >= value.startedAtMs && value.expiresAtMs - value.startedAtMs <= DAILY_SETUP_DISPLAY_MS &&
    Array.isArray(value.prompts) && value.prompts.every(id => Object.hasOwn(DAILY_SETUP_PROMPTS, id)) &&
    new Set(value.prompts).size === value.prompts.length;
}

export function beginDailySetupVisit(userId, prompts, now = Date.now()) {
  const day = dailySetupDay(new Date(now));
  let saved = visits.get(userId);
  try {
    const stored = JSON.parse(window.localStorage.getItem(dailySetupStorageKey(userId)));
    if (validVisit(stored)) saved = stored;
  } catch { /* Restricted or malformed storage must not break Daily. */ }
  if (validVisit(saved) && saved.day === day) {
    visits.set(userId, saved);
    return saved;
  }
  const visit = { day, startedAtMs: now, expiresAtMs: now + (prompts.length ? DAILY_SETUP_DISPLAY_MS : 0), prompts };
  visits.set(userId, visit);
  try { window.localStorage.setItem(dailySetupStorageKey(userId), JSON.stringify(visit)); }
  catch { /* The in-memory deadline still survives navigation. */ }
  return visit;
}

export function dailySetupFrame(visit, eligible, now = Date.now()) {
  if (!visit || !eligible || !visit.prompts.length || now < visit.startedAtMs || now >= visit.expiresAtMs) return null;
  const duration = visit.expiresAtMs - visit.startedAtMs;
  const slot = Math.min(visit.prompts.length - 1, Math.floor((now - visit.startedAtMs) * visit.prompts.length / duration));
  const ordered = [...visit.prompts.slice(slot), ...visit.prompts.slice(0, slot)];
  const id = ordered.find(candidate => eligible.includes(candidate));
  if (!id) return null;
  return { id, ...DAILY_SETUP_PROMPTS[id],
    nextAtMs: Math.min(visit.expiresAtMs, visit.startedAtMs + Math.ceil((slot + 1) * duration / visit.prompts.length)) };
}
