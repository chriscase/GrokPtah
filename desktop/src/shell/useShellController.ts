import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../lib/api";
import { useWorkBoardPoll } from "../lib/useWorkBoardPoll";
import { useWorkRoutines } from "../lib/useWorkRoutines";
import { workBoardScopeKey } from "../lib/workBoardController";
import type {
  AgentStatus,
  AuthState,
  ModelInfo,
  PermissionRequest,
  PersistentAgent,
  RemoteServiceStatus,
  SessionKind,
  SessionSummary,
  SessionTab,
  SubagentInfo,
  DurableRun,
  LaneSummary,
  RemoteSessionTarget,
  RunOrigin,
} from "../lib/protocol";
import type { ContextMenuState } from "../components/ContextMenu";
import { commandLaunchEnabled } from "../lib/commandLaunch";
import type { ToolShellAttach } from "../components/TerminalPane";
import { loadDenyHistory, type DenyHistoryEntry } from "../lib/denyHistory";
import { effortForModel, effortOptionsForModel } from "../lib/modelOptions";
import { applyAppearanceChrome, loadAppearanceChrome } from "../lib/appearance";
import { headPermission } from "../lib/permissionQueue";
import {
  clampDocks,
  SPLIT_MIN_WIDTH,
  useLayoutDensity,
  useMaxDocks,
} from "../lib/layout";
import { subscribeSessionUpdates } from "../lib/sessionEvents";
import { subscribeRemoteRunEvents } from "../lib/remoteRunEvents";
import {
  isRemotePublicRun,
  loadPublicRemoteRunForRefresh,
  loadPublicRemoteRunsForRefresh,
  remoteNotificationInScope,
  remotePublicRunScopeKey,
  replaceScopedRemotePublicRun,
  type RemotePublicRun,
} from "../lib/publicRun";
import {
  mergeLaneProjections,
  projectRemoteSessionAsLane,
  remoteSubmissionMessage,
} from "../lib/remoteExecution";
import { activeRunOrigin } from "../lib/runOrigin";
import { entriesToTranscriptItems, hasInterruptedTurn } from "../lib/transcript";
import { createLatestRequestGuard } from "../lib/latestRequest";
import { preserveProjectCwd } from "../lib/projectCwd";
import {
  doneActivity,
  errorActivity,
  idleActivity,
  queuedActivity,
} from "../lib/activity";
import type { PromptQueueEntry, PromptQueueSnapshot } from "../lib/promptQueue";
import { useComposerQueue } from "../lib/useComposerQueue";
import { findTabOfKind, kindForTab } from "../lib/sessionTab";
import {
  applyUpdate,
  emptyTab,
  finalizeTurnTranscript,
  setActiveSessionForEvents,
} from "./sessionUpdates";
import { useDestination } from "./navigation";
import type { LoadStatus } from "./LaneWorkspaceContext";
import { RIGHT_TABS, type PanelLoad, type RightTab } from "./panels/types";

export type WorkspaceMode = SessionKind;

/** The latest Run of an open Lane, as the origin poll last saw it. */
export type LaneRun = Pick<DurableRun, "state" | "queuePosition" | "createdAt">;

/** Newest by creation time. The bridge does not promise an order. */
function latestRun(runs: DurableRun[]): LaneRun | null {
  let latest: DurableRun | null = null;
  for (const run of runs) {
    if (!latest || Date.parse(run.createdAt) > Date.parse(latest.createdAt)) latest = run;
  }
  return (
    latest && {
      state: latest.state,
      queuePosition: latest.queuePosition ?? null,
      createdAt: latest.createdAt,
    }
  );
}

/**
 * State, effects and bridge calls of the desktop shell. The components in this
 * folder only render what it returns.
 */
