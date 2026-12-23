import type { Dispatch, SetStateAction } from "react";

import { CodingWorktreeDisposition } from "../../components/CodingWorktreeDisposition";
import { api } from "../../lib/api";
import type { PanelBaseProps } from "./types";

export interface GitPanelProps extends PanelBaseProps {
  sessionId: string | null;
  /** Root that a relative worktree path resolves against. */
  projectCwd: string | null | undefined;
  status: string;
  setStatus: Dispatch<SetStateAction<string>>;
  diff: string;
  setDiff: Dispatch<SetStateAction<string>>;
  worktrees: string;
  setWorktrees: Dispatch<SetStateAction<string>>;
  // The worktree form lives in the shell so it survives a tab switch.
  worktreePath: string;
  setWorktreePath: Dispatch<SetStateAction<string>>;
  worktreeBranch: string;
  setWorktreeBranch: Dispatch<SetStateAction<string>>;
  worktreeBusy: boolean;
  setWorktreeBusy: Dispatch<SetStateAction<boolean>>;
  /** Brings the Git tab forward. */
  onShow: () => void;
  /** The project folder changed, so the rest of the shell must refresh. */
  onProjectChanged: () => Promise<void>;
}

export function GitPanel({
  sessionId,
  projectCwd,
  status,
  setStatus,
  diff,
  setDiff,
  worktrees,
  setWorktrees,
  worktreePath,
  setWorktreePath,
  worktreeBranch,
  setWorktreeBranch,
  worktreeBusy,
  setWorktreeBusy,
  onShow,
  onProjectChanged,
}: GitPanelProps) {
  return (
    <>
      <div className="panel-block">
        <strong>Status</strong>
        <pre>{status || "(empty)"}</pre>
      </div>
      <div className="panel-block">
        <strong>Diff</strong>
        <pre>{diff || "(no diff)"}</pre>
      </div>
      <button
        type="button"
        onClick={async () => setDiff(await api.agentEditDiffs())}
      >
        Agent edit diffs
      </button>
      <button
        type="button"
        onClick={async () => {
          const path = await api.lastEditedPath();
          if (path) {
            setDiff(await api.agentEditDiffs());
            onShow();
            // Surface path in status for one-click last edit
            setStatus((prev) => `Last edit: ${path}\n${prev || ""}`);
          } else {
            setDiff("(no agent edits this process)");
          }
        }}
      >
        Open last edit
      </button>
      <button
        type="button"
        onClick={async () => {
          if (!sessionId) return;
          const text = await api.exportTranscript(sessionId);
          try {
            await navigator.clipboard.writeText(text);
            setDiff(`(transcript copied · ${text.length} chars)\n\n${text.slice(0, 4000)}`);
          } catch {
            setDiff(text);
          }
        }}
      >
        Export transcript
      </button>
      <div className="panel-block">
        <strong>Worktrees</strong>
        <pre>{worktrees || "(none)"}</pre>
        <div className="worktree-create">
          <input
            placeholder="Path (e.g. ../wt-feature)"
            value={worktreePath}
            onChange={(e) => setWorktreePath(e.target.value)}
            disabled={worktreeBusy}
          />
          <input
            placeholder="New branch (optional)"
            value={worktreeBranch}
            onChange={(e) => setWorktreeBranch(e.target.value)}
            disabled={worktreeBusy}
          />
          <div className="worktree-create-actions">
            <button
              type="button"
              disabled={worktreeBusy || !worktreePath.trim()}
              onClick={() => {
                void (async () => {
                  setWorktreeBusy(true);
                  try {
                    const msg = await api.createWorktree(
                      worktreePath.trim(),
                      worktreeBranch.trim() || null,
                    );
                    setWorktrees(await api.listWorktrees());
                    setDiff(msg);
                  } catch (e) {
                    setDiff(String(e));
                  } finally {
                    setWorktreeBusy(false);
                  }
                })();
              }}
            >
              Create worktree
            </button>
            <button
              type="button"
              disabled={worktreeBusy || !worktreePath.trim()}
              title="Switch project cwd to this worktree path"
              onClick={() => {
                void (async () => {
                  setWorktreeBusy(true);
                  try {
                    const root = projectCwd;
                    const abs = worktreePath.trim().startsWith("/")
                      ? worktreePath.trim()
                      : root
                        ? `${root.replace(/\/$/, "")}/${worktreePath.trim()}`
                        : worktreePath.trim();
                    await api.setProjectCwd(abs);
                    await onProjectChanged();
                    setWorktrees(await api.listWorktrees());
                    setDiff(`Opened worktree as project: ${abs}`);
                  } catch (e) {
                    setDiff(String(e));
                  } finally {
                    setWorktreeBusy(false);
                  }
                })();
              }}
            >
              Open as project
            </button>
            <button
              type="button"
              className="danger"
              disabled={worktreeBusy || !worktreePath.trim()}
              onClick={() => {
                void (async () => {
                  if (
                    !window.confirm(
                      `Remove worktree at ${worktreePath.trim()}? Branch is kept.`,
                    )
                  ) {
                    return;
                  }
                  setWorktreeBusy(true);
                  try {
                    const msg = await api.removeWorktree(worktreePath.trim());
                    setWorktrees(await api.listWorktrees());
                    setDiff(msg || "Worktree removed");
                  } catch (e) {
                    setDiff(String(e));
                  } finally {
                    setWorktreeBusy(false);
                  }
                })();
              }}
            >
              Remove
            </button>
          </div>
        </div>
        <CodingWorktreeDisposition sessionId={sessionId} />
      </div>
      <button type="button" onClick={() => void api.gitStageAll()}>
        Stage all
      </button>
      <button
        type="button"
        onClick={() => {
          const msg = window.prompt("Commit message", "");
          if (msg == null || !msg.trim()) return;
          void api.gitCommit(msg.trim());
        }}
      >
        Commit…
      </button>
    </>
  );
}
