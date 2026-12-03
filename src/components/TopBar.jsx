import {LeagueHelpPanel} from '../features/leagues/LeagueHelpPanel.jsx';
import { commissionerSections, commissionerSectionPath } from '../features/commissioner/commissionerSections.js';
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Download,
  Activity,
  ArrowLeftRight,
  BarChart3,
  Bell,
  BookOpen,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  ClipboardPen,
  Gavel,
  Gamepad2,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Shield,
  Trophy,
  UserRound,
  Users,
} from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { HundoBrand } from "./HundoBrand.jsx";

import { routePaths } from "../app/routePaths.js";
import { readLeaguePreference } from "../features/leagues/leaguePreference.js";
import { visibleLeaguesQuery } from "../features/leagues/leagueQueries.js";
import { notificationsQuery } from "../features/notifications/notificationQueries.js";
import { freeAgentDraftNavigationQuery } from "../features/freeAgentDraft/freeAgentDraftQueries.js";
import { useSession } from "../features/session/sessionContext.js";
import { adminAnalyticsQuery } from "../features/analytics/analyticsQueries.js";
import {
  hasCommissionerAuthority,
  leagueAuthorityLabel,
} from "../shared/leagueAuthority.js";
import LeagueRulesDropdown from "./LeagueRulesDropdown";
import { LeagueQuoteTicker } from "../features/quotes/LeagueQuoteTicker.jsx";
import { QuoteMenuFooter, QuotePanel } from "../features/quotes/QuotePanel.jsx";
import { DesktopSidebar } from "./DesktopSidebar.jsx";
import { MobileNavigation } from "./MobileNavigation.jsx";
import "./MobileNavigation.css";
import { useDesktopLayout } from "../shared/useDesktopLayout.js";
import { useObservedInstallation } from "../features/install/useInstalledApp.js";
import { KittyPaymentFlag } from "./KittyPaymentFlag.jsx";
import { MiniGamesLinks } from "./MiniGamesLinks.jsx";
import { AccountMiniGamesLinks } from "./AccountMiniGamesLinks.jsx";
import { TipJarNavLabel } from "./TipJarNavLabel.jsx";

function leagueIdFromPathname(pathname) {
  const match = /^\/leagues\/([^/]+)/.exec(pathname);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return null;
  }
}

function pageLabel(pathname) {
  if (pathname === routePaths.install) return "Install Hundo Leago";
  if (pathname === "/") return "Account access";
  if (pathname === routePaths.leagues) return "Your leagues";
  if (pathname === routePaths.notifications) return "Notifications";
  if (pathname === routePaths.account) return "Account settings";
  if (pathname === routePaths.adminAnalytics) return "Site analytics";
  if (/\/players\/[^/]+$/.test(pathname)) return "Player detail";
  if (/\/trades\/[^/]+$/.test(pathname)) return "Trade detail";
  if (/\/drafts(?:\/|$)/.test(pathname)) return "Drafts";
  if (/\/free-agent-draft(?:\/|$)/.test(pathname)) return "Drafts";
  if (/\/teams\/[^/]+\/roster$/.test(pathname)) return "Team roster";
  if (/\/players$/.test(pathname)) return "Players";
  if (/\/auctions$/.test(pathname)) return "Auctions";
  if (/\/trades$/.test(pathname)) return "Trades";
  if (/\/matchups$/.test(pathname)) return "Matchups";
  if (/\/standings$/.test(pathname)) return "Standings";
  if (/\/mr-boni$/.test(pathname)) return "Mr. Boni";
  if (/\/tip-jar$/.test(pathname)) return "Tip Jar";
  if (/\/activity$/.test(pathname)) return "League activity";
  if (/\/commissioner\/rosters$/.test(pathname)) return "Roster operations";
  if (/\/commissioner(?:\/|$)/.test(pathname)) return commissionerSections.find(([key])=>pathname.endsWith('/'+key))?.[1] || 'Commissioner tools';
  if (/\/teams$/.test(pathname)) return "Teams";
  if (/^\/leagues\/[^/]+$/.test(pathname)) return "Dashboard";
  return "Hundo Leago";
}

