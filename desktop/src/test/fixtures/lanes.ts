/**
 * Shared Lane, Agent and `useLaneWorkspace()` fixtures for component tests and
 * the screenshot scenes in `desktop/evidence/ux/`. Everything here is invented.
 *
 * This file also runs in a real browser, so it must not import Vitest. Tests
 * that assert on an action pass their own `vi.fn()` as an override.
 */
import type { LaneScope } from "../../components/LaneScopeLine";
import type { LaneUiState } from "../../lib/laneState";
import type {
  DurableRunState,
  LaneSummary,
  PersistentAgent,
  RemoteServiceStatus,
} from "../../lib/protocol";

// These four types copy docs/codex-waves/contracts/shell-layout.md. C1 replaces
// them with imports from src/shell/ when it creates that folder.
export type Destination = "work" | "lanes" | "agents" | "runtime";
export type LoadStatus = "loading" | "ready" | "error";

export interface LaneSignals {
  latestRunState: DurableRunState | null;
  queuedPosition: number | null;
  pendingApprovals: number;
  hasVerifiedCheckpoint: boolean;
  streamStale: boolean;
  busy: boolean;
}

export interface LaneWorkspace {
  lanes: LaneSummary[];
  lanesStatus: LoadStatus;
  lanesError: string | null;
  lanesErrorDetail: string | null;
  agentsById: Record<string, PersistentAgent>;
  remoteStatus: RemoteServiceStatus;
  activeLaneId: string | null;
  activeLane: LaneSummary | null;
  activeScope: LaneScope;
  scopeSwitching: boolean;
  scopeBlockedReason: string | null;
  signalsFor(laneId: string): LaneSignals;
  refreshLanes(): Promise<void>;
  openLane(laneId: string): Promise<void>;
  inspectLane(laneId: string): Promise<void>;
  archiveLane(laneId: string): Promise<void>;
  restoreLane(laneId: string): Promise<void>;
  chooseWorkspace(laneId: string): Promise<void>;
  reconnectRemote(): Promise<void>;
  setDestination(d: Destination): void;
}

/** The capture tool pins the browser clock here, so relative times never drift. */
export const FIXTURE_NOW = "2026-01-15T12:00:00.000Z";

function minutesAgo(minutes: number): string {
  return new Date(Date.parse(FIXTURE_NOW) - minutes * 60_000).toISOString();
}

export function makeLane(overrides: Partial<LaneSummary> = {}): LaneSummary {
  const id = overrides.id ?? "lane-ready";
  return {
    id,
    session_id: id,
    agent_id: null,
    title: "Tidy release notes",
    cwd: "/home/operator/projects/harbor",
    created_at: minutesAgo(24 * 60),
    updated_at: minutesAgo(5),
    message_count: 12,
    archived: false,
    archived_at: null,
    kind: "build",
    workspace_status: "ready",
    runtime_target: "local_desktop",
    runtime_connection: "connected",
    ...overrides,
  };
}

export function makeAgent(overrides: Partial<PersistentAgent> = {}): PersistentAgent {
  return {
    agentId: "agent-atlas",
    sessionId: "lane-running",
    displayName: "Atlas",
    role: "Release engineering",
    state: "active",
    continuationOrdinal: 0,
    createdAt: minutesAgo(7 * 24 * 60),
    updatedAt: minutesAgo(5),
    ...overrides,
  };
}

export function makeLaneSignals(overrides: Partial<LaneSignals> = {}): LaneSignals {
  return {
    latestRunState: null,
    queuedPosition: null,
    pendingApprovals: 0,
    hasVerifiedCheckpoint: false,
    streamStale: false,
    busy: false,
    ...overrides,
  };
}

/** Every Lane state a Lane and its signals can reach. A retired Agent needs C3's lifecycle field. */
export type FixtureLaneState = Exclude<LaneUiState, "retired_agent">;

/** One Lane per state, each with the id `lane-<state>`. */
export const LANES_BY_STATE: Record<
  FixtureLaneState,
  { lane: LaneSummary; signals: LaneSignals }
