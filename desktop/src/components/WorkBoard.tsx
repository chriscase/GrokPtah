import { useEffect, useMemo, useState, type FormEvent } from "react";
import type {
  DurableWorkAttempt,
  DurableWorkItem,
  RemoteWorkSnapshot,
  WorkTraversalStatus,
} from "../lib/protocol";
import type { LaneScope } from "./LaneScopeLine";
import { LaneScopeLine } from "./LaneScopeLine";
import { StateCard } from "./StateCard";
import { VerifiedChangePanel } from "./VerifiedChangePanel";
import type { VerifiedChangeView } from "../lib/verifiedChange";

type WorkFilter = "all" | "active" | "attention" | "completed";

export type WorkBoardProps = {
  items: DurableWorkItem[];
  selectedWorkId: string | null;
  /** A new explicit Command Center handoff can reselect the same Work Item. */
  revealRequest?: number;
  snapshot: RemoteWorkSnapshot | null;
  scope: LaneScope;
  busy?: boolean;
  error?: string | null;
  sourceLabel?: string;
  traversalStatus?: WorkTraversalStatus;
  /** Background polling is holding an established continuation instead of replacing it. */
  pagesHeld?: boolean;
  /** `current` is the only status that may drive detail actions from `snapshot`. */
  detailStatus?: "current" | "loading" | "error";
  detailError?: string | null;
  onRetryDetail?: () => void;
  onLoadMore?: () => void;
  onRetryTraversal?: () => void;
  onRefresh: () => void;
  onSelect: (workId: string) => void;
  mutationsEnabled?: boolean;
  onCreate?: (kind: string, objective: string, priority: number, requiresApproval: boolean) => Promise<void>;
  onAssign?: (workId: string, assignedAgentId: string | null, expectedRevision: number) => Promise<void>;
  onRetry?: (workId: string, reason: string, expectedRevision: number) => Promise<void>;
  onApprove?: (workId: string, note: string | undefined, expectedRevision: number) => Promise<void>;
  onCancel?: (workId: string, reason: string, expectedRevision: number) => Promise<void>;
  onOpenLane?: (sessionId: string) => void;
  onOpenRun?: (runId: string) => void;
  verifiedChange?: VerifiedChangeView | null;
  onVerifiedChange?: (
    action: "prepare" | "start" | "status" | "apply" | "discard",
    input: {
      agentId: string;
      objective: string;
      allowedFiles: string[];
      checkProfileId: string;
      workId?: string;
      candidateDigest?: string;
    },
  ) => Promise<VerifiedChangeView>;
};

function stateLabel(value: string): string {
  return value.replaceAll("_", " ");
}

function filterLabel(value: WorkFilter): string {
  if (value === "all") return "All";
  if (value === "attention") return "Needs attention";
  return value[0].toUpperCase() + value.slice(1);
}

function isActive(state: DurableWorkItem["state"]): boolean {
  return ["leased", "running", "awaiting_input", "awaiting_approval", "review"].includes(state);
}

export function needsAttention(state: DurableWorkItem["state"]): boolean {
  return ["blocked", "awaiting_input", "awaiting_approval", "review", "failed"].includes(state);
}

function isCompleted(state: DurableWorkItem["state"]): boolean {
  return state === "succeeded" || state === "cancelled";
}

export function dateLabel(value: string): string {
  const timestamp = new Date(value).getTime();
  if (!Number.isFinite(timestamp)) return "Unknown time";
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(timestamp);
}

function progressLabel(item: DurableWorkItem): string {
  if (!item.progress) return "No progress reported";
  if (item.progress.percent == null) return item.progress.summary;
  return `${item.progress.percent}% · ${item.progress.summary}`;
}

function attemptSummary(attempt: DurableWorkAttempt): string {
  const runCount = attempt.linkedRunIds.length;
  return `${stateLabel(attempt.state)} · ${runCount} ${runCount === 1 ? "Run" : "Runs"}`;
}

