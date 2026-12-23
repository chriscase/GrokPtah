import { useLayoutEffect, useRef, useState } from "react";
import {
  applicationBlock,
  mayDiscard,
  sameCandidate,
  verifiedChangeReady,
  type VerifiedChangeView,
} from "../lib/verifiedChange";
import { VerifiedChangePanel } from "./VerifiedChangePanel";
import type { WorkBoardProps } from "./WorkBoard";

type Request = NonNullable<WorkBoardProps["onVerifiedChange"]>;
type Action = Parameters<Request>[0];

export function VerifiedChangeAssignment({
  initial,
  request,
  scope,
  selectionKey,
  workId,
  busy,
  setBusy,
  enabled,
}: {
  initial: VerifiedChangeView | null;
  request: Request;
  scope: WorkBoardProps["scope"];
  selectionKey: string;
  workId?: string;
  busy: boolean;
  setBusy: (pending: boolean) => void;
  enabled: boolean;
}) {
  const [view, setView] = useState(initial);
  const [agentId, setAgentId] = useState("");
  const [objective, setObjective] = useState("");
  const [files, setFiles] = useState("");
  const [profile, setProfile] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState<Action | null>(null);
  const [discard, setDiscard] = useState(false);
  const epoch = useRef(0);
  const locked = useRef<{ dispatched: boolean } | null>(null);
  const allowedFiles = files
    .split(/\r?\n/)
    .map((path) => path.trim())
    .filter(Boolean);
  const local = scope.runtimeTarget === "local_desktop" && !!scope.laneId && !!scope.workspacePath;
  const canPrepare = !!(objective.trim() && allowedFiles.length && profile.trim());
  const canStart = canPrepare && !error && verifiedChangeReady(view);
  const canApply = !!view && !error && !applicationBlock(view);
  const canDiscard = !!view && !error && mayDiscard(view);

  // A different Work selection (including a fresh dashboard handoff) withdraws
  // consent before paint. Leave the operator's draft fields intact. Invalidate
  // the generation even when moving A → B → A while a status read is pending.
  useLayoutEffect(() => {
    setView(initial);
    setError("");
    setDiscard(false);
    return () => {
      epoch.current++;
      if (locked.current && !locked.current.dispatched) {
        locked.current = null;
        setBusy(false);
        setPending(null);
      }
    };
  }, [initial, selectionKey, setBusy]);

  // A sent mutation cannot be cancelled by changing selection. Keep the board
  // locked until it settles, without restoring the previous review on return.
  useLayoutEffect(() => () => {
    if (locked.current) {
      locked.current = null;
      setBusy(false);
    }
  }, [setBusy]);

  function reset() {
    setView(null);
    setError("");
    setDiscard(false);
  }

  async function submit(action: Action, id = view?.workId) {
    if (!local || locked.current || busy || (!enabled && action !== "status")) return;
    if (
      (action === "start" && !canStart) ||
      (action === "prepare" && !canPrepare) ||
      (action === "apply" && !canApply) ||
      (action === "discard" && !canDiscard)
    )
      return;
    const generation = ++epoch.current;
    const current = () => epoch.current === generation;
    const input = {
      agentId: agentId.trim(),
      objective: objective.trim(),
      allowedFiles,
      checkProfileId: profile.trim(),
      workId: id || undefined,
      candidateDigest: view?.candidateDigest ?? undefined,
      expectedRevision: view?.workRevision ?? undefined,
    };
    const status = async (target: string) => {
      const fresh = await request("status", { ...input, workId: target });
      if (fresh.workId !== target)
        throw Error("The host returned another Work item. Refresh the selected review.");
      return fresh;
    };
    const lock = { dispatched: false };
    locked.current = lock;
    setBusy(true);
    setPending(action);
    setError("");
    setDiscard(false);
    try {
      if (action === "apply" || action === "discard") {
        if (!view || !id || id !== view.workId) return;
        // The status endpoint revalidates repository and candidate authority.
        // Never forward a different digest after the user made a decision.
        const fresh = await status(id);
        if (!current()) return;
        setView(fresh);
        if (
          !sameCandidate(view, fresh) ||
          (action === "apply" ? !!applicationBlock(fresh) : !mayDiscard(fresh))
        ) {
          setError(
            "The candidate or its approval changed. Refresh and review the latest evidence before continuing.",
          );
          return;
        }
      }
      lock.dispatched = action === "start" || action === "apply" || action === "discard";
      let next = action === "status" && id ? await status(id) : await request(action, input);
      lock.dispatched = false;
      if (!current()) return;
      if ((action === "apply" || action === "discard") && next.workId !== id)
        throw Error("Unexpected Work ID. Refresh to reconcile this request.");
      setView(next);
      if (action === "start" && next.workId) {
        const target = next.workId;
        const deadline = Date.now() + 15000;
        while (
          (next.workState === "running" || next.workState === "leased") &&
          Date.now() < deadline
        ) {
          await new Promise((resolve) => setTimeout(resolve, 400));
          if (!current()) return;
          next = await status(target);
          if (!current()) return;
          setView(next);
        }
      }
    } catch (cause) {
      if (current()) setError(String(cause));
    } finally {
      if (locked.current === lock) {
        locked.current = null;
        setPending(null);
        setBusy(false);
      }
    }
  }

  return (
    <details className="studio-ptah gp-operator cr-assignment" open={!!initial}>
      <summary>Verified change</summary>
      {!local ? (
        <p className="op-muted">Select a local Build Lane to prepare an isolated change.</p>
      ) : (
        <>
          <p className="op-caption">Isolated review · {scope.laneTitle || scope.laneId}</p>
          <code>{scope.workspacePath}</code>
          {workId && view?.workId !== workId && (
            <button type="button" disabled={busy} onClick={() => void submit("status", workId)}>
              Review selected work · {workId}
            </button>
          )}
          {!enabled && <p className="op-caution">Read-only in this Lane.</p>}
          {!view?.workId && enabled && (
            <form
              onChange={reset}
              onSubmit={(e) => {
                e.preventDefault();
                void submit("prepare");
              }}
            >
              <label>
                Objective
                <textarea
                  rows={2}
                  value={objective}
                  disabled={busy}
                  required
                  onChange={(e) => setObjective(e.target.value)}
                />
              </label>
              <label>
                Allowed files
                <textarea
                  rows={2}
                  value={files}
                  disabled={busy}
                  required
                  placeholder="One repository path per line"
                  onChange={(e) => setFiles(e.target.value)}
                />
              </label>
              <label>
                Check profile
                <input
                  value={profile}
                  disabled={busy}
                  required
                  placeholder="Host profile ID"
                  onChange={(e) => setProfile(e.target.value)}
                />
              </label>
              <label>
                Agent ID
                <input
                  value={agentId}
                  disabled={busy}
                  placeholder="Use the Lane agent"
                  onChange={(e) => setAgentId(e.target.value)}
                />
              </label>
              <div className="op-actions">
                <button type="submit" disabled={busy || !canPrepare}>
                  Prepare
                </button>
                <button
                  type="button"
                  className="op-primary"
                  disabled={busy || !canStart}
                  onClick={() => void submit("start")}
                >
                  Start one attempt
                </button>
              </div>
            </form>
          )}
          {pending && <p role="status">Waiting for the host · {pending}</p>}
          <VerifiedChangePanel view={view} error={error} />
          {view?.workId && (
            <>
              <div className="op-actions">
                <button type="button" disabled={busy} onClick={() => void submit("status")}>
                  Refresh review
                </button>
                <button type="button" disabled={busy} onClick={reset}>
                  Close review
                </button>
              </div>
              {enabled &&
                view.candidateDigest &&
                !view.phases?.applied &&
                view.workState !== "cancelled" && (
                  <div className="op-actions">
                    {discard ? (
                      <>
                        <p className="op-caution">Discard this candidate from {view.workId}?</p>
                        <button type="button" onClick={() => setDiscard(false)}>
                          Cancel
                        </button>
                        <button
                          type="button"
                          className="op-deny"
                          disabled={busy || !canDiscard}
                          onClick={() => void submit("discard")}
                        >
                          Confirm discard
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="op-primary"
                          disabled={busy || !canApply}
                          onClick={() => void submit("apply")}
                        >
                          Apply exact candidate
                        </button>
                        <button
                          type="button"
                          disabled={busy || !canDiscard}
                          onClick={() => setDiscard(true)}
                        >
                          Discard exact candidate
                        </button>
                      </>
                    )}
                  </div>
                )}
            </>
          )}
        </>
      )}
    </details>
  );
}
