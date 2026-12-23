import { api } from "../lib/api";
import { ComputerCockpit } from "../components/ComputerCockpit";
import { FleetStrip } from "../components/FleetStrip";
import { SessionPane } from "../components/SessionPane";
import { LaneContextHeader } from "../components/LaneContextHeader";
import { LaneScopeLine } from "../components/LaneScopeLine";
import { TerminalPane } from "../components/TerminalPane";
import { effortForModel } from "../lib/modelOptions";
import { clampDocks, SPLIT_MIN_WIDTH } from "../lib/layout";
import { executionTargetValue, parseExecutionTargetValue } from "../lib/remoteExecution";
import { displaySessionTitle } from "../lib/sessionTitle";
import { errorActivity } from "../lib/activity";
import { kindForTab } from "../lib/sessionTab";
import { Composer, type ComposerProps } from "./Composer";
import { LaneBannerSlot } from "./LaneBannerSlot";
import type { ShellController } from "./useShellController";

export function LaneStage({
  shell,
  covered,
}: {
  shell: ShellController;
  /** A screen is in front. The Lane stays mounted so terminals and docks survive. */
  covered: boolean;
}) {
  const {
    status,
    sessions,
    tabs,
    activeSessionId,
    laneScopePendingId,
    laneScopeBlocked,
    executionTarget,
    product,
    showTerm,
    setShowTerm,
    termEverOpened,
    setTermEverOpened,
    termPeek,
    setTermPeek,
    toolShell,
    setToolShell,
    docks,
    setDocks,
    liveHidden,
    stageRef,
    layoutDensity,
    maxDocks,
    splitOk,
    workspaceMode,
    setComputerOpen,
    setComputerRunState,
    activeTab,
    busy,
    activity,
    activeSummary,
    activeLane,
    activeLaneArchived,
    laneWorkspaceInteractionBlocked,
    computerCockpitVisible,
    selectedRemoteLane,
    activeContextAgentId,
    focusedLaneScope,
    currentModelInfo,
    activeIsBuild,
    undockSession,
    focusSession,
    closeTab,
    hideLiveRail,
    restoreLane,
    setWorkingDirectory,
    createSession,
    openBeside,
    openSessionContextMenu,
    promptQueues,
    dispatchQueue,
    invalidateQueue,
    isCurrentQueueRequest,
    setSessions,
    models,
    remoteServiceStatus,
    remoteSessions,
    remoteTargetSessionId,
    setRemoteTargetSessionId,
    setExecutionTarget,
    setSettingsOpen,
    runScope,
    effortOptions,
    currentEffort,
    patchTab,
    refreshChrome,
    replaceQueue,
    drainNextQueuedPrompt,
    sendPrompt,
    composer,
    updateComposer,
    composerExpanded,
    setComposerExpanded,
    queueFor,
    queueRevision,
  } = shell;

  const composerProps: ComposerProps = {
    draft: composer,
    onDraftChange: updateComposer,
    expanded: composerExpanded,
    onToggleExpanded: () => setComposerExpanded((v) => !v),
    mode: workspaceMode,
    target: activeTab && {
      title: activeTab.title,
      kind: kindForTab(activeTab, sessions, workspaceMode),
      zone: docks.length > 1 ? Math.max(1, docks.indexOf(activeTab.id) + 1) : null,
    },
    runTarget:
      executionTarget === "remote" && selectedRemoteLane ? runScope : focusedLaneScope,
    busy,
    otherBusyCount: tabs.filter((t) => t.busy && t.id !== activeSessionId).length,
    blocked: laneWorkspaceInteractionBlocked,
    archived: activeLaneArchived,
    switching: laneScopePendingId === activeSessionId,
    blockedMessage:
      laneScopeBlocked && laneScopeBlocked.id === activeSessionId
        ? laneScopeBlocked.message
        : null,
    queue:
      activeSessionId && !laneWorkspaceInteractionBlocked
        ? {
            entries: queueFor(activeSessionId),
            busy: busy,
            onEdit: (entry, text) =>
              replaceQueue(activeSessionId, () =>
                api.sessionQueueEdit(
                  activeSessionId,
                  entry.id,
                  entry.version,
                  text,
                ),
              ),
            onRemove: (entry) =>
              replaceQueue(activeSessionId, () =>
                api.sessionQueueRemove(
                  activeSessionId,
                  entry.id,
                  entry.version,
                ),
              ),
            onClear: () =>
              replaceQueue(activeSessionId, () =>
                api.sessionQueueClear(activeSessionId),
              ),
            onMove: (entry, toIndex) =>
              replaceQueue(activeSessionId, () =>
                api.sessionQueueMove(
                  activeSessionId,
                  entry.id,
                  toIndex,
                  entry.version,
                  queueRevision(activeSessionId),
                ),
              ),
            onSteer: async (entry) => {
              const requestVersion = invalidateQueue(activeSessionId);
              const receipt = await api.sessionQueueSteerEntry(
                activeSessionId,
                entry.id,
                entry.version,
              );
              if (isCurrentQueueRequest(activeSessionId, requestVersion)) {
                dispatchQueue({
                  type: "replace",
                  sessionId: activeSessionId,
                  entries: receipt.entries,
                });
              }
              if (receipt.disposition === "queued") {
                setTimeout(
                  () => void drainNextQueuedPrompt(activeSessionId),
                  0,
                );
              }
            },
            onRunNext: async (entry) => {
              const requestVersion = invalidateQueue(activeSessionId);
              const result = await api.sessionQueueRunNext(
                activeSessionId,
                entry.id,
                entry.version,
              );
              if (isCurrentQueueRequest(activeSessionId, requestVersion)) {
                dispatchQueue({
                  type: "replace",
                  sessionId: activeSessionId,
                  entries: result.entries,
                });
              }
              if (!result.cancelled_active) {
                setTimeout(
                  () => void drainNextQueuedPrompt(activeSessionId),
                  0,
                );
              }
            },
            onError: (message) => {
              patchTab(activeSessionId, (tab) => ({
                ...tab,
                activity: errorActivity(message),
              }));
            },
          }
        : null,
    models,
    model: status?.model,
    onModelChange: (v) => {
      void (async () => {
        await api.setModel(v);
        const nextEffort = effortForModel(models, v, status?.effort);
        if (nextEffort !== status?.effort) {
          await api.setEffort(nextEffort);
        }
        await refreshChrome();
      })();
    },
    effort: currentEffort,
    effortOptions,
    onEffortChange: (v) => {
      void (async () => {
        await api.setEffort(v);
        await refreshChrome();
      })();
    },
    runOn: remoteServiceStatus.connected
      ? {
          value: executionTargetValue(
            executionTarget === "remote" && remoteTargetSessionId
              ? { kind: "remote", sessionId: remoteTargetSessionId }
              : { kind: "local" },
          ),
          options: [
            { value: "local", label: "Local desktop" },
            ...remoteSessions.map((session) => ({
              value: `remote:${session.sessionId}`,
              label: `Remote · ${session.title || session.workspace}`,
            })),
          ],
          onChange: (value) => {
            const choice = parseExecutionTargetValue(value);
            if (!choice || choice.kind === "local") {
              setExecutionTarget("local");
              return;
            }
            setRemoteTargetSessionId(choice.sessionId);
            setExecutionTarget("remote");
          },
        }
      : null,
    isolation:
      activeIsBuild && activeSummary && !activeLaneArchived
        ? {
            isolated: activeSummary.execution_mode === "isolated_worktree",
            onToggle: async () => {
              const mode =
                activeSummary.execution_mode === "isolated_worktree"
                  ? "shared"
                  : "isolated_worktree";
              try {
                const updated = await api.sessionSetExecutionMode(activeSummary.id, mode);
                setSessions((current) =>
                  current.map((session) => (session.id === updated.id ? updated : session)),
                );
              } catch (error) {
                patchTab(activeSummary.id, (tab) => ({
                  ...tab,
                  activity: errorActivity(String(error)),
                }));
              }
            },
          }
        : null,
    autoApprove: Boolean(status?.always_approve),
    onToggleAutoApprove: async () => {
      await api.setAlwaysApprove(!status?.always_approve);
      await refreshChrome();
    },
    terminalOpen: showTerm,
    onToggleTerminal: () => {
      setShowTerm((v) => {
        const next = !v;
        if (next) {
          setTermEverOpened(true);
          setTermPeek(false);
        } else if (toolShell) {
          setTermPeek(true);
        }
        return next;
      });
    },
    onOpenSettings: () => setSettingsOpen(true),
    onSend: () => void sendPrompt(),
    onSteer: () => void sendPrompt(undefined, { steer: true }),
    onRunNext: () => void sendPrompt(undefined, { runNext: true }),
    onStop: () => void api.sessionCancel(activeSessionId!),
  };

  return (
    <main
      style={covered ? { visibility: "hidden" } : undefined}
      className={`main density-${layoutDensity} ${computerCockpitVisible ? "computer-open" : ""} ${
        docks.length > 1 ? "is-split" : ""
      }`}
    >
      {tabs.length > 0 && (
        <div className="session-tabs" role="tablist" aria-label="Open Lanes">
          {tabs.map((t) => (
            <div
              key={t.id}
              className={`session-tab ${t.id === activeSessionId ? "active" : ""} ${docks.includes(t.id) ? "is-docked" : ""} ${t.busy ? "busy" : ""} ${t.needsPermission ? "needs-permission" : ""} ${t.unseen ? "has-unseen" : ""}`}
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData("text/session-id", t.id);
                e.dataTransfer.effectAllowed = "move";
              }}
              role="tab"
              aria-selected={t.id === activeSessionId}
              onContextMenu={(e) => {
                e.preventDefault();
                openSessionContextMenu(t.id, e.clientX, e.clientY);
              }}
            >
              <button
                type="button"
                className="session-tab-label"
                onClick={() => focusSession(t.id)}
                title={t.title}
              >
                {t.needsPermission ? (
                  <span
                    className="attn-dot permission"
                    title="Needs your response"
                  />
                ) : t.busy ? (
                  <span className="busy-dot" title="Working" />
                ) : t.unseen ? (
                  <span className="attn-dot unseen" title="Unseen activity" />
                ) : null}
                <span
                  className="session-tab-text"
                  title={t.title}
                >
                  {displaySessionTitle(
                    {
                      id: t.id,
                      title: t.title,
                      cwd: sessions.find((s) => s.id === t.id)?.cwd,
                    },
                    [
                      ...sessions,
                      ...tabs.map((x) => ({
                        id: x.id,
                        title: x.title,
                        cwd: sessions.find((s) => s.id === x.id)?.cwd,
                      })),
                    ],
                  )}
                </span>
                {t.runOrigin === "mcp" && (
                  <span
                    className="session-origin-badge"
                    title="MCP coordinator is driving this session"
                  >
                    MCP
                  </span>
                )}
              </button>
              <button
                type="button"
                className="session-tab-close"
                aria-label={`Close ${t.title}`}
                onClick={(e) => {
                  e.stopPropagation();
                  closeTab(t.id);
                }}
              >
                ×
              </button>
            </div>
          ))}
          <button
            type="button"
            className="session-tab-new"
            title={`New ${workspaceMode} tab`}
            onClick={() => void createSession(workspaceMode)}
          >
            +
          </button>
          {tabs.length >= 1 && (
            <button
              type="button"
              className={`session-tab-split ${docks.length > 1 ? "on" : ""} ${!splitOk ? "is-disabled" : ""}`}
              disabled={!splitOk}
              title={
                !splitOk
                  ? `Need more stage width for multi-dock (collapse rails with ⌘B / ⌘⌥B, or widen ≥${SPLIT_MIN_WIDTH}px)`
                  : docks.length > 1
                    ? `Add dock or peel last unfocused (⌘\\) · capacity ${docks.length}/${maxDocks}`
                    : `Open another session in a new column (⌘\\) · up to ${maxDocks} docks`
              }
              onClick={() => {
                if (!splitOk) return;
                void openBeside();
              }}
            >
              ⧉
            </button>
          )}
        </div>
      )}
      {computerCockpitVisible && (
        <ComputerCockpit
          sessionId={activeSessionId}
          sessionTitle={activeTab?.title ?? activeSummary?.title}
          scope={focusedLaneScope}
          model={status?.model ?? "unknown"}
          effort={status?.effort ?? "unknown"}
          computerUseTier={currentModelInfo?.computer_use_tier ?? "none"}
          computerCapabilitySource={
            currentModelInfo?.computer_capability_source ?? "unknown"
          }
          sessionBusy={busy}
          onClose={() => setComputerOpen(false)}
          onRunState={setComputerRunState}
          onSteer={async (text) => {
            if (!activeSessionId) {
              throw new Error("Select a session before steering");
            }
            const requestVersion = invalidateQueue(activeSessionId);
            const receipt = await api.sessionSteer(activeSessionId, text);
            if (isCurrentQueueRequest(activeSessionId, requestVersion)) {
              dispatchQueue({
                type: "replace",
                sessionId: activeSessionId,
                entries: receipt.entries,
              });
            }
            return receipt.disposition === "pending"
              ? "Steering will apply at the next safe step."
              : "Priority prompt preserved for the next turn.";
          }}
        />
      )}
      {activeSessionId && (
        <LaneContextHeader
          lane={activeLane}
          fallbackTitle={activeSummary?.title ?? activeTab?.title ?? "Current work"}
          agentId={activeContextAgentId}
          runLane={
            executionTarget === "remote" && selectedRemoteLane
              ? selectedRemoteLane
              : null
          }
          runLabel={
            laneScopePendingId === activeSessionId
              ? "Switching workspace…"
              : laneScopeBlocked?.id === activeSessionId
                ? "Workspace blocked"
              : activity.label
          }
          runLive={activity.live}
          scopeError={
            laneScopeBlocked?.id === activeSessionId
              ? laneScopeBlocked.message
              : null
          }
          onChangeWorkspace={
            activeIsBuild && !laneWorkspaceInteractionBlocked
              ? () => void setWorkingDirectory(activeSessionId)
              : undefined
          }
          onRestore={
            activeLaneArchived
              ? () => void restoreLane(activeSessionId)
              : undefined
          }
        />
      )}

      {activeSessionId && <LaneBannerSlot />}

      <div
        ref={stageRef}
        className={`pane-row zones-${Math.max(1, docks.length)} ${
          docks.length > 1 ? "has-zones" : "single"
        }`}
      >
        {docks.length === 0 ? (
          <div className="transcript session-pane-transcript">
            <div className="empty-agent">
              <h1>GrokPtah</h1>
              <div className="version-line">
                bridge {product.bridgeVersion}
              </div>
              <ul>
                <li>
                  New build / chat from the sidebar, or open an existing
                  session
                </li>
                <li>
                  Up to 6 zones on ultrawide: ⧉ or ⌘\\ · collapse rails (⌘B) ·
                  Live rail to switch
                </li>
              </ul>
            </div>
          </div>
        ) : (
          docks.map((dockId, zoneIndex) => {
            const dockTab = tabs.find((t) => t.id === dockId);
            if (!dockTab) return null;
            const isFocused = dockId === activeSessionId;
            return (
              <div
                key={dockId}
                className={`dock-slot ${isFocused ? "is-focused-dock" : ""}`}
                data-zone={zoneIndex + 1}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const sid = e.dataTransfer.getData("text/session-id");
                  if (!sid || sid === dockId) return;
                  setDocks((d) => {
                    const next = d.slice();
                    const from = next.indexOf(sid);
                    const to = next.indexOf(dockId);
                    if (to < 0) return d;
                    if (from >= 0) {
                      // swap
                      next[from] = dockId;
                      next[to] = sid;
                    } else {
                      next[to] = sid;
                    }
                    return clampDocks(next, maxDocks, activeSessionId);
                  });
                  focusSession(sid);
                }}
              >
                <SessionPane
                  tab={dockTab}
                  focused={isFocused}
                  zoneIndex={zoneIndex + 1}
                  zoneCount={docks.length}
                  kindLabel={kindForTab(dockTab, sessions, workspaceMode)}
                  bridgeVersion={product.bridgeVersion}
                  emptyHint={
                    kindForTab(dockTab, sessions, workspaceMode) === "build"
                      ? "Set a working directory, then send a prompt."
                      : "Message Grok when this pane is focused."
                  }
                  showClose={docks.length > 1}
                  onClosePane={undockSession}
                  onFocusSession={focusSession}
                  onSetWorkingDirectory={setWorkingDirectory}
                  cwd={dockTab.cwd ?? sessions.find((s) => s.id === dockTab.id)?.cwd}
                  titlePeers={[
                    ...sessions,
                    ...tabs.map((x) => ({
                      id: x.id,
                      title: x.title,
                      cwd: sessions.find((s) => s.id === x.id)?.cwd,
                    })),
                  ]}
                />
              </div>
            );
          })
        )}
      </div>

      {!liveHidden && tabs.length > 0 && (
          <FleetStrip
            tabs={tabs}
            queues={promptQueues}
            activeSessionId={activeSessionId}
            zoneIds={docks}
            canSplit={splitOk}
            onFocus={focusSession}
            onOpenBeside={openBeside}
            onHide={hideLiveRail}
          />
        )}

      {/* Tool shell: compact peek by default; expand only when user wants it */}
      {!laneWorkspaceInteractionBlocked && !showTerm && (termPeek || toolShell) && (
        <div className="terminal-peek">
          <button
            type="button"
            className="terminal-peek-main"
            title="Expand tool shell"
            onClick={() => {
              setShowTerm(true);
              setTermEverOpened(true);
              setTermPeek(false);
            }}
          >
            <span className="terminal-peek-label">Shell</span>
            <span className="terminal-peek-cmd">
              {toolShell?.command
                ? toolShell.command.length > 72
                  ? `${toolShell.command.slice(0, 72)}…`
                  : toolShell.command
                : "Agent terminal available"}
            </span>
            <span className="terminal-peek-action">Expand</span>
          </button>
          <button
            type="button"
            className="terminal-peek-dismiss"
            title="Dismiss shell bar"
            onClick={() => {
              setTermPeek(false);
              setToolShell(null);
            }}
          >
            ×
          </button>
        </div>
      )}
      {/* #136: keep TerminalPane mounted after first open; CSS-hide on collapse. */}
      {(showTerm || termEverOpened) && !laneWorkspaceInteractionBlocked && (
        <div
          className={`terminal-slot ${showTerm ? "is-expanded" : "is-collapsed"}`}
          aria-hidden={!showTerm}
        >
          {showTerm && (
            <div className="terminal-slot-bar">
              <span className="terminal-slot-title">
                {toolShell?.command
                  ? `Lane Terminal · ${toolShell.command.slice(0, 48)}${toolShell.command.length > 48 ? "…" : ""}`
                  : `Lane Terminal · ${activeTab?.title ?? "Current Lane"}`}
              </span>
              <LaneScopeLine
                scope={focusedLaneScope}
                compact
                className="terminal-scope-line"
              />
              <button
                type="button"
                className="terminal-slot-collapse"
                title="Collapse terminal"
                onClick={() => {
                  setShowTerm(false);
                  setTermPeek(Boolean(toolShell));
                }}
              >
                Collapse
              </button>
            </div>
          )}
          <TerminalPane toolShell={toolShell} visible={showTerm} />
        </div>
      )}

      <Composer {...composerProps} />
    </main>
  );
}
