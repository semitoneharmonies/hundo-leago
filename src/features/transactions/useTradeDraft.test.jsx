import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useTradeDraft } from "./useTradeDraft.js";

const options = { userId: "manager-a", leagueId: "league-a", seasonId: "season-a", format: "two" };
const draft = {
  proposingTeamId: "team-a", receivingTeamId: "team-b",
  proposingAssets: [{ type: "player", reference: "contract:player-a", retainedAavDollars: "0.25" }],
  receivingAssets: [{ type: "draft_pick", reference: "pick-b" }, { type: "future_considerations", reference: "", mode: "new" }],
};
const threeDraft = { participants: [
  { teamId: "team-a", assets: [{ type: "player", reference: "contract:player-a", retainedAavDollars: "0.25", destinationTeamId: "team-b" }] },
  { teamId: "team-b", assets: [{ type: "future_considerations", mode: "existing", reference: "future-id", destinationTeamId: "team-c" }] },
  { teamId: "", assets: [] },
] };

beforeEach(() => { localStorage.clear(); });

describe("useTradeDraft", () => {
  it("only writes on explicit save and restores incomplete editor state after remount", () => {
    const first = renderHook(() => useTradeDraft(options));
    expect(localStorage.length).toBe(0);
    expect(first.result.current.savedDraft).toBeNull();
    act(() => { expect(first.result.current.save(draft)).toBe(true); });
    expect(first.result.current.message).toContain("Draft saved");
    const envelope = JSON.parse(localStorage.getItem(localStorage.key(0)));
    expect(envelope).toMatchObject({ version: 2, drafts: [{ format: "two", draft }] });
    expect(envelope.drafts[0].savedAt).toBeGreaterThan(0);
    first.unmount();
    const restored = renderHook(() => useTradeDraft(options));
    expect(restored.result.current.savedDraft).toEqual(draft);
    expect(restored.result.current.error).toBeNull();
  });

  it.each([
    ["account", { userId: "manager-b" }], ["league", { leagueId: "league-b" }],
    ["season", { seasonId: "season-b" }],
    ["counteroffer", { counterTradeId: "trade-original" }],
  ])("isolates drafts by %s, including on the first render after scope changes", (_, change) => {
    const observed = [];
    const hook = renderHook(scope => {
      const value = useTradeDraft(scope);
      observed.push(value.savedDraft);
      return value;
    }, { initialProps: options });
    act(() => { hook.result.current.save(draft); });
    observed.length = 0;
    hook.rerender({ ...options, ...change });
    expect(observed.every(value => value === null)).toBe(true);
    expect(hook.result.current.savedDraft).toBeNull();
    hook.rerender(options);
    expect(hook.result.current.savedDraft).toEqual(draft);
  });

  it("retains the active draft when another is removed and fails safely if storage is blocked", () => {
    const hook = renderHook(() => useTradeDraft(options));
    act(() => { hook.result.current.save(draft); });
    const other = hook.result.current.activeId;
    act(() => { hook.result.current.save({ ...draft, note: "My note" }); });
    const active = hook.result.current.activeId;
    act(() => { expect(hook.result.current.clear(other)).toBe(true); });
    expect(hook.result.current.activeId).toBe(active);
    const failure = vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => { throw new Error("blocked"); });
    act(() => { expect(hook.result.current.clear(active)).toBe(false); });
    expect(hook.result.current.savedDraft.note).toBe("My note");
    expect(hook.result.current.error.message).toContain("could not be removed");
    failure.mockRestore();
  });

  it("preserves three-team destinations, retention, and existing future obligations", () => {
    const scope = { ...options, format: "three", counterTradeId: "counter-a" };
    const first = renderHook(() => useTradeDraft(scope));
    act(() => { expect(first.result.current.save(threeDraft)).toBe(true); });
    first.unmount();
    expect(renderHook(() => useTradeDraft(scope)).result.current.savedDraft).toEqual(threeDraft);
  });

  it("reads the latest saved value when returning to a previous scope", () => {
    const hook = renderHook(scope => useTradeDraft(scope), { initialProps: options });
    act(() => { hook.result.current.save(draft); });
    hook.rerender({ ...options, leagueId: "league-b" });
    const otherComposer = renderHook(() => useTradeDraft(options));
    const updated = { ...draft, receivingAssets: [] };
    act(() => { otherComposer.result.current.save(updated); });
    hook.rerender(options);
    expect(hook.result.current.savedDraft).toEqual(updated);
  });

  it("keeps the prior saved draft when saving fails, and allows retry", () => {
    const hook = renderHook(() => useTradeDraft(options));
    act(() => { hook.result.current.save(draft); });
    const changed = { ...draft, receivingAssets: [] };
    const failure = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("quota"); });
    act(() => { expect(hook.result.current.save(changed)).toBe(false); });
    expect(hook.result.current.savedDraft).toEqual(draft);
    expect(hook.result.current.message).toBeNull();
    expect(hook.result.current.error.message).toContain("could not be saved");
    failure.mockRestore();
    act(() => { expect(hook.result.current.save(changed)).toBe(true); });
    expect(hook.result.current.savedDraft).toEqual(changed);
    expect(hook.result.current.error).toBeNull();
  });

  it("reports unreadable storage without writing or pretending there is a restored draft", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
    const writes = vi.spyOn(Storage.prototype, "setItem");
    const hook = renderHook(() => useTradeDraft(options));
    expect(hook.result.current.savedDraft).toBeNull();
    expect(hook.result.current.error.message).toContain("could not be read");
    expect(writes).not.toHaveBeenCalled();
  });

  it.each(["malformed", "scope", "version", "asset"])("rejects a %s stored envelope without deleting it", kind => {
    const first = renderHook(() => useTradeDraft(options));
    act(() => { first.result.current.save(draft); });
    first.unmount();
    const key = localStorage.key(0);
    const envelope = JSON.parse(localStorage.getItem(key));
    if (kind === "scope") envelope.scope = "another league";
    if (kind === "version") envelope.version = 900;
    if (kind === "asset") envelope.drafts[0].draft.proposingAssets[0].type = "requested_retention";
    const raw = kind === "malformed" ? "{broken" : JSON.stringify(envelope);
    localStorage.setItem(key, raw);
    const hook = renderHook(() => useTradeDraft(options));
    expect(hook.result.current.savedDraft).toBeNull();
    expect(hook.result.current.error.message).toContain("could not be restored");
    expect(localStorage.getItem(key)).toBe(raw);
    act(() => { expect(hook.result.current.save(draft)).toBe(false); });
    expect(localStorage.getItem(key)).toBe(raw);
  });

  it("rejects incomplete scope and malformed draft shapes before storage", () => {
    const hook = renderHook(scope => useTradeDraft(scope), { initialProps: { ...options, userId: "" } });
    act(() => { expect(hook.result.current.save(draft)).toBe(false); });
    hook.rerender(options);
    act(() => { expect(hook.result.current.save({ ...draft, serverToken: "unwanted" })).toBe(false); });
    act(() => { expect(hook.result.current.save({ ...draft, proposingAssets: [{ type: "player", reference: {} }] })).toBe(false); });
    expect(localStorage.length).toBe(0);
  });

  it("clears only its own saved draft and preserves it if removal fails", () => {
    const hook = renderHook(() => useTradeDraft(options));
    act(() => { hook.result.current.save(draft); });
    localStorage.setItem("unrelated", "preserved");
    const failure = vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => { throw new Error("blocked"); });
    act(() => { expect(hook.result.current.clear()).toBe(false); });
    expect(hook.result.current.savedDraft).toEqual(draft);
    expect(hook.result.current.error.message).toContain("could not be removed");
    failure.mockRestore();
    act(() => { expect(hook.result.current.clear()).toBe(true); });
    expect(hook.result.current.savedDraft).toBeNull();
    expect(hook.result.current.error).toBeNull();
    expect(localStorage.length).toBe(1);
    expect(localStorage.getItem("unrelated")).toBe("preserved");
  });

  it("keeps distinct alternatives, deduplicates identical saves, and clears only the active draft", () => {
    const hook = renderHook(() => useTradeDraft(options));
    act(() => { hook.result.current.save(draft); });
    const first = hook.result.current.drafts[0].id;
    const changed = { ...draft, receivingAssets: [] };
    act(() => { hook.result.current.save(changed); });
    act(() => { hook.result.current.save(changed); });
    expect(hook.result.current.drafts.map(entry => entry.draft)).toEqual([draft, changed]);
    act(() => { hook.result.current.clear(); });
    expect(hook.result.current.drafts).toHaveLength(1);
    expect(hook.result.current.drafts[0].id).toBe(first);
  });

  it("shares two- and three-team drafts and immediately publishes a preview save to another mounted toolbar", () => {
    const two = renderHook(() => useTradeDraft(options));
    const three = renderHook(() => useTradeDraft({ ...options, format: "three" }));
    act(() => { two.result.current.save(draft); });
    act(() => { three.result.current.save(threeDraft); });
    expect(two.result.current.drafts.map(entry => entry.format)).toEqual(["two", "three"]);
    expect(three.result.current.drafts).toEqual(two.result.current.drafts);
    two.unmount();
    expect(renderHook(() => useTradeDraft(options)).result.current.drafts).toHaveLength(2);
  });

  it("migrates both legacy single-draft formats without changing their original stored copies", () => {
    const legacy = format => JSON.stringify([options.userId, options.leagueId, options.seasonId, format, null]);
    for (const [format, value] of [["two", draft], ["three", threeDraft]]) {
      const scope = legacy(format);
      localStorage.setItem("hundo:trade-draft:v1:" + scope, JSON.stringify({ version: 1, scope, savedAt: 100, draft: value }));
    }
    const original = Object.fromEntries(Object.keys(localStorage).map(key => [key, localStorage.getItem(key)]));
    const hook = renderHook(() => useTradeDraft(options));
    expect(hook.result.current.drafts).toHaveLength(2);
    expect(localStorage.length).toBe(2);
    act(() => { hook.result.current.save({ ...draft, receivingAssets: [] }); });
    expect(hook.result.current.drafts).toHaveLength(3);
    for (const [key, value] of Object.entries(original)) expect(localStorage.getItem(key)).toBe(value);
    hook.unmount();
    expect(renderHook(() => useTradeDraft(options)).result.current.drafts).toHaveLength(3);
  });

  it("does not resurrect a cleared legacy draft after remount", () => {
    const scope = JSON.stringify([options.userId, options.leagueId, options.seasonId, "two", null]);
    localStorage.setItem("hundo:trade-draft:v1:" + scope, JSON.stringify({ version: 1, scope, savedAt: 100, draft }));
    const hook = renderHook(() => useTradeDraft(options));
    act(() => { hook.result.current.select(hook.result.current.drafts[0].id); });
    act(() => { hook.result.current.clear(); });
    hook.unmount();
    expect(renderHook(() => useTradeDraft(options)).result.current.drafts).toHaveLength(0);
    expect(localStorage.getItem("hundo:trade-draft:v1:" + scope)).not.toBeNull();
  });
});
