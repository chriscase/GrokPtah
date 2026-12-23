import { useEffect, useRef, useState } from "react";
import type {
  DurableRun,
  DurableRunEvent,
  DurableRunEventPage,
  RunReview,
  SessionUpdate,
} from "../lib/protocol";
import {
  isRemotePublicRun,
  type PublicRunV1,
  type RemotePublicRun,
} from "../lib/publicRun";
import {
  isLocalDesktopRunOrigin,
  isScopedDurableApprovalOrigin,
  LOCAL_DESKTOP_RUN_CLIENT_ID,
  MCP_RUN_CLIENT_ID,
  runRequiresDurableApproval,
} from "../lib/runOrigin";
import { LaneScopeLine, type LaneScope } from "./LaneScopeLine";
import { StateCard } from "./StateCard";
import { ChangeDiff } from "./ChangeDiff";
import { localUsage, publicUsage, RunUsage } from "./RunUsage";

import { usePanelReveal, type PanelReveal } from "./usePanelReveal";
import "../styles/studio-tokens.css";
import "../styles/operator.css";

export type RunInspectorProps = {
  reveal?: PanelReveal | null;
  runs: DurableRun[] | RemotePublicRun[];
  laneTitle?: string | null;
  runtimeLabel?: string | null;
  scope?: LaneScope;
  error?: string | null;
  busy?: boolean;
  remote?: boolean;
  liveEvents?: Record<string, DurableRunEvent[]>;
  watching?: boolean;
  onWatchingChange?: (watching: boolean) => void;
  onRefresh: () => void;
  onReview: (runId: string) => Promise<RunReview>;
  onApprove: (runId: string) => Promise<void>;
  onPromote: (runId: string) => Promise<void>;
  onKeepForReview: (runId: string) => Promise<void>;
  onDiscard: (runId: string) => Promise<void>;
  onRetry: (runId: string, prompt: string) => Promise<void>;
  onSteer: (runId: string, text: string) => Promise<void>;
  onCancel: (runId: string) => Promise<void>;
  onEvents: (runId: string, afterSeq?: number, limit?: number) => Promise<DurableRunEventPage>;
};

const stateLabels: Record<DurableRun["state"], string> = {
  queued: "Queued",
  running: "Running",
  completed: "Completed",
  failed: "Failed",
  cancelled: "Cancelled",
  interrupted: "Interrupted",
  limit_reached: "Limit reached",
};

function timeLabel(value: string): string {
  const time = new Date(value).getTime();
  if (!Number.isFinite(time)) return "Unknown time";
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(time);
}

function testLabel(run: DurableRun): string {
  const tests = run.aggregates.tests;
  if (!tests.length) return "No tests observed";
  const passed = tests.filter((test) => test.exitCode === 0).length;
  return `${passed}/${tests.length} tests passed`;
}

function publicProgressLabel(run: PublicRunV1): string | null {
  if (run.progressRound == null && run.progressMaxRounds == null) return null;
  if (run.progressRound != null && run.progressMaxRounds != null) {
    return `Round ${run.progressRound}/${run.progressMaxRounds}`;
  }
  if (run.progressRound != null) return `Round ${run.progressRound}`;
  return `Max rounds ${run.progressMaxRounds}`;
}

function stopCauseLabel(run: DurableRun): string | null {
  if (!run.stopCause) return null;
  return run.stopCause.replace(/_/g, " ");
}

function runOriginLabel(run: DurableRun): string {
  if (run.clientId === MCP_RUN_CLIENT_ID) return "MCP coordinator";
  if (run.clientId === LOCAL_DESKTOP_RUN_CLIENT_ID) return "Desktop";
  return run.clientId || "Unknown origin";
}

function isLocalDesktopKeepOrigin(run: DurableRun): boolean {
  return isLocalDesktopRunOrigin(run.clientId);
}

const MISSING_RETAINED_WORKTREE_DIFF = "Diff unavailable — retained worktree is missing.";

function retentionFingerprintsAgree(
  recorded: string | null | undefined,
  present: string | null | undefined,
): boolean {
  return Boolean(recorded && present && recorded === present);
}

function reviewClaimsMatchedRetention(review: RunReview): boolean {
  return (
    review.retentionVerification === "matched" &&
    retentionFingerprintsAgree(review.retainedFingerprint, review.presentFingerprint)
  );
}

function reviewSummary(review: RunReview): string {
  if (review.retentionVerification === "worktree_missing") {
    return MISSING_RETAINED_WORKTREE_DIFF;
  }
  const truncated = review.diffTruncated ? " · diff truncated" : "";
  const status = review.retentionVerification;
  const retention =
    status && (status !== "matched" || reviewClaimsMatchedRetention(review))
      ? ` · retention ${status.replaceAll("_", " ")}`
      : "";
  return `${review.changedFiles.length} changed files${truncated}${retention}`;
}

function reviewDiffText(review: RunReview): string {
  if (review.retentionVerification === "worktree_missing") {
    return MISSING_RETAINED_WORKTREE_DIFF;
  }
  return review.diff || "No changes";
}

function runExecutionLabel(run: DurableRun): string {
  if (run.execution?.mode === "isolated_worktree") return "Isolated worktree";
  return "Shared workspace";
}

function compactEventText(value: string, maxLength = 220): string {
  const text = value.replace(/\s+/g, " ").trim();
  return text.length > maxLength ? `${text.slice(0, maxLength - 1)}…` : text;
}

