import { useEffect, useMemo, useRef } from "react";
import { api } from "../lib/api";
import type { LaneSummary } from "../lib/protocol";
import { remotePublicRunScopeKey } from "../lib/publicRun";
import type { LaneSignals, LaneWorkspace } from "./LaneWorkspaceContext";
import type { ShellController } from "./useShellController";

const NO_SIGNALS: LaneSignals = {
  latestRunState: null,
  queuedPosition: null,
  pendingApprovals: 0,
  hasVerifiedCheckpoint: false,
  streamStale: false,
  busy: false,
};

function signalsByLane(shell: ShellController): Record<string, LaneSignals> {
  const { remoteTargetSessionId, runsSessionId } = shell;
  const byLane: Record<string, LaneSignals> = {};

  for (const lane of shell.visibleLanes) {
    const tab = shell.tabs.find(({ id }) => id === lane.id);
    const remote = shell.remoteSessions.find(({ sessionId }) => sessionId === lane.id);
    const busy = tab?.busy ?? remote?.busy ?? false;

    let run = shell.laneRuns[lane.id] ?? null;
    if (remote && runsSessionId === remotePublicRunScopeKey(remote.sessionId, remote.workspace)) {
      for (const candidate of shell.runs) {
        if (!run || Date.parse(candidate.createdAt) > Date.parse(run.createdAt)) run = candidate;
      }
    }
    const live = run?.state === "running" || run?.state === "queued";

    byLane[lane.id] = {
      // The Run poll lags a turn that has just started.
      latestRunState: busy && !live ? "running" : (run?.state ?? null),
      queuedPosition: run?.state === "queued" ? (run.queuePosition ?? null) : null,
      pendingApprovals: shell.permissionQueue.filter(
        ({ session_id }) => session_id === lane.id,
      ).length,
      hasVerifiedCheckpoint: shell.persistentAgents.some(
        (agent) =>
          Boolean(agent.latestCheckpointId) && (agent.lastLaneId ?? agent.sessionId) === lane.id,
      ),
      streamStale:
        lane.id === remoteTargetSessionId &&
        Object.keys(shell.remoteRunRecoveryErrors).length > 0,
      busy,
    };
  }
  return byLane;
}

/** Runs `action`, turning its raw rejection into a user-safe one. */
async function safely<T>(
  message: string | ((cause: unknown) => string),
  action: () => Promise<T>,
): Promise<T> {
  try {
    return await action();
  } catch (cause) {
    throw new Error(typeof message === "string" ? message : message(cause), { cause });
  }
}

