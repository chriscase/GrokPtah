/**
 * `useLaneWorkspace()`: Lanes, focus, signals and actions for screens and the
 * Lane column. Contract: docs/codex-waves/contracts/shell-layout.md.
 */
import { createContext, useContext, type ReactNode } from "react";
import type { LaneScope } from "../components/LaneScopeLine";
import type {
  DurableRunState,
  LaneSummary,
  PersistentAgent,
  RemoteServiceStatus,
} from "../lib/protocol";
import type { Destination } from "./navigation";

export type LoadStatus = "loading" | "ready" | "error";

/** What the UI already knows about a Lane. Null means unknown, not "never ran". */
export interface LaneSignals {
  latestRunState: DurableRunState | null;
  queuedPosition: number | null;
  pendingApprovals: number;
  hasVerifiedCheckpoint: boolean;
  streamStale: boolean;
  busy: boolean;
}

export interface LaneWorkspace {
  /** Includes archived and service-owned Lanes. */
  lanes: LaneSummary[];
  /** "error" keeps the last known `lanes`. */
  lanesStatus: LoadStatus;
  lanesError: string | null;
  /** Raw text for Technical details. */
  lanesErrorDetail: string | null;
  /** Keyed by `LaneSummary.agent_id`. */
  agentsById: Record<string, PersistentAgent>;
  remoteStatus: RemoteServiceStatus;

  activeLaneId: string | null;
  activeLane: LaneSummary | null;
  activeScope: LaneScope;
  /** The focused Lane's workspace is still being activated. */
  scopeSwitching: boolean;
  scopeBlockedReason: string | null;
  /** Raw text for Technical details. */
  scopeBlockedDetail: string | null;

  /** Best effort. Never fetches. */
  signalsFor(laneId: string): LaneSignals;

  // Actions reject with a user-safe `message` and the raw error as `cause`.
  // None of them changes the destination or restores a Lane implicitly.
  refreshLanes(): Promise<void>;
  /** Rejects for archived Lanes. Selects a service-owned Lane as "Run on". */
  openLane(laneId: string): Promise<void>;
  /** Focuses a Lane to read it. Never restores it. */
  inspectLane(laneId: string): Promise<void>;
  archiveLane(laneId: string): Promise<void>;
  /** Restores the Lane and opens it. */
  restoreLane(laneId: string): Promise<void>;
  /** Opens the native folder dialog. Resolves if the user cancels it. */
  chooseWorkspace(laneId: string): Promise<void>;
  /** Retries with the credentials the app still holds. */
  reconnectRemote(): Promise<void>;
  setDestination(d: Destination): void;
}

const LaneWorkspaceContext = createContext<LaneWorkspace | null>(null);

export function useLaneWorkspace(): LaneWorkspace {
  const value = useContext(LaneWorkspaceContext);
  if (!value) throw new Error("useLaneWorkspace() needs a LaneWorkspaceProvider");
  return value;
}

export function LaneWorkspaceProvider({
  value,
  children,
}: {
  value: LaneWorkspace;
  children: ReactNode;
}): JSX.Element {
  return <LaneWorkspaceContext.Provider value={value}>{children}</LaneWorkspaceContext.Provider>;
}