const descriptions = Object.freeze({
  Dashboard: "League and team overview",
  Teams: "Rosters, contracts and cap",
  Players: "Search and compare players",
  Auctions: "Sealed free-agent bidding",
  Trades: "Proposals and history",
  Matchups: "Head-to-head scoring",
  Standings: "Official league table",
  "Mini Games": "Tip Jar and Mr. Boni",
  "League activity": "Transactions and moves",
  Drafts: "Free Agent and Entry Drafts",
  "Commissioner tools": "Authorized administration",
  "Roster operations": "Roster, contract and staging tools",
});

function fadUrgencyLabel(value) {
  return {
    DEADLINE_PROCESSING: "Deadline processing",
    CARD_CONFLICTED: "Card conflict needs attention",
    HELP_WINDOW_INCOMPLETE: "Help window open; card incomplete",
    CARD_INCOMPLETE: "Candidate Card incomplete",
    RESTRICTED_ACTION_REQUIRED: "Restricted action required",
    RAPID_AUCTIONS_ACTIVE: "Rapid auctions active",
    NONE: "Preseason Candidate Cards",
  }[value] || "Preseason Candidate Cards";
}

function MenuLink({ icon, label, description, to, active, onSelect }) {
  return (
    <Link
      className={`hl-menu-link${active ? " is-active" : ""}`}
      to={to}
      aria-label={label === "Tip Jar" ? "Play Tip Jar" : label}
      aria-current={active ? "page" : undefined}
      onClick={onSelect}
    >
      {React.createElement(icon, {
        className: "hl-menu-link__icon",
        "aria-hidden": true,
      })}
      <span>
        <strong>{label === "Tip Jar" ? <TipJarNavLabel /> : label}</strong>
        {description && <small>{description}</small>}
      </span>
    </Link>
  );
}

