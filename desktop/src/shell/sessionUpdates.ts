import type {
  PermissionRequest,
  SessionKind,
  SessionTab,
  SessionUpdate,
  TranscriptItem,
  WorkspaceStatus,
} from "../lib/protocol";
import { enqueuePermission } from "../lib/permissionQueue";
import { collapseRepeatedText, mergeAssistantChunk } from "../lib/sessionEvents";
import { appendThoughtChunk } from "../lib/thoughtText";
import {
  doneActivity,
  errorActivity,
  idleActivity,
  phaseFromPermission,
  phaseFromStream,
  phaseFromThought,
  phaseFromTool,
  type ActivityState,
} from "../lib/activity";

export function emptyTab(
  id: string,
  title = "New session",
  kind: SessionKind = "build",
  cwd?: string,
  workspaceStatus: WorkspaceStatus = "ready",
): SessionTab {
  return {
    id,
    title,
    kind,
    cwd,
    workspaceStatus,
    transcript: [],
    busy: false,
    plan: null,
    activity: idleActivity(),
    unseen: false,
    needsPermission: false,
    completionEvidence: null,
    completionTurnId: null,
  };
}

function withActivity(
  tab: SessionTab,
  patch: Partial<ActivityState> & Pick<ActivityState, "phase" | "label">,
): SessionTab {
  const at = Date.now();
  const background =
    activeSessionIdForEvents != null && tab.id !== activeSessionIdForEvents;
  const permission = patch.phase === "permission";
  const cleared =
    patch.phase === "done" || patch.phase === "idle" || patch.phase === "error";
  return {
    ...tab,
    activity: {
      ...tab.activity,
      ...patch,
      interrupted: patch.interrupted,
      lastEventAt: at,
      live: patch.live ?? tab.activity.live,
    },
    // Background tabs light up when anything arrives for them.
    unseen: background && (patch.live || permission) ? true : tab.unseen,
    needsPermission: permission
      ? true
      : cleared
        ? false
        : tab.needsPermission,
  };
}

/** Focused session, so background tabs can be marked unseen. */
let activeSessionIdForEvents: string | null = null;

export function setActiveSessionForEvents(sessionId: string | null) {
  activeSessionIdForEvents = sessionId;
}

/**
 * After a turn completes, ensure we show each assistant reply once.
 * Streamed events and the sessionPrompt return value are the same text;
 * without this, races leave two identical assistant bubbles.
 */
export function finalizeTurnTranscript(
  transcript: TranscriptItem[],
  reply: string | null | undefined,
): TranscriptItem[] {
  let lastUser = -1;
  for (let i = transcript.length - 1; i >= 0; i--) {
    if (transcript[i].kind === "user") {
      lastUser = i;
      break;
    }
  }
  const head = lastUser >= 0 ? transcript.slice(0, lastUser + 1) : [];
  const tail =
    lastUser >= 0 ? transcript.slice(lastUser + 1) : [...transcript];

  // Keep tools / plans / thoughts / errors — only collapse duplicate assistants.
  // Tool cards must survive turn finalize or the transcript looks "empty" of work.
  const nonAssistant: TranscriptItem[] = collapseAdjacentDuplicateAssistants(
    tail,
  )
    .filter((item) => item.kind !== "assistant")
    .map((item) => {
      if (item.kind === "thought") {
        return { kind: "thought" as const, text: item.text, streaming: false };
      }
      if (item.kind === "tool") {
        return {
          ...item,
          status: typeof item.status === "string" ? item.status : "completed",
        };
      }
      return item;
    });

  const trimmed = reply?.trim() ? collapseRepeatedText(reply.trim()) : "";
  if (trimmed) {
    return [
      ...head,
      ...nonAssistant,
      { kind: "assistant", text: trimmed, streaming: false },
    ];
  }
  return [...head, ...nonAssistant];
}

/** Merge consecutive assistant bubbles that are the same (or prefix/suffix). */
function collapseAdjacentDuplicateAssistants(
  items: TranscriptItem[],
): TranscriptItem[] {
  const out: TranscriptItem[] = [];
  for (const item of items) {
    const prev = out[out.length - 1];
    if (item.kind === "assistant" && prev?.kind === "assistant") {
      const a = prev.text.trim();
      const b = item.text.trim();
      if (!a) {
        out[out.length - 1] = { ...item, streaming: false };
        continue;
      }
      if (!b || a === b || b.startsWith(a) || a.startsWith(b)) {
        const text = b.length >= a.length ? item.text : prev.text;
        out[out.length - 1] = {
          kind: "assistant",
          text,
          streaming: false,
        };
        continue;
      }
    }
    out.push(item);
  }
  return out;
}

function sessionIdOf(u: SessionUpdate): string | null {
  if ("session_id" in u && typeof u.session_id === "string") {
    return u.session_id;
  }
  return null;
}

