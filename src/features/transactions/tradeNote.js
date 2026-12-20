export const TRADE_NOTE_LIMIT = 100;

// Keep line breaks, but normalize clipboard controls that the trade API rejects.
export function tradeNoteInput(value) {
  const plain = value.slice(0, TRADE_NOTE_LIMIT * 2)
    .replace(/\r\n?|[\u2028\u2029]/gu, "\n")
    .replace(/[\p{Cc}\p{Cs}]/gu, char => char === "\n" ? char : " ");
  return Array.from(plain).slice(0, TRADE_NOTE_LIMIT).join("");
}

export function validTradeNote(note) {
  return typeof note === "string" && note === tradeNoteInput(note);
}

export function tradeNoteFields(note, editing) {
  const trimmed = note.trim();
  return trimmed || editing ? { note: trimmed } : {};
}
