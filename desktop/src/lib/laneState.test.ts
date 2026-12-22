import { describe, expect, it } from "vitest";
import {
  attentionRank,
  compareLanesByAttention,
  deriveLaneUiState,
  laneStateCopy,
  needsAttention,
  type LaneActionId,
  type LaneStateInput,
  type LaneUiState,
  type StateTone,
} from "./laneState";
import type { LaneSummary } from "./protocol";

type Signals = Omit<LaneStateInput, "lane">;

function input(lane: Partial<LaneSummary> = {}, signals: Signals = {}): LaneStateInput {
  return {
    lane: {
      id: "lane-1",
      session_id: "session-1",
      title: "Fix login",
      cwd: "/work/app",
      created_at: "2026-12-01T00:00:00Z",
      updated_at: "2026-12-01T00:00:00Z",
      message_count: 0,
      ...lane,
    },
    ...signals,
  };
}

/** State, attention rank, needs attention, label, message, action, action label, tone. */
const STATES: [LaneUiState, number, boolean, string, string, LaneActionId, string, StateTone][] = [
  ["awaiting_approval", 0, true, "Awaiting approval", "Review required before applying changes", "review_approval", "Review approval", "attention"],
  ["interrupted", 1, true, "Interrupted", "Work stopped before it finished", "retry_run", "Retry Run", "attention"],
  ["workspace_missing", 2, true, "Workspace unavailable", "This Lane’s workspace is unavailable", "choose_workspace", "Choose workspace", "attention"],
  ["disconnected", 2, true, "Disconnected", "Runtime is disconnected; live controls paused", "reconnect", "Reconnect", "danger"],
  ["stale", 3, true, "Stale", "Last known state is from a previous connection", "refresh", "Refresh", "attention"],
  ["failed", 4, true, "Failed", "The latest Run failed; Lane history is preserved", "inspect", "Inspect evidence", "danger"],
  ["queued", 5, false, "Queued", "Run is waiting for a slot", "cancel_queued", "Cancel queued Run", "info"],
  ["running", 6, false, "Running", "Agent is working in this Lane", "view_progress", "View progress", "info"],
  ["completed", 7, false, "Completed", "The latest Run completed", "inspect", "Inspect evidence", "success"],
  ["ready", 8, false, "Ready", "Lane is ready for a new Run", "start_run", "Start new Run", "neutral"],
  ["retired_agent", 9, false, "Agent retired", "Agent is retired; historical work preserved", "inspect", "Inspect", "neutral"],
  ["archived", 10, false, "Archived", "Lane is archived; history is preserved", "restore", "Restore", "neutral"],
];

describe("deriveLaneUiState", () => {
  it.each<[string, LaneUiState, Partial<LaneSummary>, Signals]>([
    ["an archived Lane", "archived", { archived: true }, {}],
    ["a retired Agent", "retired_agent", {}, { agentLifecycle: "retired" }],
    ["a pending approval", "awaiting_approval", {}, { pendingApprovals: 1 }],
    ["an interrupted Run", "interrupted", {}, { latestRunState: "interrupted" }],
    ["a missing workspace", "workspace_missing", { workspace_status: "missing" }, {}],
    ["an inaccessible workspace", "workspace_missing", { workspace_status: "inaccessible" }, {}],
    ["a workspace that is not a directory", "workspace_missing", { workspace_status: "not_directory" }, {}],
    ["a disconnected Runtime", "disconnected", { runtime_connection: "disconnected" }, {}],
    ["a Runtime error", "disconnected", { runtime_connection: "error" }, {}],
    ["a reconnecting Runtime", "stale", { runtime_connection: "reconnecting" }, {}],
    ["a stale stream", "stale", {}, { streamStale: true }],
    ["a failed Run", "failed", {}, { latestRunState: "failed" }],
    ["a Run stopped at its limit", "failed", {}, { latestRunState: "limit_reached" }],
    ["a queued Run", "queued", {}, { latestRunState: "queued" }],
    ["a running Run", "running", {}, { latestRunState: "running" }],
    ["a completed Run", "completed", {}, { latestRunState: "completed" }],
    ["a cancelled Run", "ready", {}, { latestRunState: "cancelled" }],
    ["no known signals", "ready", {}, {}],
    ["null signals", "ready", {}, { agentLifecycle: null, latestRunState: null, queuedPosition: null }],
    ["healthy signals", "ready", { archived: false, workspace_status: "ready", runtime_connection: "connected" }, { agentLifecycle: "active", pendingApprovals: 0, streamStale: false }],
    ["a paused Agent", "ready", {}, { agentLifecycle: "paused" }],
  ])("maps %s to one state", (_name, expected, lane, signals) => {
    expect(deriveLaneUiState(input(lane, signals))).toBe(expected);
  });

  // Highest precedence first. The latest Run holds one value, so its states only
  // conflict with the Lane, Agent and connection signals around them.
  const SIGNALS: { state: LaneUiState; lane?: Partial<LaneSummary>; signals?: Signals }[] = [
    { state: "archived", lane: { archived: true } },
    { state: "retired_agent", signals: { agentLifecycle: "retired" } },
    { state: "awaiting_approval", signals: { pendingApprovals: 2 } },
    { state: "interrupted", signals: { latestRunState: "interrupted" } },
    { state: "workspace_missing", lane: { workspace_status: "missing" } },
    { state: "disconnected", lane: { runtime_connection: "disconnected" } },
    { state: "stale", signals: { streamStale: true } },
    { state: "failed", signals: { latestRunState: "failed" } },
    { state: "queued", signals: { latestRunState: "queued" } },
    { state: "running", signals: { latestRunState: "running" } },
    { state: "completed", signals: { latestRunState: "completed" } },
  ];
  const conflicts = SIGNALS.flatMap((winner, index) =>
    SIGNALS.slice(index + 1)
      .filter((loser) => !(winner.signals?.latestRunState && loser.signals?.latestRunState))
      .map((loser) => [winner.state, loser.state, winner, loser] as const),
  );

  it.each(conflicts)("prefers %s over %s", (expected, _loser, winner, loser) => {
    const both = input({ ...loser.lane, ...winner.lane }, { ...loser.signals, ...winner.signals });
    expect(deriveLaneUiState(both)).toBe(expected);
  });

  it("prefers a missing workspace over a reconnecting Runtime", () => {
    const lane = { workspace_status: "missing", runtime_connection: "reconnecting" } as const;
    expect(deriveLaneUiState(input(lane))).toBe("workspace_missing");
  });

  it("prefers a reconnecting Runtime over a running Run", () => {
    const both = input({ runtime_connection: "reconnecting" }, { latestRunState: "running" });
    expect(deriveLaneUiState(both)).toBe("stale");
  });
});

