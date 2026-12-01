// Keep only message identities, never message text, in the provider's audio state.
export function createDailyChatAudioTracker({ userId, now, play }) {
  const rooms = new Map();
  let audibleAfter = now();

  function watchChat(roomId) {
    if (!roomId) return () => {};
    let state = rooms.get(roomId);
    if (!state) {
      state = { seen: new Set(), watchers: 0 };
      rooms.set(roomId, state);
    }
    if (!state.watchers) {
      state.baseline = true;
      state.activeAfter = now();
    }
    state.watchers++;
    let stopped = false;
    return () => { if (!stopped) { stopped = true; state.watchers--; } };
  }

  function observeChat(roomId, messages) {
    const state = rooms.get(roomId);
    if (!state?.watchers || !Array.isArray(messages)) return;
    const baseline = state.baseline;
    state.baseline = false;
    let incoming = false;
    for (const message of messages) {
      if (typeof message?.id !== "string" || !message.id || state.seen.has(message.id)) continue;
      state.seen.add(message.id);
      if (!baseline && typeof message.userId === "string" && message.userId !== userId &&
          Number.isSafeInteger(message.createdAtMs) && message.createdAtMs >= Math.max(audibleAfter, state.activeAfter) &&
          message.createdAtMs <= now()) incoming = true;
    }
    // A poll/socket refresh may deliver a burst. One quiet cue covers that update.
    if (incoming) play("chat");
  }

  return { watchChat, observeChat, resume: () => { audibleAfter = now(); } };
}
