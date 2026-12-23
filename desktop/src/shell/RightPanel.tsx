import { api } from "../lib/api";
import {
  runtimeConnectionLabel,
  runtimeTargetLabel,
} from "../components/LaneContextHeader";
import { LaneScopeLine } from "../components/LaneScopeLine";
import { StateCard } from "../components/StateCard";
import type { RunInspectorProps } from "../components/RunInspector";
import { remotePublicRunScopeKey } from "../lib/publicRun";
import { AgentsPanel } from "./panels/AgentsPanel";
import { FilesPanel } from "./panels/FilesPanel";
import { GitPanel } from "./panels/GitPanel";
import { McpPanel } from "./panels/McpPanel";
import { PluginsPanel } from "./panels/PluginsPanel";
import { RulesPanel } from "./panels/RulesPanel";
import { SkillsPanel } from "./panels/SkillsPanel";
import { TasksPanel } from "./panels/TasksPanel";
import { WorkPanel } from "./panels/WorkPanel";
import { RIGHT_TABS, type RightTab } from "./panels/types";
import type { ShellController } from "./useShellController";

export function RightPanel({ shell }: { shell: ShellController }) {
  const {
    activeSessionId,
    rightTab,
    rightbarCollapsed,
    setRightbarCollapsed,
    plan,
    activeLaneArchived,
    focusedLaneScope,
    loadRight,
    rightTabWorkspaceUnavailable,
    status,
    setRightTab,
    files,
    fuzzy,
    fuzzyHits,
    gitStatus,
    setGitStatus,
    gitDiff,
    setGitDiff,
    worktrees,
    setWorktrees,
    wtPath,
    setWtPath,
    wtBranch,
    setWtBranch,
    wtBusy,
    setWtBusy,
    mcp,
    setMcp,
    mcpDoctor,
    setMcpDoctor,
    setMcpTrustPrompt,
    plugins,
    setPlugins,
    skills,
    subagents,
    setSubagents,
    bgTasks,
    setBgTasks,
    runs,
    runsSessionId,
    runsError,
    runsBusy,
    runsWatching,
    setRunsWatching,
    reveal,
    remoteServiceStatus,
    remoteSessions,
    remoteTargetSessionId,
    executionTarget,
    remoteRunRecoveryErrors,
    hooksPreview,
    setHooksPreview,
    rules,
    setShowTerm,
    setTermEverOpened,
    setTermPeek,
    setToolShell,
    refreshRuns,
    activeTab,
    activeSummary,
    selectedRemoteLane,
    runScope,
    handoffScope,
    openTab,
    refreshChrome,
    sendPrompt,
    onFuzzy,
    panelLoads,
    setDestination,
  } = shell;

  const panelBase = (tab: RightTab) => ({
    load: panelLoads[tab],
    onReload: () => void loadRight(tab),
  });

  const inspector: RunInspectorProps = {
    reveal: reveal?.panel === "tasks" && reveal.scope === handoffScope ? reveal : null,
    scope: runScope,
    laneTitle:
      executionTarget === "remote" && selectedRemoteLane
        ? `${activeSummary?.title ?? activeTab?.title ?? "Current work"} · Run Lane ${selectedRemoteLane.title || selectedRemoteLane.cwd}`
        : activeSummary?.title ?? activeTab?.title ?? null,
    runtimeLabel:
      executionTarget === "remote" && selectedRemoteLane
        ? `${runtimeTargetLabel(selectedRemoteLane.runtime_target)} · ${runtimeConnectionLabel(selectedRemoteLane.runtime_connection)}`
        : "Local desktop · Connected",
    runs:
      remoteServiceStatus.connected
        ? selectedRemoteLane
          ? runsSessionId ===
              remotePublicRunScopeKey(selectedRemoteLane.session_id, selectedRemoteLane.cwd)
            ? runs
            : []
          : []
        : runsSessionId === activeSessionId
          ? runs
          : [],
    error:
      remoteServiceStatus.connected
        ? runsSessionId ===
            (selectedRemoteLane
              ? remotePublicRunScopeKey(selectedRemoteLane.session_id, selectedRemoteLane.cwd)
              : null)
          ? Object.values(remoteRunRecoveryErrors)[0] ?? runsError
          : null
        : runsSessionId === activeSessionId
          ? runsError
          : null,
    busy: runsBusy,
    watching: runsWatching,
    remote: remoteServiceStatus.connected,
    onWatchingChange: setRunsWatching,
    onRefresh: () => void refreshRuns(),
    onReview: (runId) => {
      if (remoteServiceStatus.connected) {
        return Promise.reject(new Error("Remote diff review is not available in this view"));
      }
      if (!activeSessionId) return Promise.reject(new Error("No active session"));
      return api.runReview(activeSessionId, runId);
    },
    onApprove: async (runId) => {
      if (remoteServiceStatus.connected) throw new Error("Remote promotion is not available in this view");
      if (!activeSessionId) throw new Error("No active session");
      await api.runApprove(activeSessionId, runId);
    },
    onPromote: async (runId) => {
      if (remoteServiceStatus.connected) throw new Error("Remote promotion is not available in this view");
      if (!activeSessionId) throw new Error("No active session");
      await api.runPromote(activeSessionId, runId);
    },
    onKeepForReview: async (runId) => {
      if (remoteServiceStatus.connected) throw new Error("Remote keep for review is not available in this view");
      if (!activeSessionId) throw new Error("No active session");
      await api.runKeepForReview(activeSessionId, runId);
    },
    onDiscard: async (runId) => {
      if (remoteServiceStatus.connected) throw new Error("Remote discard is not available in this view");
      if (!activeSessionId) throw new Error("No active session");
      await api.runDiscard(activeSessionId, runId);
    },
    onRetry: async (runId, prompt) => {
      if (remoteServiceStatus.connected) throw new Error("Resume remote persistent agents from the Agents panel");
      if (!activeSessionId) throw new Error("No active session");
      await api.runRetry(activeSessionId, runId, prompt);
    },
    onSteer: async (runId, text) => {
      if (remoteServiceStatus.connected) {
        const target = remoteSessions.find(
          (session) => session.sessionId === remoteTargetSessionId,
        );
        const run = runs.find((candidate) => candidate.runId === runId);
        if (!target || !run) throw new Error("Remote run is no longer visible");
        if (run.sessionId !== target.sessionId || run.workspace !== target.workspace) {
          throw new Error("Remote run is no longer visible");
        }
        await api.remoteServiceRunSteer(target.sessionId, target.workspace, text);
        return;
      }
      if (!activeSessionId) throw new Error("No active session");
      await api.runSteer(activeSessionId, runId, text);
    },
    onCancel: async (runId) => {
      if (remoteServiceStatus.connected) {
        const target = remoteSessions.find(
          (session) => session.sessionId === remoteTargetSessionId,
        );
        const run = runs.find((candidate) => candidate.runId === runId);
        if (!target || !run) throw new Error("Remote run is no longer visible");
        if (run.sessionId !== target.sessionId || run.workspace !== target.workspace) {
          throw new Error("Remote run is no longer visible");
        }
        await api.remoteServiceRunCancel(target.sessionId, target.workspace, runId);
        return;
      }
      if (!activeSessionId) throw new Error("No active session");
      await api.runCancel(activeSessionId, runId);
    },
    onEvents: (runId, afterSeq = 0, limit = 80) => {
      if (remoteServiceStatus.connected) {
        return Promise.reject(
          new Error("Remote event replay is not available in the public run summary"),
        );
      }
      if (!activeSessionId) return Promise.reject(new Error("No active session"));
      return api.runEvents(activeSessionId, runId, afterSeq, limit);
    },
  };

  async function openTask(task: any) {
    try {
      const s = await api.sessionInspect(String(task.session_id));
      await openTab(s, true);
      setDestination("work");
      // Surface shell work outside the transcript.
      setRightTab("tasks");
      if (task.kind === "shell" || String(task.id).startsWith("shell-")) {
        setShowTerm(true);
        setTermEverOpened(true);
        setTermPeek(false);
        setToolShell({
          callId: String(task.id).replace(/^shell-/, ""),
          command: String(task.title),
        });
      }
    } catch (e) {
      console.warn(e);
    }
  }

  return (
    <aside
      className={`rightbar ${rightbarCollapsed ? "is-collapsed" : ""}`}
      aria-expanded={!rightbarCollapsed}
    >
      <button
        type="button"
        className="rail-expand"
        title="Show tools panel (⌘⌥B)"
        aria-label="Show tools panel"
        onClick={() => setRightbarCollapsed(false)}
      >
        <span className="rail-expand-chevron" aria-hidden>
          ◂
        </span>
        <span className="rail-expand-label">Tools</span>
      </button>
      <div className="panel-body">
      <div className="panel-chrome">
        <button
          type="button"
          className="panel-collapse-btn"
          title="Hide tools panel (⌘⌥B)"
          aria-label="Hide tools panel"
          onClick={() => setRightbarCollapsed(true)}
        >
          ▸
        </button>
        <span className="panel-chrome-title">Tools</span>
        {activeSessionId && (
          <LaneScopeLine
            scope={focusedLaneScope}
            compact
            className="tools-scope-line"
          />
        )}
      </div>
      <div className="tabs">
        {RIGHT_TABS.map((t) => (
          <button
            key={t}
            type="button"
            className={`nav-tab ${rightTab === t ? "active" : ""}`}
            onClick={() => void loadRight(t)}
          >
            {t}
          </button>
        ))}
      </div>

      {rightTabWorkspaceUnavailable && (
        <StateCard
          variant={activeLaneArchived ? "archived" : "loading"}
          title={
            activeLaneArchived
              ? "Archived Lane — workspace tools paused"
              : "Switching Lane workspace"
          }
          description={
            activeLaneArchived
              ? "Inspect the transcript and saved evidence here, or restore the Lane before using live Files, Git, MCP, or project Rules."
              : "Files, Git, MCP, and project Rules will refresh when the selected Lane owns the workspace scope."
          }
        />
      )}

      {rightTab === "files" && !rightTabWorkspaceUnavailable && (
        <FilesPanel
          {...panelBase("files")}
          files={files}
          query={fuzzy}
          hits={fuzzyHits}
          onQueryChange={(q) => void onFuzzy(q)}
          onOpenFile={(path) => void sendPrompt(`read ${path}`)}
        />
      )}

      {rightTab === "git" && !rightTabWorkspaceUnavailable && (
        <GitPanel
          {...panelBase("git")}
          sessionId={activeSessionId}
          projectCwd={status?.project_cwd}
          status={gitStatus}
          setStatus={setGitStatus}
          diff={gitDiff}
          setDiff={setGitDiff}
          worktrees={worktrees}
          setWorktrees={setWorktrees}
          worktreePath={wtPath}
          setWorktreePath={setWtPath}
          worktreeBranch={wtBranch}
          setWorktreeBranch={setWtBranch}
          worktreeBusy={wtBusy}
          setWorktreeBusy={setWtBusy}
          onShow={() => setRightTab("git")}
          onProjectChanged={refreshChrome}
        />
      )}

      {rightTab === "mcp" && !rightTabWorkspaceUnavailable && (
        <McpPanel
          {...panelBase("mcp")}
          servers={mcp}
          setServers={setMcp}
          doctor={mcpDoctor}
          setDoctor={setMcpDoctor}
          onAskTrust={setMcpTrustPrompt}
        />
      )}

      {rightTab === "plugins" && (
        <PluginsPanel {...panelBase("plugins")} plugins={plugins} setPlugins={setPlugins} />
      )}

      {rightTab === "skills" && (
        <SkillsPanel
          {...panelBase("skills")}
          skills={skills}
          hooksPreview={hooksPreview}
          setHooksPreview={setHooksPreview}
        />
      )}

      {rightTab === "work" && <WorkPanel shell={shell} />}

      {rightTab === "agents" && <AgentsPanel shell={shell} />}

      {rightTab === "tasks" && (
        <TasksPanel
          {...panelBase("tasks")}
          inspectorKey={`runs:${runScope.laneId ?? ""}:${runScope.workspacePath ?? ""}:${remoteServiceStatus.connected ? "remote" : "local"}`}
          inspector={inspector}
          sessionId={activeSessionId}
          subagents={subagents}
          setSubagents={setSubagents}
          bgTasks={bgTasks}
          setBgTasks={setBgTasks}
          onOpenTask={(task) => void openTask(task)}
          onShow={() => setRightTab("tasks")}
        />
      )}

      {rightTab === "rules" && !rightTabWorkspaceUnavailable && (
        <RulesPanel {...panelBase("rules")} rules={rules} />
      )}
      {plan && (
        <div className="panel-block plan">
          <strong>Active plan</strong>
          <ol>
            {plan.steps.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ol>
        </div>
      )}
      </div>
    </aside>
  );
}
