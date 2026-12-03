import { useEffect, useId, useRef, useState } from "react";

export function DailyManagersBadge({ room }) {
  const id = useId();
  const container = useRef(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const dismiss = event => { if (!container.current?.contains(event.target)) setOpen(false); };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [open]);
  return <div ref={container} className="hds-room-cell hds-seats hds-managers"
    onMouseEnter={() => setOpen(true)}
    onMouseLeave={event => { if (!event.currentTarget.contains(document.activeElement)) setOpen(false); }}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
    onKeyDown={event => { if (event.key === "Escape") setOpen(false); }}>
    <span>Managers</span>
    <button type="button" className="hds-managers-count" aria-label={`${room.memberCount} of ${room.capacity} managers`}
      aria-expanded={open} aria-describedby={open ? id : undefined} onFocus={() => setOpen(true)} onClick={() => setOpen(true)}>
      <strong>{room.memberCount}/{room.capacity}</strong>
    </button>
    {open && <div id={id} role="tooltip" className="hds-managers-tooltip">
      {room.members?.length ? <ul>{room.members.map(member => <li key={member.id}>{member.name}</li>)}</ul>
        : <span>{room.memberCount ? "Manager list unavailable." : "No managers yet."}</span>}
    </div>}
  </div>;
}
