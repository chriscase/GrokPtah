import type { CommandHomeProps } from "../src/components/CommandHome";
import { idleActivity, errorActivity } from "../src/lib/activity";
import type { DurableRun, DurableRoutine, PersistentAgent, SessionTab } from "../src/lib/protocol";
import { workListEntryToItem } from "../src/lib/protocol";
import { workBoardScopeKey } from "../src/lib/workBoardController";

// A reproducible, fictional incident. Identifiers are only used for navigation.
const sessionId = "lane-8fa21d31";
const workspace = "/sample/checkout";
const started = "2026-11-12T14:29:00Z";
const updated = "2026-11-12T14:46:00Z";
const scope = { sessionId, workspace, remote: false, remoteConnected: false, remoteLanePresent: true };
const lane: SessionTab = {
  id: sessionId, title: "Checkout latency", cwd: workspace, kind: "build",
  workspaceStatus: "ready", transcript: [], busy: true, unseen: false, needsPermission: false,
  activity: { ...idleActivity(), live: true, phase: "thinking", label: "Thinking" },
  plan: null, completionEvidence: null, completionTurnId: null,
};
export const tabs: SessionTab[] = [
  lane,
  { ...lane, id: "lane-9bd1277c", title: "Release handoff", kind: "chat", busy: false,
    activity: { ...errorActivity("Interrupted"), interrupted: true } },
  { ...lane, id: "lane-3c1b3cfa", title: "API migration", cwd: "/sample/api",
    busy: false, activity: idleActivity() },
];

const roster = [
  { agentId: "atlas", displayName: "Atlas", role: "Incident response", state: "waiting" },
  { agentId: "vega", displayName: "Vega", role: "Release engineering", state: "active" },
  { agentId: "iris", displayName: "Iris", role: "Documentation", state: "completed" },
  { agentId: "quill", displayName: "Quill", role: "Developer tooling", state: "waiting" },
] as const;
export const agents: PersistentAgent[] = roster.map((entry, i) => ({
  ...entry,
  sessionId, workspace, continuationOrdinal: i + 1, createdAt: started, updatedAt: updated,
}));

const work = [
  ["Verify checkout pool regression", "atlas", "awaiting_approval"],
  ["Compare gateway and payment traces", "iris", "succeeded"],
  ["Check release readiness", "vega", "running"],
  ["Regenerate the changelog", "quill", "queued"],
] as const;
export const items = work.map(([objective, assignedAgentId, state], index) =>
  workListEntryToItem({
    workId: "work-" + (73 + index), objective, state, assignedAgentId,
    kind: index === 0 ? "isolated-review" : "investigation", revision: 4,
    priority: 1, attemptCount: state === "queued" ? 0 : 1, createdAt: started, updatedAt: updated,
  }, sessionId, workspace));

const tasks = [
  ["run-184", "atlas", "completed", "Proposed a bounded wait and a regression test. Approval is pending.", 4600, 1250],
  ["run-183", "iris", "completed", "Linked both services by trace 8fa21d. Events are 377 ms apart.", 2560, 920],
  ["run-185", "vega", "running", "Comparing release checks with the deployment plan.", 1160, 280],
] as const;
export const runs: DurableRun[] = tasks.map(([runId, agentId, state, promptPreview, promptTokens, completionTokens]) => ({
  runId, sessionId, workspace, requestId: "demo-" + runId, state, agentId, promptPreview,
  bounds: { maxPromptBytes: 16000, maxRounds: 8, maxDurationMs: 300000, maxTotalTokens: 8000 },
  createdAt: started, updatedAt: updated, aggregates: {
    changes: [], tests: [], permissionsRequested: 0, permissionsDenied: 0, permissionsGranted: 0,
    usage: { promptTokens, completionTokens, totalTokens: promptTokens + completionTokens, requests: 3 },
    usageComplete: state === "completed", usagePendingRequests: state === "completed" ? 0 : 1,
  },
}));

export const routine: DurableRoutine = {
  schemaVersion: 1, routineId: "checkout-watch", name: "Checkout checks", agentId: "atlas",
  sessionId, workspace, lifecycle: "enabled", trigger: { kind: "manual" },
  workTemplate: {
    objective: "Compare checkout wait times with the previous release and report any new timeouts.",
    kind: "investigation", priority: 1, policy: items[0].policy,
  },
  concurrency: { maxInFlight: 1, overlap: "skip" }, missedRunPolicy: "skip",
  retry: { backoffMs: 500, maxBackoffMs: 5000, circuitFailures: 3 },
  revision: 1, consecutiveFailures: 0, circuitOpen: false,
  createdBy: "operator", createdAt: started, updatedAt: updated,
};

export const dashboard = {
  scope, tabs, activeId: sessionId, archived: new Set<string>(), laneTitle: lane.title,
  runtime: "Sample workspace", service: { connected: false },
  work: {
    scopeKey: workBoardScopeKey(scope), items, selectedWorkId: null, snapshot: null, error: null,
    busy: false, traversal: "complete", continuation: null, freshness: "polling",
    detailStatus: "current", detailError: null,
  },
  routines: { items: [routine], busy: false, error: null },
  queues: { revisions: { [sessionId]: 1 }, entries: {
    [sessionId]: [{ id: "next", kind: "prompt", text: "Summarize open questions", source: "composer",
      created_at: updated, version: 1, priority: false }],
  } },
} satisfies Omit<CommandHomeProps, "onClose" | "onOpenLane" | "onOpenPanel" | "onStartChat">;

// The dedicated build redirects only useCommandSnapshot's API import here.
// No mutation, remote transport or credential method exists in this module.
export const api = {
  persistentAgentList: async () => agents,
  runList: async (laneId: string) => runs.filter((run) => run.sessionId === laneId),
};
