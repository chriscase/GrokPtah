import { useEffect, useMemo, useState } from "react";
import { api } from "./api";
import type { DurableRun, PersistentAgent, RemoteServiceStatus } from "./protocol";
import { loadPublicRemoteRunsForRefresh } from "./publicRun";
import { workBoardScopeKey, type WorkBoardScope } from "./workBoardController";

export type CommandAgent = Pick<PersistentAgent,
  "agentId" | "displayName" | "role" | "state" | "updatedAt" | "continuationOrdinal"
>;
export type CommandRun = Pick<DurableRun, "runId" | "state" | "updatedAt">;

type Snapshot<T> = { rows: T[]; message?: string };
const pending = { rows: [], message: "Loading…" };

// Read on entry or explicit refresh. Do not subscribe, change targets, start a
// Run, or let an unavailable service quietly fall back to the desktop host.
export function useCommandSnapshot(scope: WorkBoardScope, service?: RemoteServiceStatus) {
  const [revision, setRevision] = useState(0);
  const { sessionId, workspace, remote, remoteConnected, remoteLanePresent } = scope;
  const key = workBoardScopeKey(scope);
  const { connected, connectionState } = service ?? {};
  const request = useMemo(() => ({}), [
    key, remoteConnected, remoteLanePresent, service?.connected, service?.baseUrl,
    service?.connectionState, revision,
  ]);
  const [agents, setAgents] = useState<{ request: object; data: Snapshot<CommandAgent> }>();
  const [runs, setRuns] = useState<{ request: object; data: Snapshot<CommandRun> }>();
  useEffect(() => {
    if (connected === undefined) return;
    let current = true;
    const roster = (data: Snapshot<CommandAgent>) => {
      if (current) setAgents({ request, data });
    };
    const history = (data: Snapshot<CommandRun>) => {
      if (current) setRuns({ request, data });
    };
    if (connectionState === "error" || connectionState === "reconnecting") {
      roster({ rows: [], message: "Service unavailable. Check the connection in Agents." });
      history({ rows: [], message: "Run history unavailable." });
      return;
    }
    void api.persistentAgentList().then((list) => {
      const rows = list.map(({ agentId, displayName, role, state, updatedAt, continuationOrdinal }) =>
        ({ agentId, displayName, role, state, updatedAt, continuationOrdinal }));
      roster({ rows });
    }).catch(() => roster({ rows: [], message: "Could not load the agent roster." }));

    if (!sessionId || !workspace || (remote && (!remoteConnected || !remoteLanePresent))) {
      history({ rows: [], message: "Choose a Lane with a workspace to see Runs." });
    } else if (remote !== connected) {
      history({ rows: [], message: "The inspector uses a different runtime. Select its Lane to see Runs here." });
    } else {
      const read = remote
        ? loadPublicRemoteRunsForRefresh({ sessionId, workspace, list: api.remoteServicePublicRunList })
            .then((result) => result.runs)
        : api.runList(sessionId);
      void read.then((list) => {
        const rows = list
          .filter((run) => run.sessionId === sessionId && run.workspace === workspace)
          .map(({ runId, state, updatedAt }) => ({ runId, state, updatedAt }));
        history({ rows });
      }).catch(() => history({ rows: [], message: "Could not load Run history." }));
    }
    return () => { current = false; };
  }, [request, remote, remoteConnected, remoteLanePresent, connected, connectionState, sessionId, workspace]);

  return {
    agents: agents?.request === request ? agents.data : pending,
    runs: runs?.request === request ? runs.data : pending,
    refresh: () => setRevision((n) => n + 1),
  };
}
