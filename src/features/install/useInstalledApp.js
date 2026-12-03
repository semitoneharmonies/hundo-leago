import { useSyncExternalStore } from "react";
import { hasObservedInstallation, isInstalled, watchInstall } from "./installClient.js";

function subscribe(callback) {
  const unwatch = watchInstall(callback);
  const media = window.matchMedia?.("(display-mode: standalone)");
  if (media?.addEventListener) media.addEventListener("change", callback);
  else media?.addListener?.(callback);
  window.addEventListener("pageshow", callback);
  window.addEventListener("storage", callback);
  return () => {
    unwatch();
    if (media?.removeEventListener) media.removeEventListener("change", callback);
    else media?.removeListener?.(callback);
    window.removeEventListener("pageshow", callback);
    window.removeEventListener("storage", callback);
  };
}

const getSnapshot = () => Boolean(isInstalled());
const getServerSnapshot = () => false;

export function useInstalledApp() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

export function useObservedInstallation() {
  return useSyncExternalStore(subscribe, hasObservedInstallation, getServerSnapshot);
}
