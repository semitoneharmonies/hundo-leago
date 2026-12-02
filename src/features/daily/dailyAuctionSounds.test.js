import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDailyAudio } from "./dailyAuctionSounds.js";

function harness(saved, options = {}) {
  const contexts = [], storage = options.storage ?? new Map(saved ? [["hundo-daily-sound:me", saved]] : []);
  if (options.auctioneer != null) storage.set("hundo-daily-auctioneer:me", options.auctioneer);
  const doc = new EventTarget(); doc.visibilityState = "visible";
  const param = () => ({ value: 0, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn(), cancelScheduledValues: vi.fn(), setTargetAtTime: vi.fn() });
  class AudioContext extends EventTarget {
    constructor() { super(); this.state = "suspended"; this.currentTime = 1; this.destination = {}; this.oscillators = []; this.sources = []; this.gains = []; contexts.push(this); }
    resume() { this.state = "running"; this.dispatchEvent(new Event("statechange")); return Promise.resolve(); }
    suspend() { this.state = "suspended"; this.dispatchEvent(new Event("statechange")); return Promise.resolve(); }
    close() { this.state = "closed"; return Promise.resolve(); }
    createGain() { const node = { gain: param(), connect: vi.fn(), disconnect: vi.fn() }; this.gains.push(node); return node; }
    createOscillator() { const node = { frequency: param(), connect: vi.fn(), disconnect: vi.fn(), start: vi.fn(), stop: vi.fn() }; this.oscillators.push(node); return node; }
    decodeAudioData() { return Promise.resolve({ duration: 106.22 }); }
    createBufferSource() { const node = { connect: vi.fn(), disconnect: vi.fn(), start: vi.fn(), stop: vi.fn() }; this.sources.push(node); return node; }
  }
  const browser = { AudioContext, fetch: vi.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) }),
    localStorage: { getItem: key => storage.get(key), setItem: (key,value) => storage.set(key,value) } };
  if (options.storageDenied) browser.localStorage = { getItem: () => { throw new Error("denied"); }, setItem: () => { throw new Error("denied"); } };
  const audio = createDailyAudio({ userId: options.userId ?? "me", now: () => Date.now(), browser, doc });
  return { audio, browser, doc, contexts, storage };
}
const room = (auctions = []) => ({ id: "r", joined: true, phase: "auction", auctions, members: [], auctionEndsAt: new Date(Date.now()+100_000).toISOString() });
const countdownBeepStarts = tones => [...new Set(tones
  .filter(tone => tone.frequency.setValueAtTime.mock.calls[0][0] >= 1000)
  .map(tone => tone.start.mock.calls[0][0]))];

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

