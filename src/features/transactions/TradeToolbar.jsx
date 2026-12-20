import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Save, X } from "lucide-react";
import { PendingTradeOffers } from "./PendingTradeOffers.jsx";
import styles from "./TradeToolbar.module.css";

export function TradeFormatToggle({ value, onChange }) {
  return <div className={styles.formatToggle} role="group" aria-label="Trade format">
    {[["two", "2 teams", "Two-team trade"], ["three", "3 teams", "Three-team trade"]].map(([format, label, accessibleLabel]) =>
      <button key={format} type="button" aria-label={accessibleLabel} aria-pressed={value === format} onClick={() => onChange(format)}>{label}</button>)}
  </div>;
}

export function TradeToolbar({ target, formatControl, actions, onSave, onRestore, onRemove, drafts = [], draftMessage, draftError, checkingDraft, disabled = false }) {
  const [open, setOpen] = useState(false);
  const [menuPosition, setMenuPosition] = useState({});
  const menuId = useId(), menu = useRef(null), saveButton = useRef(null), loadButton = useRef(null), draftControl = useRef(null);
  useEffect(() => { if (open) menu.current?.querySelector("button")?.focus(); }, [open]);
  useEffect(() => {
    if (!open) return undefined;
    const outside = event => { if (!draftControl.current?.contains(event.target)) setOpen(false); };
    const close = () => setOpen(false);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    window.addEventListener("resize", close);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("focusin", outside); window.removeEventListener("resize", close); };
  }, [open]);
  function toggleMenu() {
    if (open) { setOpen(false); return; }
    const bounds = loadButton.current.getBoundingClientRect(), width = Math.min(380, window.innerWidth - 24);
    const top = Math.min(bounds.bottom + 8, window.innerHeight - 100);
    setMenuPosition({ left: Math.max(12, Math.min(bounds.right - width, window.innerWidth - width - 12)), top, width, maxHeight: Math.max(80, window.innerHeight - top - 12) });
    setOpen(true);
  }
  function load(entry) { setOpen(false); onRestore?.(entry); }
  function remove(entry) {
    if (!onRemove(entry.id)) return;
    setOpen(false);
    (drafts.length === 1 ? saveButton : loadButton).current?.focus();
  }
  const removeButton = entry => <button type="button" className={styles.removeDraft}
    role={drafts.length > 1 ? "menuitem" : undefined}
    aria-label={`Remove draft ${entry.label}`} title={`Remove draft ${entry.label}`}
    disabled={disabled || Boolean(checkingDraft)} onClick={() => remove(entry)}>
    <X size={18} aria-hidden="true" />
  </button>;
  function menuKeys(event) {
    if (event.key === "Escape") { setOpen(false); loadButton.current?.focus(); }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const buttons = [...menu.current.querySelectorAll("button")];
    const current = buttons.indexOf(document.activeElement);
    buttons[event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1
      : (current + (event.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length]?.focus();
  }
  const controls = <div className={styles.controls}>
    {formatControl}
    {actions}
    <button ref={saveButton} type="button" className={styles.save} disabled={disabled} onClick={onSave} title="Save this trade privately in this browser">
      <Save size={17} aria-hidden="true" /> Save draft
    </button>
    <PendingTradeOffers />
    {drafts.length > 0 && <div className={styles.drafts} ref={draftControl}>
      <button ref={loadButton} type="button" aria-label="Load draft" className={`${styles.load} ${drafts.length === 1 && drafts[0].status === "unavailable" ? styles.unavailableDraft : ""}`}
        disabled={disabled || Boolean(checkingDraft)} aria-expanded={drafts.length > 1 ? open : undefined}
        aria-controls={drafts.length > 1 && open ? menuId : undefined} aria-haspopup={drafts.length > 1 ? "menu" : undefined}
        onClick={() => drafts.length === 1 ? load(drafts[0]) : toggleMenu()}>
        Load draft {drafts.length > 1 ? <><span>({drafts.length})</span><ChevronDown size={16} aria-hidden="true" /></>
          : <span className={styles.singleDraftLabel}>{drafts[0].label}</span>}
      </button>
      {drafts.length === 1 && removeButton(drafts[0])}
      {open && drafts.length > 1 && <div id={menuId} ref={menu} style={menuPosition} className={styles.draftMenu} role="menu" aria-label="Saved trade drafts" onKeyDown={menuKeys}>
        {drafts.map(entry => <div key={entry.id} className={styles.draftRow} role="none">
          <button type="button" role="menuitem" className={entry.status === "unavailable" ? styles.unavailableDraft : ""}
            onClick={() => load(entry)}>
            <strong>{entry.label}</strong>
            <small>{entry.format === "three" ? "3-team trade" : "2-team trade"}{entry.status === "unavailable" ? " · Assets unavailable" : entry.status === "unknown" ? " · Availability not confirmed" : ""}</small>
          </button>
          {removeButton(entry)}
        </div>)}
      </div>}
    </div>}
    {checkingDraft && <span className={styles.draftStatus} role="status">Checking saved draft against current rosters…</span>}
    {draftMessage && <span className={styles.draftStatus} role="status">{draftMessage}</span>}
    {draftError && <span className={styles.draftError} role="alert">{draftError.message}</span>}
  </div>;
  return target ? createPortal(controls, target) : controls;
}