export function useShellController() {
  const [status, setStatus] = useState<AgentStatus | null>(null);
  const [auth, setAuth] = useState<AuthState>({ signed_in: false });
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [lanes, setLanes] = useState<LaneSummary[]>([]);
  const [lanesLoad, setLanesLoad] = useState<{ status: LoadStatus; detail: string | null }>({
    status: "loading",
    detail: null,
  });
  const [laneRuns, setLaneRuns] = useState<Record<string, LaneRun | null>>({});
  const [destination, setDestination] = useDestination();
  /** Open concurrent workspaces (tabs). Multiple can be busy at once. */
  const [tabs, setTabs] = useState<SessionTab[]>([]);
  /**
   * Explicit product context. During the compatibility projection a Lane id
   * equals its backing session id, so the existing session-oriented bridge
   * calls can continue to use the local alias below.
   */
  const [activeLaneId, setActiveLaneId] = useState<string | null>(null);
  const activeSessionId = activeLaneId;
  const setActiveSessionId = setActiveLaneId;
  const [laneScopePendingId, setLaneScopePendingId] = useState<string | null>(null);
  const [laneScopeBlocked, setLaneScopeBlocked] = useState<{
    id: string;
    message: string;
  } | null>(null);
  const laneScopeRequestRef = useRef(0);
  const laneScopeChainRef = useRef<Promise<void>>(Promise.resolve());
  const [models, setModels] = useState<ModelInfo[]>([]);
  const {
    composer,
    updateComposer,
    clearComposerFor,
    restoreComposer,
    forgetSession: forgetComposerSession,
    expanded: composerExpanded,
    setExpanded: setComposerExpanded,
    queues: promptQueues,
    dispatchQueue,
    invalidateQueue,
    isCurrentQueueRequest,
    syncQueue,
    queueFor,
    queueRevision,
  } = useComposerQueue(activeSessionId);
  const queueDrainsRef = useRef<Set<string>>(new Set());
  const queueSyncInFlightRef = useRef<Set<string>>(new Set());
  const [ctxMenu, setCtxMenu] = useState<ContextMenuState | null>(null);
  /** FIFO of tool permission prompts — concurrent requests must not clobber (#141). */
  const [permissionQueue, setPermissionQueue] = useState<PermissionRequest[]>(
    [],
  );
  /** #175 recent denials for permission modal */
  const [denyHistory, setDenyHistory] = useState<DenyHistoryEntry[]>(() =>
    loadDenyHistory(),
  );
  const permission = headPermission(permissionQueue);
  const [rightTab, setRightTab] = useState<RightTab>("files");
  const [panelLoads, setPanelLoads] = useState<Record<RightTab, PanelLoad>>(
    () =>
      Object.fromEntries(
        RIGHT_TABS.map((tab) => [tab, { loading: false, error: null }]),
      ) as Record<RightTab, PanelLoad>,
  );
  const panelLoadRequests = useRef<Partial<Record<RightTab, number>>>({});
  const [files, setFiles] = useState<string[]>([]);
  const [fuzzy, setFuzzy] = useState("");
  const [fuzzyHits, setFuzzyHits] = useState<string[]>([]);
  const [gitStatus, setGitStatus] = useState("");
  const [gitDiff, setGitDiff] = useState("");
  const [worktrees, setWorktrees] = useState("");
  const [wtPath, setWtPath] = useState("../wt-feature");
  const [wtBranch, setWtBranch] = useState("");
  const [wtBusy, setWtBusy] = useState(false);
  const [mcp, setMcp] = useState<any[]>([]);
  const [mcpDoctor, setMcpDoctor] = useState<string[]>([]);
  /** Project-local .mcp.json trust prompt (malicious-repo RCE gate). */
  const [mcpTrustPrompt, setMcpTrustPrompt] = useState<{
    project: string | null;
    has_local_mcp: boolean;
    trusted: boolean;
    decided: boolean;
  } | null>(null);
  const [plugins, setPlugins] = useState<any[]>([]);
  const [skills, setSkills] = useState<any[]>([]);
  const [subagents, setSubagents] = useState<SubagentInfo[]>([]);
  const [bgTasks, setBgTasks] = useState<any[]>([]);
  const [runs, setRuns] = useState<DurableRun[] | RemotePublicRun[]>([]);
  const [runsSessionId, setRunsSessionId] = useState<string | null>(null);
  const [runsError, setRunsError] = useState<string | null>(null);
  const [runsBusy, setRunsBusy] = useState(false);
  const [runsWatching, setRunsWatching] = useState(true);
  const [workRevealRequest, setWorkRevealRequest] = useState(0);
  const [roster, setRoster] = useState<{ host: string; agents: PersistentAgent[] } | null>(null);
  const agentRequests = useMemo(createLatestRequestGuard, []);
  const [reveal, setReveal] = useState<{ panel: RightTab; id: string; request: number; scope: string } | null>(null);
  const revealSequence = useRef(0);
  const [persistentAgentsBusy, setPersistentAgentsBusy] = useState(false);
  const [persistentAgentsError, setPersistentAgentsError] = useState<string | null>(null);
  const [remoteServiceStatus, setRemoteServiceStatus] = useState<RemoteServiceStatus>({
    connected: false,
    connectionState: "disconnected",
  });
  const rosterHost = remoteServiceStatus.connected ? `service:${remoteServiceStatus.baseUrl ?? ""}` : "local";
  const persistentAgents = useMemo(
    () => roster?.host === rosterHost ? roster.agents : [],
    [roster, rosterHost],
  );
  const [remoteSessions, setRemoteSessions] = useState<RemoteSessionTarget[]>([]);
  const [remoteTargetSessionId, setRemoteTargetSessionId] = useState<string | null>(null);
  const [executionTarget, setExecutionTarget] = useState<"local" | "remote">("local");
  const [remoteRunRecoveryErrors, setRemoteRunRecoveryErrors] = useState<Record<string, string>>({});
  const [hooksPreview, setHooksPreview] = useState<string | null>(null);
  const [rules, setRules] = useState<string[]>([]);
  const [product, setProduct] = useState({
    name: "GrokPtah",
    bridgeVersion: "?",
    autoUpdateEnabled: false,
  });
  /** Terminal panel expanded (collapsed strip by default — space efficient). */
  const [showTerm, setShowTerm] = useState(false);
  /**
   * Once the user opens the terminal, keep TerminalPane mounted across collapse
   * so the PTY + xterm survive (#136). Hidden with CSS when `showTerm` is false.
   */
  const [termEverOpened, setTermEverOpened] = useState(false);
  /** Thin bar when a tool shell is live but panel is collapsed. */
  const [termPeek, setTermPeek] = useState(false);
  const [toolShell, setToolShell] = useState<ToolShellAttach | null>(null);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  /** False until we finish reopening tabs from ~/.grokptah/workspace.json. */
  const [workspaceRestored, setWorkspaceRestored] = useState(false);
  const projectCwdHintRef = useRef<string | null>(null);
  const [sessionBrowserOpen, setSessionBrowserOpen] = useState(false);
  // The launch preference never replaces restoration of tabs and bridge scope.
  const [commandOpen, setCommandOpen] = useState(commandLaunchEnabled);
  // A host consent request always takes precedence over the overview.
  const commandVisible = workspaceRestored && commandOpen && !permission && !mcpTrustPrompt;
  useEffect(() => {
    if (permission || mcpTrustPrompt) setCommandOpen(false);
  }, [permission, mcpTrustPrompt]);
  useEffect(() => {
    if (reveal && reveal.panel !== rightTab) setReveal(null);
  }, [reveal, rightTab]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  /**
   * Ordered dock slots (session ids visible as columns). Phase 14.1 multi-zone.
   * Empty or single-element = classic single-pane; up to maxDocks columns.
   */
  const [docks, setDocks] = useState<string[]>([]);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [rightbarCollapsed, setRightbarCollapsed] = useState(false);
  const [liveHidden, setLiveHidden] = useState(false);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const layoutDensity = useLayoutDensity();
  const maxDocks = useMaxDocks(stageRef, layoutDensity);
  const splitOk = maxDocks >= 2;
  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>("build");
  const [computerOpen, setComputerOpen] = useState(false);
  const [computerRunState, setComputerRunState] = useState<string | null>(null);
  const chromeRefreshGuard = useMemo(() => createLatestRequestGuard(), []);
  const runsRefreshGuard = useMemo(() => createLatestRequestGuard(), []);
  const runsRefreshInFlight = useRef<{ sessionId: string; request: number } | null>(null);
  const runOriginSyncInFlight = useRef(false);

  const syncOpenQueues = useCallback(
    async (sessionIds: string[]) => {
      const ids = [...new Set(sessionIds)].filter(
        (sessionId) => !queueSyncInFlightRef.current.has(sessionId),
      );
      ids.forEach((sessionId) => queueSyncInFlightRef.current.add(sessionId));
      await Promise.all(
        ids.map(async (sessionId) => {
          try {
            await syncQueue(sessionId, () => api.sessionQueueList(sessionId));
          } catch (error) {
            console.warn("prompt queue refresh failed", error);
          } finally {
            queueSyncInFlightRef.current.delete(sessionId);
          }
        }),
      );
    },
    [syncQueue],
  );

  const refreshRemotePublicRun = useCallback(
    async (runId: string) => {
      if (!remoteServiceStatus.connected || !runId) return;
      const target = remoteSessions.find((session) => session.sessionId === remoteTargetSessionId);
      if (!target) return;
      try {
        const got = await loadPublicRemoteRunForRefresh({
          sessionId: target.sessionId,
          workspace: target.workspace,
          runId,
          get: api.remoteServicePublicRunGet,
        });
        setRuns((current) => {
          if (current.length > 0 && !current.every(isRemotePublicRun)) return current;
          return replaceScopedRemotePublicRun(
            current as RemotePublicRun[],
            got,
            target.sessionId,
            target.workspace,
          );
        });
        setRemoteRunRecoveryErrors((current) => {
          if (!(runId in current)) return current;
          const next = { ...current };
          delete next[runId];
          return next;
        });
      } catch (error) {
        setRemoteRunRecoveryErrors((current) => ({
          ...current,
          [runId]: String(error),
        }));
      }
    },
    [remoteServiceStatus.connected, remoteSessions, remoteTargetSessionId],
  );

  const refreshRuns = useCallback(async () => {
    const remote = remoteServiceStatus.connected;
    const sessionId = activeSessionId;
    const remoteTarget = remote
      ? remoteSessions.find((session) => session.sessionId === remoteTargetSessionId) ?? null
      : null;
    const scopeKey = remote
      ? remoteTarget
        ? remotePublicRunScopeKey(remoteTarget.sessionId, remoteTarget.workspace)
        : null
      : sessionId;
    if (scopeKey && runsRefreshInFlight.current?.sessionId === scopeKey) return;
    const request = runsRefreshGuard.begin();
    if (!scopeKey) {
      runsRefreshInFlight.current = null;
      setRuns([]);
      setRunsSessionId(null);
      setRunsError(null);
      setRunsBusy(false);
      return;
    }
    runsRefreshInFlight.current = { sessionId: scopeKey, request };
    setRunsBusy(true);
    try {
      if (remote) {
        if (!remoteTarget) throw new Error("Remote public run list requires session and workspace scope");
        const listed = await loadPublicRemoteRunsForRefresh({
          sessionId: remoteTarget.sessionId,
          workspace: remoteTarget.workspace,
          list: api.remoteServicePublicRunList,
        });
        if (!runsRefreshGuard.isCurrent(request)) return;
        setRuns(listed.runs);
        setRunsSessionId(scopeKey);
        setRunsError(null);
      } else {
        const nextRuns = await api.runList(sessionId!);
        if (!runsRefreshGuard.isCurrent(request)) return;
        setRuns(nextRuns);
        setRunsSessionId(scopeKey);
        setRunsError(null);
      }
    } catch (error) {
      if (!runsRefreshGuard.isCurrent(request)) return;
      setRuns([]);
      setRunsSessionId(scopeKey);
      setRunsError(`Could not refresh durable runs: ${String(error)}`);
      if (remote) {
        const message = String(error);
        setRemoteServiceStatus((current) => ({
          ...current,
          connected: false,
          connectionState: "error",
          lastError: message,
        }));
        setRemoteSessions((current) =>
          current.map((session) => ({ ...session, runtimeConnection: "error" })),
        );
      }
      console.warn("durable run refresh failed", error);
    } finally {
      if (runsRefreshInFlight.current?.request !== request) return;
      runsRefreshInFlight.current = null;
      if (runsRefreshGuard.isCurrent(request)) setRunsBusy(false);
    }
  }, [
    activeSessionId,
    remoteServiceStatus.connected,
    remoteSessions,
    remoteTargetSessionId,
    runsRefreshGuard,
  ]);

  const refreshPersistentAgents = useCallback(async (host = rosterHost) => {
    const request = agentRequests.begin();
    setPersistentAgentsBusy(true);
    try {
      const agents = await api.persistentAgentList();
      if (!agentRequests.isCurrent(request)) return;
      setRoster({ host, agents });
      setPersistentAgentsError(null);
    } catch (error) {
      if (!agentRequests.isCurrent(request)) return;
      setPersistentAgentsError(`Could not refresh persistent agents: ${String(error)}`);
    } finally {
      if (agentRequests.isCurrent(request)) setPersistentAgentsBusy(false);
    }
  }, [agentRequests, rosterHost]);

  const refreshRemoteServiceStatus = useCallback(async () => {
    try {
      setRemoteServiceStatus(await api.remoteServiceStatus());
    } catch {
      setRemoteServiceStatus({
        connected: false,
        connectionState: "error",
        lastError: "Remote service status is unavailable",
      });
    }
  }, []);

  const refreshRemoteSessions = useCallback(async () => {
    if (!remoteServiceStatus.connected) {
      setRemoteSessions((current) =>
        current.map((session) => ({
          ...session,
          runtimeConnection:
            remoteServiceStatus.connectionState ?? "disconnected",
        })),
      );
      return;
    }
    try {
      const sessions = await api.remoteServiceSessionList();
      setRemoteSessions(sessions);
      setRemoteTargetSessionId((current) =>
        sessions.some((session) => session.sessionId === current)
          ? current
          : sessions[0]?.sessionId ?? null,
      );
    } catch (error) {
      const message = String(error);
      setRemoteServiceStatus((current) => ({
        ...current,
        connected: false,
        connectionState: "error",
        lastError: message,
      }));
      setRemoteSessions((current) =>
        current.map((session) => ({ ...session, runtimeConnection: "error" })),
      );
    }
  }, [remoteServiceStatus.connected, remoteServiceStatus.connectionState]);

  useEffect(() => {
    void refreshRemoteServiceStatus();
  }, [refreshRemoteServiceStatus]);

  useEffect(() => {
    return subscribeRemoteRunEvents((notification) => {
      const target = remoteSessions.find((session) => session.sessionId === remoteTargetSessionId);
      if (!remoteServiceStatus.connected || !target) return;
      const payload = notification.payload;
      if (!remoteNotificationInScope(payload, target.sessionId, target.workspace)) return;
      if (notification.type !== "event") {
        setRemoteRunRecoveryErrors((current) => ({
          ...current,
          [notification.payload.runId]: notification.payload.reason,
        }));
      }
      void refreshRemotePublicRun(payload.runId);
    });
  }, [
    refreshRemotePublicRun,
    remoteServiceStatus.connected,
    remoteSessions,
    remoteTargetSessionId,
  ]);

  const connectRemoteService = useCallback(
    async (baseUrl: string, token: string) => {
      try {
        const status = await api.remoteServiceConnect(baseUrl, token);
        setRoster(null);
        setRemoteServiceStatus(status);
        setRuns([]);
        setRunsSessionId(null);
        setRemoteRunRecoveryErrors({});
        const sessions = await api.remoteServiceSessionList();
        setRemoteSessions(sessions);
        setRemoteTargetSessionId(sessions[0]?.sessionId ?? null);
        await refreshPersistentAgents(`service:${status.baseUrl ?? ""}`);
      } catch (error) {
        const failedStatus = await api.remoteServiceStatus().catch(() => ({
          connected: false,
          connectionState: "error" as const,
          lastError: String(error),
        }));
        setRemoteServiceStatus({
          ...failedStatus,
          connected: false,
          connectionState: failedStatus.connectionState ?? "error",
          lastError: failedStatus.lastError ?? String(error),
        });
        setRemoteSessions((current) =>
          current.map((session) => ({ ...session, runtimeConnection: "error" })),
        );
        throw error;
      }
    },
    [refreshPersistentAgents],
  );

  const disconnectRemoteService = useCallback(async () => {
    await api.remoteServiceDisconnect();
    setRoster(null);
    setRemoteServiceStatus((current) => ({
      ...current,
      connected: false,
      connectionState: "disconnected",
      lastError: null,
    }));
    setRemoteSessions((current) =>
      current.map((session) => ({ ...session, runtimeConnection: "disconnected" })),
    );
    setExecutionTarget("local");
    setRuns([]);
    setRunsSessionId(null);
    setRemoteRunRecoveryErrors({});
    await refreshPersistentAgents("local");
  }, [refreshPersistentAgents]);

  const createRemoteSession = useCallback(
    async (workspace: string, title?: string) => {
      const session = await api.remoteServiceSessionCreate(workspace, title);
      setRemoteSessions((current) => [
        session,
        ...current.filter((item) => item.sessionId !== session.sessionId),
      ]);
      setRemoteTargetSessionId(session.sessionId);
      return session;
    },
    [],
  );

  useEffect(() => {
    void refreshRemoteSessions();
  }, [refreshRemoteSessions]);

  const syncRunOrigins = useCallback(async (sessionIds: string[]) => {
    if (runOriginSyncInFlight.current) return;
    runOriginSyncInFlight.current = true;
    try {
      const results = await Promise.all(
        sessionIds.map(async (sessionId) => {
          try {
            const listed = await api.runList(sessionId);
            return [sessionId, activeRunOrigin(listed), latestRun(listed)] as const;
          } catch {
            // The bridge can be unavailable during startup or shutdown.
            return null;
          }
        }),
      );
      const origins = new Map(
        results.filter(
          (result): result is readonly [string, RunOrigin | null, LaneRun | null] =>
            result !== null,
        ).map(([sessionId, origin]) => [sessionId, origin]),
      );
      if (origins.size === 0) return;
      setLaneRuns((prev) => {
        let next = prev;
        for (const result of results) {
          if (!result) continue;
          const [sessionId, , run] = result;
          const known = prev[sessionId];
          if (
            known !== undefined &&
            known?.createdAt === run?.createdAt &&
            known?.state === run?.state &&
            known?.queuePosition === run?.queuePosition
          ) {
            continue;
          }
          if (next === prev) next = { ...prev };
          next[sessionId] = run;
        }
        return next;
      });
      setTabs((prev) => {
        let changed = false;
        const next = prev.map((tab) => {
          if (!origins.has(tab.id)) return tab;
          const runOrigin = origins.get(tab.id) ?? null;
          if (tab.runOrigin === runOrigin) return tab;
          changed = true;
          return { ...tab, runOrigin };
        });
        return changed ? next : prev;
      });
    } finally {
      runOriginSyncInFlight.current = false;
    }
  }, []);

  const openSessionIdsKey = tabs.map((tab) => tab.id).join("\u0000");
  const openSessionIds = useMemo(
    () => (openSessionIdsKey ? openSessionIdsKey.split("\u0000") : []),
    [openSessionIdsKey],
  );

  // Hydrate coordinator ownership for every open tab; an MCP turn may start
  // in a background session before the user focuses that session.
  useEffect(() => {
    if (openSessionIds.length > 0) void syncRunOrigins(openSessionIds);
  }, [openSessionIds, syncRunOrigins]);

  // Keep the Live rail's MCP badges current without coupling them to the
  // task inspector or issuing an unbounded global run query.
  useEffect(() => {
    if (openSessionIds.length === 0) return;
    const timer = window.setInterval(
      () => {
        void syncRunOrigins(openSessionIds);
        void syncOpenQueues(openSessionIds);
      },
      2_000,
    );
    return () => window.clearInterval(timer);
  }, [openSessionIds, syncOpenQueues, syncRunOrigins]);

  useEffect(() => {
    if (rightTab !== "tasks" || (!remoteServiceStatus.connected && !activeSessionId)) return;
    void refreshRuns();
    if (!runsWatching) return;
    const timer = window.setInterval(() => void refreshRuns(), 1200);
    return () => window.clearInterval(timer);
  }, [activeSessionId, refreshRuns, remoteServiceStatus.connected, rightTab, runsWatching]);

  // Narrow windows need the stage first; rails remain available through the
  // header toggles and open as overlays when explicitly requested.
  useEffect(() => {
    if (layoutDensity === "compact") {
      setSidebarCollapsed(true);
      setRightbarCollapsed(true);
    }
  }, [layoutDensity]);

  // Keep docks valid: unique, open tabs only, within capacity, include focus
  useEffect(() => {
    setDocks((prev) => {
      const open = new Set(tabs.map((t) => t.id));
      let next = prev.filter((id) => open.has(id));
      if (activeSessionId && open.has(activeSessionId) && !next.includes(activeSessionId)) {
        next = [activeSessionId, ...next];
      }
      if (next.length === 0 && activeSessionId && open.has(activeSessionId)) {
        next = [activeSessionId];
      }
      next = clampDocks(next, Math.max(1, maxDocks), activeSessionId);
      // Avoid useless re-renders
      if (
        next.length === prev.length &&
        next.every((id, i) => id === prev[i])
      ) {
        return prev;
      }
      return next;
    });
  }, [tabs, activeSessionId, maxDocks]);

  // Keep event router aware of focus for unseen badges.
  setActiveSessionForEvents(activeSessionId);

  const activeTab = useMemo(
    () => tabs.find((t) => t.id === activeSessionId) ?? null,
    [tabs, activeSessionId],
  );

  // Focusing a tab clears its unseen badge.
  useEffect(() => {
    if (!activeSessionId) return;
    setTabs((prev) =>
      prev.map((t) =>
        t.id === activeSessionId
          ? { ...t, unseen: false, needsPermission: t.activity.phase === "permission" }
          : t,
      ),
    );
  }, [activeSessionId]);
  const busy = activeTab?.busy ?? false;
  const plan = activeTab?.plan ?? null;
  const anyBusy = tabs.some((t) => t.busy);
  const activity = activeTab?.activity ?? idleActivity();
  const activeSummary = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) ?? null,
    [sessions, activeSessionId],
  );
  const remoteAgentByLane = useMemo(() => {
    const byLane = new Map<string, string>();
    for (const agent of persistentAgents) {
      const laneIds = agent.laneIds?.length ? agent.laneIds : [agent.sessionId];
      for (const laneId of laneIds) byLane.set(laneId, agent.agentId);
    }
    return byLane;
  }, [persistentAgents]);
  const remoteLanes = useMemo(
    () =>
      remoteSessions.map((session) =>
        projectRemoteSessionAsLane(
          session,
          remoteServiceStatus,
          remoteAgentByLane.get(session.sessionId),
        ),
      ),
    [remoteAgentByLane, remoteSessions, remoteServiceStatus],
  );
  const visibleLanes = useMemo(
    () => mergeLaneProjections(lanes, remoteLanes),
    [lanes, remoteLanes],
  );
  const activeLane = useMemo(
    () => visibleLanes.find((lane) => lane.id === activeSessionId) ?? null,
    [activeSessionId, visibleLanes],
  );
  const archivedLaneIds = useMemo(
    () => new Set(visibleLanes.filter((lane) => lane.archived).map((lane) => lane.id)),
    [visibleLanes],
  );
  const activeLaneArchived = Boolean(
    activeLane?.archived ?? activeSummary?.archived,
  );
  const laneWorkspaceInteractionBlocked =
    activeLaneArchived ||
    laneScopePendingId === activeSessionId ||
    laneScopeBlocked?.id === activeSessionId;
  const computerCockpitVisible = computerOpen && !laneWorkspaceInteractionBlocked;
  const selectedRemoteLane = useMemo(
    () => remoteLanes.find((lane) => lane.id === remoteTargetSessionId) ?? null,
    [remoteLanes, remoteTargetSessionId],
  );
  // A remote Run target must not rewrite the focused local Lane's identity.
  // The Run Inspector gets the separate service-owned scope below.
  const activeContextAgentId = activeLane?.agent_id ?? activeSummary?.agent_id;
  const focusedLaneScope = useMemo(
    () => ({
      laneId: activeLane?.id ?? activeSessionId,
      laneTitle: activeLane?.title ?? activeSummary?.title ?? activeTab?.title,
      agentLabel: activeContextAgentId,
      runtimeTarget: activeLane?.runtime_target ?? ("local_desktop" as const),
      runtimeConnection: activeLane?.runtime_connection ?? ("connected" as const),
      workspacePath: activeLane?.cwd ?? activeSummary?.cwd ?? activeTab?.cwd,
      runLabel: busy ? activity.label : "No active Run",
    }),
    [
      activeContextAgentId,
      activeLane,
      activeSessionId,
      activeSummary?.cwd,
      activeSummary?.title,
      activeTab?.cwd,
      activeTab?.title,
      activity.label,
      busy,
    ],
  );
  const runScopeLane =
    executionTarget === "remote" && selectedRemoteLane
      ? selectedRemoteLane
      : activeLane;
  const runScope = useMemo(
    () => ({
      laneId: runScopeLane?.id ?? activeSessionId,
      laneTitle: runScopeLane?.title ?? activeSummary?.title ?? activeTab?.title,
      agentLabel: runScopeLane?.agent_id,
      runtimeTarget:
        runScopeLane?.runtime_target ??
        (executionTarget === "remote" ? ("hosted_service" as const) : ("local_desktop" as const)),
      runtimeConnection:
        runScopeLane?.runtime_connection ??
        (executionTarget === "remote"
          ? remoteServiceStatus.connectionState ?? ("connected" as const)
          : ("connected" as const)),
      workspacePath: runScopeLane?.cwd ?? activeSummary?.cwd ?? activeTab?.cwd,
      runLabel: runs.length
        ? `${runs.length} durable Run${runs.length === 1 ? "" : "s"}`
        : "No active Run",
    }),
    [
      activeSessionId,
      activeSummary,
      activeTab,
      executionTarget,
      remoteServiceStatus.connectionState,
      runScopeLane,
      runs.length,
    ],
  );
  const workScopeLane =
    executionTarget === "remote" && selectedRemoteLane
      ? selectedRemoteLane
      : activeLane;
  const workBoardScope = useMemo(
    () => ({
      sessionId: workScopeLane?.session_id ?? activeSessionId,
      workspace: workScopeLane?.cwd ?? null,
      remote: executionTarget === "remote",
      remoteConnected: remoteServiceStatus.connected,
      remoteLanePresent: executionTarget !== "remote" || Boolean(selectedRemoteLane),
    }),
    [
      activeSessionId,
      executionTarget,
      remoteServiceStatus.connected,
      selectedRemoteLane,
      workScopeLane,
    ],
  );
  const handoffScope = JSON.stringify([rosterHost, workBoardScopeKey(workBoardScope)]);
  const routineBoard = useWorkRoutines(workBoardScope, rightTab === "work" || commandVisible, rightTab === "work");
  const { refresh: refreshRoutines, refreshDetail: refreshRoutineItem } = routineBoard;
  const selectedRoutineId = routineBoard.view.selectedId;
  useEffect(() => {
    if (commandVisible && rightTab !== "work") void refreshRoutines();
  }, [commandVisible, rightTab, refreshRoutines]);
  const workBoard = useWorkBoardPoll({
    enabled: rightTab === "work" || commandVisible,
    scope: workBoardScope,
    client: {
      list: (scope, cursor) =>
        scope.remote
          ? api.remoteServiceWorkList(scope.sessionId ?? "", scope.workspace ?? "", cursor)
          : api.workList(scope.sessionId ?? "", scope.workspace ?? "", cursor),
      get: (scope, workId) =>
        scope.remote
          ? api.remoteServiceWorkGet(scope.sessionId ?? "", scope.workspace ?? "", workId)
          : api.workGet(scope.sessionId ?? "", workId),
    },
    onRoutines: rightTab === "work" ? () => {
      if (!routineBoard.view.busy) void refreshRoutines();
    } : undefined,
  });
  const workItems = workBoard.view.items;
  const selectedWorkId = workBoard.view.selectedWorkId;
  const workSnapshot = workBoard.view.snapshot;
  const workError = workBoard.view.error;
  const workBusy = workBoard.view.busy;
  const workTraversal = workBoard.view.traversal;
  const workScope = useMemo(
    () => ({
      laneId: workScopeLane?.id ?? activeSessionId,
      laneTitle: workScopeLane?.title ?? activeSummary?.title ?? activeTab?.title,
      agentLabel: workScopeLane?.agent_id,
      runtimeTarget:
        workScopeLane?.runtime_target ??
        (executionTarget === "remote" ? ("hosted_service" as const) : ("local_desktop" as const)),
      runtimeConnection:
        workScopeLane?.runtime_connection ??
        (executionTarget === "remote"
          ? remoteServiceStatus.connectionState ?? ("connected" as const)
          : ("connected" as const)),
      workspacePath: workScopeLane?.cwd ?? activeSummary?.cwd ?? activeTab?.cwd,
      runLabel:
        workTraversal === "complete"
          ? workItems.length
            ? `${workItems.length} durable Work Item${workItems.length === 1 ? "" : "s"}`
            : "No durable Work"
          : workTraversal === "partial"
            ? `${workItems.length} loaded`
            : "Work list incomplete",
    }),
    [
      activeSessionId,
      activeSummary,
      activeTab,
      executionTarget,
      remoteServiceStatus.connectionState,
      workItems.length,
      workScopeLane,
      workTraversal,
    ],
  );
  const mutateWork = useCallback(
    async (action: (sessionId: string, workspace: string, remote: boolean) => Promise<void>) => {
      const lane =
        executionTarget === "remote" && selectedRemoteLane
          ? selectedRemoteLane
          : activeLane;
      const sessionId = lane?.session_id ?? activeSessionId;
      const remote = executionTarget === "remote";
      if (!sessionId || !lane?.cwd) throw new Error("Select a Build Lane with a workspace first");
      if (remote && !remoteServiceStatus.connected) {
        throw new Error("The remote service is disconnected");
      }
      await action(sessionId, lane.cwd, remote);
      await workBoard.restart();
    },
    [
      activeLane,
      activeSessionId,
      executionTarget,
      remoteServiceStatus.connected,
      selectedRemoteLane,
      workBoard.restart,
    ],
  );

  const mutateRoutine = useCallback(
    async (action: (sessionId: string, workspace: string, remote: boolean) => Promise<void>) => {
      const { sessionId, workspace, remote, remoteConnected, remoteLanePresent } = workBoardScope;
      if (!sessionId || !workspace || (remote && !remoteLanePresent)) {
        throw new Error("Select a Build Lane with a workspace first");
      }
      if (remote && !remoteConnected) {
        throw new Error("The remote service is disconnected");
      }
      await action(sessionId, workspace, remote);
      await refreshRoutines();
      if (selectedRoutineId) await refreshRoutineItem(selectedRoutineId);
      await workBoard.restart();
    },
    [
      workBoardScope,
      refreshRoutineItem,
      refreshRoutines,
      selectedRoutineId,
      workBoard.restart,
    ],
  );

  useEffect(() => {
    if (rightTab !== "work" || !selectedWorkId) {
      if (!selectedWorkId) workBoard.dismissDetail();
      return;
    }
    void workBoard.refreshDetail(selectedWorkId);
  }, [rightTab, selectedWorkId, workBoard.dismissDetail, workBoard.refreshDetail]);

  const permissionScope = useMemo(() => {
    if (!permission) return undefined;
    const lane =
      visibleLanes.find((candidate) => candidate.id === permission.session_id) ??
      sessions.find((candidate) => candidate.id === permission.session_id);
    return {
      laneId: permission.session_id,
      laneTitle: lane?.title ?? "Background Lane",
      agentLabel: lane?.agent_id,
      runtimeTarget:
        lane && "runtime_target" in lane
          ? lane.runtime_target
          : ("local_desktop" as const),
      runtimeConnection:
        lane && "runtime_connection" in lane
          ? lane.runtime_connection
          : ("connected" as const),
      workspacePath: lane?.cwd,
      runLabel: "Permission requested",
    };
  }, [permission, sessions, visibleLanes]);
  const effortOptions = useMemo(
    () => effortOptionsForModel(models, status?.model),
    [models, status?.model],
  );
  const currentEffort = effortForModel(models, status?.model, status?.effort);
  const currentModelInfo = models.find((model) => model.id === status?.model);
  const activeTabKind = kindForTab(activeTab, sessions, workspaceMode);
  const activeIsBuild = activeTabKind === "build";
  const activeCwd = activeLane?.cwd || activeSummary?.cwd || activeTab?.cwd;

  useEffect(() => {
    if (!laneWorkspaceInteractionBlocked) return;
    setComputerOpen(false);
    setShowTerm(false);
  }, [laneWorkspaceInteractionBlocked]);

  const patchTab = useCallback(
    (id: string, patch: (tab: SessionTab) => SessionTab) => {
      setTabs((prev) =>
        prev.map((t) => (t.id === id ? patch(t) : t)),
      );
    },
    [],
  );

  const queueLaneScopePromotion = useCallback((id: string, archived: boolean) => {
    const request = ++laneScopeRequestRef.current;
    setLaneScopePendingId(id);
    setLaneScopeBlocked(null);
    const promotion = laneScopeChainRef.current.then(() =>
      archived ? api.sessionInspect(id) : api.sessionLoad(id),
    );
    laneScopeChainRef.current = promotion.then(
      () => undefined,
      () => undefined,
    );
    return { request, promotion };
  }, []);

  const openTab = useCallback(
    async (summary: SessionSummary, hydrate = true) => {
      setActiveSessionId(summary.id);
      setTabs((prev) => {
        if (prev.some((t) => t.id === summary.id)) {
          return prev.map((t) =>
            t.id === summary.id
              ? {
                  ...t,
                  title: summary.title,
                  kind: summary.kind ?? t.kind,
                  cwd: summary.cwd ?? t.cwd,
                  workspaceStatus:
                    summary.workspace_status ?? t.workspaceStatus ?? "ready",
                }
              : t,
          );
        }
        return [
          ...prev,
          emptyTab(
            summary.id,
            summary.title || "New session",
            summary.kind ?? "build",
            summary.cwd,
            summary.workspace_status ?? "ready",
          ),
        ];
      });
      if (!hydrate) return;
      const inspectOnly = Boolean(summary.archived);
      const { request: scopeRequest, promotion } = queueLaneScopePromotion(
        summary.id,
        inspectOnly,
      );
      try {
        // Archived Lanes hydrate for inspection without changing the bridge's
        // active workspace/tool scope. Live Lanes retain resume semantics.
        const loaded = await promotion;
        if (scopeRequest !== laneScopeRequestRef.current) {
          return;
        }
        setLaneScopeBlocked(null);
        const entries = await api.sessionTranscript(loaded.id);
        const completionHistory = await api
          .sessionCompletionHistory(loaded.id)
          .catch(() => []);
        if (scopeRequest !== laneScopeRequestRef.current) {
          return;
        }
        const latestCompletion = completionHistory[completionHistory.length - 1];
        const restoredTranscript = entriesToTranscriptItems(entries);
        const interrupted = hasInterruptedTurn(entries);
        const restoredCompletion = interrupted ? undefined : latestCompletion;
        setTabs((prev) =>
          prev.map((t) => {
            if (t.id !== loaded.id) return t;
            // Keep live stream if this tab already has more than disk.
            if (t.busy && t.transcript.length > entries.length) return t;
            return {
              ...t,
              title: loaded.title || summary.title,
              kind: loaded.kind ?? summary.kind ?? t.kind,
              cwd: loaded.cwd || summary.cwd || t.cwd,
              workspaceStatus:
                loaded.workspace_status ??
                summary.workspace_status ??
                t.workspaceStatus ??
                "ready",
              completionEvidence: restoredCompletion?.evidence ?? null,
              completionTurnId: restoredCompletion?.turn_id ?? null,
              transcript: interrupted
                ? [
                    ...restoredTranscript,
                    {
                      kind: "thought" as const,
                      text: "Previous turn was interrupted before it finished. Review the last request and send it again when ready.",
                    },
                  ]
                : restoredTranscript,
              activity: interrupted
                ? { ...errorActivity("Previous turn interrupted; ready to retry"), interrupted: true }
                : t.activity,
            };
          }),
        );
        if (!inspectOnly && loaded.cwd && loaded.workspace_status === "ready") {
          projectCwdHintRef.current = loaded.cwd;
        }
        if (!inspectOnly) {
          setStatus((st) =>
            st
              ? {
                  ...st,
                  active_session: loaded.id,
                  project_cwd:
                    loaded.workspace_status === "ready"
                      ? loaded.cwd || st.project_cwd
                      : st.project_cwd,
                }
              : st,
          );
        }
        // #152: show historical subagent summary after reopen (host loads from disk).
        setSubagents(await api.subagentsList());
      } catch (error) {
        if (scopeRequest === laneScopeRequestRef.current) {
          setLaneScopeBlocked({ id: summary.id, message: String(error) });
        }
        setTabs((prev) =>
          prev.map((t) =>
            t.id === summary.id
              ? {
                  ...t,
                  workspaceStatus: summary.workspace_status ?? t.workspaceStatus,
                  activity: errorActivity(String(error)),
                }
              : t,
          ),
        );
      } finally {
        if (scopeRequest === laneScopeRequestRef.current) {
          setLaneScopePendingId(null);
        }
      }
    },
    [queueLaneScopePromotion],
  );

  const undockSession = useCallback((id: string) => {
    setDocks((d) => {
      if (d.length <= 1) return d;
      return d.filter((x) => x !== id);
    });
  }, []);

  const focusSession = useCallback((id: string) => {
    setActiveLaneId(id);
    const archived = Boolean(
      visibleLanes.find((lane) => lane.id === id)?.archived ??
        sessions.find((session) => session.id === id)?.archived,
    );
    const { request, promotion } = queueLaneScopePromotion(id, archived);
    // Make the bridge's project/tool scope follow the selected Lane as well
    // as the visible tab. This prevents Git, MCP, files, and Terminal from
    // silently describing the previously loaded Lane when multiple lanes are
    // open.
    return promotion.then((loaded) => {
      if (request !== laneScopeRequestRef.current) {
        return;
      }
      setLaneScopeBlocked(null);
      setSessions((current) =>
        current.map((session) => (session.id === loaded.id ? loaded : session)),
      );
      if (!archived && loaded.cwd && loaded.workspace_status === "ready") {
        projectCwdHintRef.current = loaded.cwd;
      }
      if (!archived) {
        setStatus((current) =>
          current
            ? {
                ...current,
                active_session: loaded.id,
                project_cwd:
                  loaded.workspace_status === "ready"
                    ? loaded.cwd || current.project_cwd
                    : current.project_cwd,
              }
            : current,
        );
      }
    }).catch((error) => {
      if (request === laneScopeRequestRef.current) {
        setLaneScopeBlocked({ id, message: String(error) });
        patchTab(id, (tab) => ({ ...tab, activity: errorActivity(String(error)) }));
      }
    }).finally(() => {
      if (request === laneScopeRequestRef.current) {
        setLaneScopePendingId(null);
      }
    });
  }, [patchTab, queueLaneScopePromotion, sessions, visibleLanes]);

  const closeTab = useCallback((id: string) => {
    const next = tabs.filter((tab) => tab.id !== id);
    const replacement = next[next.length - 1] ?? null;
    setDocks((d) => d.filter((x) => x !== id));
    forgetComposerSession(id);
    setTabs(next);
    if (activeSessionId !== id) return;
    if (replacement) {
      focusSession(replacement.id);
    } else {
      ++laneScopeRequestRef.current;
      setLaneScopePendingId(null);
      setLaneScopeBlocked(null);
      setActiveSessionId(null);
    }
  }, [activeSessionId, focusSession, forgetComposerSession, tabs]);

  const hideLiveRail = useCallback(() => {
    setLiveHidden(true);
  }, []);


  const refreshSessions = useCallback(async (kind = workspaceMode) => {
    try {
      setSessions(await api.sessionListByKind(kind, false));
      setLanes(await api.laneList(true));
      setLanesLoad({ status: "ready", detail: null });
      return null;
    } catch (error) {
      // Usually the bridge is down. The last known lists stay on screen.
      setLanesLoad({ status: "error", detail: String(error) });
      return error;
    }
  }, [workspaceMode]);

  const restoreLane = useCallback(
    async (id: string) => {
      const restored = await api.sessionArchive(id, false);
      await openTab(restored, true);
      await refreshSessions();
    },
    [openTab, refreshSessions],
  );

  useEffect(() => {
    if (!workspaceRestored) return;
    void refreshSessions();
  }, [workspaceMode, workspaceRestored, refreshSessions]);

  /** Open from browser or sidebar; drop from tabs if deleted. */
  const handleSessionBrowserOpen = useCallback(
    async (s: SessionSummary) => {
      if (s.kind === "chat" || s.kind === "build") {
        setWorkspaceMode(s.kind);
      }
      await openTab(s, true);
      setDestination("work");
      setSessionBrowserOpen(false);
      await refreshSessions();
    },
    [openTab, refreshSessions],
  );

  const handleSessionBrowserChanged = useCallback(async () => {
    await refreshSessions();
    // Drop deleted tabs. Archived tabs remain available for read-only inspection.
    try {
      const live = await api.sessionListAll();
      const liveIds = new Set(live.map((s) => s.id));
      setTabs((prev) => prev.filter((t) => liveIds.has(t.id)));
      setActiveSessionId((cur) => {
        if (!cur) return cur;
        if (!liveIds.has(cur)) return null;
        return cur;
      });
      // Refresh tab titles after rename
      setTabs((prev) =>
        prev.map((t) => {
          const s = live.find((x) => x.id === t.id);
          return s ? { ...t, title: s.title } : t;
        }),
      );
      const active = activeSessionId
        ? live.find((session) => session.id === activeSessionId)
        : null;
      if (active && activeLaneArchived && !active.archived) {
        await focusSession(active.id);
      }
    } catch {
      /* ignore */
    }
  }, [activeLaneArchived, activeSessionId, focusSession, refreshSessions]);

  const refreshChrome = useCallback(async () => {
    const request = chromeRefreshGuard.begin();
    try {
      const [st, au, md, sess, info] = await Promise.all([
        api.agentStatus(),
        api.authState(),
        api.listModels(),
        api.sessionList(),
        api.productInfo(),
      ]);
      if (!chromeRefreshGuard.isCurrent(request)) return;
      const refreshedStatus = preserveProjectCwd(
        st,
        projectCwdHintRef.current,
      );
      if (refreshedStatus.project_cwd) {
        projectCwdHintRef.current = refreshedStatus.project_cwd;
      }
      let effectiveStatus = refreshedStatus;
      if (md.some((model) => model.id === st.model)) {
        const normalizedEffort = effortForModel(md, st.model, st.effort);
        if (normalizedEffort !== st.effort) {
          await api.setEffort(normalizedEffort);
          if (!chromeRefreshGuard.isCurrent(request)) return;
          effectiveStatus = { ...refreshedStatus, effort: normalizedEffort };
        }
      }
      setStatus(effectiveStatus);
      setAuth(au);
      setModels(md);
      setSessions(sess);
      setProduct(info);
      // Apply persisted appearance so Light is real after reload (#133).
      document.documentElement.dataset.theme =
        effectiveStatus.appearance === "light" ? "light" : "dark";
      // Keep tab titles in sync with session list
      setTabs((prev) =>
        prev.map((t) => {
          const s = sess.find((x) => x.id === t.id);
          return s ? { ...t, title: s.title } : t;
        }),
      );
    } catch (e) {
      console.warn("refresh failed (browser-only?)", e);
    }
  }, [chromeRefreshGuard]);

  // Chrome refresh on mount only (not tied to the event listener).
  useEffect(() => {
    applyAppearanceChrome(loadAppearanceChrome());
    void refreshChrome();
  }, [refreshChrome]);

  // Page-lifetime singleton bus (survives StrictMode + Vite HMR). Raw
  // listen() per mount stacked handlers and glued the same reply N times.
  useEffect(() => {
    return subscribeSessionUpdates((u) => {
      if (u.type === "shell_session_started") {
        // Attach tool shell but keep the panel collapsed unless already open.
        setToolShell({ callId: u.call_id, command: u.command });
        setTermPeek(true);
        // #52: agent shells appear in Tasks without waiting for turn end.
        void api.backgroundTasks().then(setBgTasks).catch(() => {});
      }
      if (u.type === "shell_session_ended") {
        // Keep peek until user dismisses or opens term
        setTermPeek(true);
        void api.backgroundTasks().then(setBgTasks).catch(() => {});
      }
      if (u.type === "background_task") {
        void api.backgroundTasks().then(setBgTasks).catch(() => {});
      }
      if (u.type === "subagent_spawned" || u.type === "subagent_update") {
        void api.subagentsList().then(setSubagents).catch(() => {});
        // #174 fleet: running subagent counts + usage on strip
        void api
          .fleetObservability()
          .then((fo) => {
            const byId = new Map(
              (fo.sessions ?? []).map((s) => [s.session_id, s]),
            );
            setTabs((prev) =>
              prev.map((t) => {
                const s = byId.get(t.id);
                if (!s) return t;
                return {
                  ...t,
                  runningSubagents: s.running_subagents ?? 0,
                  totalTokens: s.total_tokens ?? 0,
                };
              }),
            );
          })
          .catch(() => {});
      }
      if (u.type === "file_edit") {
        // Live agent diffs in the git pane (no manual refresh).
        setRightTab("git");
        setGitDiff((prev) => {
          const header = `--- ${u.path} ---`;
          const block = `${header}\n${u.unified_diff || u.summary}\n`;
          if (!prev.trim()) return block;
          const re = new RegExp(
            `--- ${u.path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} ---\\n[\\s\\S]*?(?=--- |$)`,
          );
          if (re.test(prev)) {
            return prev.replace(re, block);
          }
          return `${prev.trimEnd()}\n${block}`;
        });
      }
      applyUpdate(u, setTabs, setPermissionQueue, (queueUpdate) => {
        // MCP and desktop mutations share this bridge event. Applying the
        // snapshot directly avoids a second request racing the coordinator's
        // newer queue version. `revision` is what gates it: the bridge stamps
        // it under the mutation lock but publishes afterwards, so snapshots
        // can arrive out of commit order and the reducer drops the stale ones.
        dispatchQueue({
          type: "replace",
          sessionId: queueUpdate.session_id,
          entries: queueUpdate.entries,
          revision: queueUpdate.revision,
        });
      });
      if (u.type === "turn_started" || u.type === "turn_complete") {
        void syncRunOrigins([u.session_id]);
      }
    });
  }, [dispatchQueue, syncRunOrigins]);

  // Restore sessions + open tabs from disk (desktop-app durability).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        try {
          await api.agentStart();
        } catch {
          /* already running from Tauri setup */
        }
        const ws = await api.workspaceState();
        const allSessions = await api.sessionListAll();
        if (cancelled) return;
        setSessions(ws.sessions);
        setLanes(ws.lanes ?? []);
        setLanesLoad({ status: "ready", detail: null });
        const byId = new Map(allSessions.map((s) => [s.id, s]));
        // Drop tabs for sessions that no longer exist on disk (test garbage, deletes).
        let tabIds = (ws.open_tab_ids ?? []).filter(
          (id) => byId.has(id),
        );
        if (tabIds.length === 0) {
          tabIds = ws.sessions
            .filter((s) => s.message_count > 0)
            .slice(0, 8)
            .map((s) => s.id);
        }
        // Persist the prune so a deleted/missing session doesn't keep reappearing.
        if (
          tabIds.length !== (ws.open_tab_ids ?? []).length ||
          ((ws.active_lane_id ?? ws.active_session) &&
            (!byId.has(ws.active_lane_id ?? ws.active_session ?? "") ||
              byId.get(ws.active_lane_id ?? ws.active_session ?? "")?.archived))
        ) {
          try {
            await api.setOpenTabs(
              tabIds,
              (ws.active_lane_id ?? ws.active_session) &&
              byId.has(ws.active_lane_id ?? ws.active_session ?? "") &&
              !byId.get(ws.active_lane_id ?? ws.active_session ?? "")?.archived
                ? (ws.active_lane_id ?? ws.active_session)
                : (tabIds[0] ?? null),
            );
          } catch {
            /* ignore */
          }
        }
        for (const id of tabIds) {
          const summary = byId.get(id);
          if (!summary) continue;
          await openTab(summary, true);
        }
        const active =
          ((ws.active_lane_id ?? ws.active_session) &&
          byId.has(ws.active_lane_id ?? ws.active_session ?? "") &&
          !byId.get(ws.active_lane_id ?? ws.active_session ?? "")?.archived
            ? (ws.active_lane_id ?? ws.active_session)
            : null) ??
          tabIds[0] ??
          null;
        if (active) {
          const activeSummary = byId.get(active);
          if (activeSummary?.kind === "chat" || activeSummary?.kind === "build") {
            setWorkspaceMode(activeSummary.kind);
          }
          try {
            await focusSession(active);
          } catch {
            /* missing */
          }
        }
        if (ws.project_cwd) {
          projectCwdHintRef.current = ws.project_cwd;
          // status refresh will surface path; host already loaded it
          await refreshChrome();
          if (!cancelled) await maybePromptMcpTrust();
        }
      } catch (e) {
        console.warn("workspace restore failed", e);
        if (!cancelled) setLanesLoad({ status: "error", detail: String(e) });
      } finally {
        if (!cancelled) setWorkspaceRestored(true);
      }
    })();
    return () => {
      cancelled = true;
    };
    // openTab/refreshChrome are stable enough; run once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Bridge-owned queues survive process restart; hydrate every open session so
  // the Live rail can expose background MCP queue and steering state. The
  // hook rejects stale responses from an older tab switch or queue mutation.
  useEffect(() => {
    if (!workspaceRestored || openSessionIds.length === 0) return;
    void syncOpenQueues(openSessionIds);
    return () => {
      openSessionIds.forEach((sessionId) => invalidateQueue(sessionId));
    };
  }, [invalidateQueue, openSessionIds, syncOpenQueues, workspaceRestored]);

  // Persist tab *ids* only (not per-token transcript rewrites).
  // Depending on full `tabs` re-wrote workspace.json on every stream chunk.
  const openTabIdsKey = tabs.map((t) => t.id).join(",");
  useEffect(() => {
    if (!workspaceRestored) return;
    const persistableIds = openTabIdsKey ? openTabIdsKey.split(",") : [];
    void api.setOpenTabs(
      persistableIds,
      activeSessionId && !archivedLaneIds.has(activeSessionId)
        ? activeSessionId
        : null,
    );
  }, [openTabIdsKey, activeSessionId, archivedLaneIds, workspaceRestored]);

  async function maybePromptMcpTrust() {
    try {
      const trust = await api.mcpProjectTrust();
      // Prompt only when local config exists and user has never answered.
      if (trust.has_local_mcp && !trust.decided) {
        setMcpTrustPrompt(trust);
      } else {
        setMcpTrustPrompt(null);
      }
    } catch {
      setMcpTrustPrompt(null);
    }
  }

  async function openProject() {
    const path = await api.pickProjectFolder();
    if (path) {
      projectCwdHintRef.current = path;
      // Also pin the folder on the active build so tools use it.
      if (
        activeSessionId &&
        (activeSummary?.kind ?? workspaceMode) === "build"
      ) {
        try {
          await api.sessionSetCwd(activeSessionId, path);
        } catch {
          /* host cwd still set by pick */
        }
      }
      await refreshChrome();
      await refreshSessions();
      try {
        setFiles(await api.fileTree());
      } catch {
        /* empty */
      }
      await maybePromptMcpTrust();
    }
  }

  /** Resolves to false if the user cancels, and rejects if the bridge refuses the folder. */
  const pickWorkingDirectory = useCallback(
    async (sessionId: string) => {
      const updated = await api.pickSessionFolder(sessionId);
      if (!updated) return false;
      if (updated.cwd) projectCwdHintRef.current = updated.cwd;
      setTabs((prev) =>
        prev.map((tab) =>
          tab.id === sessionId
            ? {
                ...tab,
                cwd: updated.cwd,
                workspaceStatus: updated.workspace_status ?? "ready",
                activity: idleActivity(),
              }
            : tab,
        ),
      );
      await refreshSessions();
      await refreshChrome();
      try {
        setFiles(await api.fileTree());
      } catch {
        /* no project / empty */
      }
      return true;
    },
    [refreshSessions, refreshChrome],
  );

  const setWorkingDirectory = useCallback(
    async (sessionId: string) => {
      try {
        await pickWorkingDirectory(sessionId);
      } catch (e) {
        console.warn("set working directory failed", e);
      }
    },
    [pickWorkingDirectory],
  );

  const createSession = useCallback(
    async (kind: WorkspaceMode) => {
      // Builds need a project root; offer the folder picker if none is set yet.
      if (kind === "build" && !status?.project_cwd) {
        const path = await api.pickProjectFolder();
        if (!path) return null;
        projectCwdHintRef.current = path;
        await refreshChrome();
        await maybePromptMcpTrust();
      }
      const s = await api.sessionNewKind(kind);
      setDestination("work");
      await openTab(s, false);
      await refreshSessions(kind);
      if (kind === "build") {
        try {
          setFiles(await api.fileTree());
        } catch {
          /* empty */
        }
      }
      return s;
    },
    [status?.project_cwd, openTab, refreshSessions, refreshChrome],
  );

  /**
   * Dock a session into the next free column (or create one).
   * When already at capacity with multiple docks, peels the rightmost
   * unfocused dock (toggle-down). When at max with one request to grow,
   * replaces the rightmost unfocused dock.
   */
  const openBeside = useCallback(
    async (sessionId?: string) => {
      if (maxDocks < 2) return;
      const primary = activeSessionId;

      // Toggle peel: multi-dock + no specific target → remove rightmost unfocused
      if (!sessionId && docks.length > 1) {
        setDocks((d) => {
          if (d.length <= 1) return d;
          const peel =
            [...d].reverse().find((id) => id !== primary) ?? d[d.length - 1];
          return d.filter((id) => id !== peel);
        });
        return;
      }

      let targetId = sessionId;
      if (!targetId || targetId === primary) {
        const other = tabs.find(
          (t) => t.id !== primary && !docks.includes(t.id),
        );
        if (other) {
          targetId = other.id;
        } else if (!targetId || targetId === primary) {
          const undocked = tabs.find((t) => t.id !== primary);
          if (undocked && !docks.includes(undocked.id)) {
            targetId = undocked.id;
          } else {
            const s = await createSession(workspaceMode);
            if (!s) return;
            if (primary) focusSession(primary);
            targetId = s.id;
          }
        }
      }

      if (!targetId) return;

      // Ensure tab open
      if (!tabs.some((t) => t.id === targetId)) {
        let summary = sessions.find((s) => s.id === targetId);
        if (!summary) {
          try {
            summary = await api.sessionInspect(targetId);
          } catch {
            return;
          }
        }
        const keepFocus = primary;
        await openTab(summary, true);
        if (keepFocus) focusSession(keepFocus);
      }

      setDocks((d) => {
        let next = d.filter((id) => id !== targetId);
        if (primary && !next.includes(primary)) {
          next = [primary, ...next];
        }
        if (next.includes(targetId!)) return clampDocks(next, maxDocks, primary);
        if (next.length < maxDocks) {
          next = [...next, targetId!];
        } else {
          // Replace rightmost unfocused
          const replaceAt = (() => {
            for (let i = next.length - 1; i >= 0; i--) {
              if (next[i] !== primary) return i;
            }
            return next.length - 1;
          })();
          next = next.slice();
          next[replaceAt] = targetId!;
        }
        return clampDocks(next, maxDocks, primary);
      });
    },
    [
      maxDocks,
      activeSessionId,
      docks,
      tabs,
      sessions,
      openTab,
      createSession,
      workspaceMode,
      focusSession,
    ],
  );

  // Keyboard: multi-zone + chrome (capture so composer/webview don't eat them)
  useEffect(() => {
    if (commandVisible) return;
    const onKey = (e: KeyboardEvent) => {
      const meta = e.metaKey || e.ctrlKey;
      if (!meta) return;

      // ⌘B left chrome, ⌘⌥B right chrome, ⌘⇧L Live
      const isB = e.key === "b" || e.key === "B" || e.code === "KeyB";
      if (isB) {
        if (e.altKey) {
          e.preventDefault();
          e.stopPropagation();
          setRightbarCollapsed((v) => !v);
          return;
        }
        if (!e.shiftKey) {
          e.preventDefault();
          e.stopPropagation();
          setSidebarCollapsed((v) => !v);
          return;
        }
      }
      if (e.shiftKey && (e.key === "l" || e.key === "L" || e.code === "KeyL")) {
        e.preventDefault();
        e.stopPropagation();
        setLiveHidden((v) => !v);
        return;
      }

      // ⌘1–⌘6 focus dock by zone index
      if (e.key >= "1" && e.key <= "6" && !e.altKey && !e.shiftKey) {
        const idx = Number(e.key) - 1;
        if (docks[idx]) {
          e.preventDefault();
          focusSession(docks[idx]);
        }
        return;
      }

      // ⌘⌥← / ⌘⌥→ cycle docks
      if (e.altKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
        if (docks.length < 2 || !activeSessionId) return;
        e.preventDefault();
        const i = docks.indexOf(activeSessionId);
        if (i < 0) return;
        const next =
          e.key === "ArrowLeft"
            ? docks[(i - 1 + docks.length) % docks.length]
            : docks[(i + 1) % docks.length];
        focusSession(next);
        return;
      }

      // ⌘\ toggle multi-dock
      if (e.key === "\\") {
        e.preventDefault();
        if (maxDocks < 2) return;
        void openBeside();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [commandVisible, docks, activeSessionId, maxDocks, openBeside, focusSession]);

  async function ensureSession(): Promise<string> {
    // Prefer the active tab only when its kind matches Builds/Chats mode.
    // Otherwise a build tab left open would answer "chat" prompts as kind=build.
    if (activeSessionId) {
      const fromList = sessions.find((s) => s.id === activeSessionId);
      let kind = fromList?.kind;
      if (!kind) {
        try {
          const loaded = await api.sessionInspect(activeSessionId);
          kind = loaded.kind;
        } catch {
          // Missing/deleted session (e.g. cleaned test garbage) — create fresh.
          kind = undefined;
        }
      }
      if (kind === workspaceMode) {
        return activeSessionId;
      }
    }
    // Reuse any already-open tab of the right kind.
    const openMatch = findTabOfKind(tabs, workspaceMode);
    if (openMatch) {
      await focusSession(openMatch.id);
      return openMatch.id;
    }
    const s = await createSession(workspaceMode);
    if (!s) throw new Error("session creation cancelled");
    return s.id;
  }

  const openSessionContextMenu = useCallback(
    (sessionId: string, x: number, y: number) => {
      const current = sessions.find((s) => s.id === sessionId);
      const isArchived = Boolean(
        current?.archived ??
          visibleLanes.find((lane) => lane.id === sessionId)?.archived,
      );
      const isBuild =
        (current?.kind ?? workspaceMode) === "build";
      setCtxMenu({
        x,
        y,
        items: [
          {
            type: "item",
            id: "rename",
            label: "Rename…",
            onClick: () => {
              void (async () => {
                const next = window.prompt(
                  "Rename session",
                  current?.title ?? "",
                );
                if (next == null || !next.trim()) return;
                const updated = await api.sessionRename(
                  sessionId,
                  next.trim(),
                );
                patchTab(sessionId, (t) => ({ ...t, title: updated.title }));
                setSessions(await api.sessionListByKind(workspaceMode, false));
              })();
            },
          },
          {
            type: "item",
            id: "beside",
            label: splitOk
              ? "Open beside"
              : `Open beside (widen to ≥${SPLIT_MIN_WIDTH}px)`,
            disabled: !splitOk,
            onClick: () => {
              void openBeside(sessionId);
            },
          },
          ...(isBuild && !isArchived
            ? ([
                {
                  type: "item" as const,
                  id: "cwd",
                  label: "Set working directory…",
                  onClick: () => {
                    void setWorkingDirectory(sessionId);
                  },
                },
              ] as const)
            : []),
          {
            type: "item",
            id: "resume",
            label: "Resume (load history)",
            disabled: isArchived,
            onClick: () => {
              void (async () => {
                try {
                  const s = await api.sessionInspect(sessionId);
                  await openTab(s, true);
                  setSessions(
                    await api.sessionListByKind(workspaceMode, false),
                  );
                } catch (e) {
                  console.warn(e);
                }
              })();
            },
          },
          {
            type: "item",
            id: "fork",
            label: "Fork",
            onClick: () => {
              void (async () => {
                const f = await api.sessionFork(sessionId);
                // Fork: open new id with history copy from source tab + disk.
                await openTab(f, true);
                const src = tabs.find((t) => t.id === sessionId);
                if (src && src.transcript.length > 0) {
                  patchTab(f.id, (t) => ({
                    ...t,
                    transcript:
                      t.transcript.length >= src.transcript.length
                        ? t.transcript
                        : [...src.transcript],
                    title: f.title,
                  }));
                }
                setSessions(
                  await api.sessionListByKind(workspaceMode, false),
                );
              })();
            },
          },
          {
            type: "item",
            id: "rewind-conv",
            label: "Rewind chat only",
            disabled: isArchived,
            onClick: () => {
              void (async () => {
                const tab = tabs.find((t) => t.id === sessionId);
                const keep = Math.max(0, (tab?.transcript.length ?? 1) - 1);
                await api.sessionRewind(sessionId, keep, "conversation");
                const list = await api.sessionListByKind(workspaceMode, false);
                setSessions(list);
                const summary = list.find((s) => s.id === sessionId);
                if (summary) await openTab(summary, true);
              })();
            },
          },
          {
            type: "item",
            id: "rewind-files",
            label: "Rewind files only (agent edits)",
            disabled: isArchived,
            onClick: () => {
              void (async () => {
                const tab = tabs.find((t) => t.id === sessionId);
                const keep = tab?.transcript.length ?? 0;
                await api.sessionRewind(sessionId, keep, "files");
                setGitDiff("(files restored from pre-edit snapshots)");
                setRightTab("git");
              })();
            },
          },
          {
            type: "item",
            id: "rewind-all",
            label: "Rewind chat + files",
            disabled: isArchived,
            onClick: () => {
              void (async () => {
                const tab = tabs.find((t) => t.id === sessionId);
                const keep = Math.max(0, (tab?.transcript.length ?? 1) - 1);
                await api.sessionRewind(sessionId, keep, "all");
                const list = await api.sessionListByKind(workspaceMode, false);
                setSessions(list);
                const summary = list.find((s) => s.id === sessionId);
                if (summary) await openTab(summary, true);
                setGitDiff("(chat + files rewound)");
              })();
            },
          },
          {
            type: "item",
            id: "compact",
            label: "Compact server context",
            disabled: isArchived,
            onClick: () => {
              void (async () => {
                await api.sessionCompact(sessionId);
                try {
                  const entries = await api.sessionTranscript(sessionId);
                  patchTab(sessionId, (t) => ({
                    ...t,
                    transcript: entriesToTranscriptItems(entries),
                  }));
                } catch {
                  /* keep local view */
                }
              })();
            },
          },
          { type: "separator" },
          {
            type: "item",
            id: "archive",
            label: isArchived ? "Restore Lane" : "Archive",
            onClick: () => {
              void (async () => {
                const updated = await api.sessionArchive(sessionId, !isArchived);
                if (isArchived) {
                  await openTab(updated, true);
                } else {
                  closeTab(sessionId);
                }
                setSessions(
                  await api.sessionListByKind(workspaceMode, false),
                );
              })();
            },
          },
          {
            type: "item",
            id: "delete",
            label: "Delete permanently…",
            danger: true,
            onClick: () => {
              void (async () => {
                if (
                  !window.confirm(
                    "Delete this session permanently? Transcript is removed from disk.",
                  )
                ) {
                  return;
                }
                await api.sessionDelete(sessionId);
                closeTab(sessionId);
                setSessions(
                  await api.sessionListByKind(workspaceMode, false),
                );
              })();
            },
          },
          { type: "separator" },
          {
            type: "item",
            id: "browse",
            label: "Browse all Lanes…",
            onClick: () => setSessionBrowserOpen(true),
          },
        ],
      });
    },
    [
      sessions,
      visibleLanes,
      tabs,
      workspaceMode,
      openTab,
      closeTab,
      patchTab,
      setWorkingDirectory,
      splitOk,
      openBeside,
    ],
  );

  async function replaceQueue(
    sessionId: string,
    // A mutation that reports the revision it produced is ordered against the
    // event stream; one that does not still applies on request order alone.
    mutation: () => Promise<PromptQueueEntry[] | PromptQueueSnapshot>,
  ) {
    try {
      await syncQueue(sessionId, mutation);
    } catch (error) {
      try {
        await syncQueue(sessionId, () => api.sessionQueueList(sessionId));
      } catch {
        // Preserve the current UI queue if the bridge itself is unavailable.
      }
      throw error;
    }
  }

  async function drainNextQueuedPrompt(sessionId: string) {
    if (queueDrainsRef.current.has(sessionId)) return;
    queueDrainsRef.current.add(sessionId);
    let pending: { reservation?: string | null; entries: PromptQueueEntry[] } | null =
      null;
    try {
      const requestVersion = invalidateQueue(sessionId);
      const result = await api.sessionQueueTakeNext(sessionId);
      if (isCurrentQueueRequest(sessionId, requestVersion)) {
        dispatchQueue({
          type: "replace",
          sessionId,
          entries: result.entries,
        });
      }
      const batch = result.batch;
      if (batch?.text.trim()) {
        // The drain removed these entries and reserved the turn slot for
        // them. Until the turn actually starts they exist only here, so
        // anything that stops us short has to hand them back.
        pending = { reservation: result.reservation, entries: batch.entries };
        await sendPrompt(batch.text, {
          fromQueue: true,
          sessionId,
          reservation: result.reservation,
        });
        pending = null;
      } else if (result.reservation) {
        // Nothing to send, but the slot was claimed: release it.
        pending = { reservation: result.reservation, entries: [] };
      }
    } catch (error) {
      console.warn("prompt queue drain failed", error);
    } finally {
      if (pending) {
        try {
          const entries = await api.sessionQueueRestoreDrain(
            sessionId,
            pending.reservation,
            pending.entries,
          );
          dispatchQueue({ type: "replace", sessionId, entries });
        } catch (restoreError) {
          console.error(
            "failed to restore a drained prompt queue batch",
            restoreError,
          );
        }
      }
      queueDrainsRef.current.delete(sessionId);
    }
  }

  async function sendPrompt(
    text?: string,
    opts?: {
      steer?: boolean;
      runNext?: boolean;
      fromQueue?: boolean;
      sessionId?: string;
      /** Turn slot a queue drain already claimed for this prompt. */
      reservation?: string | null;
    },
  ) {
    const prompt = (text ?? composer).trim();
    if (!prompt) return;
    const targetSessionId = opts?.sessionId ?? activeSessionId;
    if (targetSessionId && archivedLaneIds.has(targetSessionId)) {
      const message =
        "Archived Lanes are inspection-only. Restore this Lane before starting or steering work.";
      if (opts?.fromQueue) throw new Error(message);
      patchTab(targetSessionId, (tab) => ({
        ...tab,
        activity: errorActivity(message),
      }));
      return;
    }
    if (
      targetSessionId &&
      (laneScopePendingId === targetSessionId || laneScopeBlocked?.id === targetSessionId)
    ) {
      const message =
        laneScopeBlocked?.id === targetSessionId
          ? laneScopeBlocked.message
          : "Wait for the selected Lane workspace to finish switching.";
      if (opts?.fromQueue) throw new Error(message);
      patchTab(targetSessionId, (tab) => ({
        ...tab,
        activity: errorActivity(message),
      }));
      return;
    }
    const fromComposer = text === undefined;
    if (fromComposer) {
      clearComposerFor(activeSessionId);
    }
    if (fromComposer && executionTarget === "remote") {
      const target = remoteSessions.find(
        (session) => session.sessionId === remoteTargetSessionId,
      );
      const reportRemoteError = (message: string) => {
        if (activeSessionId) {
          patchTab(activeSessionId, (tab) => ({
            ...tab,
            activity: errorActivity(message),
          }));
        } else {
          setRunsError(message);
        }
      };
      if (!target) {
        restoreComposer(prompt, activeSessionId);
        reportRemoteError("Choose or create a remote execution session first.");
        return;
      }
      if (prompt.startsWith("/")) {
        restoreComposer(prompt, activeSessionId);
        reportRemoteError("Slash commands run against local sessions; send this as a normal remote prompt.");
        return;
      }
      try {
        const submission = await api.remoteServiceTaskSubmit(
          target.sessionId,
          target.workspace,
          prompt,
          "shared",
          true,
        );
        await refreshRuns();
        if (activeSessionId) {
          patchTab(activeSessionId, (tab) => ({
            ...tab,
            activity: {
              ...tab.activity,
              detail: `Remote run ${submission.runId} submitted · open Tasks to monitor`,
              lastEventAt: Date.now(),
            },
            transcript: [
              ...tab.transcript,
              { kind: "user", text: prompt },
              {
                kind: "assistant",
                text: remoteSubmissionMessage(target, submission),
              },
            ],
          }));
        }
        setRightTab("tasks");
      } catch (error) {
        restoreComposer(prompt, activeSessionId);
        reportRemoteError(`Remote submission failed: ${String(error)}`);
      }
      return;
    }
    let id: string;
    try {
      id = opts?.sessionId ?? (await ensureSession());
    } catch (e) {
      console.warn(e);
      // Restore draft if session creation failed after we cleared it
      if (fromComposer) restoreComposer(prompt, activeSessionId);
      return;
    }
    // After ensureSession, focus may have moved to a new id — clear that draft too
    if (fromComposer) {
      clearComposerFor(id, activeSessionId);
    }

    const tabBusy = tabs.find((t) => t.id === id)?.busy;
    if (tabBusy && opts?.steer) {
      try {
        const requestVersion = invalidateQueue(id);
        const receipt = await api.sessionSteer(id, prompt);
        if (isCurrentQueueRequest(id, requestVersion)) {
          dispatchQueue({
            type: "replace",
            sessionId: id,
            entries: receipt.entries,
          });
        }
        patchTab(id, (tab) => ({
          ...tab,
          activity: {
            ...tab.activity,
            detail:
              receipt.disposition === "pending"
                ? "Steering at next safe step"
                : "Steering preserved to run next",
            lastEventAt: Date.now(),
          },
        }));
      } catch (error) {
        if (fromComposer) restoreComposer(prompt, id);
        patchTab(id, (tab) => ({
          ...tab,
          activity: errorActivity(String(error)),
        }));
      }
      return;
    }
    if (tabBusy && opts?.runNext) {
      try {
        const requestVersion = invalidateQueue(id);
        const added = await api.sessionQueueAdd(id, prompt, false);
        const entry = added[added.length - 1];
        if (!entry) throw new Error("Bridge did not queue the prompt");
        const result = await api.sessionQueueRunNext(
          id,
          entry.id,
          entry.version,
        );
        if (isCurrentQueueRequest(id, requestVersion)) {
          dispatchQueue({
            type: "replace",
            sessionId: id,
            entries: result.entries,
          });
        }
        patchTab(id, (tab) => ({
          ...tab,
          activity: {
            ...tab.activity,
            detail: "Stopping current turn · prompt will run next",
            lastEventAt: Date.now(),
          },
          transcript: [
            ...tab.transcript,
            {
              kind: "thought" as const,
              text: `Run next: ${prompt.slice(0, 120)}${prompt.length > 120 ? "…" : ""}`,
            },
          ],
        }));
      } catch (error) {
        if (fromComposer) restoreComposer(prompt, id);
        patchTab(id, (tab) => ({
          ...tab,
          activity: errorActivity(String(error)),
        }));
      }
      return;
    }
    if (tabBusy && !opts?.fromQueue) {
      let nextLen = 0;
      try {
        const entries = await syncQueue(id, () =>
          api.sessionQueueAdd(id, prompt, false),
        );
        nextLen = entries.length;
      } catch (error) {
        if (fromComposer) restoreComposer(prompt, id);
        patchTab(id, (tab) => ({
          ...tab,
          activity: errorActivity(String(error)),
        }));
        return;
      }
      patchTab(id, (t) => ({
        ...t,
        activity: {
          ...t.activity,
          detail: `Queued (${nextLen})`,
          lastEventAt: Date.now(),
        },
        transcript: [
          ...t.transcript,
          {
            kind: "thought" as const,
            text: `Queued while turn runs: ${prompt.slice(0, 120)}${prompt.length > 120 ? "…" : ""}`,
          },
        ],
      }));
      return;
    }

    patchTab(id, (t) => ({
      ...t,
      busy: true,
      completionEvidence: null,
      completionTurnId: null,
      activity: queuedActivity(),
      title:
        t.title === "New session" || t.title === "New chat"
          ? prompt.slice(0, 48)
          : t.title,
      transcript: [...t.transcript, { kind: "user", text: prompt }],
    }));
    try {
      if (!opts?.fromQueue && prompt === "/compact") {
        await api.sessionCompact(id);
        // Compact only shrinks the server context window — rehydrate full
        // local history so nothing appears deleted in the UI.
        try {
          const entries = await api.sessionTranscript(id);
          patchTab(id, (t) => ({
            ...t,
            busy: false,
            activity: doneActivity(false),
            transcript: entriesToTranscriptItems(entries),
          }));
        } catch {
          patchTab(id, (t) => ({
            ...t,
            busy: false,
            activity: doneActivity(false),
            transcript: [
              ...t.transcript,
              {
                kind: "assistant",
                text: "Context compacted for the server. Full local history is retained.",
              },
            ],
          }));
        }
        return;
      }
      // #148: fork / rename / export / cd
      if (!opts?.fromQueue && (prompt === "/fork" || prompt.startsWith("/fork "))) {
        try {
          const f = await api.sessionFork(id);
          await openTab(f, true);
          patchTab(id, (t) => ({
            ...t,
            busy: false,
            activity: idleActivity(),
            transcript: t.transcript.filter(
              (x) => !(x.kind === "user" && x.text === prompt),
            ),
          }));
          await refreshSessions();
        } catch (e) {
          patchTab(id, (t) => ({
            ...t,
            busy: false,
            activity: errorActivity(String(e)),
          }));
        }
        return;
      }
      if (!opts?.fromQueue && prompt.startsWith("/rename ")) {
        const title = prompt.slice("/rename ".length).trim();
        try {
          if (!title) throw new Error("Usage: /rename <title>");
          await api.sessionRename(id, title);
          patchTab(id, (t) => ({
            ...t,
            title,
            busy: false,
            activity: idleActivity(),
            transcript: [
              ...t.transcript.filter(
                (x) => !(x.kind === "user" && x.text === prompt),
              ),
              { kind: "assistant", text: `Renamed session to “${title}”.` },
            ],
          }));
          await refreshSessions();
        } catch (e) {
          patchTab(id, (t) => ({
            ...t,
            busy: false,
            activity: errorActivity(String(e)),
          }));
        }
        return;
      }
      if (!opts?.fromQueue && (prompt === "/export" || prompt.startsWith("/export "))) {
        try {
          const text = await api.exportTranscript(id);
          await navigator.clipboard.writeText(text);
          patchTab(id, (t) => ({
            ...t,
            busy: false,
            activity: idleActivity(),
            transcript: [
              ...t.transcript.filter(
                (x) => !(x.kind === "user" && x.text === prompt),
              ),
              {
                kind: "assistant",
                text: `Exported transcript (${text.length} chars) to clipboard.`,
              },
            ],
          }));
        } catch (e) {
          patchTab(id, (t) => ({
            ...t,
            busy: false,
            activity: errorActivity(String(e)),
          }));
        }
        return;
      }
      if (!opts?.fromQueue && (prompt.startsWith("/cd ") || prompt === "/cd")) {
        const path = prompt === "/cd" ? "" : prompt.slice("/cd ".length).trim();
        try {
          if (!path) throw new Error("Usage: /cd <path>");
          await api.setProjectCwd(path);
          try {
            await api.sessionSetCwd(id, path);
          } catch {
            /* session cwd optional */
          }
          await refreshChrome();
          patchTab(id, (t) => ({
            ...t,
            busy: false,
            activity: idleActivity(),
            transcript: [
              ...t.transcript.filter(
                (x) => !(x.kind === "user" && x.text === prompt),
              ),
              { kind: "assistant", text: `Working directory → ${path}` },
            ],
          }));
        } catch (e) {
          patchTab(id, (t) => ({
            ...t,
            busy: false,
            activity: errorActivity(String(e)),
          }));
        }
        return;
      }
      // /resume → session browser; /continue → most recently updated other session (#38).
      if (!opts?.fromQueue && prompt === "/resume") {
        patchTab(id, (t) => ({
          ...t,
          busy: false,
          activity: idleActivity(),
          transcript: t.transcript.filter(
            (x) => !(x.kind === "user" && x.text === prompt),
          ),
        }));
        setSessionBrowserOpen(true);
        return;
      }
      if (!opts?.fromQueue && prompt === "/continue") {
        try {
          const list = await api.sessionListByKind(workspaceMode, false);
          const sorted = [...list].sort(
            (a, b) =>
              new Date(b.updated_at).getTime() -
              new Date(a.updated_at).getTime(),
          );
          const target = sorted.find((s) => s.id !== id) ?? null;
          if (!target) {
            patchTab(id, (t) => ({
              ...t,
              busy: false,
              activity: idleActivity(),
              transcript: [
                ...t.transcript.filter(
                  (x) => !(x.kind === "user" && x.text === prompt),
                ),
                {
                  kind: "assistant",
                  text: "No other session to continue. Use /resume to browse history, or Fork from the tab menu.",
                },
              ],
            }));
            return;
          }
          // Drop the slash echo from the previous tab.
          patchTab(id, (t) => ({
            ...t,
            busy: false,
            activity: idleActivity(),
            transcript: t.transcript.filter(
              (x) => !(x.kind === "user" && x.text === prompt),
            ),
          }));
          await openTab(target, true);
          patchTab(target.id, (t) => ({
            ...t,
            busy: false,
            activity: idleActivity(),
            transcript: [
              ...t.transcript,
              {
                kind: "assistant",
                text: `Continued “${target.title || target.id.slice(0, 8)}”. Send a prompt to keep going.`,
              },
            ],
          }));
        } catch (e) {
          patchTab(id, (t) => ({
            ...t,
            busy: false,
            activity: errorActivity(String(e)),
          }));
        }
        return;
      }
      const reply = await api.sessionPrompt(id, prompt, opts?.reservation);
      // Prefer durable transcript (includes tool rows) over pure event state.
      // Events may lag or miss tool cards; disk is the source of truth after the turn.
      try {
        const entries = await api.sessionTranscript(id);
        if (entries.length > 0) {
          patchTab(id, (t) => ({
            ...t,
            busy: false,
            activity: doneActivity(false),
            transcript: entriesToTranscriptItems(entries),
          }));
        } else {
          patchTab(id, (t) => ({
            ...t,
            busy: false,
            activity: doneActivity(false),
            transcript: finalizeTurnTranscript(t.transcript, reply),
          }));
        }
      } catch {
        patchTab(id, (t) => ({
          ...t,
          busy: false,
          activity: doneActivity(false),
          transcript: finalizeTurnTranscript(t.transcript, reply),
        }));
      }
      setSubagents(await api.subagentsList());
      setBgTasks(await api.backgroundTasks());
      await refreshChrome();
      await refreshSessions();
    } catch (e) {
      patchTab(id, (t) => ({
        ...t,
        busy: false,
        activity: errorActivity(String(e)),
        transcript: [
          ...t.transcript,
          { kind: "error", text: String(e) },
        ],
      }));
      // Drained batches have already left the queue. Rethrow so the drain
      // path keeps `pending` and restores them.
      if (opts?.fromQueue || opts?.reservation) {
        throw e;
      }
    } finally {
      setTimeout(() => void drainNextQueuedPrompt(id), 0);
    }
  }

  async function loadRight(tab: RightTab) {
    setRightTab(tab);
    const needsWorkspaceScope = ["files", "git", "mcp", "rules"].includes(tab);
    if (needsWorkspaceScope && laneWorkspaceInteractionBlocked) {
      setFiles([]);
      setFuzzyHits([]);
      setGitStatus("");
      setGitDiff("");
      setWorktrees("");
      setMcp([]);
      setMcpDoctor([]);
      setRules([]);
      panelLoadRequests.current[tab] = (panelLoadRequests.current[tab] ?? 0) + 1;
      setPanelLoads((current) => ({ ...current, [tab]: { loading: false, error: null } }));
      return;
    }
    const request = (panelLoadRequests.current[tab] ?? 0) + 1;
    panelLoadRequests.current[tab] = request;
    const settle = (load: PanelLoad) => {
      if (panelLoadRequests.current[tab] !== request) return;
      setPanelLoads((current) => ({ ...current, [tab]: load }));
    };
    settle({ loading: true, error: null });
    try {
      if (tab === "files") setFiles(await api.fileTree());
      if (tab === "git") {
        setGitStatus(await api.gitStatus());
        setGitDiff(await api.gitDiff());
        setWorktrees(await api.listWorktrees());
      }
      if (tab === "mcp") {
        setMcp(await api.mcpList());
        setMcpDoctor(await api.mcpDoctor());
      }
      if (tab === "plugins") setPlugins(await api.pluginsList());
      if (tab === "skills") setSkills(await api.skillsList());
      if (tab === "agents") await refreshPersistentAgents();
      if (tab === "work") await workBoard.observe();
      if (tab === "tasks") {
        setSubagents(await api.subagentsList());
        setBgTasks(await api.backgroundTasks());
        await refreshRuns();
      }
      if (tab === "rules") setRules(await api.projectRules());
      settle({ loading: false, error: null });
    } catch (e) {
      console.warn(e);
      settle({ loading: false, error: String(e) });
    }
  }

  const rightTabNeedsWorkspaceScope = ["files", "git", "mcp", "rules"].includes(
    rightTab,
  );
  const rightTabWorkspaceUnavailable =
    rightTabNeedsWorkspaceScope && laneWorkspaceInteractionBlocked;

  useEffect(() => {
    if (!workspaceRestored || (!activeSessionId && !selectedRemoteLane)) return;
    void loadRight(rightTab);
    // Refresh workspace-scoped panels only after Lane promotion settles.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSessionId, laneWorkspaceInteractionBlocked, selectedRemoteLane?.id, selectedRemoteLane?.cwd, workspaceRestored]);

  const openPersistentAgentSession = useCallback(
    async (agent: PersistentAgent) => {
      if (remoteServiceStatus.connected) {
        setPersistentAgentsError(
          "Remote sessions are operated through the service; they are not opened as local desktop tabs.",
        );
        return;
      }
      try {
        const session = await api.sessionInspect(agent.sessionId);
        setWorkspaceMode("build");
        await openTab(session, true);
        setDestination("work");
      } catch (error) {
        setPersistentAgentsError(`Could not open agent session: ${String(error)}`);
      }
    },
    [openTab, remoteServiceStatus.connected],
  );

  const resumePersistentAgent = useCallback(
    async (agent: PersistentAgent, prompt: string) => {
      const response = await api.persistentAgentResume(
        agent.sessionId,
        prompt,
        undefined,
        crypto.randomUUID(),
      );
      try {
        const session = await api.sessionInspect(agent.sessionId);
        await openTab(session, true);
      } catch {
        /* The event stream still updates an already-open tab. */
      }
      await refreshPersistentAgents();
      await refreshChrome();
      return response;
    },
    [openTab, refreshChrome, refreshPersistentAgents, remoteServiceStatus.connected],
  );

  async function onFuzzy(q: string) {
    setFuzzy(q);
    if (!q) {
      setFuzzyHits([]);
      return;
    }
    try {
      setFuzzyHits(await api.fuzzyOpen(q));
    } catch {
      setFuzzyHits([]);
    }
  }

  // A missing status is rendered as an offline/no-project state elsewhere;
  // it must not leave the launch splash blocking every control forever.
  const splashReady = workspaceRestored;

  return {
    status,
    auth,
    setAuth,
    sessions,
    setSessions,
    tabs,
    activeLaneId,
    activeSessionId,
    setActiveSessionId,
    laneScopePendingId,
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
    setRightTab,
    files,
    fuzzy,
    fuzzyHits,
    gitStatus,
    setGitStatus,
    gitDiff,
    setGitDiff,
    worktrees,
    setWorktrees,
    wtPath,
    setWtPath,
    wtBranch,
    setWtBranch,
    wtBusy,
    setWtBusy,
    mcp,
    setMcp,
    mcpDoctor,
    setMcpDoctor,
    mcpTrustPrompt,
    setMcpTrustPrompt,
    plugins,
    setPlugins,
    skills,
    subagents,
    setSubagents,
    bgTasks,
    setBgTasks,
    runs,
    runsSessionId,
    runsError,
    runsBusy,
    runsWatching,
    setRunsWatching,
    workRevealRequest,
    setWorkRevealRequest,
    reveal,
    setReveal,
    revealSequence,
    persistentAgentsBusy,
    persistentAgentsError,
    remoteServiceStatus,
    persistentAgents,
    remoteSessions,
    remoteTargetSessionId,
    setRemoteTargetSessionId,
    executionTarget,
    setExecutionTarget,
    remoteRunRecoveryErrors,
    hooksPreview,
    setHooksPreview,
    rules,
    product,
    showTerm,
    setShowTerm,
    termEverOpened,
    setTermEverOpened,
    termPeek,
    setTermPeek,
    toolShell,
    setToolShell,
    aboutOpen,
    setAboutOpen,
    settingsOpen,
    setSettingsOpen,
    workspaceRestored,
    sessionBrowserOpen,
    setSessionBrowserOpen,
    setCommandOpen,
    commandVisible,
    searchOpen,
    setSearchOpen,
    helpOpen,
    setHelpOpen,
    docks,
    setDocks,
    sidebarCollapsed,
    setSidebarCollapsed,
    rightbarCollapsed,
    setRightbarCollapsed,
    liveHidden,
    setLiveHidden,
    stageRef,
    layoutDensity,
    maxDocks,
    splitOk,
    workspaceMode,
    setWorkspaceMode,
    setComputerOpen,
    computerRunState,
    setComputerRunState,
    refreshRuns,
    refreshPersistentAgents,
    connectRemoteService,
    disconnectRemoteService,
    createRemoteSession,
    activeTab,
    busy,
    plan,
    anyBusy,
    activity,
    activeSummary,
    remoteLanes,
    visibleLanes,
    activeLane,
    archivedLaneIds,
    activeLaneArchived,
    laneWorkspaceInteractionBlocked,
    computerCockpitVisible,
    selectedRemoteLane,
    activeContextAgentId,
    focusedLaneScope,
    runScope,
    workBoardScope,
    handoffScope,
    routineBoard,
    selectedRoutineId,
    workBoard,
    workItems,
    selectedWorkId,
    workSnapshot,
    workError,
    workBusy,
    workTraversal,
    workScope,
    mutateWork,
    mutateRoutine,
    permissionScope,
    effortOptions,
    currentEffort,
    currentModelInfo,
    activeIsBuild,
    activeCwd,
    patchTab,
    openTab,
    undockSession,
    focusSession,
    closeTab,
    hideLiveRail,
    refreshSessions,
    restoreLane,
    handleSessionBrowserOpen,
    handleSessionBrowserChanged,
    refreshChrome,
    openProject,
    setWorkingDirectory,
    createSession,
    openBeside,
    openSessionContextMenu,
    replaceQueue,
    drainNextQueuedPrompt,
    sendPrompt,
    loadRight,
    rightTabWorkspaceUnavailable,
    openPersistentAgentSession,
    resumePersistentAgent,
    onFuzzy,
    splashReady,
    composer,
    updateComposer,
    composerExpanded,
    setComposerExpanded,
    promptQueues,
    dispatchQueue,
    invalidateQueue,
    isCurrentQueueRequest,
    queueFor,
    queueRevision,
    refreshRoutines,
    // Read by useLaneWorkspaceValue
    lanesLoad,
    laneRuns,
    destination,
    setDestination,
    setRemoteServiceStatus,
    pickWorkingDirectory,
    // Read by RightPanel
    panelLoads,
  };
}

export type ShellController = ReturnType<typeof useShellController>;