function ensureTab(tabs: SessionTab[], id: string): SessionTab[] {
  if (tabs.some((t) => t.id === id)) return tabs;
  return [...tabs, emptyTab(id, "New session", "build")];
}

function mapTranscript(
  tab: SessionTab,
  map: (items: TranscriptItem[]) => TranscriptItem[],
  extra?: Partial<SessionTab>,
): SessionTab {
  return { ...tab, ...extra, transcript: map(tab.transcript) };
}

export function applyUpdate(
  u: SessionUpdate,
  setTabs: React.Dispatch<React.SetStateAction<SessionTab[]>>,
  setPermissionQueue: React.Dispatch<
    React.SetStateAction<PermissionRequest[]>
  >,
  onPromptQueueChanged?: (
    update: Extract<SessionUpdate, { type: "prompt_queue_changed" }>,
  ) => void,
) {
  const sid = sessionIdOf(u);
  if (!sid && u.type !== "permission_required") return;

  const withTab = (
    id: string,
    fn: (tab: SessionTab) => SessionTab,
  ) => {
    setTabs((prev) => {
      const base = ensureTab(prev, id);
      return base.map((t) => (t.id === id ? fn(t) : t));
    });
  };

  switch (u.type) {
    case "turn_started":
      withTab(sid!, (tab) => ({
        ...tab,
        busy: true,
        completionEvidence: null,
        completionTurnId: u.turn_id,
      }));
      break;
    case "agent_message_chunk":
      withTab(sid!, (tab) => {
        const next = mapTranscript(
          tab,
          (t) => {
            const last = t[t.length - 1];
            if (last?.kind === "assistant") {
              const merged = mergeAssistantChunk(last.text, u.text);
              if (merged === "skip") return t;
              const copy = t.slice(0, -1);
              copy.push({
                kind: "assistant",
                text: merged,
                streaming: true,
              });
              return copy;
            }
            return [
              ...t,
              {
                kind: "assistant",
                // Do not collapseRepeatedText here — it can drop legitimate
                // repeated code lines mid-stream. Multi-listener dups are
                // handled by mergeAssistantChunk / the session bus singleton.
                text: u.text,
                streaming: true,
              },
            ];
          },
          { busy: true },
        );
        return withActivity(next, {
          ...phaseFromStream(),
          detail: "Streaming reply…",
          live: true,
        });
      });
      break;
    case "agent_thought_chunk":
      withTab(sid!, (tab) => {
        const chunk = u.text.trim();
        const snippet = chunk.slice(0, 72);
        const next = mapTranscript(
          tab,
          (t) => {
            if (!chunk) return t;
            const last = t[t.length - 1];
            if (last?.kind === "thought") {
              // Exact duplicate of a multi-listener race — drop it. Natural
              // language chunks join with spaces; diagnostics stay line-based.
              if (last.text === chunk || last.text.endsWith(chunk)) {
                return t;
              }
              const copy = t.slice(0, -1);
              copy.push({
                kind: "thought",
                text: appendThoughtChunk(last.text, chunk),
                streaming: true,
              });
              return copy;
            }
            return [
              ...t,
              { kind: "thought", text: chunk, streaming: true },
            ];
          },
          { busy: true },
        );
        return withActivity(next, {
          ...phaseFromThought(),
          detail: snippet || "Reasoning…",
          live: true,
        });
      });
      break;
    case "tool_call":
      withTab(sid!, (tab) => {
        const next = mapTranscript(
          tab,
          (t) => [
            ...t,
            {
              kind: "tool",
              callId: u.call_id,
              title: u.title,
              status: u.status,
            },
          ],
          { busy: true },
        );
        return withActivity(next, {
          ...phaseFromTool(u.title),
          live: true,
        });
      });
      break;
    case "tool_call_update":
      withTab(sid!, (tab) => {
        const next = mapTranscript(tab, (t) =>
          t.map((item) =>
            item.kind === "tool" && item.callId === u.call_id
              ? {
                  ...item,
                  status: u.status,
                  output: u.output ?? item.output,
                }
              : item,
          ),
        );
        const running = next.transcript.some(
          (item) =>
            item.kind === "tool" &&
            (item.status === "running" || item.status === "pending"),
        );
        const toolRow = next.transcript.find(
          (item): item is Extract<TranscriptItem, { kind: "tool" }> =>
            item.kind === "tool" && item.callId === u.call_id,
        );
        const toolTitle = toolRow?.title ?? "tool";
        if (running) {
          return withActivity(next, {
            ...phaseFromTool(toolTitle),
            live: true,
          });
        }
        // Tool finished but turn may continue — keep live if still busy.
        return withActivity(next, {
          phase: next.busy ? "streaming" : next.activity.phase,
          label: next.busy ? "Working" : next.activity.label,
          detail: `${toolTitle} · ${u.status}`,
          live: next.busy,
        });
      });
      break;
    case "plan":
      withTab(sid!, (tab) =>
        mapTranscript(
          tab,
          (t) => [
            ...t,
            { kind: "plan", steps: u.steps, status: u.status },
          ],
          { plan: { steps: u.steps, status: u.status } },
        ),
      );
      break;
    case "permission_required":
      // Enqueue — concurrent requests must not overwrite the modal (#141).
      setPermissionQueue((q) => enqueuePermission(q, u.request));
      if (sid) {
        withTab(sid, (tab) =>
          withActivity(
            { ...tab, busy: true, needsPermission: true, unseen: true },
            { ...phaseFromPermission(), live: true },
          ),
        );
      }
      break;
    case "shell_session_started":
      withTab(sid!, (tab) =>
        withActivity(
          { ...tab, busy: true },
          {
            phase: "tool",
            label: "Shell",
            detail: u.command?.slice(0, 80) ?? "running command",
            live: true,
          },
        ),
      );
      break;
    case "shell_output":
      withTab(sid!, (tab) =>
        withActivity(
          { ...tab, busy: true },
          {
            phase: "tool",
            label: "Shell",
            detail: "Streaming command output…",
            live: true,
          },
        ),
      );
      break;
    case "steering_injected":
      withTab(sid!, (tab) =>
        withActivity(
          mapTranscript(
            tab,
            (transcript) => [
              ...transcript,
              {
                kind: "thought" as const,
                text: `Steering applied: ${u.text}`,
                streaming: false,
              },
            ],
            { busy: true },
          ),
          {
            phase: "streaming",
            label: "Steering",
            detail: "Guidance delivered at a safe step",
            live: true,
          },
        ),
      );
      break;
    case "prompt_queue_changed":
      onPromptQueueChanged?.(u);
      withTab(sid!, (tab) =>
        withActivity(
          { ...tab, unseen: true },
          {
            phase:
              u.action === "steer_now" && u.disposition === "pending"
                ? "streaming"
                : "queued",
            label:
              u.action === "steer_now"
                ? u.disposition === "pending"
                  ? "Steering pending"
                  : "Steering queued"
                : "Queue updated",
            detail: `${u.origin === "mcp" ? "MCP" : "Desktop"} · ${u.action.replaceAll("_", " ")}`,
            live: tab.busy || (u.disposition === "pending"),
          },
        ),
      );
      break;
    case "turn_complete":
      withTab(sid!, (tab) => ({
        ...tab,
        busy: false,
        activity: doneActivity(!!u.cancelled),
        transcript: tab.transcript.map((item) =>
          item.kind === "assistant" || item.kind === "thought"
            ? { ...item, streaming: false }
            : item,
        ),
      }));
      break;
    case "completion_evidence":
      withTab(sid!, (tab) => {
        if (tab.completionTurnId && tab.completionTurnId !== u.turn_id) {
          return tab;
        }
        return {
          ...tab,
          completionEvidence: u.evidence,
          completionTurnId: u.turn_id,
        };
      });
      break;
    case "error":
      withTab(sid!, (tab) => {
        const next = mapTranscript(
          tab,
          (t) => [...t, { kind: "error", text: u.message }],
          { busy: false },
        );
        return {
          ...next,
          activity: errorActivity(u.message),
        };
      });
      break;
    case "file_edit":
      withTab(sid!, (tab) => {
        const next = mapTranscript(
          tab,
          (t) => [
            ...t,
            {
              kind: "tool" as const,
              callId: `edit-${u.path}-${t.length}`,
              title: `edit ${u.path}`,
              status: "completed",
              output: u.summary,
            },
          ],
          { busy: true },
        );
        return withActivity(next, {
          phase: "tool",
          label: "Edit",
          detail: u.path,
          live: true,
        });
      });
      break;
    case "agent_progress":
      withTab(sid!, (tab) =>
        withActivity(
          {
            ...tab,
            busy: true,
            agentRound: u.round,
            lastTool: u.last_tool ?? tab.lastTool ?? null,
          },
          {
            phase: "tool",
            label: u.last_tool ? "Tool" : "Round",
            detail:
              u.detail ||
              (u.last_tool
                ? `${u.last_tool} · ${u.round}/${u.max_rounds}`
                : `round ${u.round}/${u.max_rounds}`),
            live: true,
          },
        ),
      );
      break;
    case "rate_limited":
      withTab(sid!, (tab) => {
        const next = mapTranscript(
          tab,
          (t) => [
            ...t,
            {
              kind: "error" as const,
              text: `Rate limited: ${u.message}${
                u.retry_after_ms
                  ? ` (retry ~${Math.ceil(u.retry_after_ms / 1000)}s)`
                  : ""
              }`,
            },
          ],
          { busy: false },
        );
        return {
          ...next,
          activity: errorActivity(u.message),
        };
      });
      break;
    default:
      break;
  }
}
