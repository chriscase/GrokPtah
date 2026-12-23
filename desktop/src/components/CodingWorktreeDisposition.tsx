import { useEffect, useRef, useState } from "react";
import { api } from "../lib/api";
import { codingWorktreeAffordances } from "../lib/codingWorktreeDisposition";
import type { CodingWorktreeHostView } from "../lib/protocol";
import { StateCard } from "./StateCard";
import "../styles/studio-tokens.css";
import "../styles/operator.css";
import "../styles/change-review.css";

type CodingWorktreeDispositionProps = { sessionId: string | null };

export function CodingWorktreeDisposition({ sessionId }: CodingWorktreeDispositionProps) {
  // A newly selected Lane must not inherit a digest, target or pending command.
  return <Disposition key={sessionId} sessionId={sessionId} />;
}

function Disposition({ sessionId }: CodingWorktreeDispositionProps) {
  const [view, setView] = useState<CodingWorktreeHostView | null>(null);
  const [target, setTarget] = useState("");
  const [digest, setDigest] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(!!sessionId);
  const [refresh, setRefresh] = useState(0);
  const lock = useRef(false);

  function verify(next: CodingWorktreeHostView) {
    if (
      !next ||
      !next.handle ||
      next.agentSessionId !== sessionId ||
      next.identity.sessionId !== next.handle
    ) {
      throw Error("Host response does not match the selected session and worktree.");
    }
  }

  useEffect(() => {
    if (!sessionId) return;
    let current = true;
    setLoading(true);
    setView(null);
    setTarget("");
    setDigest("");
    setError(null);
    void api
      .codingWorktreeForSession(sessionId)
      .then((next) => {
        if (!current || !next) return;
        verify(next);
        setView(next);
        setDigest(next.patchDigest ?? "");
      })
      .catch((reason) => {
        if (current) setError(String(reason));
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [sessionId, refresh]);

  const access = codingWorktreeAffordances(view, target, digest);
  const locked = busy || loading || !!error;
  async function run(mutation: () => Promise<CodingWorktreeHostView>) {
    if (!view || busy || lock.current || loading) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      const next = await mutation();
      verify(next);
      if (
        next.handle !== view.handle ||
        next.identity.baseSha !== view.identity.baseSha ||
        next.identity.worktreePathDigest !== view.identity.worktreePathDigest
      ) {
        throw Error("The worktree identity changed. Refresh before continuing.");
      }
      setView(next);
    } catch (reason) {
      setError(String(reason));
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }
  return (
    <section
      className="studio-ptah gp-operator coding-worktree-disposition cr-worktree"
      aria-label="Coding worktree disposition"
      data-status={access.status}
    >
      <div className="op-line">
        <strong>Coding worktree</strong>
        {sessionId && (
          <button type="button" disabled={busy || loading} onClick={() => setRefresh((n) => n + 1)}>
            Refresh
          </button>
        )}
      </div>
      {loading && <p role="status">Reading the attached worktree…</p>}
      {!loading && !view && !error && (
        <StateCard
          variant="empty"
          title="No coding worktree session"
          description="Select a session with a worktree attached to review it."
        />
      )}
      {view && (
        <>
          <div className="op-line">
            <code>{view.identity.branchName}</code>
            <span className="op-badge" data-state={access.status}>
              {access.status}
            </span>
          </div>
          <dl className="op-properties">
            <dt>Base</dt>
            <dd>
              <code>{view.identity.baseSha}</code>
            </dd>
            <dt>Worktree</dt>
            <dd>{view.worktreePath}</dd>
            <dt>Handle</dt>
            <dd>{view.handle}</dd>
            <dt>Phase</dt>
            <dd>{view.phase}</dd>
            <dt>Disposition</dt>
            <dd>{view.disposition?.replaceAll("_", " ") ?? "Pending"}</dd>
            <dt>Host digest</dt>
            <dd>
              <code>{view.patchDigest || "No patch staged"}</code>
            </dd>
          </dl>
          <p className="op-muted">
            This host view returns the staged patch digest only. It omits patch text and check
            results.
          </p>
          <p className={access.status === "uncertain" ? "op-caution" : "cr-next"}>
            {access.reason}
          </p>
          <div className="op-actions">
            <button
              type="button"
              disabled={locked || !access.canPause}
              onClick={() => void run(() => api.codingWorktreePause(view.handle))}
            >
              Pause
            </button>
            <button
              type="button"
              disabled={busy || loading || !access.canStop}
              onClick={() => void run(() => api.codingWorktreeStop(view.handle))}
            >
              Stop
            </button>
          </div>
          <label>
            Apply target
            <input
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              placeholder="Separate checkout path"
              autoComplete="off"
              disabled={locked || access.status !== "active"}
            />
          </label>
          <label>
            Patch digest
            <input
              value={digest}
              onChange={(e) => setDigest(e.target.value)}
              placeholder="sha256:…"
              autoComplete="off"
              disabled={locked || access.status !== "active"}
            />
          </label>
          {view.patchDigest && digest.trim() !== view.patchDigest && (
            <p className="op-caution">Digest differs from the staged patch.</p>
          )}
          <p className="op-muted">
            Accept writes to the explicit target. The host excludes the protected checkout.
          </p>
          <div className="op-actions">
            <button
              type="button"
              className="op-primary"
              disabled={locked || !access.canAccept}
              onClick={() =>
                void run(() => api.codingWorktreeAccept(view.handle, target.trim(), digest.trim()))
              }
            >
              Accept
            </button>
            <button
              type="button"
              disabled={locked || !access.canKeepForReview}
              onClick={() => void run(() => api.codingWorktreeKeepForReview(view.handle))}
            >
              Keep for review
            </button>
            <button
              type="button"
              className="op-deny"
              disabled={locked || !access.canDiscard}
              onClick={() => void run(() => api.codingWorktreeDiscard(view.handle))}
            >
              Discard
            </button>
          </div>
        </>
      )}
      {error && (
        <StateCard
          variant="error"
          title="Coding worktree command failed"
          description="Refresh to confirm host state. No auto-retry was attempted."
          technicalDetail={error}
        />
      )}
    </section>
  );
}
