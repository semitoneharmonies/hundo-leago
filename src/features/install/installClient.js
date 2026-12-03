let installPrompt = null;
let registrationPromise = null;
let observedInstallation = false;
const installedKey = "hundo:observed-install:v1";
const listeners = new Set();
function changed() { listeners.forEach((listener) => listener()); }
function rememberInstallation(installed) {
  observedInstallation = installed;
  try {
    if (installed) window.localStorage.setItem(installedKey, "installed");
    else window.localStorage.removeItem(installedKey);
  } catch { /* Remember observed installation for this visit when storage is blocked. */ }
}
export function startInstallSupport() {
  if (isInstalled()) rememberInstallation(true);
  window.addEventListener("beforeinstallprompt", (event) => {
    // A new browser offer is current evidence that installation is available,
    // including after uninstalling a previously observed app.
    event.preventDefault(); rememberInstallation(false); installPrompt = event; changed();
  });
  window.addEventListener("appinstalled", () => { installPrompt = null; rememberInstallation(true); changed(); });
  if (import.meta.env.PROD && "serviceWorker" in navigator && window.isSecureContext) {
    registrationPromise = navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" });
    registrationPromise.catch(() => {});
  }
}
export function watchInstall(listener) { listeners.add(listener); return () => listeners.delete(listener); }
export function canInstall() { return installPrompt !== null; }
export function isInstalled() { return window.matchMedia?.("(display-mode: standalone)").matches || navigator.standalone === true; }
// Used only to omit install reminders. Keep isInstalled's current-window
// meaning for device permission guidance and installed-app workflows.
export function hasObservedInstallation() {
  if (isInstalled() || observedInstallation) return true;
  try { return window.localStorage.getItem(installedKey) === "installed"; }
  catch { return false; }
}
export async function requestInstall() {
  if (!installPrompt) return;
  const prompt = installPrompt; installPrompt = null; changed();
  await prompt.prompt(); return prompt.userChoice;
}
export async function appRegistration() {
  if (!registrationPromise) throw new Error("Install support is unavailable. Open the published app over HTTPS.");
  return registrationPromise;
}
