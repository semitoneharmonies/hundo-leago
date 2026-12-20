import { useEffect, useMemo, useState } from "react";

import { validTradeNote } from "./tradeNote.js";

const PREFIX = "hundo:trade-draft:v2:";
const LEGACY_PREFIX = "hundo:trade-draft:v1:";
const CHANGED_EVENT = "hundo:trade-drafts-changed";
const ASSET_TYPES = new Set(["player", "draft_pick", "dead_cap", "buyout_obligation", "future_considerations"]);
const isRecord = value => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const isText = value => typeof value === "string" && value.length <= 500;
const hasOnly = (value, keys) => Object.keys(value).every(key => keys.includes(key));

function validAsset(asset) {
  return isRecord(asset) && hasOnly(asset, ["type", "reference", "retainedAavDollars", "destinationTeamId", "mode", "annualAmountCents", "termYears", "baseSeasonId"]) &&
    ASSET_TYPES.has(asset.type) && isText(asset.reference) &&
    (asset.type !== "dead_cap" || (isText(asset.baseSeasonId) && Number.isSafeInteger(asset.annualAmountCents) && asset.annualAmountCents >= 0 && Number.isSafeInteger(asset.termYears) && asset.termYears >= 0)) &&
    (asset.destinationTeamId === undefined || isText(asset.destinationTeamId)) &&
    (asset.mode === undefined || asset.mode === null ||
      (asset.type === "future_considerations" && ["new", "existing"].includes(asset.mode))) &&
    (asset.retainedAavDollars === undefined ||
      (typeof asset.retainedAavDollars === "string" && asset.retainedAavDollars.length <= 20 &&
        /^(?:\d+(?:\.\d{0,2})?)?$/.test(asset.retainedAavDollars)));
}

const validAssets = value => Array.isArray(value) && value.length <= 200 && value.every(validAsset);

function validDraft(draft, format) {
  if (!isRecord(draft) || (draft.note !== undefined && !validTradeNote(draft.note))) return false;
  if (format === "two") {
    return hasOnly(draft, ["proposingTeamId", "receivingTeamId", "proposingAssets", "receivingAssets", "note"]) &&
      isText(draft.proposingTeamId) && isText(draft.receivingTeamId) &&
      validAssets(draft.proposingAssets) && validAssets(draft.receivingAssets);
  }
  return hasOnly(draft, ["participants", "note"]) && Array.isArray(draft.participants) && draft.participants.length === 3 &&
    draft.participants.every(side => isRecord(side) && hasOnly(side, ["teamId", "assets"]) &&
      isText(side.teamId) && validAssets(side.assets));
}

function draftScope({ userId, leagueId, seasonId, format, counterTradeId }) {
  if (![userId, leagueId, seasonId].every(value => isText(value) && value.length > 0) ||
    !["two", "three"].includes(format) ||
    (counterTradeId != null && !isText(counterTradeId))) return null;
  return JSON.stringify([userId, leagueId, seasonId, counterTradeId || null]);
}

function validEntry(entry, seasonId, counterTradeId) {
  return isRecord(entry) && hasOnly(entry, ["id", "format", "seasonId", "counterTradeId", "savedAt", "draft", "assetNames"]) &&
    isText(entry.id) && entry.id.length > 0 && ["two", "three"].includes(entry.format) &&
    entry.seasonId === seasonId && entry.counterTradeId === (counterTradeId || null) &&
    Number.isSafeInteger(entry.savedAt) && entry.savedAt > 0 && validDraft(entry.draft, entry.format) &&
    (entry.assetNames === undefined || (isRecord(entry.assetNames) && Object.entries(entry.assetNames).every(([key, name]) => isText(key) && isText(name))));
}

function readDrafts(scope) {
  if (!scope) return { drafts: [], error: null };
  try {
    const [userId, leagueId, seasonId, counterTradeId] = JSON.parse(scope);
    const raw = globalThis.localStorage.getItem(PREFIX + scope);
    if (raw !== null) {
      try {
        const envelope = JSON.parse(raw);
        if (!isRecord(envelope) || !hasOnly(envelope, ["version", "scope", "drafts"]) ||
          envelope.version !== 2 || envelope.scope !== scope || !Array.isArray(envelope.drafts) ||
          !envelope.drafts.every(entry => validEntry(entry, seasonId, counterTradeId)) ||
          new Set(envelope.drafts.map(entry => entry.id)).size !== envelope.drafts.length) throw new Error("Invalid drafts");
        return { drafts: envelope.drafts, error: null };
      } catch {
        return { drafts: [], blocked: true, error: new Error("These saved drafts could not be restored. The stored copies have been kept; new drafts cannot be saved until browser storage is repaired.") };
      }
    }
    const drafts = [];
    let error = null;
    for (const format of ["two", "three"]) {
      const oldScope = JSON.stringify([userId, leagueId, seasonId, format, counterTradeId]);
      const oldRaw = globalThis.localStorage.getItem(LEGACY_PREFIX + oldScope);
      if (oldRaw === null) continue;
      try {
        const old = JSON.parse(oldRaw);
        if (!isRecord(old) || !hasOnly(old, ["version", "scope", "savedAt", "draft"]) ||
          old.version !== 1 || old.scope !== oldScope || !Number.isSafeInteger(old.savedAt) || old.savedAt <= 0 ||
          !validDraft(old.draft, format)) throw new Error("Invalid legacy draft");
        drafts.push({ id: `legacy-${format}`, format, seasonId, counterTradeId, savedAt: old.savedAt, draft: old.draft });
      } catch {
        error = new Error("An older saved draft could not be restored. Its stored copy has been kept.");
      }
    }
    return { drafts, error };
  } catch {
    return { drafts: [], blocked: true, error: new Error("Saved drafts could not be read. Browser storage is unavailable.") };
  }
}

