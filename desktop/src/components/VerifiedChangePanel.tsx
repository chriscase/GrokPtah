import { applicationBlock, partialChange, type VerifiedChangeView } from "../lib/verifiedChange";
import { ChangeDiff } from "./ChangeDiff";
import "../styles/studio-tokens.css";
import "../styles/operator.css";
import "../styles/change-review.css";

export function VerifiedChangePanel({
  view,
  error,
}: {
  view: VerifiedChangeView | null;
  error?: string | null;
}) {
  const ready = view?.readiness;
  const phases = view?.phases;
  const checks = Array.from(
    new Set(
      [...(view?.requiredChecks ?? []), ...(view?.checkResults ?? [])].map(
        (check) => check.checkId,
      ),
    ),
  );
  const block = view?.candidateDigest && applicationBlock(view);
  return (
    <section
      className="verified-change studio-ptah gp-operator cr-panel"
      aria-label="Verified change"
    >
      {error && <p role="alert">{error}</p>}
      {!view ? (
        <p className="op-muted">
          Prepare to inspect the file scope and required checks before starting one attempt.
        </p>
      ) : (
        <>
          <div className="op-line">
            <strong>{view.repositoryId || "Verified change"}</strong>
            <span className="op-badge" data-state={ready?.ready ? "active" : ""}>
              {ready?.ready === true
                ? "ready"
                : ready?.ready === false
                  ? "not ready"
                  : "readiness unknown"}
            </span>
          </div>
          {ready?.reasons?.map((reason, index) => (
            <p key={index} className="op-caution">
              {reason}
            </p>
          ))}
          {!view.workId && ready && (
            <p className="op-muted">
              {ready.workersDispatched ?? "Unknown"} workers,{" "}
              {ready.providerInvocations ?? "unknown"} provider calls during preparation
            </p>
          )}
          {view.workId && (
            <div className="cr-phases">
              {(
                [
                  ["Stopped", phases?.workerStopped],
                  ["Proposed", phases?.changeProposed],
                  ["Checked", phases?.checksPassed],
                  ["Approved", phases?.humanApproved],
                  ["Applied", phases?.applied],
                ] as const
              ).map(([label, done]) => (
                <span key={label} data-done={done || undefined}>
                  <span aria-hidden="true">{done ? "✓" : "·"}</span> {label}
                  <small>{done === true ? "Yes" : done === false ? "No" : "Unknown"}</small>
                </span>
              ))}
            </div>
          )}
          {view.safeAction && <p className="cr-next">{view.safeAction}</p>}
          <dl className="op-properties">
            {view.workId && (
              <>
                <dt>Work</dt>
                <dd>
                  {view.workId}
                  {view.workRevision != null && " · r" + view.workRevision}
                </dd>
                <dt>State</dt>
                <dd>{view.workState?.replaceAll("_", " ") ?? "Unknown"}</dd>
              </>
            )}
            <dt>Source</dt>
            <dd>
              <code>{view.sourceRevision || "Unreported"}</code>
            </dd>
            <dt>Agent</dt>
            <dd>{view.agentId || "Unreported"}</dd>
            <dt>Approval</dt>
            <dd>
              {phases?.humanApproved
                ? "Recorded"
                : view.approvalRequired === true
                  ? "Required before apply"
                  : view.approvalRequired === false
                    ? "Not required"
                    : "Unreported"}
            </dd>
          </dl>
          <details className="cr-scope" open={!view.workId}>
            <summary>File scope · {view.allowedFiles?.length ?? "?"} allowed</summary>
            {view.allowedFiles?.map((path) => (
              <div className="op-line" key={path}>
                <code>{path}</code>
                {view.changedPaths?.includes(path) && <span>Changed</span>}
              </div>
            ))}
            {view.changedPaths
              ?.filter((path) => !view.allowedFiles?.includes(path))
              .map((path) => (
                <p className="op-caution" key={path}>
                  Outside scope · <code>{path}</code>
                </p>
              ))}
          </details>
          {view.boundedDiff && (
            <ChangeDiff
              key={view.candidateDigest}
              text={view.boundedDiff}
              files={view.changedPaths}
              digest={view.candidateDigest}
              truncated={partialChange(view)}
            />
          )}
          {block && !view.phases?.applied && view.workState !== "cancelled" && (
            <p className="op-caution">{block}</p>
          )}
          <div className="cr-checks">
            <strong>Check evidence</strong>
            {!checks.length && <p className="op-muted">No checks reported.</p>}
            {checks.map((id) => {
              const spec = view.requiredChecks?.find((check) => check.checkId === id);
              const result = view.checkResults?.find((check) => check.checkId === id);
              return (
                <details key={id}>
                  <summary>
                    {id}: {result?.outcome ?? "unknown"}
                  </summary>
                  {spec && (
                    <p>
                      {spec.cwd} · {spec.timeoutMs} ms timeout
                    </p>
                  )}
                  {result && (
                    <>
                      <p>
                        Exit {result.exitCode ?? "unknown"} ·{" "}
                        {result.durationMs == null ? "Duration unknown" : result.durationMs + " ms"}
                      </p>
                      {result.outputDigest && <code>Output {result.outputDigest}</code>}
                      {result.outputTruncated && <p>Output truncated by the host.</p>}
                    </>
                  )}
                </details>
              );
            })}
          </div>
          <details>
            <summary>Host, limits &amp; identity</summary>
            <dl className="op-properties">
              <dt>Host</dt>
              <dd>{view.executionHost || "Unreported"}</dd>
              <dt>Executor</dt>
              <dd>{view.executor || "Unreported"}</dd>
              <dt>Model</dt>
              <dd>{view.modelSelectionKey || "Unreported"}</dd>
              <dt>CLI</dt>
              <dd>
                {view.cliVersion || "Unavailable"} {view.cliContract}
              </dd>
              <dt>Limits</dt>
              <dd>
                {view.limits?.maxRounds ?? "?"} rounds · {view.limits?.maxDurationMs ?? "?"} ms ·{" "}
                {view.limits?.maxTotalTokens ?? "?"} tokens
              </dd>
              <dt>Profile</dt>
              <dd>
                {view.checkProfileId || "Unreported"}{" "}
                {view.checkProfileRevision ? " · r" + view.checkProfileRevision : null}
              </dd>
              {view.attemptCount != null && (
                <>
                  <dt>Attempts</dt>
                  <dd>{view.attemptCount}</dd>
                </>
              )}
              {view.runId && (
                <>
                  <dt>Run</dt>
                  <dd>{view.runId}</dd>
                </>
              )}
              {view.attemptId && (
                <>
                  <dt>Attempt</dt>
                  <dd>{view.attemptId}</dd>
                </>
              )}
              {view.stopReason && (
                <>
                  <dt>Stop</dt>
                  <dd>{view.stopReason}</dd>
                </>
              )}
              {view.candidateDigest && (
                <>
                  <dt>Candidate</dt>
                  <dd>
                    <code>{view.candidateDigest}</code>
                  </dd>
                </>
              )}
              {view.diffDigest && (
                <>
                  <dt>Patch</dt>
                  <dd>
                    <code>{view.diffDigest}</code>
                  </dd>
                </>
              )}
            </dl>
          </details>
        </>
      )}
    </section>
  );
}
