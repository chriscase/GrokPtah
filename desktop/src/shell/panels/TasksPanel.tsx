import { RunInspector, type RunInspectorProps } from "../../components/RunInspector";
import { SubagentCard } from "../../components/SubagentCard";
import { api } from "../../lib/api";
import type { SubagentInfo } from "../../lib/protocol";
import type { PanelBaseProps } from "./types";

export interface TasksPanelProps extends PanelBaseProps {
  /** Changes with the Run scope, so the inspector starts over. */
  inspectorKey: string;
  inspector: RunInspectorProps;
  sessionId: string | null;
  subagents: SubagentInfo[];
  setSubagents: (subagents: SubagentInfo[]) => void;
  bgTasks: any[];
  setBgTasks: (tasks: any[]) => void;
  /** Opens the task's Lane, and its shell if it has one. */
  onOpenTask: (task: any) => void;
  /** Brings the Tasks tab forward. */
  onShow: () => void;
}

export function TasksPanel({
  inspectorKey,
  inspector,
  sessionId,
  subagents,
  setSubagents,
  bgTasks,
  setBgTasks,
  onOpenTask,
  onShow,
}: TasksPanelProps) {
  return (
    <>
      <RunInspector key={inspectorKey} {...inspector} />
      <div className="section-title">Multi-agent</div>
      <p style={{ fontSize: 11, color: "var(--muted)", margin: "0 0 0.5rem" }}>
        Parallel children (explore / general-purpose / plan) — not a flat
        status dump (#152).
      </p>
      {subagents.length === 0 && (
        <div className="panel-block" style={{ color: "var(--muted)" }}>
          (no subagents this session)
        </div>
      )}
      <div className="subagent-grid">
        {subagents
          .filter(
            (a) =>
              !sessionId ||
              !a.session_id ||
              a.session_id === sessionId,
          )
          .map((a) => (
            <SubagentCard
              key={a.id}
              agent={a}
              onCancel={async (id) => {
                await api.cancelSubagent(id);
                setSubagents(await api.subagentsList());
              }}
            />
          ))}
      </div>
      <div className="section-title">Background / scheduled</div>
      <p style={{ fontSize: 11, color: "var(--muted)", margin: "0 0 0.5rem" }}>
        Long-running work outside the transcript (#52). Shell tool runs
        appear here; schedule a project scan or <code>!cmd</code> shell.
      </p>
      {bgTasks.length === 0 && (
        <div className="panel-block" style={{ color: "var(--muted)" }}>
          (no background tasks)
        </div>
      )}
      {bgTasks.map((t) => (
        <div key={t.id} className="panel-block bg-task-card">
          <div style={{ fontWeight: 600 }}>
            {t.kind ? `[${t.kind}] ` : ""}
            {t.title}
          </div>
          <div style={{ fontSize: 11, color: "var(--muted)" }}>
            {t.status}
            {t.detail && t.detail !== t.status ? ` · ${t.detail}` : ""}
          </div>
          <div className="worktree-create-actions" style={{ marginTop: 6 }}>
            {String(t.status).startsWith("running") && (
              <button
                type="button"
                onClick={async () => {
                  await api.cancelBackgroundTask(t.id);
                  setBgTasks(await api.backgroundTasks());
                }}
              >
                Cancel
              </button>
            )}
            {t.session_id && (
              <button
                type="button"
                title="Focus owning session and show tool shell if live"
                onClick={() => onOpenTask(t)}
              >
                Open session
              </button>
            )}
          </div>
        </div>
      ))}
      <button
        type="button"
        onClick={async () => {
          await api.scheduleBackgroundTask("Project file scan");
          setBgTasks(await api.backgroundTasks());
          onShow();
        }}
      >
        Schedule scan
      </button>
      <button
        type="button"
        onClick={async () => {
          const cmd = window.prompt(
            "Shell command for background task (runs in project cwd)",
            "sleep 2 && echo done",
          );
          if (!cmd?.trim()) return;
          await api.scheduleBackgroundTask(`!${cmd.trim()}`);
          setBgTasks(await api.backgroundTasks());
        }}
      >
        Schedule shell…
      </button>
    </>
  );
}