function TopBar({ freezeBanner }) {
  const session = useSession();
  const location = useLocation();
  const navigate=useNavigate();
  const desktop = useDesktopLayout();
  const installed = useObservedInstallation();
  const showSidebar = desktop && session.status === "authenticated";
  const headerRef = useRef(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [commissionerOpen,setCommissionerOpen]=useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [helpOpen,setHelpOpen]=useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [quotePanel, setQuotePanel] = useState(null);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutWarning, setSignOutWarning] = useState("");
  const menuRef = useRef(null);
  const accountRef = useRef(null);
  const menuButtonRef = useRef(null);
  const accountButtonRef = useRef(null);

  const leaguesQuery = useQuery({
    ...visibleLeaguesQuery(session.httpClient),
    enabled: session.status === "authenticated",
  });
  const notificationQuery = useQuery({
    ...notificationsQuery(session.httpClient, null, "unread"),
    enabled: session.status === "authenticated",
  });
  const leagues = leaguesQuery.data || [];
  const knownAdministrator = leagues.some((league) =>
    league.membership.effectiveAuthority === "platform_administrator"
  );
  const analyticsAccess = useQuery({
    ...adminAnalyticsQuery(session.httpClient),
    enabled: session.status === "authenticated" && accountOpen && !knownAdministrator,
  });
  const showAnalytics = knownAdministrator || analyticsAccess.isSuccess;
  const routeLeagueId = leagueIdFromPathname(location.pathname);
  const preferredLeagueId = readLeaguePreference();
  const currentLeague = routeLeagueId
    ? leagues.find(({ id }) => id === routeLeagueId) || null
    : leagues.find(({ id }) => id === preferredLeagueId) ||
      (leagues.length === 1 ? leagues[0] : null);
  const leagueId = currentLeague?.id || null;
  const fadNavigation = useQuery({
    ...(leagueId
      ? freeAgentDraftNavigationQuery(session.httpClient, leagueId)
      : {
          queryKey: ["free-agent-draft", "navigation", "unselected"],
          queryFn: () => Promise.resolve(null),
        }),
    enabled: session.status === "authenticated" && Boolean(leagueId),
  });
  const currentPageLabel = pageLabel(location.pathname);
  const unreadCount =
    notificationQuery.data?.notifications?.filter(
      (notification) => notification.readAtMs === null
    ).length || 0;
  const unreadLabel = `${unreadCount}${notificationQuery.data?.page.nextCursor ? "+" : ""}`;

  const logoTarget =
    session.status === "authenticated"
      ? leagueId
        ? routePaths.league(leagueId)
        : routePaths.leagues
      : routePaths.home;

  const leagueLinks = useMemo(() => {
    if (!leagueId) return [];
    const links = [
      ["Dashboard", routePaths.league(leagueId), LayoutDashboard],
      ["Teams", routePaths.leagueTeams(leagueId), Users],
      [
        "Drafts",
        routePaths.leagueDrafts(leagueId),
        ClipboardPen,
        true,
        fadNavigation.data?.showMainNavigation
          ? fadUrgencyLabel(fadNavigation.data.urgencyCode)
          : "Free Agent and Entry Drafts",
      ],
      ["Players", routePaths.leaguePlayers(leagueId), Search],
      ["Auctions", routePaths.leagueAuctions(leagueId), Gavel],
      ["Trades", routePaths.leagueTrades(leagueId), ArrowLeftRight],
      ["Matchups", routePaths.leagueMatchups(leagueId), Trophy],
      ["Standings", routePaths.leagueStandings(leagueId), BarChart3],
      ["League activity", routePaths.leagueActivity(leagueId), Activity],
      ["Mini Games", routePaths.leagueTipJar(leagueId), Gamepad2],
    ];
    if (hasCommissionerAuthority(currentLeague?.membership)) {
      links.push([
        "Commissioner tools",
        routePaths.leagueCommissioner(leagueId),
        Shield,
      ]);
      links.push([
        "Roster operations",
        routePaths.leagueCommissionerRoster(leagueId),
        ClipboardList,
      ]);
    }
    return links;
  }, [
    currentLeague?.membership,
    fadNavigation.data?.showMainNavigation,
    fadNavigation.data?.urgencyCode,
    leagueId,
  ]);

  const linkedHelp=Boolean(leagueId&&location.hash==='#league-help');
  const helpVisible=helpOpen||linkedHelp;
  function closeHelp(){setHelpOpen(false);if(linkedHelp)navigate(location.pathname+location.search,{replace:true});}
  function closeMenus({ navigation = false } = {}) {
    // A selected link already supplies its destination without the help hash.
    // Clearing that hash with a second navigate would undo the selection.
    if (navigation) setHelpOpen(false); else closeHelp();
    setMenuOpen(false);
    setCommissionerOpen(false);
    setRulesOpen(false);
    setAccountOpen(false);
  }

  function isActive(label, to, prefixActive) {
    return location.pathname === to ||
      (prefixActive && location.pathname.startsWith(`${to}/`)) ||
      (label === "Drafts" && location.pathname.startsWith(routePaths.leagueFreeAgentDraft(leagueId)));
  }

  useEffect(() => {
    const header = headerRef.current;
    const shell = header?.closest(".hl-app-shell");
    if (!header || !shell || !globalThis.ResizeObserver) return;
    const observer = new ResizeObserver(() => shell.style.setProperty("--hl-topbar-height", `${header.getBoundingClientRect().height}px`));
    observer.observe(header);
    return () => { observer.disconnect(); shell.style.removeProperty("--hl-topbar-height"); };
  }, []);

  async function handleSignOut() {
    setSigningOut(true);
    setSignOutWarning("");
    try {
      await session.signOut();
      closeMenus();
    } catch {
      setSignOutWarning("Server sign-out could not be confirmed.");
    } finally {
      setSigningOut(false);
    }
  }

  useEffect(() => {
    const onDocClick = (event) => {
      if (desktop && !showSidebar && menuRef.current && !menuRef.current.contains(event.target)) {
        setMenuOpen(false);
        setRulesOpen(false);
        setCommissionerOpen(false);
        setHelpOpen(false);
        if(location.hash==='#league-help')navigate(location.pathname+location.search,{replace:true});
      }
      if (accountRef.current && !accountRef.current.contains(event.target)) {
        setAccountOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [location.hash,location.pathname,location.search,navigate,showSidebar,desktop]);

  useEffect(() => {
    const onEscape = (event) => {
      if (event.key !== "Escape") return;
      if (!desktop && (menuOpen || linkedHelp)) return;
      if (!showSidebar && (helpOpen || location.hash==='#league-help')) { event.preventDefault(); setHelpOpen(false);if(location.hash==='#league-help')navigate(location.pathname+location.search,{replace:true});menuButtonRef.current?.focus();return; }
      if (commissionerOpen) { event.preventDefault(); setCommissionerOpen(false); menuButtonRef.current?.focus(); return; }
      if (rulesOpen) {
        event.preventDefault();
        setRulesOpen(false);
        menuButtonRef.current?.focus();
      } else if (menuOpen) {
        event.preventDefault();
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      } else if (accountOpen) {
        event.preventDefault();
        setAccountOpen(false);
        accountButtonRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onEscape);
    return () => document.removeEventListener("keydown", onEscape);
  }, [accountOpen, menuOpen, rulesOpen, commissionerOpen, helpOpen, location.hash, location.pathname, location.search, navigate, showSidebar, desktop, linkedHelp]);

  useEffect(() => {
    setMenuOpen(false);
    setRulesOpen(false);
    setCommissionerOpen(false);
    setHelpOpen(false);
    setAccountOpen(false);
  }, [location.pathname]);

  useEffect(() => { if (desktop) setMenuOpen(false); }, [desktop]);

  return (
    <>
      <header ref={headerRef} className={`hl-app-header${showSidebar ? " hl-app-header--sidebar" : ""}`}>
        <div className="hl-app-header__bar">
          <div className="hl-app-header__navigation" ref={menuRef}>
            <button
              ref={menuButtonRef}
              type="button"
              className="hl-icon-button hl-menu-trigger"
              aria-label="Menu"
              aria-expanded={menuOpen || linkedHelp}
              aria-controls="main-navigation-menu"
              aria-haspopup={!desktop ? "dialog" : undefined}
              onClick={() => {
                closeHelp();
                setMenuOpen(!(menuOpen || linkedHelp));
                setCommissionerOpen(false);
                setRulesOpen(false);
                setAccountOpen(false);
              }}
            >
              <Menu aria-hidden="true" />
              <span>Menu</span>
              <ChevronDown
                className={menuOpen ? "is-rotated" : ""}
                aria-hidden="true"
              />
            </button>

            {(menuOpen || linkedHelp) && desktop && !showSidebar && (
              <nav
                id="main-navigation-menu"
                className={`hl-main-menu${rulesOpen || commissionerOpen || helpVisible ? " is-rules-open" : ""}`}
                aria-label="Main navigation"
              >
                <div className="hl-main-menu__heading">
                  <span>Navigation</span>
                  <strong>{currentLeague?.name || "Hundo Leago"}</strong>
                </div>
                <div className="hl-main-menu__links">
                  {session.status === "authenticated" && (
                    <>
                      {leagueLinks.filter(([label])=>label!=="Roster operations").map(([label, to, Icon, prefixActive, description]) => label === "Mini Games" ? (
                        <details key={label} className="hl-mini-games"><summary className="hl-menu-link hl-menu-link--button"><Gamepad2 className="hl-menu-link__icon" aria-hidden="true" /><span><strong>Mini Games</strong><small>Tip Jar and Mr. Boni</small></span><ChevronDown aria-hidden="true" /></summary><MiniGamesLinks leagueId={leagueId} className="hl-menu-link" onSelect={closeMenus} /></details>
                      ) : label === "Commissioner tools" ? (
                        <button key={label} type="button" className="hl-menu-link hl-menu-link--button" aria-expanded={commissionerOpen} aria-controls="commissioner-menu-panel" onClick={()=>{closeHelp();setCommissionerOpen(v=>!v);setRulesOpen(false);}}><Shield className="hl-menu-link__icon" aria-hidden="true"/><span><strong>Commissioner tools</strong><small>Calendar, scoring and administration</small></span><ChevronRight aria-hidden="true"/></button>
                      ) : (
                        <MenuLink
                          key={label}
                          icon={Icon}
                          label={label}
                          description={description || descriptions[label]}
                          to={to}
                          active={
                            location.pathname === to ||
                            (prefixActive && location.pathname.startsWith(`${to}/`)) ||
                            (label === "Drafts" &&
                              location.pathname.startsWith(
                                `${routePaths.leagueFreeAgentDraft(leagueId)}/`
                              )) ||
                            (label === "Drafts" &&
                              location.pathname ===
                                routePaths.leagueFreeAgentDraft(leagueId))
                          }
                          onSelect={closeMenus}
                        />
                      ))}
                      <MenuLink
                        icon={Bell}
                        label="Notifications"
                        description={
                          unreadCount
                            ? `${unreadLabel} unread`
                            : "Account updates and actions"
                        }
                        to={routePaths.notifications}
                        active={location.pathname === routePaths.notifications}
                        onSelect={closeMenus}
                      />
                    </>
                  )}
                  {session.status !== "authenticated" && (
                    <MenuLink
                      icon={UserRound}
                      label="Account access"
                      description="Sign in or create an account"
                      to={routePaths.home}
                      active={location.pathname === routePaths.home}
                      onSelect={closeMenus}
                    />
                  )}
                </div>
                <div className="hl-main-menu__footer">
                  <button
                    type="button"
                    className="hl-menu-link hl-menu-link--button"
                    aria-expanded={rulesOpen}
                    aria-controls="league-rules-panel"
                    onClick={() => {closeHelp();setRulesOpen((open) => !open);setCommissionerOpen(false);}}
                  >
                    <BookOpen className="hl-menu-link__icon" aria-hidden="true" />
                    <span>
                      <strong>League Rules</strong>
                      <small>Approved rules and guidance</small>
                    </span>
                    <ChevronRight
                      aria-hidden="true"
                    />
                  </button>
                </div>
                {session.status==='authenticated'&&leagueId&&<div className="hl-main-menu__footer"><button type="button" className="hl-menu-link hl-menu-link--button" aria-expanded={helpVisible} aria-controls="league-help-menu" onClick={()=>{if(helpVisible)closeHelp();else setHelpOpen(true);setRulesOpen(false);setCommissionerOpen(false);}}><BookOpen className="hl-menu-link__icon" aria-hidden="true"/><span><strong>Help</strong></span><ChevronRight aria-hidden="true"/></button></div>}
                {helpVisible&&leagueId&&<div className="hl-rules-menu hl-help-menu" id="league-help-menu"><button type="button" className="hl-button hl-button--quiet" onClick={closeHelp}>Close help</button><LeagueHelpPanel key={leagueId} leagueId={leagueId} menuMode/></div>}
                {commissionerOpen && leagueId && hasCommissionerAuthority(currentLeague?.membership) && <div className="hl-rules-menu hl-commissioner-menu" id="commissioner-menu-panel"><h2>Commissioner tools</h2><Link onClick={closeMenus} to={routePaths.leagueCommissioner(leagueId)}>All tools</Link>{commissionerSections.map(([key,label])=><Link className="hl-menu-link" onClick={closeMenus} key={key} to={commissionerSectionPath(leagueId,key)}>{label}</Link>)}</div>}
                {rulesOpen && (
                  <div className="hl-rules-menu" id="league-rules-panel">
                    <LeagueRulesDropdown key={leagueId || 'global'} leagueId={leagueId} httpClient={session.httpClient} onClose={() => setRulesOpen(false)} />
                  </div>
                )}
                <QuoteMenuFooter league={currentLeague} onOpen={(mode) => { closeMenus(); setQuotePanel(mode); }} />
              </nav>
            )}
          </div>

          <HundoBrand mode="leago" homeTarget={logoTarget} switchTarget={routePaths.daily}
            homeTitle={leagueId ? `${currentLeague.name} dashboard` : "Hundo Leago"} />

          <div className="hl-app-header__context">
            <div
              className="hl-app-header__location"
              aria-label="Current location"
            >
              {currentLeague && <span>{currentLeague.name}</span>}
              <strong>{currentPageLabel}</strong>
            </div>
            {session.status === "authenticated" && <LeagueQuoteTicker key={leagueId || "global"} leagueId={leagueId} httpClient={session.httpClient} />}
          </div>

          <div className="hl-app-header__account" ref={accountRef}>
            {session.status === "authenticated" && (
              <Link
                className="hl-notification-link"
                to={routePaths.notifications}
                aria-label={
                  unreadCount
                    ? `Notifications, ${unreadLabel} unread`
                    : "Notifications"
                }
              >
                <Bell aria-hidden="true" />
                {unreadCount > 0 && (
                  <span aria-hidden="true">
                    {unreadLabel}
                  </span>
                )}
              </Link>
            )}

            {session.status === "authenticated" ? (
              <>
                <button
                  ref={accountButtonRef}
                  type="button"
                  className="hl-account-trigger"
                  aria-label="Account menu"
                  aria-expanded={accountOpen}
                  onClick={() => {
                    setAccountOpen((open) => !open);
                    setMenuOpen(false);
                    setRulesOpen(false);
                  }}
                >
                  <span className="hl-account-trigger__avatar" aria-hidden="true">
                    {session.user.displayName.slice(0, 2).toUpperCase()}
                  </span>
                  <span className="hl-account-trigger__identity">
                    <strong>{session.user.displayName}</strong>
                    <small>{currentLeague?.name || "Choose a league"}</small>
                  </span>
                  <ChevronDown
                    className={accountOpen ? "is-rotated" : ""}
                    aria-hidden="true"
                  />
                </button>
                {accountOpen && (
                  <div className="hl-account-menu">
                    <div className="hl-account-menu__identity">
                      <span className="hl-account-trigger__avatar" aria-hidden="true">
                        {session.user.displayName.slice(0, 2).toUpperCase()}
                      </span>
                      <div>
                        <strong>{session.user.displayName}</strong>
                        <small>
                          {currentLeague
                            ? `${currentLeague.name} · ${leagueAuthorityLabel(currentLeague.membership)}`
                            : "No league selected"}
                        </small>
                      </div>
                    </div>
                    {showAnalytics && (
                      <Link to={routePaths.adminAnalytics} onClick={closeMenus}>
                        <BarChart3 aria-hidden="true" /> Site analytics
                      </Link>
                    )}
                    <Link to={routePaths.account} onClick={closeMenus}>
                      Account and team settings
                    </Link>
                    <AccountMiniGamesLinks leagueId={leagueId} onSelect={closeMenus} />
                    {!installed && <Link to={routePaths.install} onClick={closeMenus}>
                      <Download aria-hidden="true" /> Download App
                    </Link>}
                    <button
                      type="button"
                      className="hl-account-menu__signout"
                      disabled={signingOut}
                      onClick={handleSignOut}
                    >
                      <LogOut aria-hidden="true" />
                      {signingOut ? "Signing out…" : "Sign out"}
                    </button>
                    {signOutWarning && (
                      <p role="alert" className="hl-account-menu__warning">
                        {signOutWarning}
                      </p>
                    )}
                  </div>
                )}
              </>
            ) : session.status === "unknown" ? (
              <span className="hl-session-status" role="status">
                Checking session…
              </span>
            ) : (
              <Link className="hl-signin-link" to="/#account-access">
                Sign in
              </Link>
            )}
          </div>
        </div>
        {session.status === "authenticated" && leagues.length > 0 && (
          <KittyPaymentFlag key={session.user.id} userId={session.user.id} />
        )}
      </header>
      {!desktop && (menuOpen || linkedHelp) && <MobileNavigation key={leagueId || "unselected"}
        league={currentLeague} leaguesQuery={leaguesQuery} links={leagueLinks}
        session={session} unreadCount={unreadCount} isActive={isActive}
        initialSubmenu={linkedHelp ? "Help" : null} onClose={closeMenus} triggerRef={menuButtonRef}
        onNavigate={() => closeMenus({ navigation: true })}
        footer={<QuoteMenuFooter league={currentLeague} onOpen={(mode) => { closeMenus(); setQuotePanel(mode); }} />} />}
      {showSidebar && <DesktopSidebar key={leagueId || "unselected"}
        league={currentLeague} leaguesQuery={leaguesQuery} links={leagueLinks}
        descriptions={descriptions} session={session} unreadCount={unreadCount} isActive={isActive}
        footer={<QuoteMenuFooter league={currentLeague} onOpen={setQuotePanel} />} />}
      {quotePanel && currentLeague && <QuotePanel key={`${leagueId}:${quotePanel}`} mode={quotePanel} league={currentLeague} session={session} onClose={() => { setQuotePanel(null); if (!showSidebar) menuButtonRef.current?.focus(); }} />}
      {freezeBanner && (
        <div className="hl-freeze-banner" role="status">
          <Shield aria-hidden="true" />
          <span>{freezeBanner}</span>
        </div>
      )}
    </>
  );
}

export default TopBar;
