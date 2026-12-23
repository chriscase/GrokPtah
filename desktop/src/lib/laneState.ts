import type { DurableRunState, LaneSummary } from "./protocol";

export type AgentLifecycle = "active" | "paused" | "retired";

export type LaneUiState =
  | "archived"
  | "retired_agent"
  | "awaiting_approval"
  | "interrupted"
  | "workspace_missing"
  | "disconnected"
  | "stale"
  | "failed"
  | "queued"
  | "running"
  | "completed"
  | "ready";

export type LaneActionId =
  | "restore"
  | "inspect"
  | "review_approval"
  | "resume_checkpoint"
  | "retry_run"
  | "choose_workspace"
  | "reconnect"
  | "refresh"
  | "view_progress"
  | "cancel_queued"
  | "open_lane"
  | "start_run";

export type StateTone = "neutral" | "info" | "attention" | "danger" | "success";

export interface LaneStateInput {
  lane: LaneSummary;
  /** Missing means "active". */
  agentLifecycle?: AgentLifecycle | null;
  latestRunState?: DurableRunState | null;
  /** 1-based, as reported by the Runtime. */
  queuedPosition?: number | null;
  /** Defaults to 0. */
  pendingApprovals?: number;
  /** Defaults to false. */
  hasVerifiedCheckpoint?: boolean;
  /** Defaults to false. */
  streamStale?: boolean;
}

export interface LaneStateCopy {
  /** Short chip label, e.g. "Awaiting approval". */
  label: string;
  /** One primary message. */
  message: string;
  primaryAction: LaneActionId | null;
  primaryActionLabel: string | null;
  tone: StateTone;
}

/** Reduces everything known about a Lane to one state. The first match wins. */
export function deriveLaneUiState(input: LaneStateInput): LaneUiState {
  const { lane, agentLifecycle, latestRunState, pendingApprovals = 0, streamStale = false } = input;

  if (lane.archived) return "archived";
  if (agentLifecycle === "retired") return "retired_agent";
  if (pendingApprovals > 0) return "awaiting_approval";
  if (latestRunState === "interrupted") return "interrupted";

  switch (lane.workspace_status) {
    case "missing":
    case "inaccessible":
    case "not_directory":
      return "workspace_missing";
  }
  switch (lane.runtime_connection) {
    case "disconnected":
    case "error":
      return "disconnected";
    case "reconnecting":
      return "stale";
  }
  if (streamStale) return "stale";

  switch (latestRunState) {
    case "failed":
    case "limit_reached":
      return "failed";
    case "queued":
    case "running":
    case "completed":
      return latestRunState;
    default:
      // No Run yet, or the latest one was cancelled.
      return "ready";
  }
}

