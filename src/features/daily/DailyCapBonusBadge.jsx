import { useEffect, useId, useRef, useState } from "react";
import { TrendingUp } from "lucide-react";
import { capRateText } from "./dailyRoomOptions.js";

export function DailyCapBonusBadge({ rate = 0 }) {
  const id = useId();
  const container = useRef(null);
  const [open, setOpen] = useState(false);
  const percentage = capRateText(rate) + "%";
  useEffect(() => {
    if (!open) return;
    const dismiss = event => { if (!container.current?.contains(event.target)) setOpen(false); };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [open]);
  return <span ref={container} className="hds-format-details hds-cap-details"
    onMouseEnter={() => setOpen(true)}
    onMouseLeave={event => { if (!event.currentTarget.contains(document.activeElement)) setOpen(false); }}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
    onKeyDown={event => { if (event.key === "Escape") { event.stopPropagation(); setOpen(false); } }}>
    <button type="button" className="hds-cap-badge" aria-label={"Cap savings bonus: " + percentage}
      aria-expanded={open} aria-describedby={open ? id : undefined}
      onFocus={() => setOpen(true)} onClick={() => setOpen(true)}>
      <TrendingUp size={16} aria-hidden="true"/><b>{percentage}</b>
    </button>
    {open && <span id={id} role="tooltip" className="hds-format-tooltip">
      <strong>{rate > 0 ? percentage + " per $1 saved" : "Cap savings bonus off"}</strong>
      <span>{rate > 0 ? "Adds this percentage to positive team fantasy points for each $1 of unspent salary cap." : "Team score uses hockey fantasy points only."}</span>
    </span>}
  </span>;
}
