import { displaySessionTitle } from "../lib/sessionTitle";
import { findTabOfKind } from "../lib/sessionTab";
import { shortPath } from "../lib/shortPath";
import type { ShellController } from "./useShellController";

function titleCaseComputerState(value: string) {
  return value.replaceAll("_", " ").replace(/\b\w/g, (char) => char.toUpperCase());
}

export function Sidebar({ shell }: { shell: ShellController }) {
  const {
    sessions,
    tabs,
    activeSessionId,
    setActiveSessionId,
    permission,
    mcpTrustPrompt,
    workspaceRestored,
    setSessionBrowserOpen,
    setCommandOpen,
    setSearchOpen,
    setHelpOpen,
    sidebarCollapsed,
    setSidebarCollapsed,
    workspaceMode,
    setWorkspaceMode,
    setComputerOpen,
    computerRunState,
    activeSummary,
    laneWorkspaceInteractionBlocked,
    computerCockpitVisible,
    openTab,
    focusSession,
    createSession,
    openSessionContextMenu,
    setDestination,
  } = shell;

  return (
    <aside
      className={`sidebar ${sidebarCollapsed ? "is-collapsed" : ""}`}
      aria-expanded={!sidebarCollapsed}
    >
      <button
        type="button"
        className="rail-expand"
        title="Show Lanes sidebar (⌘B)"
        aria-label="Show Lanes sidebar"
        onClick={() => setSidebarCollapsed(false)}
      >
        <span className="rail-expand-chevron" aria-hidden>
          ▸
        </span>
        <span className="rail-expand-label">Lanes</span>
      </button>
      <div className="panel-body">
      <div className="panel-chrome">
        <span className="panel-chrome-title">Lanes</span>
        <button
          type="button"
          className="panel-collapse-btn"
          title="Hide Lanes sidebar (⌘B)"
          aria-label="Hide Lanes sidebar"
          onClick={() => setSidebarCollapsed(true)}
        >
          ◂
        </button>
      </div>
      <div className="section-title">Workspace</div>
      <div
        className="workspace-mode"
        data-mode={workspaceMode}
        role="tablist"
        aria-label="Workspace mode"
      >
        <button
          type="button"
          className={workspaceMode === "build" ? "active" : ""}
          onClick={() => {
            setDestination("work");
            setWorkspaceMode("build");
            // Don't keep answering in a chat tab while Builds is selected.
            const buildTab = findTabOfKind(tabs, "build");
            if (buildTab) focusSession(buildTab.id);
            else if (
              activeSummary &&
              (activeSummary.kind ?? "build") !== "build"
            ) {
              setActiveSessionId(null);
            }
          }}
        >
          Builds
        </button>
        <button
          type="button"
          className={workspaceMode === "chat" ? "active" : ""}
          onClick={() => {
            setDestination("work");
            setWorkspaceMode("chat");
            const chatTab = findTabOfKind(tabs, "chat");
            if (chatTab) focusSession(chatTab.id);
            else if (activeSummary?.kind !== "chat") {
              // Force ensureSession to create a chat on next send.
              setActiveSessionId(null);
            }
          }}
        >
          Chats
        </button>
      </div>
      <button
        type="button"
        className={`computer-mode-entry ${computerCockpitVisible ? "active" : ""}`}
        aria-pressed={computerCockpitVisible}
        disabled={laneWorkspaceInteractionBlocked}
        onClick={() => {
          setDestination("work");
          setComputerOpen(true);
        }}
      >
        <span>Computer Run</span>
        <small>
          {computerRunState
            ? titleCaseComputerState(computerRunState)
            : "Off"}
        </small>
      </button>
      <div className="sidebar-actions">
        <button
          type="button"
          className="primary sidebar-action-primary"
          onClick={() => void createSession(workspaceMode)}
        >
          {workspaceMode === "chat" ? "New chat" : "New build"}
        </button>
        <div className="sidebar-action-row">
          <button
            type="button"
            className="sidebar-action-ghost"
            onClick={() => setSearchOpen(true)}
            title="Search Lanes"
          >
            Search
          </button>
          <button
            type="button"
            className="sidebar-action-ghost"
            onClick={() => setHelpOpen(true)}
            title="Search the shipped documentation"
          >
            Help
          </button>
          <button
            type="button"
            className="sidebar-action-ghost"
            onClick={() => setSessionBrowserOpen(true)}
            title="Browse all Lanes"
          >
            Browse
          </button>
          <button
            type="button"
            className="sidebar-action-ghost"
            aria-haspopup="dialog"
            disabled={!workspaceRestored || Boolean(permission || mcpTrustPrompt)}
            onClick={() => setCommandOpen(true)}
          >
            Command Center
          </button>
        </div>
      </div>
      <p className="session-hint">
        {workspaceMode === "chat"
          ? "Grok chats — separate from coding builds."
          : "Coding builds with tools."}
      </p>
      <div className="session-list">
        {sessions.map((s) => {
          const open = tabs.some((t) => t.id === s.id);
          const tabMeta = tabs.find((t) => t.id === s.id);
          const running = tabMeta?.busy;
          return (
            <div
              key={s.id}
              className={`session-item ${s.id === activeSessionId ? "active" : ""} ${running ? "busy" : ""} ${tabMeta?.needsPermission ? "needs-permission" : ""} ${tabMeta?.unseen ? "has-unseen" : ""}`}
              onContextMenu={(e) => {
                e.preventDefault();
                openSessionContextMenu(s.id, e.clientX, e.clientY);
              }}
            >
              <button
                type="button"
                className="session-item-main"
                onClick={async () => {
                  setDestination("work");
                  if (open) await focusSession(s.id);
                  else await openTab(s, true);
                }}
                onDoubleClick={() => setSessionBrowserOpen(true)}
              >
                <div className="session-item-title">
                  {tabMeta?.needsPermission ? (
                    <span
                      className="attn-dot permission"
                      title="Needs your response"
                    />
                  ) : running ? (
                    <span className="busy-dot" title="Running" />
                  ) : tabMeta?.unseen ? (
                    <span
                      className="attn-dot unseen"
                      title="Unseen activity"
                    />
                  ) : null}
                  <span className={`kind-chip ${s.kind ?? workspaceMode}`}>
                    {s.kind ?? workspaceMode}
                  </span>
                  <span className="session-item-name" title={s.title}>
                    {displaySessionTitle(s, sessions)}
                  </span>
                </div>
                <div className="session-item-sub">
                  {s.message_count} msgs{open ? " · open" : ""}
                  {(s.kind ?? workspaceMode) === "build" && s.cwd
                    ? ` · ${shortPath(s.cwd, 28)}`
                    : ""}
                </div>
                {(s.folder || (s.tags?.length ?? 0) > 0) && (
                  <div className="session-side-meta">
                    {s.folder && <span>▣ {s.folder}</span>}
                    {(s.tags ?? []).slice(0, 3).map((t) => (
                      <span key={t}>#{t}</span>
                    ))}
                  </div>
                )}
              </button>
              <button
                type="button"
                className="session-item-more"
                aria-label={`Actions for ${s.title}`}
                title="Session actions"
                onClick={(e) => {
                  e.stopPropagation();
                  const r = e.currentTarget.getBoundingClientRect();
                  openSessionContextMenu(s.id, r.right, r.bottom + 2);
                }}
              >
                ···
              </button>
            </div>
          );
        })}
      </div>
      </div>
    </aside>
  );
}