// Messages follow the "User-facing state matrix" in docs/AGENT_LANE_RUNTIME_MODEL.md.
// Recovery labels keep the D15 operations distinct (OPEN-DECISIONS.md).
const BASE_COPY: Record<LaneUiState, LaneStateCopy> = {
  archived: {
    label: "Archived",
    message: "Lane is archived; history is preserved",
    primaryAction: "restore",
    primaryActionLabel: "Restore",
    tone: "neutral",
  },
  retired_agent: {
    label: "Agent retired",
    message: "Agent is retired; historical work preserved",
    primaryAction: "inspect",
    primaryActionLabel: "Inspect",
    tone: "neutral",
  },
  awaiting_approval: {
    label: "Awaiting approval",
    message: "Review required before applying changes",
    primaryAction: "review_approval",
    primaryActionLabel: "Review approval",
    tone: "attention",
  },
  interrupted: {
    label: "Interrupted",
    message: "Work stopped before it finished",
    primaryAction: "retry_run",
    primaryActionLabel: "Retry Run",
    tone: "attention",
  },
  workspace_missing: {
    label: "Workspace unavailable",
    message: "This Lane’s workspace is unavailable",
    primaryAction: "choose_workspace",
    primaryActionLabel: "Choose workspace",
    tone: "attention",
  },
  disconnected: {
    label: "Disconnected",
    message: "Runtime is disconnected; live controls paused",
    primaryAction: "reconnect",
    primaryActionLabel: "Reconnect",
    tone: "danger",
  },
  stale: {
    label: "Stale",
    message: "Last known state is from a previous connection",
    primaryAction: "refresh",
    primaryActionLabel: "Refresh",
    tone: "attention",
  },
  failed: {
    label: "Failed",
    message: "The latest Run failed; Lane history is preserved",
    // Not Retry: the Runtime only retries interrupted Runs.
    primaryAction: "inspect",
    primaryActionLabel: "Inspect evidence",
    tone: "danger",
  },
  queued: {
    label: "Queued",
    message: "Run is waiting for a slot",
    primaryAction: "cancel_queued",
    primaryActionLabel: "Cancel queued Run",
    tone: "info",
  },
  running: {
    label: "Running",
    message: "Agent is working in this Lane",
    primaryAction: "view_progress",
    primaryActionLabel: "View progress",
    tone: "info",
  },
  completed: {
    label: "Completed",
    message: "The latest Run completed",
    primaryAction: "inspect",
    primaryActionLabel: "Inspect evidence",
    tone: "success",
  },
  ready: {
    label: "Ready",
    message: "Lane is ready for a new Run",
    primaryAction: "start_run",
    primaryActionLabel: "Start new Run",
    tone: "neutral",
  },
};

/** Copy for a state. `input` adds detail such as the queue position when it is known. */
export function laneStateCopy(state: LaneUiState, input?: LaneStateInput): LaneStateCopy {
  const copy = { ...BASE_COPY[state] };

  if (state === "interrupted" && input?.hasVerifiedCheckpoint) {
    copy.message = "Work stopped; checkpoint available";
    copy.primaryAction = "resume_checkpoint";
    copy.primaryActionLabel = "Resume from checkpoint";
  }
  if (state === "failed" && input?.latestRunState === "limit_reached") {
    copy.message = "The latest Run stopped at its limit; Lane history is preserved";
  }
  if (state === "queued" && input?.queuedPosition != null && input.queuedPosition > 0) {
    copy.message = `${copy.message}. Position ${input.queuedPosition} in queue`;
  }
  return copy;
}

// D13 order. A missing workspace and a disconnected Runtime are equally urgent repairs.
const ATTENTION_RANK: Record<LaneUiState, number> = {
  awaiting_approval: 0,
  interrupted: 1,
  workspace_missing: 2,
  disconnected: 2,
  stale: 3,
  failed: 4,
  queued: 5,
  running: 6,
  completed: 7,
  ready: 8,
  retired_agent: 9,
  archived: 10,
};

/** Lower is more urgent. */
export function attentionRank(state: LaneUiState): number {
  return ATTENTION_RANK[state];
}

export function needsAttention(state: LaneUiState): boolean {
  return attentionRank(state) <= ATTENTION_RANK.failed;
}

/** Most urgent first, then most recently updated, then by Lane id. */
export function compareLanesByAttention(a: LaneStateInput, b: LaneStateInput): number {
  const byRank = attentionRank(deriveLaneUiState(a)) - attentionRank(deriveLaneUiState(b));
  if (byRank !== 0) return byRank;

  const aUpdated = updatedAtMs(a.lane);
  const bUpdated = updatedAtMs(b.lane);
  if (aUpdated !== bUpdated) return aUpdated > bUpdated ? -1 : 1;

  if (a.lane.id === b.lane.id) return 0;
  return a.lane.id < b.lane.id ? -1 : 1;
}

/** Unreadable timestamps sort as oldest, so the order stays well defined. */
function updatedAtMs(lane: LaneSummary): number {
  const ms = Date.parse(lane.updated_at);
  return Number.isNaN(ms) ? -Infinity : ms;
}
