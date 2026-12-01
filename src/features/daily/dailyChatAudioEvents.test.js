import { describe, expect, it, vi } from "vitest";
import { createDailyChatAudioTracker } from "./dailyChatAudioEvents.js";

function harness() {
  let time = 1000;
  const play = vi.fn();
  const tracker = createDailyChatAudioTracker({ userId: "me", now: () => time, play });
  const message = (id, userId = "other", createdAtMs = time) => ({ id, userId, createdAtMs });
  return { ...tracker, play, message, advance: () => { time += 100; } };
}

describe("Daily chat audio observations", () => {
  it("baselines history and ignores own messages, reactions and repeat responses", () => {
    const audio = harness(); audio.watchChat("room");
    const old = audio.message("old", "other", 500);
    audio.observeChat("room", [old]);
    expect(audio.play).not.toHaveBeenCalled();
    audio.advance();
    const incoming = audio.message("new");
    audio.observeChat("room", [old, incoming]);
    expect(audio.play).toHaveBeenCalledExactlyOnceWith("chat");
    audio.observeChat("room", [old, { ...incoming, reactions: [{ userId: "me", reaction: "like" }] }, audio.message("mine", "me")]);
    audio.observeChat("room", [old, incoming]);
    expect(audio.play).toHaveBeenCalledTimes(1);
  });

  it("recognizes messages after an empty history and coalesces a received burst", () => {
    const audio = harness(); audio.watchChat("room"); audio.observeChat("room", []);
    audio.advance(); audio.observeChat("room", [audio.message("one"), audio.message("two")]);
    expect(audio.play).toHaveBeenCalledExactlyOnceWith("chat");
  });

  it("shares dedup across duplicate instances, and silently catches up on remount", () => {
    const audio = harness();
    const stopFirst = audio.watchChat("room"), stopSecond = audio.watchChat("room");
    audio.observeChat("room", []);
    audio.advance(); const incoming = audio.message("one");
    audio.observeChat("room", [incoming]); audio.observeChat("room", [incoming]);
    expect(audio.play).toHaveBeenCalledTimes(1);
    stopFirst(); stopFirst();
    audio.advance(); const second = audio.message("two");
    audio.observeChat("room", [incoming, second]);
    expect(audio.play).toHaveBeenCalledTimes(2);
    stopSecond(); audio.advance(); const away = audio.message("away");
    audio.observeChat("room", [incoming, second, away]);
    audio.advance(); audio.watchChat("room");
    audio.observeChat("room", [incoming, second]); // Cached history on remount.
    audio.observeChat("room", [incoming, second, away]); // Delayed catch-up response.
    expect(audio.play).toHaveBeenCalledTimes(2);
    audio.advance(); audio.observeChat("room", [incoming, second, away, audio.message("fresh")]);
    expect(audio.play).toHaveBeenCalledTimes(3);
  });

  it("does not replay unobserved messages from before audio became ready", () => {
    const audio = harness(); audio.watchChat("room"); audio.observeChat("room", []);
    const missed = audio.message("missed");
    audio.advance(); audio.resume();
    audio.observeChat("room", [missed, { id: "unknown-time", userId: "other" }]);
    expect(audio.play).not.toHaveBeenCalled();
    audio.advance(); audio.observeChat("room", [missed, audio.message("fresh")]);
    expect(audio.play).toHaveBeenCalledExactlyOnceWith("chat");
  });

  it("keeps rooms independent and treats a new provider's first response as history", () => {
    const audio = harness(); audio.watchChat("one"); audio.watchChat("two");
    audio.observeChat("one", []); audio.observeChat("two", []); audio.advance();
    const message = audio.message("same-id");
    audio.observeChat("one", [message]); audio.observeChat("two", [message]);
    expect(audio.play).toHaveBeenCalledTimes(2);
    const reopened = harness(); reopened.watchChat("one"); reopened.observeChat("one", [message]);
    expect(reopened.play).not.toHaveBeenCalled();
  });
});