function eventLabel(update: SessionUpdate): string {
  switch (update.type) {
    case "agent_message_chunk":
      return `Assistant · ${compactEventText(update.text)}`;
    case "agent_thought_chunk":
      return `Thought · ${compactEventText(update.text)}`;
    case "tool_call":
      return `${compactEventText(update.title, 120)} · ${update.status}`;
    case "tool_call_update":
      return `${update.call_id} · ${update.status}${update.output ? ` · ${compactEventText(update.output, 140)}` : ""}`;
    case "plan":
      return `Plan · ${update.status} · ${update.steps.length} steps`;
    case "permission_required":
      return `Permission requested · ${compactEventText(update.request.summary, 160)}`;
    case "turn_started":
      return `Turn started · ${update.turn_id}`;
    case "turn_complete":
      return update.cancelled ? "Turn cancelled" : "Turn complete";
    case "completion_evidence":
      return `Verification · ${update.evidence.status}`;
    case "error":
      return `Error · ${compactEventText(update.message)}`;
    case "subagent_spawned":
      return `Subagent started · ${compactEventText(update.title, 140)}`;
    case "subagent_update":
      return `Subagent ${update.subagent_id} · ${update.status}${update.detail ? ` · ${compactEventText(update.detail, 140)}` : ""}`;
    case "background_task":
      return `Background task · ${compactEventText(update.title, 140)} · ${update.status}`;
    case "shell_session_started":
      return `Shell started · ${compactEventText(update.command, 160)}`;
    case "shell_output":
      return `Shell output · ${compactEventText(update.data)}`;
    case "shell_session_ended":
      return update.cancelled
        ? `Shell cancelled · ${update.call_id}`
        : `Shell ended · ${update.call_id} · exit ${update.exit_code ?? "?"}`;
    case "file_edit":
      return `${compactEventText(update.path, 140)} · ${compactEventText(update.summary, 140)}`;
    case "agent_progress":
      return `Round ${update.round}/${update.max_rounds} · ${compactEventText(update.last_tool || "model step", 100)} · ${compactEventText(update.detail, 120)}`;
    case "rate_limited":
      return `Rate limited · ${compactEventText(update.message)}`;
    case "steering_injected":
      return `Steering delivered · ${compactEventText(update.text)}`;
    case "prompt_queue_changed":
      return `${update.origin === "mcp" ? "MCP" : "Desktop"} queue · ${update.action.replace(/_/g, " ")}${update.disposition ? ` · ${update.disposition}` : ""}`;
  }
}

const KEEP_CONFIRMATION =
  "Keep this isolated run for review? This is irreversible. The exact reviewed patch stays in the isolated worktree, the source workspace is not written, and Apply and Discard will no longer be available.";

const DISCARD_CONFIRMATION =
  "Discard this isolated run? This removes only the managed isolated worktree. It does not write or revert the source workspace.";

const DISCARD_STATUS =
  "Discarded. Only the managed isolated worktree was removed. The source workspace was not written or reverted.";

const CONFLICT_COPY =
  "Promotion is blocked. Discard this run and start a fresh isolated attempt.";

const MAX_APPROVAL_TIMEOUT_MS = 2_147_483_647;

function nextApprovalExpiryMs(runs: DurableRun[], nowMs: number): number | null {
  let soonest: number | null = null;
  for (const run of runs) {
    const expiry = run.approval ? Date.parse(run.approval.expiresAt) : NaN;
    if (!Number.isFinite(expiry) || expiry <= nowMs) continue;
    if (soonest == null || expiry < soonest) soonest = expiry;
  }
  return soonest;
}

function approvalIsActive(
  approval: DurableRun["approval"] | undefined,
  nowMs: number,
): boolean {
  if (!approval) return false;
  const expiry = Date.parse(approval.expiresAt);
  return Number.isFinite(expiry) && expiry > nowMs;
}

function keptRetentionCopy(run: DurableRun, review?: RunReview): string {
  const recorded = review?.retainedFingerprint ?? run.execution?.finalFingerprint ?? null;
  const present = review?.presentFingerprint ?? null;
  const status = review?.retentionVerification;
  if (status === "worktree_missing") {
    return `Keep is terminal and did not write the source workspace. Recorded retained fingerprint ${recorded ?? "unknown"} is still on the run, but the isolated worktree is no longer present. This is current verification, not immutable retention.`;
  }
  if (status === "drifted") {
    return `Keep is terminal and did not write the source workspace. Recorded retained fingerprint ${recorded ?? "unknown"} differs from the present worktree ${present ?? "unknown"}. This is current verification, not immutable retention.`;
  }
  if (status === "matched" && retentionFingerprintsAgree(recorded, present)) {
    return `Keep is terminal and did not write the source workspace. The present worktree ${present ?? "unknown"} currently matches the recorded retained fingerprint ${recorded ?? "unknown"}. This is current verification, not a guarantee that the worktree cannot change later.`;
  }
  return "Isolated worktree retained without writing the source workspace. Keep is terminal. Review remains available to verify the present worktree against the recorded retained fingerprint; that check is current verification, not immutable retention.";
}

