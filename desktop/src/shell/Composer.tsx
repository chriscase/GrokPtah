import { useMemo } from "react";
import type { LaneScope } from "../components/LaneScopeLine";
import {
  PromptQueuePanel,
  type PromptQueuePanelProps,
} from "../components/PromptQueuePanel";
import { StyledSelect, type StyledSelectOption } from "../components/StyledSelect";
import { SLASH_COMMANDS, type ModelInfo, type SessionKind } from "../lib/protocol";

export interface ComposerProps {
  draft: string;
  onDraftChange: (text: string) => void;
  expanded: boolean;
  onToggleExpanded: () => void;

  /** Sidebar mode, for the placeholder. */
  mode: SessionKind;
  /** The focused tab. `zone` is its dock number, or null with a single dock. */
  target: { title: string; kind: SessionKind; zone: number | null } | null;
  /** Where Send goes: the "Run on" Lane when it is remote, else the focused Lane. */
  runTarget: LaneScope;
  busy: boolean;
  /** Tabs with a running turn, not counting the focused one. */
  otherBusyCount: number;

  /** Archived, switching or blocked: nothing can be sent. */
  blocked: boolean;
  archived: boolean;
  switching: boolean;
  /** Raw reason the Lane's workspace could not be activated. */
  blockedMessage: string | null;

  /** Null while the queue is hidden. */
  queue: PromptQueuePanelProps | null;
  models: ModelInfo[];
  model: string | undefined;
  onModelChange: (model: string) => void;
  effort: string;
  effortOptions: string[];
  onEffortChange: (effort: string) => void;
  /** Null unless a remote service is connected. */
  runOn: {
    value: string;
    options: StyledSelectOption[];
    onChange: (value: string) => void;
  } | null;
  /** Null unless the focused Lane is a live Build. */
  isolation: { isolated: boolean; onToggle: () => void } | null;
  autoApprove: boolean;
  onToggleAutoApprove: () => void;
  terminalOpen: boolean;
  onToggleTerminal: () => void;
  onOpenSettings: () => void;

  onSend: () => void;
  /** Guides the running turn without stopping it. */
  onSteer: () => void;
  /** Stops the running turn and sends the draft next. */
  onRunNext: () => void;
  onStop: () => void;
}

