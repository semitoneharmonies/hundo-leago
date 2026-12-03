import { useEffect, useId, useRef, useState } from "react";
import { Coffee, Zap } from "lucide-react";
import { roomAuctionDetails } from "./dailyRoomOptions.js";

export function DailyFormatBadge({ room }) {
  const id = useId();
  const container = useRef(null);
  const [open, setOpen] = useState(false);
  const format = roomAuctionDetails(room);
  const rapid = room.auctionFormat === "rapid";
  const Icon = rapid ? Zap : Coffee;
  useEffect(() => {
    if (!open) return;
    const dismiss = event => { if (!container.current?.contains(event.target)) setOpen(false); };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [open]);
  return <span ref={container} className="hds-format-details" data-format={rapid ? "rapid" : "standard"}
    onMouseEnter={() => setOpen(true)}
    onMouseLeave={event => { if (!event.currentTarget.contains(document.activeElement)) setOpen(false); }}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
    onKeyDown={event => { if (event.key === "Escape") { event.stopPropagation(); setOpen(false); } }}>
    <button type="button" className="hds-format-badge" aria-expanded={open} aria-describedby={open ? id : undefined}
      aria-label={format.label + " auction timing"} onFocus={() => setOpen(true)}
      onClick={() => setOpen(true)}>
      <Icon size={16} aria-hidden="true"/>{format.label}
    </button>
    {open && <span id={id} role="tooltip" className="hds-format-tooltip">
      <strong>{format.minutes} minutes maximum</strong><span>{format.playerSeconds} seconds per player</span>
      <span>Player timers never extend the room deadline.</span>
    </span>}
  </span>;
}