// Only local runs carry private history, paths and commands.
function RunEvidence({ run }: { run: DurableRun }) {
  const evidence = run.aggregates;
  return (
    <details className="op-evidence">
      <summary>Evidence &amp; limits</summary>
      <dl className="op-properties">
        <dt>Session</dt>
        <dd>{run.sessionId}</dd>
        {run.agentId && (
          <>
            <dt>Agent</dt>
            <dd>{run.agentId}</dd>
          </>
        )}
        {run.agentSpecRevision != null && (
          <>
            <dt>Policy</dt>
            <dd>Revision {run.agentSpecRevision}</dd>
          </>
        )}
        <dt>Workspace</dt>
        <dd>{run.execution?.executionWorkspace || run.workspace}</dd>
        {run.execution?.baseRevision && (
          <>
            <dt>Base</dt>
            <dd>{run.execution.baseRevision}</dd>
          </>
        )}
        <dt>Limits</dt>
        <dd>
          {run.bounds.maxRounds} rounds · {run.bounds.maxDurationMs / 1000} seconds
        </dd>
        <dt>Permissions</dt>
        <dd>
          {evidence.permissionsRequested} requested · {evidence.permissionsGranted} granted ·{" "}
          {evidence.permissionsDenied} denied
        </dd>
      </dl>
      {evidence.changes.length > 0 && (
        <ul aria-label="Changed files">
          {evidence.changes.map((change, i) => (
            <li key={i}>
              <code>{change.path}</code> · {change.summary}
            </li>
          ))}
        </ul>
      )}
      {evidence.tests.length > 0 && (
        <ul aria-label="Observed tests">
          {evidence.tests.map((test) => (
            <li key={test.callId}>
              <code>{test.command || test.callId}</code>
              <span>
                {test.cancelled
                  ? "Cancelled"
                  : test.exitCode == null
                    ? "No exit code"
                    : "Exit " + test.exitCode}
              </span>
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}

function approvalMatchesRun(run: DurableRun) {
  const approval = run.approval;
  return (
    approval &&
    approval.runId === run.runId &&
    approval.sessionId === run.sessionId &&
    approval.workspace === run.workspace &&
    approval.sourceFingerprint === run.execution?.sourceFingerprint &&
    approval.finalFingerprint === run.execution?.finalFingerprint
  );
}

export function RunInspector({
  reveal,
  runs,
  laneTitle = null,
  runtimeLabel = null,
  scope,
  error,
  busy,
  remote = false,
  liveEvents,
  watching,
  onWatchingChange,
  onRefresh,
  onReview,
  onApprove,
  onPromote,
  onKeepForReview,
  onDiscard,
  onRetry,
  onSteer,
  onCancel,
  onEvents,
}: RunInspectorProps) {
  const [originFilter, setOriginFilter] = useState<"all" | "desktop" | "mcp" | "other">("all");
  const [query, setQuery] = useState("");
  const [localWatching, setLocalWatching] = useState(true);
  const [reviewing, setReviewing] = useState<string | null>(null);
  const [reviews, setReviews] = useState<Record<string, RunReview>>({});
  const [actionError, setActionError] = useState<string | null>(null);
  const [eventPages, setEventPages] = useState<Record<string, DurableRunEventPage>>({});
  const [eventLoading, setEventLoading] = useState<string | null>(null);
  const [eventErrors, setEventErrors] = useState<Record<string, string>>({});
  const [retryPrompts, setRetryPrompts] = useState<Record<string, string>>({});
  const [steerPrompts, setSteerPrompts] = useState<Record<string, string>>({});
  const [focusKeptRunId, setFocusKeptRunId] = useState<string | null>(null);
  const [approvalNowMs, setApprovalNowMs] = useState(() => Date.now());
  const watchValue = watching ?? localWatching;
  const actionEpochRef = useRef(0);
  const keptStatusRef = useRef<HTMLDivElement | null>(null);
  const scopeIdentity = `${remote ? "remote" : "local"}:${scope?.laneId ?? ""}:${scope?.workspacePath ?? ""}`;

  // Reset before consuming any live events already present at mount.
  useEffect(() => {
    actionEpochRef.current += 1;
    setReviews({});
    setActionError(null);
    setReviewing(null);
    setEventPages({});
    setEventErrors({});
    setEventLoading(null);
    setSteerPrompts({});
    setRetryPrompts({});
    setFocusKeptRunId(null);
    return () => {
      actionEpochRef.current += 1;
    };
  }, [scopeIdentity]);

  useEffect(() => {
    if (remote || !liveEvents) return;
    setEventPages((current) => {
      let changed = false;
      const next = { ...current };
      for (const [runId, events] of Object.entries(liveEvents)) {
        if (!events.length) continue;
        const previous = current[runId];
        const entries = [...(previous?.entries ?? []), ...events].filter(
          (entry, index, all) => all.findIndex((candidate) => candidate.seq === entry.seq) === index,
        ).sort((a, b) => a.seq - b.seq);
        if (!previous || entries.length !== previous.entries.length) {
          next[runId] = {
            entries,
            nextCursor: entries.at(-1)?.seq ?? previous?.nextCursor ?? null,
            cursorExpired: previous?.cursorExpired ?? false,
          };
          changed = true;
        }
      }
      return changed ? next : current;
    });
  }, [liveEvents, remote]);

  useEffect(() => {
    if (!focusKeptRunId) return;
    const node = keptStatusRef.current;
    if (!node) return;
    node.focus();
    setFocusKeptRunId(null);
  }, [runs, focusKeptRunId]);

  useEffect(() => {
    if (remote) return;
    const nextExpiry = nextApprovalExpiryMs(runs as DurableRun[], approvalNowMs);
    if (nextExpiry == null) return;
    const delay = nextExpiry - Date.now();
    if (delay > MAX_APPROVAL_TIMEOUT_MS) return;
    const timer = window.setTimeout(() => {
      setApprovalNowMs(Date.now());
    }, Math.max(0, delay));
    return () => window.clearTimeout(timer);
  }, [remote, runs, approvalNowMs]);

  function setWatchValue(next: boolean) {
    setLocalWatching(next);
    onWatchingChange?.(next);
  }

  const term = query.toLowerCase().trim();
  const publicRuns = remote
    ? runs.filter(isRemotePublicRun).filter(run =>
        [run.runId, stateLabels[run.state]].join(" ").toLowerCase().includes(term))
    : [];
  const localRuns = remote ? [] : (runs as DurableRun[]);
  const visibleRuns = remote
    ? publicRuns
    : localRuns.filter((run) => {
        if (![run.runId, run.promptPreview, run.agentId, stateLabels[run.state]]
          .join(" ").toLowerCase().includes(term)) return false;
        if (originFilter === "all") return true;
        if (originFilter === "mcp") return run.clientId === MCP_RUN_CLIENT_ID;
        if (originFilter === "desktop") return isLocalDesktopRunOrigin(run.clientId);
        return run.clientId !== MCP_RUN_CLIENT_ID && !isLocalDesktopRunOrigin(run.clientId);
      });

  const selected = visibleRuns.find(run => run.runId === reveal?.id);
  const target = usePanelReveal(reveal, error ? undefined : selected?.runId, () => {
    setQuery("");
    setOriginFilter("all");
  });

  async function review(runId: string) {
    const epoch = actionEpochRef.current;
    setReviewing(runId);
    setActionError(null);
    try {
      const result = await onReview(runId);
      if (epoch !== actionEpochRef.current) return;
      setReviews((current) => ({ ...current, [runId]: result }));
    } catch (error) {
      if (epoch !== actionEpochRef.current) return;
      setActionError(String(error));
    } finally {
      if (epoch === actionEpochRef.current) setReviewing(null);
    }
  }

  async function promote(runId: string) {
    const target = remote ? undefined : localRuns.find((run) => run.runId === runId);
    if (!target || !target.execution?.finalFingerprint ||
      reviews[runId]?.fingerprint !== target.execution.finalFingerprint ||
      (target.approval && !approvalMatchesRun(target))) {
      setActionError("This review no longer matches the run. Refresh and review again.");
      return;
    }
    if (target.approval && !approvalIsActive(target.approval, Date.now())) {
      setActionError("Approval expired · review and approve again");
      return;
    }
    const epoch = actionEpochRef.current;
    setReviewing(runId);
    setActionError(null);
    try {
      await onPromote(runId);
      if (epoch !== actionEpochRef.current) return;
      setReviews((current) => {
        const next = { ...current };
        delete next[runId];
        return next;
      });
      onRefresh();
    } catch (error) {
      if (epoch !== actionEpochRef.current) return;
      setActionError(String(error));
    } finally {
      if (epoch === actionEpochRef.current) setReviewing(null);
    }
  }

  async function approve(runId: string) {
    const epoch = actionEpochRef.current;
    setReviewing(runId);
    setActionError(null);
    try {
      await onApprove(runId);
      if (epoch !== actionEpochRef.current) return;
      onRefresh();
    } catch (error) {
      if (epoch !== actionEpochRef.current) return;
      setActionError(String(error));
    } finally {
      if (epoch === actionEpochRef.current) setReviewing(null);
    }
  }

  async function keepForReview(runId: string) {
    if (!window.confirm(KEEP_CONFIRMATION)) {
      return;
    }
    const epoch = actionEpochRef.current;
    setReviewing(runId);
    setActionError(null);
    try {
      await onKeepForReview(runId);
      if (epoch !== actionEpochRef.current) return;
      setFocusKeptRunId(runId);
      onRefresh();
    } catch (error) {
      if (epoch !== actionEpochRef.current) return;
      setActionError(String(error));
    } finally {
      if (epoch === actionEpochRef.current) setReviewing(null);
    }
  }

  async function discard(runId: string) {
    if (!window.confirm(DISCARD_CONFIRMATION)) {
      return;
    }
    const epoch = actionEpochRef.current;
    setReviewing(runId);
    setActionError(null);
    try {
      await onDiscard(runId);
      if (epoch !== actionEpochRef.current) return;
      setReviews((current) => {
        const next = { ...current };
        delete next[runId];
        return next;
      });
      onRefresh();
    } catch (error) {
      if (epoch !== actionEpochRef.current) return;
      setActionError(String(error));
    } finally {
      if (epoch === actionEpochRef.current) setReviewing(null);
    }
  }

  async function retry(runId: string) {
    const prompt = retryPrompts[runId]?.trim() ?? "";
    if (!prompt) return;
    const epoch = actionEpochRef.current;
    setReviewing(runId);
    setActionError(null);
    try {
      await onRetry(runId, prompt);
      if (epoch !== actionEpochRef.current) return;
      setRetryPrompts((current) => ({ ...current, [runId]: "" }));
      onRefresh();
    } catch (error) {
      if (epoch !== actionEpochRef.current) return;
      setActionError(String(error));
    } finally {
      if (epoch === actionEpochRef.current) setReviewing(null);
    }
  }

  async function steer(runId: string) {
    const text = steerPrompts[runId]?.trim() ?? "";
    if (!text) return;
    const epoch = actionEpochRef.current;
    setReviewing(runId);
    setActionError(null);
    try {
      await onSteer(runId, text);
      if (epoch !== actionEpochRef.current) return;
      setSteerPrompts((current) => ({ ...current, [runId]: "" }));
      onRefresh();
    } catch (error) {
      if (epoch !== actionEpochRef.current) return;
      setActionError(String(error));
    } finally {
      if (epoch === actionEpochRef.current) setReviewing(null);
    }
  }

  async function cancel(runId: string) {
    if (!window.confirm(remote ? "Cancel this remote run?" : "Cancel this MCP-owned run?")) return;
    const epoch = actionEpochRef.current;
    setReviewing(runId);
    setActionError(null);
    try {
      await onCancel(runId);
      if (epoch !== actionEpochRef.current) return;
      onRefresh();
    } catch (error) {
      if (epoch !== actionEpochRef.current) return;
      setActionError(String(error));
    } finally {
      if (epoch === actionEpochRef.current) setReviewing(null);
    }
  }

  async function loadEvents(runId: string, afterSeq = 0) {
    if (remote) return;
    const epoch = actionEpochRef.current;
    setEventLoading(runId);
    setEventErrors((current) => {
      const next = { ...current };
      delete next[runId];
      return next;
    });
    try {
      const page = await onEvents(runId, afterSeq, 80);
      if (epoch !== actionEpochRef.current) return;
      setEventPages((current) => {
        const previous = afterSeq === 0 ? undefined : current[runId];
        const entries = [...(previous?.entries ?? []), ...page.entries].filter(
          (entry, index, all) => all.findIndex((candidate) => candidate.seq === entry.seq) === index,
        );
        return {
          ...current,
          [runId]: { ...page, entries },
        };
      });
    } catch (error) {
      if (epoch !== actionEpochRef.current) return;
      setEventErrors((current) => ({ ...current, [runId]: String(error) }));
    } finally {
      if (epoch === actionEpochRef.current) setEventLoading(null);
    }
  }

  return (
    <section className="run-inspector gp-operator studio-ptah" aria-label="Durable task runs">
      <div className="run-inspector-header">
        <div>
          <h2>Task runs <span>{visibleRuns.length}</span></h2>
          <p className="run-inspector-subtitle">
            {remote
              ? "Public run status and counts from the selected service-owned Lane."
              : "Durable progress and verification from desktop and MCP activity."}
          </p>
          {scope ? (
            <LaneScopeLine scope={scope} compact />
          ) : laneTitle ? (
            <div className="panel-context-scope">
              Lane: {laneTitle}{runtimeLabel ? ` · ${runtimeLabel}` : ""}
            </div>
          ) : null}
        </div>
        <button
          type="button"
          className="icon-btn run-inspector-refresh"
          aria-label="Refresh task runs"
          title="Refresh task runs"
          onClick={onRefresh}
          disabled={busy}
        >
          ↻
        </button>
      </div>

      <input
        type="search"
        value={query}
        aria-label="Find runs"
        placeholder={remote ? "Find by run ID or status…" : "Find by prompt, agent, ID or status…"}
        onChange={(event) => setQuery(event.target.value)}
      />
      <div className="run-inspector-controls">
        {remote ? (
          <span className="run-inspector-filter">Source · Remote service</span>
        ) : (
          <label className="run-inspector-filter">
            <span>Source</span>
            <select
              aria-label="Filter task runs by source"
              value={originFilter}
              onChange={(event) =>
                setOriginFilter(event.target.value as typeof originFilter)
              }
            >
              <option value="all">All sources</option>
              <option value="desktop">Desktop</option>
              <option value="mcp">MCP coordinator</option>
              <option value="other">Other</option>
            </select>
          </label>
        )}
        <label className="run-inspector-watch">
          <input
            type="checkbox"
            aria-label="Watch live updates"
            checked={watchValue}
            onChange={(event) => setWatchValue(event.target.checked)}
          />
          <span>Watch live</span>
        </label>
      </div>

      {reveal && !selected && !error && !busy && !query && originFilter === "all" && (
        <p className="op-caution">The requested run is unavailable in this Lane.</p>
      )}
      {error ? (
        <StateCard
          variant="error"
          title={remote ? "Remote task history is unavailable" : "Task history could not be refreshed"}
          description={
            remote
              ? "The service-owned Lane is still identified, but its durable Runs could not be read. Retry when the service is available."
              : "Your durable Run history is unchanged. Retry the refresh, or open the technical details if support needs the diagnostic."
          }
          actionLabel="Retry refresh"
          onAction={onRefresh}
          technicalDetail={error}
        />
      ) : runs.length === 0 ? (
        <StateCard
          variant="empty"
          title="No durable Build runs yet"
          description={
            remote
              ? "Submit work to the selected service-owned Lane to see its queued and completed Runs here."
              : "Submit a Build prompt to see its queued, running, and completed Runs here."
          }
        />
      ) : visibleRuns.length === 0 ? (
        <StateCard
          variant="empty"
          title="No Runs match this filter"
          description="Choose another Run source or clear the filter to see the available history."
        />
      ) : (
        <div className="run-list">
          {remote
            ? publicRuns.map((run) => {
                const usage = publicUsage(run);
                const progress = publicProgressLabel(run);
                const live = run.state === "running" || run.state === "queued";
                const permissions =
                  run.permissionRequestedCount ||
                  run.permissionGrantedCount ||
                  run.permissionDeniedCount
                    ? `${run.permissionRequestedCount} requested · ${run.permissionGrantedCount} granted · ${run.permissionDeniedCount} denied`
                    : null;
                return (
                  <article
                    className={`run-card state-${run.state}`}
                    key={run.runId}
                    tabIndex={-1}
                    data-run-id={run.runId}
                    ref={selected?.runId === run.runId ? target : undefined}
                    aria-current={selected?.runId === run.runId || undefined}
                  >
                    <div className="run-card-heading">
                      <span className="run-state">
                        <span className="run-state-dot" aria-hidden />
                        {stateLabels[run.state]}
                      </span>
                      <span className="run-origin" title="Run submitted by Remote service">
                        Remote service
                      </span>
                      <time dateTime={run.updatedAt}>{timeLabel(run.updatedAt)}</time>
                    </div>
                    <div
                      className="run-prompt"
                      title="Prompt is not included in the public run summary"
                    >
                      Run {run.runId}
                    </div>
                    <div className="run-callout" role="note">
                      Public summary · prompt, response, paths, and promotion details are not
                      included.
                    </div>
                    {progress && (
                      <div className="run-progress" aria-label="Run progress">
                        <div className="run-progress-label">
                          <span>{progress}</span>
                        </div>
                        {run.progressRound != null &&
                          run.progressMaxRounds != null &&
                          run.progressMaxRounds > 0 && (
                            <div className="run-progress-track" aria-hidden>
                              <span
                                style={{
                                  width: `${Math.min(
                                    100,
                                    (run.progressRound / Math.max(1, run.progressMaxRounds)) * 100,
                                  )}%`,
                                }}
                              />
                            </div>
                          )}
                      </div>
                    )}
                    {run.state === "queued" && (
                      <div className="run-queue-callout" role="status">
                        Waiting for an execution slot
                        {run.queuePosition != null ? ` · position ${run.queuePosition}` : ""}
                      </div>
                    )}
                    <div className="run-metrics">
                      <span>{run.changeCount} files</span>
                      <span>
                        {run.testCount === 0
                          ? "No tests observed"
                          : `${run.testCount} tests observed`}
                      </span>
                      <span>{usage.label}</span>
                      {permissions && <span>{permissions}</span>}
                    </div>
                    <RunUsage usage={usage} />
                    {run.state === "interrupted" && (
                      <div className="run-callout" role="status">
                        This run stopped after restart. Recovery and retry details are not included
                        in this public summary.
                      </div>
                    )}
                    <div className="run-callout" role="note">
                      The event timeline is not included in this public summary.
                    </div>
                    {live && (
                      <div className="run-control">
                        <label htmlFor={`steer-prompt-${run.runId}`}>Steering prompt</label>
                        <textarea
                          id={`steer-prompt-${run.runId}`}
                          value={steerPrompts[run.runId] ?? ""}
                          onChange={(event) =>
                            setSteerPrompts((current) => ({
                              ...current,
                              [run.runId]: event.target.value,
                            }))
                          }
                          placeholder="Guide the current turn at its next safe boundary"
                          rows={2}
                          disabled={reviewing === run.runId}
                        />
                        <div className="run-actions">
                          <button
                            type="button"
                            className="composer-chip"
                            onClick={() => void steer(run.runId)}
                            disabled={
                              reviewing === run.runId || !(steerPrompts[run.runId] ?? "").trim()
                            }
                          >
                            {reviewing === run.runId ? "Sending…" : "Steer now"}
                          </button>
                          <button
                            type="button"
                            className="composer-chip quiet"
                            onClick={() => void cancel(run.runId)}
                            disabled={reviewing === run.runId}
                          >
                            Cancel run
                          </button>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })
            : (visibleRuns as DurableRun[]).map((run) => {
            const verification = run.aggregates.verification;
            const currentReview = reviews[run.runId];
            const eventPage = eventPages[run.runId];
            const eventError = eventErrors[run.runId];
            const approvalValid = approvalMatchesRun(run);
            const approvalActive = approvalValid && approvalIsActive(run.approval, approvalNowMs);
            const changed = currentReview && run.execution?.promotionState === "ready" &&
              (!run.execution.finalFingerprint || currentReview.fingerprint !== run.execution.finalFingerprint);
            const requiresDurableApproval = runRequiresDurableApproval(run.clientId);
            const canPersistDesktopApproval = isScopedDurableApprovalOrigin(run.clientId);
            const usage = localUsage(run);
            const stopCause = stopCauseLabel(run);
            return (
              <article
                className={`run-card state-${run.state}`}
                key={run.runId}
                tabIndex={-1}
                data-run-id={run.runId}
                ref={selected?.runId === run.runId ? target : undefined}
                aria-current={selected?.runId === run.runId || undefined}
              >
                <div className="run-card-heading">
                  <span className="run-state">
                    <span className="run-state-dot" aria-hidden />
                    {stateLabels[run.state]}
                  </span>
                  <span
                    className="run-origin"
                    title={`Run submitted by ${remote ? "Remote service" : runOriginLabel(run)}`}
                  >
                    {remote ? "Remote service" : runOriginLabel(run)}
                  </span>
                  <span
                    className="run-execution-mode"
                    title={`Execution mode: ${runExecutionLabel(run)}`}
                  >
                    {runExecutionLabel(run)}
                  </span>
                  <time dateTime={run.updatedAt}>{timeLabel(run.updatedAt)}</time>
                </div>
                <code className="op-run-id">{run.runId}</code>
                {run.parentRunId && (
                  <p className="op-muted">
                    Continues {run.parentRunId}
                    {run.checkpointId && <> · checkpoint {run.checkpointId}</>}
                  </p>
                )}
                <div className="run-prompt" title={run.promptPreview}>
                  {run.promptPreview || "Untitled Build run"}
                </div>
                {run.progress && (
                  <div className="run-progress" aria-label="Run progress">
                    <div className="run-progress-label">
                      <span>
                        Round {run.progress.round}/{run.progress.maxRounds}
                      </span>
                      <span>{run.progress.lastTool || "model step"}</span>
                    </div>
                    <div className="run-progress-track" aria-hidden>
                      <span
                        style={{
                          width: `${Math.min(100, (run.progress.round / Math.max(1, run.progress.maxRounds)) * 100)}%`,
                        }}
                      />
                    </div>
                    <div className="run-progress-detail">{run.progress.detail}</div>
                  </div>
                )}
                {run.state === "queued" && (
                  <div className="run-queue-callout" role="status">
                    Waiting for an execution slot
                    {run.queuePosition != null ? ` · position ${run.queuePosition}` : ""}
                  </div>
                )}
                <div className="run-metrics">
                  <span>{run.aggregates.changes.length} files</span>
                  <span>{testLabel(run)}</span>
                  {verification && <span>Verification: {verification.status}</span>}
                  <span>{usage.label}</span>
                </div>
                <RunUsage usage={usage} />
                <RunEvidence run={run} />
                {stopCause && (
                  <div className="run-callout" role="status">
                    Stop cause: {stopCause}
                  </div>
                )}
                {run.state === "interrupted" && (
                  <div className="run-callout" role="status">
                    This run stopped after restart. Review it before starting a linked retry.
                  </div>
                )}
                {!remote && run.state === "interrupted" && run.clientId === MCP_RUN_CLIENT_ID && (
                  <div className="run-retry">
                    <label htmlFor={`retry-prompt-${run.runId}`}>Fresh recovery prompt</label>
                    <textarea
                      id={`retry-prompt-${run.runId}`}
                      value={retryPrompts[run.runId] ?? ""}
                      onChange={(event) =>
                        setRetryPrompts((current) => ({
                          ...current,
                          [run.runId]: event.target.value,
                        }))
                      }
                      placeholder="Describe what the replacement run should do next"
                      rows={2}
                      disabled={reviewing === run.runId}
                    />
                    <button
                      type="button"
                      className="composer-chip"
                      onClick={() => void retry(run.runId)}
                      disabled={reviewing === run.runId || !(retryPrompts[run.runId] ?? "").trim()}
                    >
                      {reviewing === run.runId ? "Retrying…" : "Retry interrupted run"}
                    </button>
                  </div>
                )}
                {run.clientId === MCP_RUN_CLIENT_ID &&
                  (run.state === "running" || run.state === "queued") && (
                    <div className="run-control">
                      <label htmlFor={`steer-prompt-${run.runId}`}>Steering prompt</label>
                      <textarea
                        id={`steer-prompt-${run.runId}`}
                        value={steerPrompts[run.runId] ?? ""}
                        onChange={(event) =>
                          setSteerPrompts((current) => ({
                            ...current,
                            [run.runId]: event.target.value,
                          }))
                        }
                        placeholder="Guide the current turn at its next safe boundary"
                        rows={2}
                        disabled={reviewing === run.runId}
                      />
                      <div className="run-actions">
                        <button
                          type="button"
                          className="composer-chip"
                          onClick={() => void steer(run.runId)}
                          disabled={reviewing === run.runId || !(steerPrompts[run.runId] ?? "").trim()}
                        >
                          {reviewing === run.runId ? "Sending…" : "Steer now"}
                        </button>
                        <button
                          type="button"
                          className="composer-chip quiet"
                          onClick={() => void cancel(run.runId)}
                          disabled={reviewing === run.runId}
                        >
                          Cancel run
                        </button>
                      </div>
                    </div>
                  )}
                {run.retryOf && (
                  <div className="run-callout" role="status">
                    Explicit retry of interrupted run {run.retryOf}
                  </div>
                )}
                {run.errorCode && run.state !== "interrupted" && (
                  <div className="run-error" role="status">
                    {run.errorCode.replaceAll("_", " ")}
                  </div>
                )}
                <div className="run-actions run-event-actions">
                  <button
                    type="button"
                    className="composer-chip quiet"
                    onClick={() => void loadEvents(run.runId)}
                    disabled={eventLoading === run.runId}
                  >
                    {eventLoading === run.runId
                      ? "Loading events…"
                      : eventPage
                        ? "Refresh events"
                        : "Replay events"}
                  </button>
                </div>
                {eventError && (
                  <div className="run-error" role="alert">
                    Could not load the event timeline: {eventError}
                  </div>
                )}
                {eventPage && (
                  <details className="run-events" open>
                    <summary>Run timeline · {eventPage.entries.length} events</summary>
                    {eventPage.cursorExpired && (
                      <div className="run-callout" role="status">
                        Older events are no longer retained. Durable progress, changes, tests,
                        and handoff remain available.
                      </div>
                    )}
                    {eventPage.entries.length > 0 ? (
                      <ol className="run-event-list">
                        {eventPage.entries.map((entry) => (
                          <li className="run-event-row" key={entry.seq}>
                            <time dateTime={entry.ts}>{timeLabel(entry.ts)}</time>
                            <span className="run-event-detail">{eventLabel(entry.update)}</span>
                          </li>
                        ))}
                      </ol>
                    ) : (
                      <div className="run-event-empty">No retained events in this page.</div>
                    )}
                    {!eventPage.cursorExpired && eventPage.nextCursor != null && (
                      <button
                        type="button"
                        className="composer-chip quiet"
                        onClick={() => void loadEvents(run.runId, eventPage.nextCursor ?? 0)}
                        disabled={eventLoading === run.runId}
                      >
                        Load more events
                      </button>
                    )}
                  </details>
                )}
                {!remote && run.execution?.mode === "isolated_worktree" &&
                  run.state === "completed" && (
                    <div className="run-promotion" aria-label="Isolated run actions">
                      <div className="run-promotion-status">
                        Isolated · {run.execution.promotionState.replaceAll("_", " ")}
                      </div>
                      {run.approval && (
                        <div
                          className={`run-approval ${approvalActive ? "is-active" : "is-expired"}`}
                          role="status"
                        >
                          {!approvalValid
                            ? "Approval does not match this run. Refresh before continuing."
                            : approvalActive
                            ? `Approval active until ${timeLabel(run.approval.expiresAt)}`
                            : "Approval expired · review and approve again"}
                        </div>
                      )}
                      {run.execution.promotionState === "conflicted" && (
                        <div className="run-callout run-promotion-conflict" role="alert">
                          {CONFLICT_COPY}
                        </div>
                      )}
                      {run.execution.promotionState === "discarded" && (
                        <div className="run-callout" role="status">
                          {DISCARD_STATUS}
                        </div>
                      )}
                      {run.execution.promotionState === "kept_for_review" && (
                        <div
                          className="run-callout run-promotion-kept"
                          role="status"
                          aria-live="polite"
                          tabIndex={-1}
                          ref={run.runId === focusKeptRunId ? keptStatusRef : undefined}
                        >
                          {keptRetentionCopy(run, currentReview)}
                        </div>
                      )}
                      {changed && (
                        <div className="run-error" role="alert">
                          The patch differs from the recorded run. Refresh and review again.
                        </div>
                      )}
                      {currentReview?.diffTruncated && (
                        <div className="run-callout run-promotion-truncated" role="status">
                          {run.execution.promotionState === "kept_for_review"
                            ? "This retained worktree review is truncated, so the exact patch is not fully visible. Keep is terminal and did not write the source workspace; Apply and Discard stay unavailable."
                            : "This review is truncated, so the exact patch is not fully visible. Keep and Apply stay unavailable until a complete reviewable patch is available."}
                        </div>
                      )}
                      <div className="run-actions">
                        {(run.execution.promotionState === "ready" ||
                          run.execution.promotionState === "kept_for_review") && (
                          <button
                            type="button"
                            className="composer-chip"
                            onClick={() => void review(run.runId)}
                            disabled={reviewing === run.runId}
                          >
                            {reviewing === run.runId ? "Reviewing…" : "Review diff"}
                          </button>
                        )}
                        {canPersistDesktopApproval &&
                          run.execution.promotionState === "ready" &&
                          currentReview &&
                          !currentReview.diffTruncated && !changed &&
                          (!run.approval || approvalValid) &&
                          !approvalActive && (
                            <button
                              type="button"
                              className="composer-chip on"
                              onClick={() => void approve(run.runId)}
                              disabled={reviewing === run.runId}
                            >
                              {reviewing === run.runId
                                ? "Approving…"
                                : "Approve for promotion"}
                            </button>
                          )}
                        {run.execution.promotionState === "ready" &&
                          currentReview &&
                          !currentReview.diffTruncated && !changed &&
                          (!run.approval || approvalValid) &&
                          isLocalDesktopKeepOrigin(run) && (
                            <>
                              <p
                                className="run-promotion-keep-copy"
                                id={`keep-irreversible-${run.runId}`}
                              >
                                Keep is irreversible. It does not write the source workspace, and
                                Apply and Discard will no longer be available.
                              </p>
                              <button
                                type="button"
                                className="composer-chip"
                                onClick={() => void keepForReview(run.runId)}
                                disabled={reviewing === run.runId}
                                aria-describedby={`keep-irreversible-${run.runId}`}
                              >
                                {reviewing === run.runId ? "Keeping…" : "Keep for review"}
                              </button>
                            </>
                          )}
                        {run.execution.promotionState === "ready" &&
                          currentReview &&
                          !currentReview.diffTruncated && !changed &&
                          (!run.approval || approvalActive) &&
                          (!requiresDurableApproval ||
                            (canPersistDesktopApproval && approvalActive)) && (
                            <button
                              type="button"
                              className="composer-chip on"
                              onClick={() => void promote(run.runId)}
                              disabled={reviewing === run.runId}
                            >
                              Apply exact reviewed patch
                            </button>
                          )}
                        {run.execution.promotionState !== "promoted" &&
                          run.execution.promotionState !== "discarded" &&
                          run.execution.promotionState !== "kept_for_review" && (
                            <button
                              type="button"
                              className="composer-chip quiet"
                              onClick={() => void discard(run.runId)}
                              disabled={reviewing === run.runId}
                            >
                              Discard
                            </button>
                          )}
                      </div>
                      {currentReview && run.execution.promotionState !== "discarded" && (
                        <details className="run-review" open>
                          <summary>{reviewSummary(currentReview)}</summary>
                          {currentReview.fingerprint && <code className="op-run-id">Fingerprint {currentReview.fingerprint}</code>}
                          {currentReview.diff && currentReview.retentionVerification !== "worktree_missing" ? (
                            <ChangeDiff
                              key={currentReview.fingerprint}
                              text={currentReview.diff}
                              files={currentReview.changedFiles.map((file) => file.path)}
                              truncated={currentReview.diffTruncated}
                            />
                          ) : (
                            <pre>{reviewDiffText(currentReview)}</pre>
                          )}
                        </details>
                      )}
                    </div>
                  )}
                {run.finalResponse && (
                  <details className="run-handoff">
                    <summary>Handoff</summary>
                    <div>{run.finalResponse}</div>
                  </details>
                )}
              </article>
            );
          })}
        </div>
      )}
      {actionError && (
        <div className="run-error" role="alert">
          {actionError}
        </div>
      )}
    </section>
  );
}