export function Composer({
  draft,
  onDraftChange,
  expanded,
  onToggleExpanded,
  mode,
  target,
  busy,
  otherBusyCount,
  blocked,
  archived,
  switching,
  blockedMessage,
  queue,
  models,
  model,
  onModelChange,
  effort,
  effortOptions,
  onEffortChange,
  runOn,
  isolation,
  autoApprove,
  onToggleAutoApprove,
  terminalOpen,
  onToggleTerminal,
  onOpenSettings,
  onSend,
  onSteer,
  onRunNext,
  onStop,
}: ComposerProps) {
  const slashOpen = draft.startsWith("/") && !draft.includes(" ");
  const slashHits = useMemo(
    () => SLASH_COMMANDS.filter((c) => c.cmd.startsWith(draft || "/")),
    [draft],
  );

  return (
    <div className="composer-wrap">
      {slashOpen && slashHits.length > 0 && (
        <div className="slash-menu">
          {slashHits.map((c) => (
            <button
              key={c.cmd}
              type="button"
              className="slash-item"
              onClick={() => onDraftChange(c.cmd + " ")}
            >
              <strong>{c.cmd}</strong>
              <span className="slash-desc">{c.desc}</span>
            </button>
          ))}
        </div>
      )}
      <div
        className={`composer-shell ${busy ? "is-busy" : ""} ${expanded ? "is-expanded" : ""}`}
      >
        {target && (
          <div className="composer-target" title="Composer sends to this Lane">
            <span className="composer-target-label">→</span>
            <span className={`kind-chip ${target.kind}`}>{target.kind}</span>
            <span className="composer-target-title">{target.title}</span>
            {target.zone !== null && (
              <span className="composer-target-zone">
                zone{" "}
                {target.zone}
              </span>
            )}
          </div>
        )}
        <textarea
          className="composer-input"
          value={draft}
          rows={expanded ? 10 : 2}
          disabled={blocked}
          placeholder={
            archived
              ? "Archived Lane — restore it to start or steer work"
              : switching
                ? "Switching Lane workspace…"
                : blockedMessage !== null
                  ? "Lane workspace unavailable — choose a valid workspace to continue"
                : busy
              ? "Turn running — Enter queues · Steer now guides without stopping"
              : mode === "chat"
                ? "Message Grok… (drafts keep per session · Shift+Enter newline)"
                : "Message the coding agent… (drafts keep per session · Shift+Enter newline)"
          }
          onChange={(e) => onDraftChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              // #147: Enter queues while busy (same as Send); Shift+Enter newline.
              onSend();
            }
          }}
        />
        {queue && <PromptQueuePanel {...queue} />}
        <div className="composer-toolbar">
          <div className="composer-toolbar-left">
            <label
              className={`composer-pill ${models.length === 0 ? "is-disabled" : ""}`}
              title="Model (default from Settings)"
            >
              <span className="composer-pill-label">Model</span>
              <StyledSelect
                aria-label="Model"
                className="composer-select"
                disabled={models.length === 0}
                value={
                  models.some((m) => m.id === model)
                    ? (model ?? models[0]?.id ?? "grok-build")
                    : (models[0]?.id ?? model ?? "grok-build")
                }
                options={models.map((m) => ({
                  value: m.id,
                  label: m.display_name,
                }))}
                onChange={onModelChange}
              />
            </label>
            <label
              className={`composer-pill ${models.length === 0 ? "is-disabled" : ""}`}
              title="Effort (default from Settings)"
            >
              <span className="composer-pill-label">Effort</span>
              <StyledSelect
                aria-label="Effort"
                className="composer-select"
                disabled={models.length === 0}
                value={effort}
                options={effortOptions.map((e) => ({ value: e, label: e }))}
                onChange={onEffortChange}
              />
            </label>
            {runOn && (
              <label
                className="composer-pill"
                title="Choose whether this prompt runs in the local desktop or on the connected remote service."
              >
                <span className="composer-pill-label">Run on</span>
                <StyledSelect
                  aria-label="Execution target"
                  className="composer-select"
                  value={runOn.value}
                  options={runOn.options}
                  onChange={runOn.onChange}
                />
              </label>
            )}
            {isolation && (
              <button
                type="button"
                className={`composer-chip ${isolation.isolated ? "on" : ""}`}
                title="Choose where future Build turns run. Isolated runs require an explicit review before promotion."
                onClick={isolation.onToggle}
              >
                {isolation.isolated ? "Isolated" : "Shared"}
              </button>
            )}
            <button
              type="button"
              className={`composer-chip ${autoApprove ? "on" : ""}`}
              title="Always approve tools (also in Settings)"
              onClick={onToggleAutoApprove}
            >
              Auto
            </button>
            <button
              type="button"
              className="composer-chip quiet"
              title="Open settings"
              onClick={onOpenSettings}
            >
              ⚙
            </button>
            <button
              type="button"
              className={`composer-chip ${terminalOpen ? "on" : ""}`}
              disabled={blocked}
              title={
                blocked
                  ? "Wait for the selected Lane workspace, or restore this archived Lane"
                  : terminalOpen
                  ? "Collapse terminal"
                  : "Show terminal (collapsed by default during tool shells)"
              }
              onClick={onToggleTerminal}
            >
              Term
            </button>
            <button
              type="button"
              className={`composer-chip ${expanded ? "on" : ""}`}
              title={
                expanded
                  ? "Compact composer"
                  : "Expand composer for longer prompts"
              }
              onClick={onToggleExpanded}
            >
              {expanded ? "Compact" : "Expand"}
            </button>
            {otherBusyCount > 0 && !busy && (
              <span
                className="composer-hint"
                title="Other session tabs are still running"
              >
                {otherBusyCount} other running
              </span>
            )}
          </div>
          <div className="composer-toolbar-right">
            {busy && !blocked && (
              <button
                type="button"
                className="composer-stop"
                title="Stop this session"
                onClick={onStop}
              >
                Stop
              </button>
            )}
            {busy && draft.trim() && !blocked && (
              <>
                <button
                  type="button"
                  className="composer-chip"
                  title="Guide the running agent at its next safe step without stopping it"
                  onClick={onSteer}
                >
                  Steer now
                </button>
                <button
                  type="button"
                  className="composer-chip"
                  title="Stop the current turn and make this prompt run next"
                  onClick={onRunNext}
                >
                  Run next
                </button>
              </>
            )}
            <button
              type="button"
              className="composer-send"
              disabled={
                !draft.trim() ||
                blocked
              }
              title={
                archived
                  ? "Restore this archived Lane before sending work"
                  : switching
                    ? "Wait for the selected Lane workspace to finish switching"
                    : blockedMessage !== null
                      ? blockedMessage
                    : busy
                  ? "Queue prompt (turn running) · use Steer now for guidance"
                  : "Send (Enter) · newline with Shift+Enter"
              }
              onClick={onSend}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 16 16"
                fill="none"
                aria-hidden
              >
                <path
                  d="M8 13V3M8 3L3.5 7.5M8 3l4.5 4.5"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
