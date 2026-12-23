import { api } from "../lib/api";
import { BrandMark } from "../components/BrandMark";
import { ContextMenu } from "../components/ContextMenu";
import { CommandHome } from "../components/CommandHome";
import { HelpCenter } from "../components/HelpCenter";
import { SearchPanel } from "../components/SearchPanel";
import { SessionBrowser } from "../components/SessionBrowser";
import { runtimeTargetLabel } from "../components/LaneContextHeader";
import { SettingsPanel } from "../components/SettingsPanel";
import { PermissionModal } from "../components/PermissionModal";
import { appendDeny } from "../lib/denyHistory";
import { dequeuePermission } from "../lib/permissionQueue";
import type { ShellController } from "./useShellController";

export function ShellOverlays({ shell }: { shell: ShellController }) {
  const {
    auth,
    setAuth,
    tabs,
    activeSessionId,
    laneScopeBlocked,
    models,
    ctxMenu,
    setCtxMenu,
    permissionQueue,
    setPermissionQueue,
    denyHistory,
    setDenyHistory,
    permission,
    rightTab,
    setMcp,
    setMcpDoctor,
    mcpTrustPrompt,
    setMcpTrustPrompt,
    setWorkRevealRequest,
    setReveal,
    revealSequence,
    remoteServiceStatus,
    setExecutionTarget,
    product,
    aboutOpen,
    setAboutOpen,
    settingsOpen,
    setSettingsOpen,
    sessionBrowserOpen,
    setSessionBrowserOpen,
    setCommandOpen,
    commandVisible,
    searchOpen,
    setSearchOpen,
    helpOpen,
    setHelpOpen,
    setSidebarCollapsed,
    setRightbarCollapsed,
    layoutDensity,
    workspaceMode,
    setWorkspaceMode,
    setComputerOpen,
    archivedLaneIds,
    workBoardScope,
    handoffScope,
    routineBoard,
    workBoard,
    workScope,
    permissionScope,
    patchTab,
    openTab,
    focusSession,
    refreshSessions,
    handleSessionBrowserOpen,
    handleSessionBrowserChanged,
    refreshChrome,
    createSession,
    loadRight,
    promptQueues,
    refreshRoutines,
    setDestination,
  } = shell;

  return (
    <>
    {commandVisible && (
      <CommandHome
        tabs={tabs}
        activeId={activeSessionId}
        archived={archivedLaneIds}
        blockedId={laneScopeBlocked?.id}
        queues={promptQueues}
        work={workBoard.view}
        scope={workBoardScope}
        laneTitle={workScope.laneTitle}
        runtime={runtimeTargetLabel(workScope.runtimeTarget)}
        service={remoteServiceStatus}
        routines={routineBoard.view}
        onRefresh={() => {
          void workBoard.restart();
          void refreshRoutines();
        }}
        onUtility={(target) => {
          setCommandOpen(false);
          if (target === "browse") setSessionBrowserOpen(true);
          if (target === "settings") setSettingsOpen(true);
          if (target === "help") setHelpOpen(true);
        }}
        onClose={() => setCommandOpen(false)}
        onOpenLane={(tab) => {
          setDestination("work");
          setCommandOpen(false);
          setComputerOpen(false);
          setWorkspaceMode(tab.kind);
          if (layoutDensity === "compact") setSidebarCollapsed(true);
          void focusSession(tab.id);
        }}
        onStartChat={() => {
          setCommandOpen(false);
          setComputerOpen(false);
          setExecutionTarget("local");
          setWorkspaceMode("chat");
          if (layoutDensity === "compact") setSidebarCollapsed(true);
          void createSession("chat");
        }}
        onOpenPanel={(target, id) => {
          const panel = target === "routines" ? "work" : target;
          setCommandOpen(false);
          if (layoutDensity === "compact") setSidebarCollapsed(true);
          setRightbarCollapsed(false);
          setReveal(id && (target === "agents" || target === "tasks")
            ? { panel, id, scope: handoffScope, request: ++revealSequence.current }
            : null);
          if (target === "routines" && id) routineBoard.select(id);
          if (target === "work" && id) {
            workBoard.select(id);
            setWorkRevealRequest((request) => request + 1);
          }
          void loadRight(panel);
        }}
      />
    )}

    {mcpTrustPrompt && (
      <div className="modal-backdrop">
        <div className="modal permission-modal">
          <h3>Trust project MCP servers?</h3>
          <p>
            This project declares MCP servers in a local config (e.g.{" "}
            <code>.mcp.json</code>). Starting them runs commands from that
            repo — only trust projects you control.
          </p>
          {mcpTrustPrompt.project && (
            <p style={{ fontSize: 12, color: "var(--muted)", marginTop: 0 }}>
              Project: <code>{mcpTrustPrompt.project}</code>
            </p>
          )}
          <div className="modal-actions">
            <button
              type="button"
              onClick={() => setMcpTrustPrompt(null)}
            >
              Not now
            </button>
            <button
              type="button"
              className="danger"
              onClick={async () => {
                await api.mcpSetProjectTrust(false);
                setMcpTrustPrompt(null);
              }}
            >
              Never for this project
            </button>
            <button
              type="button"
              className="primary"
              onClick={async () => {
                await api.mcpSetProjectTrust(true);
                setMcpTrustPrompt(null);
                if (rightTab === "mcp") {
                  setMcp(await api.mcpList());
                  setMcpDoctor(await api.mcpDoctor());
                }
              }}
            >
              Trust & allow MCP
            </button>
          </div>
        </div>
      </div>
    )}

    {permission && (
      <PermissionModal
        request={permission}
        scope={permissionScope}
        queuedBehind={Math.max(0, permissionQueue.length - 1)}
        fallbackSessionId={activeSessionId}
        denyHistory={denyHistory}
        onRespond={async (requestId, decision, sessionId) => {
          if (decision === "deny") {
            const d =
              typeof permission.detail === "object" &&
              permission.detail !== null
                ? (permission.detail as Record<string, unknown>)
                : {};
            setDenyHistory((h) =>
              appendDeny(h, {
                tool_name: permission.tool_name,
                summary: permission.summary,
                session_id: sessionId || permission.session_id || "",
                risk: typeof d.risk === "string" ? d.risk : undefined,
                risk_tier:
                  typeof d.risk_tier === "string" ? d.risk_tier : undefined,
              }),
            );
          }
          await api.permissionRespond(requestId, decision);
          setPermissionQueue((q) => dequeuePermission(q, requestId));
          // Patch the *owning* session, not whichever tab is focused (#141).
          if (sessionId) {
            patchTab(sessionId, (t) => ({
              ...t,
              needsPermission: false,
              activity: {
                ...t.activity,
                phase: "tool",
                label: "Working",
                detail:
                  decision === "deny" ? "Permission denied" : "Continuing…",
                live: true,
                lastEventAt: Date.now(),
              },
            }));
          }
          if (decision === "always_allow") {
            await refreshChrome();
          }
        }}
      />
    )}

    <ContextMenu menu={ctxMenu} onClose={() => setCtxMenu(null)} />

    <SettingsPanel
      open={settingsOpen}
      onClose={() => setSettingsOpen(false)}
      models={models}
      auth={auth}
      onAuthChange={setAuth}
      onChromeChange={() => void refreshChrome()}
    />

    <SessionBrowser
      open={sessionBrowserOpen}
      activeSessionId={activeSessionId}
      onClose={() => setSessionBrowserOpen(false)}
      onOpen={(s) => void handleSessionBrowserOpen(s)}
      onChanged={() => void handleSessionBrowserChanged()}
    />

    <SearchPanel
      open={searchOpen}
      defaultKind={workspaceMode === "chat" ? "chat" : "build"}
      onClose={() => setSearchOpen(false)}
      onOpenSession={(sessionId, kind, _archived) => {
        void (async () => {
          try {
            if (kind === "chat" || kind === "build") {
              setWorkspaceMode(kind);
            }
            const s = await api.sessionInspect(sessionId);
            await openTab(s, true);
            setDestination("work");
            setSearchOpen(false);
            await refreshSessions();
          } catch (e) {
            console.warn(e);
          }
        })();
      }}
    />

    <HelpCenter open={helpOpen} onClose={() => setHelpOpen(false)} />

    {aboutOpen && (
      <div className="modal-backdrop" onClick={() => setAboutOpen(false)}>
        <div
          className="modal about-modal"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="about-hero">
            <BrandMark size={32} />
            <h3>GrokPtah</h3>
          </div>
          <p className="about-body">
            Desktop shell for Grok Build–style coding agents. Same workflow as
            the console TUI (sessions, tools, permissions), in a native
            window. Upstream crates and CLI remain in this repo for merge and
            console use.
            <br />
            <br />
            Bridge {product.bridgeVersion} · Apache-2.0
            <br />
            Upstream: xai-org/grok-build
            <br />
            CLI auto-update:{" "}
            {product.autoUpdateEnabled ? "on" : "off (desktop)"}
          </p>
          <div className="modal-actions">
            <button type="button" onClick={() => setAboutOpen(false)}>
              Close
            </button>
          </div>
        </div>
      </div>
    )}
    </>
  );
}
