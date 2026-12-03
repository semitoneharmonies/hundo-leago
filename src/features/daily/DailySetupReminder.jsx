import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowUp } from "lucide-react";
import { dailyRead } from "./dailyApi.js";
import { beginDailySetupVisit, dailySetupEligibility, dailySetupFrame } from "./dailySetupReminder.js";
import "./DailySetupReminder.css";

export function DailySetupReminder({ session, installed, accountButtonRef, notificationRef, accountOpen = false }) {
  const profile = useQuery({ ...dailyRead(session, "/profile"), staleTime: 60_000, retry: false });
  const settings = useQuery({ ...dailyRead(session, "/notification-settings"), staleTime: 60_000, retry: false });
  const [frame, setFrame] = useState(null);
  const flagRef = useRef(null);
  const ready = profile.isSuccess && settings.isSuccess && !profile.isError && !settings.isError;
  const failed = profile.isError || settings.isError;
  const eligible = ready ? dailySetupEligibility(profile.data?.profile, settings.data, installed) : null;
  const eligibilityKey = eligible?.join(",") ?? null;

  useEffect(() => {
    let timer;
    function update() {
      window.clearTimeout(timer);
      if (document.visibilityState !== "visible") { setFrame(null); return; }
      // Consume a failed first visit silently. Retrying or changing routes must
      // not introduce a late prompt after an unknown/failed eligibility check.
      if (failed || (ready && eligibilityKey === null)) {
        beginDailySetupVisit(session.user.id, []);
        setFrame(null);
        return;
      }
      if (!ready) { setFrame(null); return; }
      const ids = eligibilityKey ? eligibilityKey.split(",") : [];
      const now = Date.now();
      const visit = beginDailySetupVisit(session.user.id, ids, now);
      const next = dailySetupFrame(visit, ids, now);
      setFrame(next);
      if (next) timer = window.setTimeout(update, Math.max(1, next.nextAtMs - now));
    }
    update();
    window.addEventListener("focus", update);
    window.addEventListener("storage", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", update);
      window.removeEventListener("storage", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, [session.user.id, ready, failed, eligibilityKey]);

  useLayoutEffect(() => {
    const flag = flagRef.current;
    const account = flag?.parentElement;
    const header = flag?.closest(".hd-app-header");
    const target = frame?.target === "notifications" ? notificationRef.current : accountButtonRef.current;
    if (!flag || !account || !header || !target) return;
    const measure = () => {
      const accountBox = account.getBoundingClientRect();
      const headerBox = header.getBoundingClientRect();
      const targetBox = target.getBoundingClientRect();
      const flagBox = flag.getBoundingClientRect();
      flag.style.setProperty("--hd-setup-top", `${headerBox.bottom - accountBox.top}px`);
      flag.style.setProperty("--hd-setup-arrow", `${Math.max(14, Math.min(flagBox.width - 14, targetBox.left + targetBox.width / 2 - flagBox.left - flag.clientLeft))}px`);
      header.style.setProperty("--hd-setup-height", `${flag.offsetHeight + 2}px`);
    };
    measure();
    const observer = globalThis.ResizeObserver ? new ResizeObserver(measure) : null;
    for (const element of [header, account, flag]) observer?.observe(element);
    window.addEventListener("resize", measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
      header.style.removeProperty("--hd-setup-height");
    };
  }, [frame?.target, accountOpen, accountButtonRef, notificationRef]);

  if (!frame || accountOpen) return null;
  return <aside ref={flagRef} className="hd-setup-reminder" aria-label="Daily setup reminder" data-target={frame.target}>
    <ArrowUp className="hd-setup-reminder__arrow" aria-hidden="true" />
    <p aria-live="polite" aria-atomic="true">{frame.text}</p>
  </aside>;
}
