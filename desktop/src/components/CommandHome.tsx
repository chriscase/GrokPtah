import { memo, useId, useLayoutEffect, useRef } from "react";
import { queueEntriesFor, type PromptQueueState } from "../lib/promptQueue";
import type { SessionTab } from "../lib/protocol";
import { displaySessionTitle } from "../lib/sessionTitle";
import {
  workBoardScopeKey,
  type WorkBoardScope,
  type WorkBoardView,
} from "../lib/workBoardController";
import { dateLabel, needsAttention } from "./WorkBoard";
import "../styles/studio-tokens.css";
import "../styles/command-home.css";

export interface CommandHomeProps {
  tabs: SessionTab[];
  activeId: string | null;
  archived: ReadonlySet<string>;
  blockedId?: string;
  queues: PromptQueueState;
  work: WorkBoardView;
  scope: WorkBoardScope;
  laneTitle?: string | null;
  runtime: string;
  onClose: () => void;
  onOpenLane: (tab: SessionTab) => void;
  onStartChat: () => void;
  onOpenPanel: (panel: "agents" | "work" | "tasks", workId?: string) => void;
}

// Decorative, fixed contours. No connection or activity signal is inferred.
const Orbit = memo(function Orbit() {
  const gradient = useId();
  return (
    <svg aria-hidden="true" className="command-orbit" viewBox="-200 -100 400 200" fill="none">
      <linearGradient id={gradient} x1="0" y1="1" x2="1" y2="0">
        <stop stopColor="var(--studio-blue)" />
        <stop offset="1" stopColor="var(--studio-accent)" />
      </linearGradient>
      <g stroke={`url(#${gradient})`} transform="rotate(-18)">
        {Array.from({ length: 34 }, (_, i) => (
          <ellipse key={i} rx={115 - i} ry={55 - i} transform={`rotate(${i * 2 - 32})`} opacity=".6" />
        ))}
        {[140, 162, 185].map((r, i) => (
          <g key={r} transform={`rotate(${i * 9})`}>
            <ellipse rx={r} ry={r / 3} strokeDasharray={i === 1 ? "3 6" : undefined} opacity=".45" />
            <circle cx={i === 1 ? -r : r} r="2.5" fill="var(--studio-accent)" />
          </g>
        ))}
      </g>
    </svg>
  );
});

function laneStatus(tab: SessionTab, archived: boolean, blocked: boolean) {
  if (archived) return "Archived";
  if (tab.needsPermission) return "Needs input";
  if (blocked) return "Scope unavailable";
  if (tab.workspaceStatus && tab.workspaceStatus !== "ready") return "Check workspace";
  if (tab.activity.phase === "error") {
    return tab.activity.interrupted ? "Interrupted turn" : "Review error";
  }
  if (tab.busy) return "Running";
  return tab.unseen ? "Unread" : "Idle";
}

function WorkPreview({ work, scope, laneTitle, runtime, onOpenPanel }: CommandHomeProps) {
  // A poll effect may still hold the previous runtime's page for one render.
  // Session IDs and project paths alone cannot distinguish local and hosted data.
  const current = work.scopeKey === workBoardScopeKey(scope);
  const disconnected = scope.remote && !scope.remoteConnected;
  const missing = !scope.sessionId || !scope.workspace || (scope.remote && !scope.remoteLanePresent);
  const items = current && !missing ? work.items.filter((item) => needsAttention(item.state)) : [];
  const stale = disconnected || Boolean(work.error) || work.traversal === "expired" || work.traversal === "error";
  const status = disconnected
    ? "Service disconnected. Reconnect in Agents to refresh Work."
    : missing
      ? "Select a Lane with a workspace to review Work."
      : !current
        ? "Loading Work…"
        : stale
          ? "Work is out of date. Open Work to refresh."
          : work.freshness === "held" || work.traversal === "partial"
            ? "Showing loaded pages only. Open Work for the full list."
            : !items.length
              ? work.busy ? "Checking Work…" : "No Work Items need attention in this Lane."
              : null;

  return (
    <section aria-labelledby="command-work">
      <header>
        <div>
          <h2 id="command-work">Needs attention</h2>
          <p>{runtime}{!missing && ` · ${laneTitle || scope.sessionId}`}</p>
        </div>
        <button type="button" onClick={() => onOpenPanel("work")}>Open Work <span aria-hidden>→</span></button>
      </header>
      {status && <p className="command-notice">{status}</p>}
      {items.slice(0, 4).map((item) => (
        <button
          type="button"
          key={item.workId}
          className="command-item"
          disabled={stale}
          onClick={() => onOpenPanel("work", item.workId)}
        >
          <span className="command-state">{item.state.replaceAll("_", " ")}</span>
          <span>
            <strong>{item.objective || item.workId}</strong>
            <small>
              {item.assignedAgentId || "Unassigned"} · {item.workId} · Updated{" "}
              <time dateTime={item.updatedAt}>{dateLabel(item.updatedAt)}</time>
            </small>
          </span>
          {!stale && <span aria-hidden>→</span>}
        </button>
      ))}
      {items.length > 4 && <p>Open Work for {items.length - 4} more.</p>}
    </section>
  );
}

