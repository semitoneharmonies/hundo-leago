import { useId } from "react";
import { MessageSquareText } from "lucide-react";
import { TRADE_NOTE_LIMIT, tradeNoteInput } from "./tradeNote.js";
import styles from "./TradeToolbar.module.css";

export function TradeNoteField({ value, onChange }) {
  const id = useId();
  return <div className={styles.noteField}>
    <div className={styles.noteHeading}>
      <label htmlFor={id}>Notes <span>(optional)</span></label>
      <span id={`${id}-count`}>{Array.from(value).length}/{TRADE_NOTE_LIMIT}</span>
    </div>
    <textarea id={id} rows={2} value={value} aria-describedby={`${id}-hint ${id}-count`}
      onChange={event => onChange(tradeNoteInput(event.target.value))} />
    <small id={`${id}-hint`}>Only the managers in this trade can read your note.</small>
  </div>;
}

export function TradeNote({ note, sender }) {
  if (!note) return null;
  return <div className={styles.tradeNote}>
    <MessageSquareText size={19} aria-hidden="true" />
    <div><strong>{sender ? `Note from ${sender}` : "Your note"}</strong><div>{note}</div></div>
  </div>;
}