export function WorkBoard({
  items,
  selectedWorkId,
  revealRequest,
  snapshot,
  scope,
  busy = false,
  error,
  sourceLabel = "Durable workload",
  traversalStatus = "complete",
  pagesHeld = false,
  detailStatus = "current",
  detailError = null,
  onRetryDetail,
  onLoadMore,
  onRetryTraversal,
  onRefresh,
  onSelect,
  mutationsEnabled = false,
  onCreate,
  onAssign,
  onRetry,
  onApprove,
  onCancel,
  onOpenLane,
  onOpenRun,
  verifiedChange = null,
  onVerifiedChange,
}: WorkBoardProps) {
  const [filterChoice, setFilterChoice] = useState<{ value: WorkFilter; request?: number }>({ value: "all" });
  const filter = filterChoice.request === revealRequest ? filterChoice.value : "all";
  const [createOpen, setCreateOpen] = useState(false);
  const [createKind, setCreateKind] = useState("implementation");
  const [createObjective, setCreateObjective] = useState("");
  const [createPriority, setCreatePriority] = useState("0");
  const [createRequiresApproval, setCreateRequiresApproval] = useState(false);
  const [agentId, setAgentId] = useState("");
  const [approvalNote, setApprovalNote] = useState("");
  const [verifiedObjective, setVerifiedObjective] = useState("");
  const [verifiedFiles, setVerifiedFiles] = useState("src/ledger.rs, src/report.rs");
  const [verifiedProfileId, setVerifiedProfileId] = useState("balance-regression");
  const [verifiedView, setVerifiedView] = useState<VerifiedChangeView | null>(verifiedChange);
  const [verifiedError, setVerifiedError] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const visibleItems = useMemo(
    () =>
      items.filter((item) => {
        if (filter === "active") return isActive(item.state);
        if (filter === "attention") return needsAttention(item.state);
        if (filter === "completed") return isCompleted(item.state);
        return true;
      }),
    [filter, items],
  );
  const listed = items.find((item) => item.workId === selectedWorkId) ?? null;
  const detailCurrent =
    detailStatus === "current" &&
    listed != null &&
    snapshot?.work.workId === listed.workId;
  const selected = detailCurrent && snapshot ? snapshot.work : listed;
  const detailActions = Boolean(detailCurrent && mutationsEnabled);
  const activeCount = items.filter((item) => isActive(item.state)).length;
  const attentionCount = items.filter((item) => needsAttention(item.state)).length;
  const completedCount = items.filter((item) => isCompleted(item.state)).length;

  useEffect(() => {
    setAgentId(selected?.assignedAgentId ?? "");
    setApprovalNote("");
  }, [selected?.assignedAgentId, selected?.workId]);

  useEffect(() => {
    setVerifiedView(verifiedChange);
  }, [verifiedChange]);

  function verifiedInput(view?: VerifiedChangeView | null) {
    const allowedFiles = verifiedFiles
      .split(",")
      .map((path) => path.trim())
      .filter(Boolean);
    return {
      agentId: agentId.trim(),
      objective: verifiedObjective.trim(),
      allowedFiles,
      checkProfileId: verifiedProfileId.trim(),
      workId: view?.workId ?? verifiedView?.workId ?? undefined,
      candidateDigest: view?.candidateDigest ?? verifiedView?.candidateDigest ?? undefined,
    };
  }

  async function submitVerified(action: "prepare" | "start" | "status" | "apply" | "discard") {
    if (!onVerifiedChange) return;
    setActionBusy(true);
    setVerifiedError(null);
    try {
      let view = await onVerifiedChange(action, verifiedInput());
      setVerifiedView(view);
      if (action === "start" && view.workId) {
        const deadline = Date.now() + 15_000;
        while (
          (view.workState === "running" || view.workState === "leased") &&
          Date.now() < deadline
        ) {
          await new Promise((resolve) => setTimeout(resolve, 400));
          view = await onVerifiedChange("status", verifiedInput(view));
          setVerifiedView(view);
        }
      }
    } catch (error) {
      setVerifiedError(String(error));
    } finally {
      setActionBusy(false);
    }
  }

  async function perform(action: () => Promise<void>) {
    setActionBusy(true);
    setActionError(null);
    try {
      await action();
      return true;
    } catch (error) {
      setActionError(String(error));
      return false;
    } finally {
      setActionBusy(false);
    }
  }

  async function submitCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!onCreate || !createObjective.trim()) return;
    const succeeded = await perform(async () => {
      await onCreate(
        createKind.trim() || "implementation",
        createObjective.trim(),
        Number.parseInt(createPriority, 10) || 0,
        createRequiresApproval,
      );
    });
    if (succeeded) {
      setCreateObjective("");
      setCreateOpen(false);
    }
  }

  return (
    <section className="work-board" aria-label="Durable work">
      <div className="work-board-header">
        <div>
          <div className="run-inspector-header">
            <div>
              <strong>Work</strong>
              <p className="run-inspector-subtitle">
                Durable objectives survive Lane archival and service reconnects.
              </p>
            </div>
            <button type="button" className="run-inspector-refresh" onClick={onRefresh} disabled={busy}>
              {busy ? "…" : "↻"}
            </button>
            {mutationsEnabled && onCreate && (
              <button type="button" onClick={() => setCreateOpen((open) => !open)} disabled={actionBusy}>
                {createOpen ? "Close" : "New Work"}
              </button>
            )}
          </div>
          <LaneScopeLine scope={scope} compact />
        </div>
      </div>

      {onVerifiedChange && (
        <form
          className="verified-change-form"
          onSubmit={(event) => {
            event.preventDefault();
            void submitVerified("prepare");
          }}
        >
          <label>
            Objective
            <input value={verifiedObjective} onChange={(event) => setVerifiedObjective(event.target.value)} />
          </label>
          <label>
            Allowed files
            <input value={verifiedFiles} onChange={(event) => setVerifiedFiles(event.target.value)} />
          </label>
          <label>
            Check profile
            <input value={verifiedProfileId} onChange={(event) => setVerifiedProfileId(event.target.value)} />
          </label>
          <button type="submit" disabled={actionBusy || !verifiedObjective.trim()}>
            Prepare
          </button>
          <button
            type="button"
            disabled={actionBusy || verifiedView?.readiness?.ready !== true}
            onClick={() => void submitVerified("start")}
          >
            Start one attempt
          </button>
          <button
            type="button"
            disabled={actionBusy || !verifiedView?.workId}
            onClick={() => void submitVerified("status")}
          >
            Refresh review
          </button>
          <button
            type="button"
            disabled={
              actionBusy ||
              !verifiedView?.workId ||
              !verifiedView.candidateDigest ||
              verifiedView.phases?.humanApproved !== true ||
              verifiedView.phases?.applied === true
            }
            onClick={() => void submitVerified("apply")}
          >
            Apply exact candidate
          </button>
          <button
            type="button"
            disabled={
              actionBusy ||
              !verifiedView?.workId ||
              !verifiedView.candidateDigest ||
              verifiedView.phases?.applied === true
            }
            onClick={() => void submitVerified("discard")}
          >
            Discard exact candidate
          </button>
          <VerifiedChangePanel view={verifiedView} error={verifiedError} />
        </form>
      )}

      <div className="work-board-summary" aria-label="Work summary">
        <span>
          {traversalStatus === "complete" ? `${items.length} total` : `${items.length} loaded`}
        </span>
        <span>{activeCount} active</span>
        <span>{attentionCount} needs attention</span>
        <span>{completedCount} complete</span>
        <span className="work-board-source">{sourceLabel}</span>
      </div>
      <p className="sr-only" role="status" aria-live="polite">
        {traversalStatus === "loading" && "Loading work."}
        {traversalStatus === "partial" &&
          `${items.length} work items loaded. The lane is not complete.`}
        {traversalStatus === "complete" &&
          `${items.length} work items. This lane list is complete.`}
        {traversalStatus === "expired" &&
          "The work list changed or its continuation expired. Refresh to start again."}
        {traversalStatus === "error" && "The work list failed."}
        {pagesHeld && traversalStatus !== "expired" && traversalStatus !== "loading"
          ? " Background refresh is holding loaded pages."
          : ""}
        {detailStatus === "loading" ? " Work detail is refreshing. Actions wait for the current detail." : ""}
        {detailStatus === "error" ? " Work detail could not be refreshed." : ""}
      </p>
      {pagesHeld && traversalStatus !== "expired" && (
        <p className="work-board-source">
          Background refresh is holding these loaded pages. Refresh replaces the list.
        </p>
      )}
      {traversalStatus !== "complete" && (
        <p className="work-board-source">
          Counts and filters cover loaded items only.
        </p>
      )}

      <div className="work-board-controls" role="group" aria-label="Work filters">
        {(["all", "active", "attention", "completed"] as WorkFilter[]).map((value) => (
          <button
            key={value}
            type="button"
            className={filter === value ? "is-active" : ""}
            aria-pressed={filter === value}
            onClick={() => setFilterChoice({ value, request: revealRequest })}
          >
            {filterLabel(value)}
          </button>
        ))}
      </div>

      {createOpen && onCreate && (
        <form className="work-create-form" onSubmit={(event) => void submitCreate(event)}>
          <label>
            Kind
            <input value={createKind} onChange={(event) => setCreateKind(event.target.value)} maxLength={96} />
          </label>
          <label>
            Objective
            <textarea
              value={createObjective}
              onChange={(event) => setCreateObjective(event.target.value)}
              placeholder="What should persist beyond this Lane?"
              required
              maxLength={32768}
              rows={3}
            />
          </label>
          <label>
            Priority
            <input type="number" value={createPriority} onChange={(event) => setCreatePriority(event.target.value)} />
          </label>
          <label className="work-create-check">
            <input
              type="checkbox"
              checked={createRequiresApproval}
              onChange={(event) => setCreateRequiresApproval(event.target.checked)}
            />
            Require human approval before completion
          </label>
          <button type="submit" disabled={actionBusy || !createObjective.trim()}>
            {actionBusy ? "Creating…" : "Create durable Work"}
          </button>
        </form>
      )}

      {actionError && <p className="work-action-error" role="alert">Work action failed: {actionError}</p>}

      {traversalStatus === "expired" && (
        <StateCard
          variant="error"
          title="Work list needs a fresh start"
          description="The lane changed, or the continuation expired. Refresh replaces this page. It does not append it."
          actionLabel="Refresh"
          onAction={onRetryTraversal ?? onRefresh}
        />
      )}

      {detailStatus === "loading" && (
        <p className="work-board-source">
          Refreshing this Work Item. Actions wait until the current detail arrives.
        </p>
      )}
      {detailStatus === "error" && (
        <StateCard
          variant="error"
          title="Work detail could not be refreshed"
          description="The loaded list is unchanged. Retry reads this Work Item again. Older detail is not treated as current."
          actionLabel="Retry"
          onAction={onRetryDetail ?? onRefresh}
          technicalDetail={detailError}
        />
      )}

      {error && traversalStatus !== "expired" && (
        <StateCard
          variant="error"
          title="Work could not be refreshed"
          description="The last durable snapshot remains available when possible. Try again or inspect the technical details."
          actionLabel="Retry"
          onAction={onRetryTraversal ?? onRefresh}
          technicalDetail={error}
        />
      )}

      {!busy && !error && items.length === 0 && (
        <StateCard
          variant="empty"
          title="No durable Work Items in this Lane"
          description="Queued prompts and Runs still appear in the regular workflow. Durable Work Items will appear here when a coordinator or service creates them."
        />
      )}

      {items.length > 0 && visibleItems.length === 0 && (
        <StateCard
          variant="empty"
          title="Nothing matches this filter"
          description={
            traversalStatus === "complete"
              ? "Choose another work state to see the rest of this Lane's durable history."
              : "This filter covers loaded items only. Load more before treating it as the whole lane."
          }
        />
      )}
      {traversalStatus === "partial" && onLoadMore && (
        <button type="button" onClick={onLoadMore} disabled={busy}>
          {busy ? "Loading…" : "Load more"}
        </button>
      )}

      {visibleItems.length > 0 && (
        <div className="work-board-layout">
          <div className="work-board-list" role="list" aria-label="Work Items">
            {visibleItems.map((item) => (
              <div
                key={item.workId}
                role="listitem"
              >
                <button
                  type="button"
                  className={`work-card ${selected?.workId === item.workId ? "is-selected" : ""} state-${item.state}`}
                  aria-pressed={selected?.workId === item.workId}
                  onClick={() => onSelect(item.workId)}
                >
                  <span className="work-card-heading">
                    <strong>{item.objective || "Objective is on the item detail"}</strong>
                    <span className="work-card-state">{stateLabel(item.state)}</span>
                  </span>
                  <span className="work-card-meta">
                    {item.kind} · priority {item.priority} · {item.attemptCount} attempts
                  </span>
                  <span className="work-card-progress">{progressLabel(item)}</span>
                  <span className="work-card-meta">Updated {dateLabel(item.updatedAt)}</span>
                </button>
              </div>
            ))}
          </div>

          <div className="work-board-detail" aria-live="polite">
            {!selected ? (
              <StateCard
                variant="empty"
                title="Select a Work Item"
                description="Inspect its durable objective, ownership, attempts, and linked Runs."
              />
            ) : (
              <>
                <div className="work-detail-heading">
                  <div>
                    <span className="work-detail-kicker">{selected.kind}</span>
                    <h2>{selected.objective}</h2>
                  </div>
                  <span className={`work-detail-state state-${selected.state}`}>
                    {stateLabel(selected.state)}
                  </span>
                </div>
                <dl className="work-detail-facts">
                  <div><dt>Agent</dt><dd>{selected.assignedAgentId || "Unassigned"}</dd></div>
                  <div><dt>Created by</dt><dd>{selected.createdBy || "Loading detail"}</dd></div>
                  <div><dt>Attempts</dt><dd>{selected.attemptCount}</dd></div>
                  <div><dt>Approval</dt><dd>{selected.createdBy ? (selected.policy.requiresApproval ? "Required" : "Not required") : "Loading detail"}</dd></div>
                  {selected.approval && <div><dt>Approved by</dt><dd>{selected.approval.reviewerId}</dd></div>}
                  <div><dt>Updated</dt><dd>{dateLabel(selected.updatedAt)}</dd></div>
                  <div><dt>Revision</dt><dd>{selected.revision}</dd></div>
                </dl>
                <div className="work-detail-progress">
                  <strong>Progress</strong>
                  <p>{progressLabel(selected)}</p>
                  {selected.progress?.percent != null && (
                    <progress max={100} value={selected.progress.percent} />
                  )}
                </div>
                <div className="work-detail-actions">
                  {onOpenLane && (
                    <button type="button" onClick={() => onOpenLane(selected.sessionId)}>
                      Open Lane
                    </button>
                  )}
                  {selected.result?.evidence.length ? (
                    <details>
                      <summary>Completion evidence</summary>
                      <ul>{selected.result.evidence.map((evidence) => <li key={evidence}>{evidence}</li>)}</ul>
                    </details>
                  ) : null}
                  {detailActions && !actionBusy && onAssign && !isCompleted(selected.state) && (
                    <form
                      className="work-action-form"
                      onSubmit={(event) => {
                        event.preventDefault();
                        void perform(() => onAssign(selected.workId, agentId.trim() || null, selected.revision));
                      }}
                    >
                      <label>
                        Assigned Agent
                        <input
                          aria-label="Assigned Agent"
                          value={agentId}
                          onChange={(event) => setAgentId(event.target.value)}
                          placeholder="agent id, or blank to unassign"
                        />
                      </label>
                      <button type="submit">{selected.assignedAgentId ? "Update assignment" : "Assign"}</button>
                    </form>
                  )}
                  {detailActions && selected.state === "awaiting_approval" && onApprove && (
                    <form
                      className="work-action-form"
                      onSubmit={(event) => {
                        event.preventDefault();
                        void perform(() => onApprove(selected.workId, approvalNote.trim() || undefined, selected.revision));
                      }}
                    >
                      <label>
                        Review note
                        <input
                          aria-label="Review note"
                          value={approvalNote}
                          onChange={(event) => setApprovalNote(event.target.value)}
                          placeholder="Why is this completion approved?"
                        />
                      </label>
                      <button type="submit">Approve completion</button>
                    </form>
                  )}
                  {detailActions && selected.state === "failed" && selected.createdBy && selected.attemptCount < selected.policy.retry.maxAttempts && onRetry && (
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm("Retry this failed Work Item?")) {
                          void perform(() => onRetry(selected.workId, "operator requested retry", selected.revision));
                        }
                      }}
                    >
                      Retry failed Work
                    </button>
                  )}
                  {detailActions && !isCompleted(selected.state) && onCancel && (
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm("Cancel this durable Work Item?")) {
                          void perform(() => onCancel(selected.workId, "operator cancelled Work Item", selected.revision));
                        }
                      }}
                    >
                      Cancel Work
                    </button>
                  )}
                </div>
                <div className="work-attempts">
                  <strong>Attempt history</strong>
                  {detailCurrent && snapshot?.attempts.length ? (
                    <ol>
                      {snapshot.attempts.map((attempt) => (
                        <li key={attempt.attemptId}>
                          <div>
                            <strong>Attempt {attempt.attemptNumber}</strong>
                            <span>{attemptSummary(attempt)}</span>
                          </div>
                          <small>
                            {attempt.claimantId} · lease until {dateLabel(attempt.leaseExpiresAt)}
                          </small>
                          {onOpenRun && attempt.linkedRunIds.length > 0 && (
                            <div className="work-attempt-runs">
                              {attempt.linkedRunIds.map((runId) => (
                                <button key={runId} type="button" onClick={() => onOpenRun?.(runId)}>
                                  Inspect Run {runId.slice(0, 8)}
                                </button>
                              ))}
                            </div>
                          )}
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="work-board-muted">No attempt history has been recorded.</p>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