/** Private browser drafts. Reads include old single drafts without rewriting them. */
export function useTradeDraft(options) {
  const scope = draftScope(options);
  const [revision, setRevision] = useState(0);
  const loaded = useMemo(() => ({ ...readDrafts(scope), revision }), [scope, revision]);
  const [state, setState] = useState(null);
  const current = state?.scope === scope ? state : { activeId: options.initialDraftId || null, message: null, error: null };
  useEffect(() => {
    const refresh = event => {
      if (event.type === "storage" ? event.key === null || event.key === PREFIX + scope || event.key?.startsWith(LEGACY_PREFIX) : event.detail === scope) {
        setRevision(value => value + 1);
      }
    };
    window.addEventListener("storage", refresh);
    window.addEventListener(CHANGED_EVENT, refresh);
    return () => { window.removeEventListener("storage", refresh); window.removeEventListener(CHANGED_EVENT, refresh); };
  }, [scope]);
  function publish() { window.dispatchEvent(new CustomEvent(CHANGED_EVENT, { detail: scope })); }
  function write(drafts) {
    globalThis.localStorage.setItem(PREFIX + scope, JSON.stringify({ version: 2, scope, drafts }));
    publish();
  }

  function save(value, assetNames = {}) {
    if (!scope || !validDraft(value, options.format) || !isRecord(assetNames) ||
      !Object.entries(assetNames).every(([key, name]) => isText(key) && isText(name))) {
      setState({ ...current, scope, message: null, error: new Error("This draft could not be saved. Check the selected league and trade details.") });
      return false;
    }
    try {
      const latest = readDrafts(scope);
      if (latest.blocked) {
        setState({ ...current, scope, message: null, error: latest.error });
        return false;
      }
      const duplicate = latest.drafts.find(entry => entry.format === options.format && JSON.stringify(entry.draft) === JSON.stringify(value));
      if (duplicate) {
        publish();
        setState({ scope, activeId: duplicate.id, message: "Draft saved in this browser. Load draft will keep it available when you return.", error: null });
        return true;
      }
      const entry = { id: globalThis.crypto.randomUUID(), format: options.format, seasonId: options.seasonId,
        counterTradeId: options.counterTradeId || null, savedAt: Date.now(), draft: value, assetNames };
      write([...latest.drafts, entry]);
      setState({ scope, activeId: entry.id, message: "Draft saved in this browser. Load draft will keep it available when you return.", error: null });
      return true;
    } catch {
      setState({ ...current, scope, message: null, error: new Error("Draft could not be saved. Browser storage is unavailable or full. Keep this page open and try again.") });
      return false;
    }
  }
  function select(id) {
    if (!loaded.drafts.some(entry => entry.id === id)) return false;
    setState({ scope, activeId: id, message: null, error: null });
    return true;
  }
  function clear(id = current.activeId) {
    if (!scope) return false;
    if (!id) return true;
    try {
      const latest = readDrafts(scope);
      if (latest.error) throw latest.error;
      const drafts = latest.drafts.filter(entry => entry.id !== id);
      if (drafts.length) write(drafts);
      else {
        // Empty v2 storage also fences legacy entries after a successful migration.
        const legacyExists = ["two", "three"].some(format => {
          const [userId, leagueId, seasonId, counterTradeId] = JSON.parse(scope);
          return globalThis.localStorage.getItem(LEGACY_PREFIX + JSON.stringify([userId, leagueId, seasonId, format, counterTradeId])) !== null;
        });
        if (legacyExists) write([]);
        else { globalThis.localStorage.removeItem(PREFIX + scope); publish(); }
      }
      setState({ scope, activeId: current.activeId === id ? null : current.activeId, message: "Draft removed from this browser.", error: null });
      return true;
    } catch {
      setState({ ...current, scope, message: null, error: new Error("The saved draft could not be removed from this browser.") });
      return false;
    }
  }

  const savedDraft = [...loaded.drafts].reverse().find(entry => entry.format === options.format)?.draft || null;
  return { drafts: loaded.drafts, savedDraft, activeId: current.activeId, message: current.message, error: current.error || loaded.error, save, select, clear };
}
