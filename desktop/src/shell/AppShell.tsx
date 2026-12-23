import { useState } from "react";
import { BrandMark } from "../components/BrandMark";
import { LaunchSplash } from "../components/LaunchSplash";
import { shortPath } from "../lib/shortPath";
import { AgentsScreen } from "../screens/AgentsScreen";
import { LanesScreen } from "../screens/LanesScreen";
import { RuntimeScreen } from "../screens/RuntimeScreen";
import "../styles/components/DestinationStage.css";
import { LaneStage } from "./LaneStage";
import { LaneWorkspaceProvider } from "./LaneWorkspaceContext";
import { destinationsEnabled, type Destination } from "./navigation";
import { RightPanel } from "./RightPanel";
import { ShellOverlays } from "./ShellOverlays";
import { Sidebar } from "./Sidebar";
import { useLaneWorkspaceValue } from "./useLaneWorkspaceValue";
import { useShellController } from "./useShellController";

const DESTINATIONS: { id: Destination; label: string }[] = [
  { id: "work", label: "Work" },
  { id: "lanes", label: "Lanes" },
  { id: "agents", label: "Agents" },
  { id: "runtime", label: "Runtime" },
];

export function AppShell() {
  const shell = useShellController();
  const workspace = useLaneWorkspaceValue(shell);
  const [showDestinations] = useState(destinationsEnabled);
  const {
    status,
    auth,
    tabs,
    product,
    setSettingsOpen,
    sidebarCollapsed,
    setSidebarCollapsed,
    rightbarCollapsed,
    setRightbarCollapsed,
    liveHidden,
    setLiveHidden,
    setComputerOpen,
    computerRunState,
    busy,
    anyBusy,
    activity,
    laneWorkspaceInteractionBlocked,
    computerCockpitVisible,
    activeIsBuild,
    activeCwd,
    openProject,
    splashReady,
    destination,
    setDestination,
  } = shell;

  return (
    <LaneWorkspaceProvider value={workspace}>
      <div
        className={`app-shell ${sidebarCollapsed ? "sidebar-collapsed" : ""} ${rightbarCollapsed ? "rightbar-collapsed" : ""}`}
      >
        <LaunchSplash ready={splashReady} />
        <header className="titlebar">
          <div className="brand">
            <BrandMark size={20} className="brand-mark-img" />
            <span className="brand-name">
              GrokPtah
              <span className="brand-tag"> · coding agent</span>
            </span>
          </div>
          <div className="title-actions">
            {showDestinations && (
              <div className="chrome-toggles" role="group" aria-label="Destination">
                {DESTINATIONS.map(({ id, label }) => (
                  <button
                    key={id}
                    type="button"
                    className={`chrome-toggle ${destination === id ? "is-on" : ""}`}
                    aria-pressed={destination === id}
                    onClick={() => setDestination(id)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
            <span
              className="path-chip"
              title={status?.project_cwd || (activeIsBuild ? activeCwd : "")}
            >
              {status?.project_cwd || (activeIsBuild ? activeCwd : undefined)
                ? shortPath(status?.project_cwd || activeCwd, 36)
                : "no project open"}
            </span>
            <div className="chrome-toggles" role="group" aria-label="Layout panels">
              <button
                type="button"
                className={`chrome-toggle ${sidebarCollapsed ? "" : "is-on"}`}
                title={
                  sidebarCollapsed
                    ? "Show Lanes sidebar (⌘B)"
                    : "Hide Lanes sidebar (⌘B)"
                }
                aria-pressed={!sidebarCollapsed}
                onClick={() => setSidebarCollapsed((v) => !v)}
              >
                <span className="chrome-toggle-icon" aria-hidden>
                  {sidebarCollapsed ? "▏" : "◂"}
                </span>
                Lanes
              </button>
              <button
                type="button"
                className={`chrome-toggle ${rightbarCollapsed ? "" : "is-on"}`}
                title={
                  rightbarCollapsed
                    ? "Show tools panel (⌘⌥B)"
                    : "Hide tools panel (⌘⌥B)"
                }
                aria-pressed={!rightbarCollapsed}
                onClick={() => setRightbarCollapsed((v) => !v)}
              >
                Tools
                <span className="chrome-toggle-icon" aria-hidden>
                  {rightbarCollapsed ? "▕" : "▸"}
                </span>
              </button>
              <button
                type="button"
                className={`chrome-toggle ${liveHidden ? "" : "is-on"}`}
                title={
                  liveHidden
                    ? "Show Live session rail (⌘⇧L)"
                    : "Hide Live session rail (⌘⇧L)"
                }
                aria-pressed={!liveHidden}
                onClick={() => setLiveHidden((v) => !v)}
              >
                Live
              </button>
              <button
                type="button"
                className={`chrome-toggle ${computerCockpitVisible ? "is-on" : ""}`}
                aria-pressed={computerCockpitVisible}
                disabled={laneWorkspaceInteractionBlocked}
                title={
                  laneWorkspaceInteractionBlocked
                    ? "Wait for the selected Lane workspace, or restore this archived Lane"
                    : "Open Computer Run cockpit"
                }
                onClick={() => {
                  setDestination("work");
                  setComputerOpen((open) => !open);
                }}
              >
                {computerRunState &&
                  ![
                    "completed",
                    "failed",
                    "cancelled",
                    "interrupted",
                    "limit_reached",
                  ].includes(computerRunState) && (
                    <span className="computer-chrome-dot" aria-hidden />
                  )}
                Computer
              </button>
            </div>
            <button type="button" onClick={() => void openProject()}>
              Open folder
            </button>
            <button
              type="button"
              className={`auth-chip ${auth.signed_in ? "on" : ""}`}
              title={
                auth.signed_in
                  ? `${auth.display_name} (${auth.method}) — open Settings`
                  : "Not signed in — open Settings to authenticate"
              }
              onClick={() => setSettingsOpen(true)}
            >
              {auth.signed_in ? auth.method : "auth: none"}
            </button>
            <button
              type="button"
              className="icon-btn"
              title="Settings"
              aria-label="Open settings"
              onClick={() => setSettingsOpen(true)}
            >
              <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden>
                <path
                  d="M6.5 2.5h3l.4 1.6a4.5 4.5 0 0 1 1.1.6l1.6-.5.9 1.5-1.2 1.1c.1.3.1.7.1 1s0 .7-.1 1l1.2 1.1-.9 1.5-1.6-.5a4.5 4.5 0 0 1-1.1.6L9.5 13.5h-3l-.4-1.6a4.5 4.5 0 0 1-1.1-.6l-1.6.5-.9-1.5 1.2-1.1A4 4 0 0 1 3.6 8c0-.3 0-.7.1-1L2.5 5.9l.9-1.5 1.6.5c.3-.3.7-.5 1.1-.6L6.5 2.5Z"
                  stroke="currentColor"
                  strokeWidth="1.2"
                  strokeLinejoin="round"
                />
                <circle
                  cx="8"
                  cy="8"
                  r="1.75"
                  stroke="currentColor"
                  strokeWidth="1.2"
                />
              </svg>
            </button>
          </div>
        </header>

        <Sidebar shell={shell} />

        <LaneStage shell={shell} covered={destination !== "work"} />
        {destination !== "work" && (
          <main className="destination-stage">
            {destination === "lanes" && <LanesScreen />}
            {destination === "agents" && <AgentsScreen />}
            {destination === "runtime" && <RuntimeScreen />}
          </main>
        )}

        <RightPanel shell={shell} />

        <footer className="status-bar">
          <span className={busy || anyBusy ? "status-live" : "status-idle"}>
            {busy
              ? `● Live · ${activity.label}${activity.detail ? ` — ${activity.detail}` : ""}`
              : anyBusy
                ? `○ Idle here · ${tabs.filter((t) => t.busy).length} other tab(s) active`
                : "○ Idle · ready"}
            {" · "}
            {status?.running ? "agent up" : "agent stopped"} · safety{" "}
            {status?.sandbox_profile ?? "—"}
          </span>
          <span>
            auto-update: {product.autoUpdateEnabled ? "on" : "off"} · bridge{" "}
            {product.bridgeVersion}
          </span>
        </footer>

        <ShellOverlays shell={shell} />
      </div>
    </LaneWorkspaceProvider>
  );
}