/** Read-only overview. All recovery, approval and retry stay in their owning views. */
export function CommandHome(props: CommandHomeProps) {
  const { tabs, activeId, archived, blockedId, queues, onClose, onStartChat, onOpenLane, onOpenPanel } = props;
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const node = dialog.current!;
    if (typeof node.showModal === "function") {
      node.showModal();
      return () => node.close();
    }
    // Older WebKit builds lack native modal dialogs.
    const previous = document.activeElement;
    node.setAttribute("open", "");
    node.classList.add("command-fallback");
    node.querySelector("button")?.focus();
    return () => {
      if (previous instanceof HTMLElement) previous.focus();
    };
  }, []);

  const running = tabs.filter((tab) => tab.busy && !tab.needsPermission).length;
  const queued = tabs.reduce((count, tab) => count + queueEntriesFor(queues, tab.id).length, 0);
  const lanes = tabs.map((tab) => {
    const status = laneStatus(tab, archived.has(tab.id), blockedId === tab.id);
    const attention = !["Archived", "Running", "Idle", "Unread"].includes(status);
    return { tab, status, attention };
  }).sort((a, b) => Number(b.attention) - Number(a.attention));

  return (
    <dialog
      ref={dialog}
      role="dialog"
      aria-modal="true"
      aria-labelledby="command-title"
      className="studio-ptah command-home"
      onCancel={onClose}
      onKeyDown={(event) => {
        const node = event.currentTarget;
        if (typeof node.showModal === "function") return;
        if (event.key === "Escape") onClose();
        if (event.key !== "Tab") return;
        const buttons = node.querySelectorAll<HTMLButtonElement>("button:enabled");
        const first = buttons[0];
        const last = buttons[buttons.length - 1];
        if (event.target === (event.shiftKey ? first : last)) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        }
      }}
    >
      <div className="command-hero">
        <Orbit />
        <button type="button" className="command-close" aria-label="Close Command Center" onClick={onClose}>×</button>
        <p className="command-eyebrow">GrokPtah · Desktop</p>
        <h1 id="command-title">Command Center</h1>
        <p>{tabs.length} open {tabs.length === 1 ? "Lane" : "Lanes"} · {running} running · {queued} queued</p>
        <div className="command-actions">
          <button type="button" onClick={onStartChat}>New local chat</button>
          <button type="button" onClick={() => onOpenPanel("agents")}>Agents &amp; service</button>
          <button type="button" onClick={() => onOpenPanel("tasks")}>Run Inspector</button>
        </div>
      </div>
      <WorkPreview {...props} />
      <section aria-labelledby="command-lanes">
        <header>
          <h2 id="command-lanes">Desktop Lanes</h2>
        </header>
        {!tabs.length && <p>Start a chat or open a Build from the Lanes sidebar.</p>}
        <div className="command-lanes">
          {lanes.map(({ tab, status, attention }) => {
            const count = queueEntriesFor(queues, tab.id).length;
            return (
              <button
                key={tab.id}
                type="button"
                aria-current={tab.id === activeId ? "true" : undefined}
                data-attention={attention}
                data-running={status === "Running"}
                onClick={() => onOpenLane(tab)}
              >
                <span className="command-state">{status}</span>
                <strong>{displaySessionTitle(tab, tabs, 58)}</strong>
                <small>
                  {tab.kind === "chat" ? "Chat" : "Build"} · {tab.id.slice(-8)}
                  {count > 0 && ` · ${count} queued`}
                  {tab.id === activeId && " · Current"}
                </small>
              </button>
            );
          })}
        </div>
      </section>
    </dialog>
  );
}
