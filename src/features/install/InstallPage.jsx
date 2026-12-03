import { useState, useSyncExternalStore } from "react";
import { Link } from "react-router-dom";
import { canInstall, requestInstall, watchInstall } from "./installClient.js";
import { useInstalledApp } from "./useInstalledApp.js";
import { useDesktopLayout } from "../../shared/useDesktopLayout.js";
import { routePaths } from "../../app/routePaths.js";
import { PushSettings } from "./PushSettings.jsx";
import "./InstallPage.css";

export function InstallPage() {
  const available = useSyncExternalStore(watchInstall, canInstall, () => false);
  const installed = useInstalledApp();
  const desktop = useDesktopLayout();
  const [error, setError] = useState("");
  return <main className="hl-install-page">
    <header className="hl-install-hero"><img src="/icons/app-192.png" alt="" width="72" height="72" /><div><h1>Install Hundo</h1><p>Leago and Daily, one tap away.</p></div></header>
    <p>Free to install from this website. One app and the same account for Hundo Leago and Hundo Daily. No league membership required.</p>
    {installed ? <p role="status" className="hl-install-success">You’re using the installed app.</p> : available && <button className="hl-button hl-button--primary" onClick={async () => { setError(""); try { await requestInstall(); } catch { setError("Could not open installation. Try the browser menu below."); } }}>Install app</button>}
    {error && <p role="alert">{error}</p>}
    <div className="hl-install-grid">
      <section><h2>iPhone / iPad</h2><ol><li>Open this website in <strong>Safari</strong>.</li><li>Tap <strong>Share</strong>, then <strong>Add to Home Screen</strong>.</li><li>If shown, enable <strong>Open as Web App</strong>. Tap <strong>Add</strong>.</li><li>Open Hundo Leago from your home screen.</li></ol></section>
      <section><h2>Android</h2><ol><li>Open this website in <strong>Chrome</strong>.</li><li>Tap <strong>Install app</strong> above, or open the browser’s <strong>⋮ menu</strong>.</li><li>Choose <strong>Install app</strong> or <strong>Add to Home screen</strong>, then confirm.</li><li>Open Hundo Leago from your home screen.</li></ol></section>
      {desktop && <section><h2>Computer</h2><ol><li>Open Hundo in Chrome or Edge.</li><li>Choose <strong>Install app</strong> above when available, or use the browser’s install icon or app menu.</li><li>Open Hundo from your computer’s apps.</li></ol></section>}
    </div>
    <p className="hl-install-note">No app store or separate download needed. You may need to sign in again after installing. If you opened this link inside another app, open it in Safari or Chrome first.</p>
    {desktop && !installed && <PushSettings />}
    <section>
      <h2>Notification settings</h2>
      <p>Enable push notifications and choose your alerts separately for Leago and Daily. Device permission is shared.</p>
      <Link className="hl-button hl-button--primary" to={routePaths.notifications}>Leago notifications</Link>{" "}
      <Link className="hl-button hl-button--primary" to={routePaths.dailyNotifications}>Daily notifications</Link>
    </section>
    <section><h2>Updates and connection</h2><p>Updates come through the website. Reopen or reload the app to get the latest version. Finish any changes before reloading.</p><p>Internet is required for Daily rooms, league information, bids, trades, and roster changes.</p></section>
    <Link to="/">Back to Hundo Leago</Link>
  </main>;
}