/** Builds the `useLaneWorkspace()` value from the shell's state. */
export function useLaneWorkspaceValue(shell: ShellController): LaneWorkspace {
  const {
    visibleLanes,
    lanesLoad,
    persistentAgents,
    remoteServiceStatus,
    activeLaneId,
    activeLane,
    focusedLaneScope,
    laneScopePendingId,
    laneScopeBlocked,
    workspaceRestored,
    refreshPersistentAgents,
  } = shell;

  // Actions outlive the render that created them, so they read the newest one.
  const latest = useRef(shell);
  useEffect(() => {
    latest.current = shell;
  });

  // Agent names are needed before anyone opens the Agents panel.
  const rosterRequested = useRef(false);
  useEffect(() => {
    if (!workspaceRestored || rosterRequested.current) return;
    rosterRequested.current = true;
    void refreshPersistentAgents();
  }, [workspaceRestored, refreshPersistentAgents]);

  const agentsById = useMemo(
    () => Object.fromEntries(persistentAgents.map((agent) => [agent.agentId, agent])),
    [persistentAgents],
  );

  // Tabs change on every streamed token. Consumers only re-render when a
  // signal does.
  const signalsKey = JSON.stringify(signalsByLane(shell));
  const signals = useMemo<Record<string, LaneSignals>>(
    () => JSON.parse(signalsKey),
    [signalsKey],
  );

  const actions = useMemo(() => {
    const findLane = (laneId: string): LaneSummary | undefined =>
      latest.current.visibleLanes.find(({ id }) => id === laneId);
    const isServiceOwned = (laneId: string) =>
      (findLane(laneId)?.runtime_target ?? "local_desktop") !== "local_desktop";
    const requireDesktopLane = (laneId: string) => {
      if (isServiceOwned(laneId)) {
        throw new Error("The remote service owns this Lane, so it can't be changed from here.");
      }
    };

    async function focusLane(laneId: string, allowArchived: boolean) {
      const archived = "This Lane is archived. Restore it before opening it.";
      if (!allowArchived && findLane(laneId)?.archived) throw new Error(archived);
      if (latest.current.tabs.some(({ id }) => id === laneId)) {
        const kind = findLane(laneId)?.kind;
        if (kind) latest.current.setWorkspaceMode(kind);
        await latest.current.focusSession(laneId);
        return;
      }
      const summary = await safely("This Lane could not be opened.", () =>
        api.sessionInspect(laneId),
      );
      if (!allowArchived && summary.archived) throw new Error(archived);
      if (summary.kind) latest.current.setWorkspaceMode(summary.kind);
      await latest.current.openTab(summary, true);
    }

    return {
      async refreshLanes() {
        const cause = await latest.current.refreshSessions();
        if (cause) throw new Error("Lanes could not be refreshed.", { cause });
      },
      async openLane(laneId: string) {
        if (isServiceOwned(laneId)) {
          latest.current.setRemoteTargetSessionId(laneId);
          latest.current.setExecutionTarget("remote");
          return;
        }
        await focusLane(laneId, false);
      },
      async inspectLane(laneId: string) {
        requireDesktopLane(laneId);
        await focusLane(laneId, true);
      },
      async archiveLane(laneId: string) {
        requireDesktopLane(laneId);
        await safely(
          (cause) =>
            String(cause).includes("active turn")
              ? "This Lane is still working. Stop it before archiving."
              : "This Lane could not be archived.",
          () => api.sessionArchive(laneId, true),
        );
        latest.current.closeTab(laneId);
        await latest.current.refreshSessions();
      },
      async restoreLane(laneId: string) {
        requireDesktopLane(laneId);
        await safely("This Lane could not be restored.", () =>
          latest.current.restoreLane(laneId),
        );
      },
      async chooseWorkspace(laneId: string) {
        requireDesktopLane(laneId);
        if (findLane(laneId)?.archived) {
          throw new Error("This Lane is archived. Restore it before changing its workspace.");
        }
        const changed = await safely("That folder can't be used for this Lane.", () =>
          latest.current.pickWorkingDirectory(laneId),
        );
        // Activate the new folder, which also clears a blocked workspace.
        if (changed && latest.current.activeLaneId === laneId) {
          await latest.current.focusSession(laneId);
        }
      },
      async reconnectRemote() {
        const { setRemoteServiceStatus } = latest.current;
        const before = latest.current.remoteServiceStatus;
        setRemoteServiceStatus({ ...before, connected: false, connectionState: "reconnecting" });
        try {
          // Any successful call makes the bridge mark the service connected.
          await api.remoteServiceSessionList();
          const status = await api.remoteServiceStatus();
          if (!status.connected) throw new Error("remote service is not connected");
          setRemoteServiceStatus(status);
          await latest.current.refreshPersistentAgents(`service:${status.baseUrl ?? ""}`);
        } catch (cause) {
          setRemoteServiceStatus({
            ...before,
            connected: false,
            connectionState:
              before.connectionState === "disconnected" ? "disconnected" : "error",
            lastError: String(cause),
          });
          throw new Error(
            String(cause).includes("not connected")
              ? "Connect to the service again in the Agents panel."
              : "The service could not be reached.",
            { cause },
          );
        }
      },
      setDestination: (d: Parameters<LaneWorkspace["setDestination"]>[0]) =>
        latest.current.setDestination(d),
    };
  }, []);

  const scopeSwitching = activeLaneId !== null && laneScopePendingId === activeLaneId;
  const scopeBlockedDetail =
    activeLaneId !== null && laneScopeBlocked?.id === activeLaneId
      ? laneScopeBlocked.message
      : null;

  return useMemo(
    () => ({
      lanes: visibleLanes,
      lanesStatus: lanesLoad.status,
      lanesError: lanesLoad.status === "error" ? "Lanes could not be loaded." : null,
      lanesErrorDetail: lanesLoad.detail,
      agentsById,
      remoteStatus: remoteServiceStatus,
      activeLaneId,
      activeLane,
      activeScope: focusedLaneScope,
      scopeSwitching,
      scopeBlockedReason:
        scopeBlockedDetail === null ? null : "This Lane's workspace is unavailable.",
      scopeBlockedDetail,
      signalsFor: (laneId: string) => signals[laneId] ?? NO_SIGNALS,
      ...actions,
    }),
    [
      visibleLanes,
      lanesLoad,
      agentsById,
      remoteServiceStatus,
      activeLaneId,
      activeLane,
      focusedLaneScope,
      scopeSwitching,
      scopeBlockedDetail,
      signals,
      actions,
    ],
  );
}