describe("user-controlled Daily sounds", () => {
  it("schedules five layered pre-start cues on the audio clock and retains every layer when hidden", async () => {
    const { audio, contexts, doc } = harness();
    const waiting = { ...room(), phase: "waiting", auctionStartsAt: new Date(Date.now() + 60_000).toISOString() };
    audio.observe(waiting, "me");
    const disconnect = audio.connect();
    await audio.unlock();
    const tones = contexts[0].oscillators;
    expect(tones).toHaveLength(20);
    expect(countdownBeepStarts(tones)).toEqual([56, 57, 58, 59, 60]);
    const heartbeats = tones.filter(tone => tone.frequency.setValueAtTime.mock.calls[0][0] < 200);
    expect(heartbeats).toHaveLength(10);
    expect(heartbeats.slice(0, 2).map(tone => tone.start.mock.calls[0][0])).toEqual([56.06, 56.28]);
    expect(heartbeats.every(tone => tone.frequency.exponentialRampToValueAtTime.mock.calls.length === 1)).toBe(true);
    doc.visibilityState = "hidden"; doc.dispatchEvent(new Event("visibilitychange"));
    // Only their originally scheduled natural ends exist; hiding did not stop them.
    expect(tones.every(tone => tone.stop.mock.calls.length === 1)).toBe(true);
    audio.observe(waiting, "me");
    audio.observe({ ...waiting, id: "same-start" }, "me");
    expect(tones).toHaveLength(20); // Coalesce rooms with the same start.
    audio.forget("r");
    expect(tones.every(tone => tone.stop.mock.calls.length === 1)).toBe(true);
    audio.forget("same-start");
    expect(tones.every(tone => tone.stop.mock.calls.length === 2)).toBe(true);
    disconnect();
  });
  it("cancels future countdowns on mute or void and only schedules unmissed seconds after enabling", async () => {
    const { audio, contexts } = harness();
    const waiting = { ...room(), phase: "waiting", auctionStartsAt: new Date(Date.now() + 6000).toISOString() };
    audio.observe(waiting, "me"); await audio.unlock();
    const first = [...contexts[0].oscillators];
    audio.setEnabled(false);
    expect(first.every(tone => tone.stop.mock.calls.length === 2)).toBe(true);
    await vi.advanceTimersByTimeAsync(3500);
    audio.setEnabled(true); await Promise.resolve();
    expect(contexts[0].oscillators).toHaveLength(28); // Only -2 and -1 remain, with all four layers.
    const remaining = contexts[0].oscillators.slice(20);
    audio.observe({ ...waiting, phase: "void" }, "me");
    expect(remaining.every(tone => tone.stop.mock.calls.length === 2)).toBe(true);
    audio.observe(waiting, "me"); // Delayed pre-cancellation response.
    expect(contexts[0].oscillators).toHaveLength(28);
  });
  it("cancels suspended audio and schedules only future seconds when the context resumes", async () => {
    const { audio, contexts } = harness();
    audio.observe({ ...room(), phase: "waiting", auctionStartsAt: new Date(Date.now() + 6000).toISOString() }, "me");
    await audio.unlock();
    const context = contexts[0], first = [...context.oscillators];
    await context.suspend();
    expect(audio.getSnapshot().audioReady).toBe(false);
    expect(first.every(tone => tone.stop.mock.calls.length === 2)).toBe(true);
    await vi.advanceTimersByTimeAsync(3500);
    await context.resume();
    expect(audio.getSnapshot().audioReady).toBe(true);
    expect(context.oscillators).toHaveLength(28);
    expect(countdownBeepStarts(context.oscillators.slice(20))).toEqual([1.5, 2.5]);
  });
  it("keeps auction result cues ahead of chat when the simultaneous batch is full", async () => {
    const { audio, contexts } = harness();
    audio.observe(room([{ id: "won", ownBid: 1 }, { id: "lost", ownBid: 1 }]), "me");
    audio.watchChat("r"); audio.observeChat("r", []); await audio.unlock();
    await vi.advanceTimersByTimeAsync(10);
    audio.observe({ ...room(), phase: "finished", members: [
      { id: "me", roster: [{ id: "won" }] }, { id: "other", roster: [{ id: "lost" }] },
    ] }, "me");
    audio.observeChat("r", [{ id: "chat", userId: "other", createdAtMs: Date.now() }]);
    await vi.advanceTimersByTimeAsync(100);
    expect(contexts[0].oscillators.map(node => node.frequency.setValueAtTime.mock.calls[0][0])).toEqual([196, 294, 880, 1320, 392, 330]);
  });

  it("plays a short incoming chat cue under Sound FX independently of the auctioneer", async () => {
    const { audio, contexts } = harness("off", { auctioneer: "on" });
    const stopChat = audio.watchChat("chat-room");
    audio.observeChat("chat-room", []); await audio.unlock();
    await vi.advanceTimersByTimeAsync(10);
    const muted = { id: "muted", userId: "other", createdAtMs: Date.now() };
    audio.observeChat("chat-room", [muted]); await vi.advanceTimersByTimeAsync(100);
    expect(contexts[0].oscillators).toHaveLength(0);
    audio.setEnabled(true); audio.setAuctioneerEnabled(false);
    await vi.advanceTimersByTimeAsync(10);
    const incoming = { id: "fresh", userId: "other", createdAtMs: Date.now() };
    audio.observeChat("chat-room", [muted, incoming]); await vi.advanceTimersByTimeAsync(100);
    const tones = contexts[0].oscillators;
    expect(tones.map(node => node.frequency.setValueAtTime.mock.calls[0][0])).toEqual([659, 880]);
    expect(tones.every(node => node.type === "sine")).toBe(true);
    expect(audio.getSnapshot()).toMatchObject({ enabled: true, auctioneerEnabled: false });
    audio.observeChat("chat-room", [muted, incoming, { id: "mine", userId: "me", createdAtMs: Date.now() }]);
    await vi.advanceTimersByTimeAsync(500); expect(tones).toHaveLength(2);
    stopChat();
  });

  it("never queues chat from before unlock or while muted, including a delayed first delivery", async () => {
    const { audio, contexts } = harness(); audio.watchChat("room"); audio.observeChat("room", []);
    const locked = { id: "locked", userId: "other", createdAtMs: Date.now() };
    await vi.advanceTimersByTimeAsync(100); await audio.unlock();
    audio.observeChat("room", [locked]); await vi.advanceTimersByTimeAsync(100);
    expect(contexts[0].oscillators).toHaveLength(0);
    audio.setEnabled(false); const muted = { id: "muted", userId: "other", createdAtMs: Date.now() };
    await vi.advanceTimersByTimeAsync(100); audio.setEnabled(true);
    audio.observeChat("room", [locked, muted]); await vi.advanceTimersByTimeAsync(100);
    expect(contexts[0].oscillators).toHaveLength(0);
    audio.observeChat("room", [locked, muted, { id: "fresh", userId: "other", createdAtMs: Date.now() }]);
    audio.setEnabled(false); // Muting before the 70ms flush cancels the fresh cue too.
    await vi.advanceTimersByTimeAsync(100); audio.setEnabled(true);
    await vi.advanceTimersByTimeAsync(100); expect(contexts[0].oscillators).toHaveLength(0);
  });

  it("suppresses hidden-tab chat and its catch-up response without dropping fresh visible messages", async () => {
    const { audio, contexts, doc } = harness(); const disconnect = audio.connect();
    audio.watchChat("room"); audio.observeChat("room", []); await audio.unlock();
    doc.visibilityState = "hidden"; doc.dispatchEvent(new Event("visibilitychange"));
    const hidden = { id: "hidden", userId: "other", createdAtMs: Date.now() };
    audio.observeChat("room", [hidden]); await vi.advanceTimersByTimeAsync(100);
    const missed = { id: "missed", userId: "other", createdAtMs: Date.now() };
    await vi.advanceTimersByTimeAsync(100);
    doc.visibilityState = "visible"; doc.dispatchEvent(new Event("visibilitychange"));
    audio.observeChat("room", [hidden, missed]); await vi.advanceTimersByTimeAsync(100);
    expect(contexts[0].oscillators).toHaveLength(0);
    const fresh = { id: "fresh", userId: "other", createdAtMs: Date.now() };
    audio.observeChat("room", [hidden, missed, fresh]); await vi.advanceTimersByTimeAsync(100);
    expect(contexts[0].oscillators).toHaveLength(2);
    disconnect();
  });

  it("reuses the navigation gesture and plays all five start-countdown tones without another tap", async () => {
    const { audio, browser, contexts } = harness();
    browser.navigator = { userActivation: { hasBeenActive: true } };
    audio.observe({ ...room(), phase: "waiting", auctionStartsAt: new Date(Date.now() + 6000).toISOString() }, "me");
    const disconnect = audio.connect();
    await vi.advanceTimersByTimeAsync(6100);
    expect(contexts).toHaveLength(1);
    expect(contexts[0].oscillators).toHaveLength(20);
    expect(countdownBeepStarts(contexts[0].oscillators)).toEqual([2, 3, 4, 5, 6]);
    audio.observe(room(), "me");
    await vi.advanceTimersByTimeAsync(100);
    expect(contexts[0].oscillators).toHaveLength(22);
    disconnect();
  });
  it("does not bypass saved mute or start audio before browser activation", async () => {
    for (const saved of [undefined, "off"]) {
      const { audio, browser, contexts } = harness(saved);
      browser.navigator = { userActivation: { hasBeenActive: saved === "off" } };
      const disconnect = audio.connect();
      await vi.advanceTimersByTimeAsync(100);
      expect(contexts).toHaveLength(0);
      disconnect();
    }
  });
  it("defaults on without creating audio until unlocked and never replays old events", async () => {
    const { audio, contexts } = harness();
    expect(audio.getSnapshot()).toEqual({ enabled: true, audioReady: false, auctioneerEnabled: true, auctioneerStatus: "idle", available: true });
    audio.observe(room(), "me"); audio.observe(room([{id:"already-seen"}]), "me");
    await vi.advanceTimersByTimeAsync(100); expect(contexts).toHaveLength(0);
    await audio.unlock(); await vi.advanceTimersByTimeAsync(100);
    expect(contexts[0].oscillators).toHaveLength(0);
    audio.observe(room([{id:"already-seen"},{id:"new"}]), "me");
    await vi.advanceTimersByTimeAsync(100);
    expect(contexts[0].oscillators).toHaveLength(2);
    expect(contexts[0].gains[0].gain.value).toBe(.12);
    expect(contexts[0].oscillators.every(node => node.type === "sine")).toBe(true);
  });
  it("respects saved off, persists preference and immediately silences queued cues", async () => {
    const { audio, contexts, storage } = harness("off");
    await audio.unlock(); expect(contexts).toHaveLength(0);
    audio.setEnabled(true); await Promise.resolve();
    audio.observe(room(), "me"); audio.confirmedBid("r","p"); audio.setEnabled(false);
    await vi.advanceTimersByTimeAsync(100);
    expect(contexts[0].oscillators).toHaveLength(0);
    expect(storage.get("hundo-daily-sound:me")).toBe("off");
  });
  it("coalesces simultaneous confirmations and new-lot cues across rooms", async () => {
    const { audio, contexts } = harness(); await audio.unlock();
    audio.observe(room(),"me"); audio.observe({...room(),id:"other"},"me");
    audio.observe(room([{id:"p"}]),"me"); audio.observe({...room([{id:"q"}]),id:"other"},"me");
    audio.confirmedBid("r","p"); audio.confirmedBid("other","q");
    await vi.advanceTimersByTimeAsync(100);
    const frequencies = contexts[0].oscillators.map(node=>node.frequency.setValueAtTime.mock.calls[0][0]);
    expect(frequencies).toEqual([490,740]);
  });
  it("stops playing voices on mute and suppresses hidden-tab events", async () => {
    const { audio, contexts, doc } = harness();
    const disconnect = audio.connect(); await audio.unlock();
    audio.observe(room(),"me"); audio.confirmedBid("r","p"); await vi.advanceTimersByTimeAsync(100);
    const voices = contexts[0].oscillators;
    expect(voices).toHaveLength(2);
    audio.setEnabled(false);
    expect(voices.every(node=>node.stop.mock.calls.length === 2)).toBe(true);
    audio.setEnabled(true);
    doc.visibilityState = "hidden"; doc.dispatchEvent(new Event("visibilitychange"));
    audio.confirmedBid("r","q"); await vi.advanceTimersByTimeAsync(500);
    expect(voices).toHaveLength(2);
    disconnect(); expect(contexts[0].state).toBe("closed");
  });
  it("handles missing Web Audio and rejected resume without affecting navigation or bids", async () => {
    const { browser, doc } = harness(); delete browser.AudioContext;
    const unavailable = createDailyAudio({ userId:"me", now:Date.now, browser, doc });
    expect(unavailable.getSnapshot().available).toBe(false);
    await expect(unavailable.unlock()).resolves.toBeUndefined();
    const blocked = harness(); blocked.browser.AudioContext.prototype.resume = () => Promise.reject(new Error("autoplay"));
    await expect(blocked.audio.unlock()).resolves.toBeUndefined();
    blocked.audio.confirmedBid("r","p"); await vi.advanceTimersByTimeAsync(100);
    expect(blocked.contexts[0].oscillators).toHaveLength(0);
  });

  it("migrates legacy mute to both controls unless auctioneer has its own saved choice", async () => {
    const muted = harness("off");
    expect(muted.audio.getSnapshot()).toMatchObject({ enabled: false, auctioneerEnabled: false });
    muted.audio.observe(room(), "me"); await muted.audio.unlock();
    expect(muted.contexts).toHaveLength(0);
    const voiceOnly = harness("off", { auctioneer: "on" });
    voiceOnly.audio.observe(room(), "me"); await voiceOnly.audio.unlock();
    await vi.advanceTimersByTimeAsync(100);
    voiceOnly.audio.confirmedBid("r", "p"); await vi.advanceTimersByTimeAsync(100);
    expect(voiceOnly.contexts[0].sources).toHaveLength(1);
    expect(voiceOnly.contexts[0].oscillators).toHaveLength(0);
  });

  it("changes and persists the two preferences independently", async () => {
    const { audio, contexts, storage } = harness();
    audio.observe(room(), "me"); await audio.unlock(); await vi.advanceTimersByTimeAsync(100);
    const source = contexts[0].sources[0];
    audio.setEnabled(false);
    expect(source.stop).not.toHaveBeenCalled();
    expect(audio.getSnapshot()).toMatchObject({ enabled: false, auctioneerEnabled: true });
    audio.setEnabled(true); await vi.advanceTimersByTimeAsync(100);
    audio.setAuctioneerEnabled(false);
    expect(source.stop).toHaveBeenCalledOnce();
    audio.confirmedBid("r", "p"); await vi.advanceTimersByTimeAsync(100);
    expect(contexts[0].oscillators).toHaveLength(2);
    expect(storage.get("hundo-daily-sound:me")).toBe("on");
    expect(storage.get("hundo-daily-auctioneer:me")).toBe("off");
    const reopened = harness(undefined, { storage });
    expect(reopened.audio.getSnapshot()).toMatchObject({ enabled: true, auctioneerEnabled: false });
    const otherUser = harness(undefined, { storage, userId: "other" });
    expect(otherUser.audio.getSnapshot()).toMatchObject({ enabled: true, auctioneerEnabled: true });
  });

  it("remembers the migrated auctioneer choice before a later FX-only change and reload", () => {
    const h = harness();
    h.audio.setEnabled(false);
    const reopened = harness(undefined, { storage: h.storage });
    expect(reopened.audio.getSnapshot()).toMatchObject({ enabled: false, auctioneerEnabled: true });
    const legacyMuted = harness("off");
    legacyMuted.audio.setEnabled(true);
    const migrated = harness(undefined, { storage: legacyMuted.storage });
    expect(migrated.audio.getSnapshot()).toMatchObject({ enabled: true, auctioneerEnabled: false });
  });

  it("keeps both controls usable when browser storage is denied", async () => {
    const { audio, contexts } = harness(undefined, { storageDenied: true });
    expect(() => { audio.setEnabled(false); audio.setAuctioneerEnabled(false); }).not.toThrow();
    audio.observe(room(), "me"); await audio.unlock();
    expect(contexts).toHaveLength(0);
    audio.setAuctioneerEnabled(true); await vi.advanceTimersByTimeAsync(100);
    expect(audio.getSnapshot()).toMatchObject({ enabled: false, auctioneerEnabled: true, auctioneerStatus: "playing" });
    expect(contexts[0].sources).toHaveLength(1);
    expect(contexts[0].oscillators).toHaveLength(0);
  });

  it("cleans up the shared loop on disconnect and reconnects without duplicate voices", async () => {
    const { audio, contexts, doc } = harness();
    const disconnect = audio.connect();
    audio.observe(room(), "me"); await audio.unlock(); await vi.advanceTimersByTimeAsync(100);
    expect(contexts[0].sources).toHaveLength(1);
    doc.visibilityState = "hidden"; doc.dispatchEvent(new Event("visibilitychange"));
    expect(contexts[0].sources[0].stop).toHaveBeenCalledOnce();
    doc.visibilityState = "visible"; doc.dispatchEvent(new Event("visibilitychange"));
    expect(contexts[0].sources).toHaveLength(2);
    disconnect();
    expect(contexts[0].sources[1].stop).toHaveBeenCalledOnce();
    expect(contexts[0].state).toBe("closed");
    const disconnectAgain = audio.connect();
    audio.observe(room(), "me"); await audio.unlock(); await vi.advanceTimersByTimeAsync(100);
    expect(contexts).toHaveLength(2);
    expect(contexts[1].sources).toHaveLength(1);
    disconnectAgain();
  });
});
