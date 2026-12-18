import { useLayoutEffect, useRef, useState } from "react";
import "../styles/studio-tokens.css";
import "../styles/operator.css";
import type { PermissionRequest } from "../lib/protocol";
import { sessionIdForPermission, type PermissionDecision } from "../lib/permissionQueue";
import type { DenyHistoryEntry } from "../lib/denyHistory";
import { LaneScopeLine, type LaneScope } from "./LaneScopeLine";

export type PermissionModalProps = {
  request: PermissionRequest;
  /** How many more requests wait behind this one (concurrent queue). */
  queuedBehind?: number;
  /**
   * Called with the request id, decision, and the **owning** session id
   * (request.session_id) — never invent the focused tab here (#141).
   */
  onRespond: (
    requestId: string,
    decision: PermissionDecision,
    sessionId: string,
  ) => void | Promise<void>;
  /** Optional fallback only if request.session_id is empty. */
  fallbackSessionId?: string | null;
  /** Recent denials for this project/session (#175). */
  denyHistory?: DenyHistoryEntry[];
  /** Explicit ownership context for the Lane that owns this permission. */
  scope?: LaneScope;
};

// Never carry a pending answer or confirmation into the next queued request.
export function PermissionModal(props: PermissionModalProps) {
  return <ReviewRequest key={props.request.id} {...props} />;
}

function ReviewRequest({
  request,
  queuedBehind = 0,
  onRespond,
  fallbackSessionId = null,
  denyHistory = [],
  scope,
}: PermissionModalProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const sending = useRef(false);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const sessionId = sessionIdForPermission(request, fallbackSessionId);
  const history = denyHistory.filter((entry) => entry.session_id === sessionId);
  const detail =
    typeof request.detail === "object" && request.detail !== null
      ? (request.detail as Record<string, unknown>)
      : {};
  const risk = typeof detail.risk === "string" ? detail.risk : undefined;
  const tier = typeof detail.risk_tier === "string" ? detail.risk_tier : undefined;
  const command = typeof detail.command === "string" ? detail.command : null;
  const mismatch = !request.session_id || (scope?.laneId && scope.laneId !== sessionId);

  useLayoutEffect(() => {
    const element = dialog.current!;
    if (element.showModal) element.showModal();
    else element.open = true;
    heading.current?.focus();
    return () => element.close?.();
  }, []);

  async function respond(decision: PermissionDecision) {
    if (sending.current || (mismatch && decision !== "deny")) return;
    sending.current = true;
    setPending(true);
    setFailed(false);
    try {
      await onRespond(request.id, decision, sessionId);
    } catch {
      sending.current = false;
      setPending(false);
      setFailed(true);
    }
  }

  return (
    <div data-testid="permission-modal-backdrop">
      <dialog
        ref={dialog}
        className="studio-ptah gp-operator gp-permission"
        aria-labelledby="permission-modal-title"
        aria-describedby="permission-summary"
        aria-modal="true"
        data-testid="permission-modal"
        data-session-id={sessionId}
        data-request-id={request.id}
        onCancel={(event) => {
          // The host is waiting for an explicit decision. Escape cannot silently answer it.
          event.preventDefault();
          heading.current?.focus();
        }}
        onKeyDown={(event) => event.stopPropagation()}
      >
        <div className="op-line">
          <span className="op-caption">Tool approval</span>
          {queuedBehind > 0 && (
            <span className="op-badge" data-testid="permission-queue-hint">
              +{queuedBehind} more waiting
            </span>
          )}
        </div>
        <h2 ref={heading} tabIndex={-1} id="permission-modal-title">
          Review this request
        </h2>
        <p data-testid="permission-summary" id="permission-summary">
          {request.summary}
        </p>
        {command && <pre className="op-command">{command}</pre>}
        {risk && (
          <div className="op-caution" data-testid="permission-risk">
            <strong>Execution risk · {tier ?? "ask"}</strong> {risk}
            <p>Tool checks do not isolate the operating system.</p>
          </div>
        )}
        {scope && !mismatch && <LaneScopeLine scope={scope} compact />}
        <dl className="op-properties">
          <dt>Tool</dt>
          <dd>
            <code data-testid="permission-tool">{request.tool_name}</code>
          </dd>
          <dt>Session</dt>
          <dd>
            <code data-testid="permission-session">{request.session_id || "Unavailable"}</code>
          </dd>
          {request.run_id && (
            <>
              <dt>Run</dt>
              <dd>
                <code>{request.run_id}</code>
              </dd>
            </>
          )}
          <dt>Request</dt>
          <dd>
            <code>{request.id}</code>
          </dd>
        </dl>
        {history.length > 0 && (
          <details data-testid="permission-deny-history">
            <summary>Recent denials in this session ({history.length})</summary>
            <ul>
              {history.slice(0, 8).map((entry, index) => (
                <li key={index} data-testid="permission-deny-history-item">
                  <code>{entry.tool_name}</code> {entry.risk_tier && `[${entry.risk_tier}]`}{" "}
                  {entry.summary.slice(0, 80)}
                  {entry.summary.length > 80 && "…"}
                </li>
              ))}
            </ul>
          </details>
        )}
        <details>
          <summary>Technical details</summary>
          <pre>{JSON.stringify(request.detail, null, 2)}</pre>
        </details>
        {mismatch ? (
          <p role="alert">The owning session cannot be verified. Only denial is available.</p>
        ) : (
          <details>
            <summary>Future requests for this tool</summary>
            <p>
              This broader permission can skip future prompts for <code>{request.tool_name}</code>{" "}
              across sessions on this host, including different arguments.
            </p>
            <button
              type="button"
              disabled={pending}
              data-testid="permission-always"
              onClick={() => void respond("always_allow")}
            >
              Always allow {request.tool_name}
            </button>
          </details>
        )}
        {failed && (
          <p role="alert">No confirmation received. Check the request before trying again.</p>
        )}
        <div className="op-line op-actions">
          <button
            type="button"
            className="op-deny"
            data-testid="permission-deny"
            disabled={pending}
            onClick={() => void respond("deny")}
          >
            Deny
          </button>
          <button
            type="button"
            className="op-primary"
            data-testid="permission-allow"
            disabled={pending || !!mismatch}
            onClick={() => void respond("allow")}
          >
            {pending ? "Sending…" : "Allow once"}
          </button>
        </div>
      </dialog>
    </div>
  );
}