> = {
  awaiting_approval: {
    lane: makeLane({
      id: "lane-awaiting_approval",
      agent_id: "agent-atlas",
      title: "Bump the TLS library",
      updated_at: minutesAgo(2),
    }),
    signals: makeLaneSignals({ latestRunState: "running", pendingApprovals: 1, busy: true }),
  },
  interrupted: {
    lane: makeLane({
      id: "lane-interrupted",
      agent_id: "agent-vega",
      title: "Migrate the billing schema",
      cwd: "/home/operator/projects/ledger",
      updated_at: minutesAgo(18),
    }),
    signals: makeLaneSignals({ latestRunState: "interrupted", hasVerifiedCheckpoint: true }),
  },
  workspace_missing: {
    lane: makeLane({
      id: "lane-workspace_missing",
      title: "Audit unused feature flags",
      cwd: "/home/operator/projects/beacon",
      workspace_status: "missing",
      updated_at: minutesAgo(47),
    }),
    signals: makeLaneSignals(),
  },
  disconnected: {
    lane: makeLane({
      id: "lane-disconnected",
      agent_id: "agent-vega",
      title: "Nightly dependency report",
      cwd: "/srv/workspaces/harbor",
      runtime_target: "hosted_service",
      runtime_connection: "disconnected",
      updated_at: minutesAgo(65),
    }),
    signals: makeLaneSignals({ latestRunState: "running" }),
  },
  stale: {
    lane: makeLane({
      id: "lane-stale",
      title: "Profile the import job",
      cwd: "/srv/workspaces/ledger",
      runtime_target: "local_service",
      runtime_connection: "reconnecting",
      updated_at: minutesAgo(9),
    }),
    signals: makeLaneSignals({ latestRunState: "running", streamStale: true }),
  },
  failed: {
    lane: makeLane({
      id: "lane-failed",
      title: "Fix the flaky checkout test",
      updated_at: minutesAgo(90),
    }),
    signals: makeLaneSignals({ latestRunState: "failed" }),
  },
  queued: {
    lane: makeLane({
      id: "lane-queued",
      agent_id: "agent-atlas",
      title: "Draft the 2.4 changelog",
      updated_at: minutesAgo(3),
    }),
    signals: makeLaneSignals({ latestRunState: "queued", queuedPosition: 2 }),
  },
  running: {
    lane: makeLane({
      id: "lane-running",
      agent_id: "agent-atlas",
      title: "Speed up workspace search",
      updated_at: minutesAgo(1),
    }),
    signals: makeLaneSignals({ latestRunState: "running", busy: true }),
  },
  completed: {
    lane: makeLane({
      id: "lane-completed",
      title: "Explain the retry policy",
      kind: "chat",
      updated_at: minutesAgo(3 * 60),
    }),
    signals: makeLaneSignals({ latestRunState: "completed" }),
  },
  ready: { lane: makeLane(), signals: makeLaneSignals() },
  archived: {
    lane: makeLane({
      id: "lane-archived",
      agent_id: "agent-vega",
      title: "Remove the legacy exporter",
      archived: true,
      archived_at: minutesAgo(2 * 24 * 60),
      updated_at: minutesAgo(3 * 24 * 60),
    }),
    signals: makeLaneSignals({ latestRunState: "completed" }),
  },
};

export type LaneWorkspaceOverrides = Partial<LaneWorkspace> & {
  /** Per-Lane signals, merged over the defaults. Ignored when `signalsFor` is given. */
  signals?: Record<string, Partial<LaneSignals>>;
};

/**
 * A complete `useLaneWorkspace()` value: one Lane per state, the running Lane
 * focused. `activeLane` and `activeScope` follow `lanes` and `activeLaneId`
 * unless overridden. Actions resolve without doing anything, except that
 * `openLane` rejects for an archived Lane, as the contract requires.
 */
export function makeLaneWorkspace(overrides: LaneWorkspaceOverrides = {}): LaneWorkspace {
  const { signals = {}, ...fields } = overrides;
  const fixtures = Object.values(LANES_BY_STATE);
  const lanes = fields.lanes ?? fixtures.map(({ lane }) => lane);
  const activeLaneId =
    fields.activeLaneId !== undefined
      ? fields.activeLaneId
      : (fields.activeLane?.id ??
        (lanes.find(({ id }) => id === "lane-running") ?? lanes[0])?.id ??
        null);
  const activeLane =
    fields.activeLane !== undefined
      ? fields.activeLane
      : (lanes.find(({ id }) => id === activeLaneId) ?? null);
  const agentsById = fields.agentsById ?? {
    "agent-atlas": makeAgent(),
    "agent-vega": makeAgent({
      agentId: "agent-vega",
      sessionId: "lane-interrupted",
      displayName: "Vega",
      role: "Data migrations",
    }),
  };
  const agentId = activeLane?.agent_id;
  const done = async () => {};

  return {
    lanes,
    lanesStatus: "ready",
    lanesError: null,
    lanesErrorDetail: null,
    agentsById,
    remoteStatus: { connected: false, connectionState: "disconnected" },
    activeLaneId,
    activeLane,
    activeScope: {
      laneId: activeLane?.id ?? null,
      laneTitle: activeLane?.title ?? null,
      agentLabel: agentId ? (agentsById[agentId]?.displayName ?? agentId) : null,
      runtimeTarget: activeLane?.runtime_target ?? null,
      runtimeConnection: activeLane?.runtime_connection ?? null,
      workspacePath: activeLane?.cwd ?? null,
      runLabel: null,
    },
    scopeSwitching: false,
    scopeBlockedReason: null,
    signalsFor: (laneId) => ({
      ...(fixtures.find(({ lane }) => lane.id === laneId)?.signals ?? makeLaneSignals()),
      ...signals[laneId],
    }),
    refreshLanes: done,
    openLane: async (laneId) => {
      if (lanes.find(({ id }) => id === laneId)?.archived) {
        throw new Error("Restore this Lane before opening it.");
      }
    },
    inspectLane: done,
    archiveLane: done,
    restoreLane: done,
    chooseWorkspace: done,
    reconnectRemote: done,
    setDestination: () => {},
    ...fields,
  };
}