describe("laneStateCopy", () => {
  it.each(STATES)("describes %s", (state, _rank, _attention, label, message, primaryAction, primaryActionLabel, tone) => {
    expect(laneStateCopy(state)).toEqual({ label, message, primaryAction, primaryActionLabel, tone });
  });

  it("offers Resume from checkpoint only with a verified checkpoint", () => {
    const signals: Signals = { latestRunState: "interrupted" };
    expect(laneStateCopy("interrupted", input({}, { ...signals, hasVerifiedCheckpoint: true }))).toMatchObject({
      message: "Work stopped; checkpoint available",
      primaryAction: "resume_checkpoint",
      primaryActionLabel: "Resume from checkpoint",
    });
    expect(laneStateCopy("interrupted", input({}, signals))).toEqual(laneStateCopy("interrupted"));
  });

  it("does not leak checkpoint copy into other states or later calls", () => {
    const withCheckpoint = input({}, { hasVerifiedCheckpoint: true });
    expect(laneStateCopy("failed", withCheckpoint)).toEqual(laneStateCopy("failed"));
    laneStateCopy("interrupted", withCheckpoint);
    expect(laneStateCopy("interrupted").primaryAction).toBe("retry_run");
  });

  it("includes the queue position when it is known", () => {
    expect(laneStateCopy("queued", input({}, { queuedPosition: 2 })).message).toBe(
      "Run is waiting for a slot. Position 2 in queue",
    );
  });

  it.each([null, undefined, 0])("omits the queue position when it is %s", (queuedPosition) => {
    expect(laneStateCopy("queued", input({}, { queuedPosition })).message).toBe("Run is waiting for a slot");
  });

  it("says when a Run stopped at its limit rather than failing", () => {
    expect(laneStateCopy("failed", input({}, { latestRunState: "limit_reached" })).message).toBe(
      "The latest Run stopped at its limit; Lane history is preserved",
    );
  });
});

describe("attention", () => {
  it.each(STATES)("ranks %s at %i (needs attention: %s)", (state, rank, attention) => {
    expect(attentionRank(state)).toBe(rank);
    expect(needsAttention(state)).toBe(attention);
  });
});

describe("compareLanesByAttention", () => {
  const sortedIds = (inputs: LaneStateInput[]) =>
    [...inputs].sort(compareLanesByAttention).map(({ lane }) => lane.id);

  it("puts urgent Lanes first even when others are more recent", () => {
    const inputs = [
      input({ id: "archived", archived: true, updated_at: "2026-12-09T00:00:00Z" }),
      input({ id: "running", updated_at: "2026-12-08T00:00:00Z" }, { latestRunState: "running" }),
      input({ id: "failed", updated_at: "2026-12-07T00:00:00Z" }, { latestRunState: "failed" }),
      input({ id: "approval" }, { pendingApprovals: 1 }),
    ];
    expect(sortedIds(inputs)).toEqual(["approval", "failed", "running", "archived"]);
  });

  it("orders equal ranks by actual update time, newest first", () => {
    const inputs = [
      // 08:00 UTC, although the text sorts after the next two.
      input({ id: "oldest", updated_at: "2026-12-01T10:00:00+02:00" }),
      input({ id: "newest", updated_at: "2026-12-01T09:30:00.5Z" }),
      input({ id: "middle", updated_at: "2026-12-01T09:30:00Z" }),
    ];
    expect(sortedIds(inputs)).toEqual(["newest", "middle", "oldest"]);
  });

  it("treats a missing workspace and a disconnected Runtime as equally urgent", () => {
    const inputs = [
      input({ id: "workspace", workspace_status: "missing" }),
      input({ id: "runtime", runtime_connection: "error", updated_at: "2026-12-02T00:00:00Z" }),
    ];
    expect(sortedIds(inputs)).toEqual(["runtime", "workspace"]);
  });

  it("falls back to the Lane id, whatever the starting order", () => {
    const inputs = ["b", "c", "a"].map((id) => input({ id }));
    expect(sortedIds(inputs)).toEqual(["a", "b", "c"]);
    expect(sortedIds(inputs.reverse())).toEqual(["a", "b", "c"]);
    expect(compareLanesByAttention(input(), input())).toBe(0);
  });

  it("sorts unreadable timestamps last within their rank", () => {
    const inputs = [
      input({ id: "b", updated_at: "" }),
      input({ id: "a", updated_at: "not a date" }),
      input({ id: "z" }),
    ];
    expect(sortedIds(inputs)).toEqual(["z", "a", "b"]);
  });
});
