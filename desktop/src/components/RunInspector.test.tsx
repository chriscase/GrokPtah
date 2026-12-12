import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { DurableRun, DurableRunEventPage, RunReview } from "../lib/protocol";
import { PUBLIC_RUN_SCHEMA_VERSION, type RemotePublicRun } from "../lib/publicRun";
import { RunInspector } from "./RunInspector";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function run(overrides: Partial<DurableRun> = {}): DurableRun {
  return {
    runId: "desktop-run-1",
    sessionId: "session-1",
    workspace: "/tmp/demo",
    requestId: "desktop-turn-1",
    clientId: "local-desktop",
    state: "completed",
    bounds: { maxPromptBytes: 1000, maxRounds: 8, maxDurationMs: 1000 },
    promptPreview: "Fix the failing test",
    startSeq: 1,
    endSeq: 8,
    createdAt: "2026-08-11T12:00:00Z",
    updatedAt: "2026-08-11T12:01:00Z",
    terminalResult: "completed",
    finalResponse: "Changed src/lib.rs; cargo test passed.",
    errorCode: null,
    aggregates: {
      changes: [{ path: "src/lib.rs", summary: "updated" }],
      tests: [{ callId: "test-1", command: "cargo test", status: "ended", exitCode: 0, cancelled: false }],
      permissionsRequested: 0,
      permissionsGranted: 0,
      permissionsDenied: 0,
      usage: { promptTokens: 1, completionTokens: 2, totalTokens: 3, requests: 1 },
      usageComplete: true,
      verification: {
        status: "verified",
        stopReason: "completed",
        interrupted: false,
        claims: { present: true, mentionsChanges: true, mentionsTests: true, mentionsVerification: true },
        observations: {
          changedFiles: 1,
          testsObserved: 1,
          testsPassed: 1,
          testsFailed: 0,
          testsIncomplete: 0,
          permissionsRequested: 0,
          permissionsGranted: 0,
          permissionsDenied: 0,
          permissionsUnresolved: 0,
        },
        usage: { promptTokens: 1, completionTokens: 2, totalTokens: 3, requests: 1 },
      },
    },
    progress: null,
    ...overrides,
  };
}

const review: RunReview = {
  changedFiles: [{ path: "src/lib.rs", summary: "changed in isolated run" }],
  diff: "diff --git a/src/lib.rs b/src/lib.rs\n+changed",
  diffTruncated: false,
  fingerprint: "abc123",
};

const eventPage: DurableRunEventPage = {
  entries: [
    {
      seq: 4,
      ts: "2026-08-11T12:00:04Z",
      update: {
        type: "agent_progress",
        session_id: "session-1",
        round: 2,
        max_rounds: 8,
        last_tool: "write_files",
        detail: "Updated src/lib.rs",
      },
    },
  ],
  nextCursor: 4,
  cursorExpired: false,
};

function publicRemoteRun(overrides: Partial<RemotePublicRun> = {}): RemotePublicRun {
  return {
    schemaVersion: PUBLIC_RUN_SCHEMA_VERSION,
    runId: "public-run-1",
    state: "completed",
    createdAt: "2026-08-11T12:00:00Z",
    updatedAt: "2026-08-11T12:01:00Z",
    queuePosition: null,
    eventStartSeq: 1,
    eventEndSeq: 8,
    changeCount: 1,
    testCount: 1,
    permissionRequestedCount: 2,
    permissionGrantedCount: 1,
    permissionDeniedCount: 1,
    usagePromptTokens: 1,
    usageCompletionTokens: 2,
    usageTotalTokens: 3,
    usageRequestCount: 1,
    usageComplete: true,
    usagePendingRequestCount: 0,
    progressRound: 2,
    progressMaxRounds: 8,
    sessionId: "remote-session",
    workspace: "/tmp/project",
    ...overrides,
  };
}

const SECRET_PROMPT = "leak-prompt: rotate /tmp/secret-chat/credentials.env";
const SECRET_RESPONSE = "wrote tokens to /tmp/secret-chat/credentials.env";
const SECRET_PATH = "/tmp/secret-chat/credentials.env";
const SECRET_TOOL = "cat /tmp/secret-chat/credentials.env";

const actions = {
  onReview: vi.fn(async () => review),
  onApprove: vi.fn(async () => undefined),
  onPromote: vi.fn(async () => undefined),
  onKeepForReview: vi.fn(async () => undefined),
  onDiscard: vi.fn(async () => undefined),
  onRetry: vi.fn(async () => undefined),
  onSteer: vi.fn(async () => undefined),
  onCancel: vi.fn(async () => undefined),
  onEvents: vi.fn(async () => eventPage),
};

describe("RunInspector", () => {
  it("shows durable status, evidence, and bounded handoff", () => {
    render(<RunInspector runs={[run()]} onRefresh={vi.fn()} {...actions} />);

    expect(screen.getByText("Completed")).toBeTruthy();
    expect(screen.getByText("Fix the failing test")).toBeTruthy();
    expect(screen.getByText("1 files")).toBeTruthy();
    expect(screen.getByText("1/1 tests passed")).toBeTruthy();
    expect(screen.getByText("Verification: verified")).toBeTruthy();
    expect(screen.getByText("3 tokens · measured")).toBeTruthy();
    expect(screen.getByText("Handoff")).toBeTruthy();
    expect(screen.getByText("Desktop", { selector: ".run-origin" })).toBeTruthy();
    expect(screen.getByText("Shared workspace", { selector: ".run-execution-mode" })).toBeTruthy();
  });

  it("shows the complete Lane scope for Run actions", () => {
    render(
      <RunInspector
        runs={[run()]}
        scope={{
          laneId: "session-1",
          laneTitle: "Gateway qualification",
          agentLabel: "Release Warden",
          runtimeTarget: "hosted_service",
          runtimeConnection: "connected",
          workspacePath: "/srv/grokptah/gateway",
          runLabel: "1 durable Run",
        }}
        onRefresh={vi.fn()}
        {...actions}
      />,
    );

    const scope = screen.getByRole("group", { name: "Lane scope" });
    expect(scope).toHaveTextContent("Lane Gateway qualification");
    expect(scope).toHaveTextContent("Agent Release Warden");
    expect(scope).toHaveTextContent("Runtime Hosted service · Connected");
    expect(scope).toHaveTextContent("Workspace srv / grokptah / gateway");
    expect(scope).toHaveTextContent("Run 1 durable Run");
  });

  it("shows the applied token ceiling, durable consumption, and typed stop cause", () => {
    render(
      <RunInspector
        runs={[
          run({
            state: "limit_reached",
            bounds: {
              maxPromptBytes: 1000,
              maxRounds: 8,
              maxDurationMs: 1000,
              maxTotalTokens: 500,
            },
            stopCause: "token_ceiling",
            aggregates: {
              ...run().aggregates,
              usage: {
                promptTokens: 410,
                completionTokens: 105,
                totalTokens: 515,
                requests: 3,
              },
              usageComplete: true,
            },
          }),
        ]}
        onRefresh={vi.fn()}
        {...actions}
      />,
    );

    expect(screen.getByText("515 / 500 tokens · measured")).toBeTruthy();
    expect(screen.getByRole("status")).toHaveTextContent("Stop cause: token ceiling");
  });

  it("renders live remote events and routes scoped controls", async () => {
    const onSteer = vi.fn(async () => undefined);
    const onCancel = vi.fn(async () => undefined);
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const remoteRun = publicRemoteRun({
      runId: "remote-run",
      sessionId: "remote-session",
      workspace: "/tmp/project",
      state: "running",
      progressRound: 1,
      progressMaxRounds: 4,
    });
    render(
      <RunInspector
        runs={[remoteRun]}
        remote
        liveEvents={{
          "remote-run": [
            {
              seq: 9,
              ts: "2026-08-17T12:01:09Z",
              update: {
                type: "agent_message_chunk",
                session_id: "remote-session",
                text: "Remote progress",
              },
            },
          ],
        }}
        onRefresh={vi.fn()}
        {...actions}
        onSteer={onSteer}
        onCancel={onCancel}
      />,
    );

    expect(screen.queryByText("Assistant · Remote progress")).toBeNull();
    expect(screen.queryByRole("button", { name: "Replay events" })).toBeNull();
    expect(screen.getByText("Round 1/4")).toBeTruthy();
    expect(screen.queryByText("inspect")).toBeNull();
    fireEvent.change(screen.getByLabelText("Steering prompt"), {
      target: { value: "Keep checking the workspace" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Steer now" }));
    await waitFor(() => expect(onSteer).toHaveBeenCalledWith("remote-run", "Keep checking the workspace"));
    fireEvent.click(screen.getByRole("button", { name: "Cancel run" }));
    await waitFor(() => expect(onCancel).toHaveBeenCalledWith("remote-run"));
    expect(actions.onEvents).not.toHaveBeenCalled();
  });

  it("labels coordinator-owned runs", () => {
    render(
      <RunInspector
        runs={[run({ clientId: "mcp" })]}
        onRefresh={vi.fn()}
        {...actions}
      />,
    );

    expect(screen.getByText("MCP coordinator", { selector: ".run-origin" })).toBeTruthy();
  });

  it("keeps completed and cancelled remote history after the live pointer changes", () => {
    render(
      <RunInspector
        runs={[
          publicRemoteRun({ runId: "history-complete", state: "completed" }),
          publicRemoteRun({ runId: "history-cancel", state: "cancelled" }),
          publicRemoteRun({
            runId: "live-remote",
            state: "running",
            progressRound: 1,
            progressMaxRounds: 4,
          }),
        ]}
        remote
        onRefresh={vi.fn()}
        {...actions}
      />,
    );

    expect(screen.getByText("Completed")).toBeTruthy();
    expect(screen.getByText("Cancelled")).toBeTruthy();
    expect(screen.getByText("Running")).toBeTruthy();
    expect(screen.getAllByText("Remote service", { selector: ".run-origin" })).toHaveLength(3);
  });

  it("shows the durable admission position for queued coordinator work", () => {
    render(
      <RunInspector
        runs={[run({ state: "queued", clientId: "mcp", queuePosition: 2 })]}
        onRefresh={vi.fn()}
        {...actions}
      />,
    );

    expect(screen.getByText("Queued")).toBeTruthy();
    expect(screen.getByRole("status")).toHaveTextContent("Waiting for an execution slot · position 2");
  });

  it("labels explicit post-restart retries", () => {
    render(
      <RunInspector
        runs={[run({ retryOf: "interrupted-source" })]}
        onRefresh={vi.fn()}
        {...actions}
      />,
    );

    expect(screen.getByRole("status")).toHaveTextContent(
      "Explicit retry of interrupted run interrupted-source",
    );
  });

  it("filters by origin and controls live watching", () => {
    const onWatchingChange = vi.fn();
    render(
      <RunInspector
        runs={[
          run({ runId: "desktop-run", promptPreview: "Desktop task", clientId: "local-desktop" }),
          run({ runId: "mcp-run", promptPreview: "Coordinator task", clientId: "mcp" }),
        ]}
        watching
        onWatchingChange={onWatchingChange}
        onRefresh={vi.fn()}
        {...actions}
      />,
    );

    fireEvent.change(screen.getByLabelText("Filter task runs by source"), {
      target: { value: "mcp" },
    });
    expect(screen.queryByText("Desktop task")).toBeNull();
    expect(screen.getByText("Coordinator task")).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Watch live updates"));
    expect(onWatchingChange).toHaveBeenCalledWith(false);
  });

  it("shows a current-session refresh failure with a retry action", () => {
    const onRefresh = vi.fn();
    render(
      <RunInspector
        runs={[]}
        error="Could not refresh durable runs: bridge unavailable"
        onRefresh={onRefresh}
        {...actions}
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent("Task history could not be refreshed");
    expect(screen.getByText(/bridge unavailable/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Retry refresh" }));
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });

  it("makes an interrupted run actionable and refreshable", () => {
    const onRefresh = vi.fn();
    render(
      <RunInspector
        runs={[run({ state: "interrupted", errorCode: "interrupted" })]}
        onRefresh={onRefresh}
        {...actions}
      />,
    );

    expect(screen.getByText("Interrupted")).toBeTruthy();
    expect(screen.getByText(/stopped after restart/i)).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Refresh task runs"));
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });

  it("requires a fresh prompt before retrying an MCP run", async () => {
    const onRefresh = vi.fn();
    const onRetry = vi.fn(async () => undefined);
    render(
      <RunInspector
        runs={[run({ state: "interrupted", clientId: "mcp", runId: "mcp-interrupted" })]}
        onRefresh={onRefresh}
        {...actions}
        onRetry={onRetry}
      />,
    );

    const button = screen.getByRole("button", { name: "Retry interrupted run" });
    expect(button).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Fresh recovery prompt"), {
      target: { value: "Continue by checking the test failure" },
    });
    expect(button).not.toBeDisabled();
    fireEvent.click(button);
    expect(onRetry).toHaveBeenCalledWith(
      "mcp-interrupted",
      "Continue by checking the test failure",
    );
    await waitFor(() => expect(onRefresh).toHaveBeenCalledTimes(1));
  });

  it("steers without cancelling and confirms MCP cancellation", async () => {
    const onRefresh = vi.fn();
    const onSteer = vi.fn(async () => undefined);
    const onCancel = vi.fn(async () => undefined);
    vi.spyOn(window, "confirm").mockReturnValue(true);
    render(
      <RunInspector
        runs={[run({ state: "running", clientId: "mcp", runId: "mcp-running" })]}
        onRefresh={onRefresh}
        {...actions}
        onSteer={onSteer}
        onCancel={onCancel}
      />,
    );

    const steerButton = screen.getByRole("button", { name: "Steer now" });
    expect(steerButton).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Steering prompt"), {
      target: { value: "Keep the current plan and verify the tests" },
    });
    expect(steerButton).not.toBeDisabled();
    fireEvent.click(steerButton);
    expect(onSteer).toHaveBeenCalledWith(
      "mcp-running",
      "Keep the current plan and verify the tests",
    );
    await waitFor(() => expect(onRefresh).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole("button", { name: "Cancel run" }));
    expect(onCancel).toHaveBeenCalledWith("mcp-running");
    await waitFor(() => expect(onRefresh).toHaveBeenCalledTimes(2));
  });

  it("reviews an isolated run before enabling promotion", async () => {
    const isolated = run({
      execution: {
        mode: "isolated_worktree",
        sourceWorkspace: "/tmp/demo",
        executionWorkspace: "/tmp/demo/.grokptah/worktrees/runs/run-1",
        baseRevision: "base",
        sourceFingerprint: "source",
        finalFingerprint: "abc123",
        promotionState: "ready",
        promotedAt: null,
      },
    });
    render(<RunInspector runs={[isolated]} onRefresh={vi.fn()} {...actions} />);

    expect(screen.getByText(/Isolated · ready/)).toBeTruthy();
    expect(screen.getByText("Isolated worktree", { selector: ".run-execution-mode" })).toBeTruthy();
    expect(screen.queryByText("Apply exact reviewed patch")).toBeNull();
    expect(screen.queryByText("Keep for review")).toBeNull();
    fireEvent.click(screen.getByText("Review diff"));
    expect(await screen.findByText(/1 changed files/)).toBeTruthy();
    expect(screen.getByText("Keep for review")).toBeTruthy();
    expect(screen.getByText("Apply exact reviewed patch")).toBeTruthy();
    expect(screen.queryByText("Approve for promotion")).toBeNull();
    expect(screen.getByText(/diff --git/)).toBeTruthy();
  });

  it("shows durable MCP approval state before allowing promotion", async () => {
    const mcpRun = run({
      clientId: "mcp",
      execution: {
        mode: "isolated_worktree",
        sourceWorkspace: "/tmp/demo",
        executionWorkspace: "/tmp/demo/.grokptah/worktrees/runs/mcp-1",
        baseRevision: "base",
        sourceFingerprint: "source",
        finalFingerprint: "abc123",
        promotionState: "ready",
        promotedAt: null,
      },
      approval: {
        approvalId: "approval-1",
        runId: "desktop-run-1",
        sessionId: "session-1",
        workspace: "/tmp/demo",
        sourceFingerprint: "source",
        finalFingerprint: "abc123",
        changedFiles: review.changedFiles,
        issuedAt: "2026-08-11T12:00:00Z",
        expiresAt: "2099-08-11T12:05:00Z",
      },
    });
    render(
      <RunInspector
        runs={[mcpRun]}
        onRefresh={vi.fn()}
        {...actions}
      />,
    );

    expect(screen.getByText(/Approval active until/)).toBeTruthy();
    expect(screen.queryByText("Apply exact reviewed patch")).toBeNull();
    expect(screen.queryByText("Keep for review")).toBeNull();
    fireEvent.click(screen.getByText("Review diff"));
    expect(await screen.findByText("Apply exact reviewed patch")).toBeTruthy();
    expect(screen.queryByText("Keep for review")).toBeNull();
  });

  it("surfaces an isolated promotion conflict as a blocking state", () => {
    render(
      <RunInspector
        runs={[
          run({
            clientId: "mcp",
            execution: {
              mode: "isolated_worktree",
              sourceWorkspace: "/tmp/demo",
              executionWorkspace: "/tmp/demo/.grokptah/worktrees/runs/conflict",
              baseRevision: "base",
              sourceFingerprint: "source",
              finalFingerprint: "changed",
              promotionState: "conflicted",
              promotedAt: null,
            },
          }),
        ]}
        onRefresh={vi.fn()}
        {...actions}
      />,
    );

    const conflict = screen.getByRole("alert");
    expect(conflict).toHaveTextContent("Promotion is blocked");
    expect(conflict).toHaveTextContent("Discard this run and start a fresh isolated attempt");
    expect(conflict).not.toHaveTextContent(/changed after review/i);
    expect(conflict).not.toHaveTextContent(/source workspace/i);
    expect(conflict).not.toHaveTextContent(/written/i);
    expect(conflict).not.toHaveTextContent(/revert/i);
    expect(screen.getByRole("button", { name: "Discard" })).toBeTruthy();
    expect(screen.queryByText("Review diff")).toBeNull();
  });

  it("states Discard removes only the managed worktree and no-ops on decline", async () => {
    const isolated = run({
      execution: {
        mode: "isolated_worktree",
        sourceWorkspace: "/tmp/demo",
        executionWorkspace: "/tmp/demo/.grokptah/worktrees/runs/run-1",
        baseRevision: "base",
        sourceFingerprint: "source",
        finalFingerprint: "abc123",
        promotionState: "ready",
        promotedAt: null,
      },
    });
    const onDiscard = vi.fn(async () => undefined);
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    render(
      <RunInspector
        runs={[isolated]}
        onRefresh={vi.fn()}
        {...actions}
        onDiscard={onDiscard}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    expect(confirm).toHaveBeenCalledWith(
      expect.stringMatching(/removes only the managed isolated worktree/i),
    );
    expect(confirm).toHaveBeenCalledWith(
      expect.stringMatching(/does not write or revert the source workspace/i),
    );
    expect(onDiscard).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Discard" })).toBeTruthy();
    expect(screen.queryByText(/Only the managed isolated worktree was removed/i)).toBeNull();
  });

  it("clears in-memory review evidence after a successful Discard", async () => {
    const isolated = run({
      execution: {
        mode: "isolated_worktree",
        sourceWorkspace: "/tmp/demo",
        executionWorkspace: "/tmp/demo/.grokptah/worktrees/runs/run-1",
        baseRevision: "base",
        sourceFingerprint: "source",
        finalFingerprint: "abc123",
        promotionState: "ready",
        promotedAt: null,
      },
    });
    const discarded = run({
      execution: {
        mode: "isolated_worktree",
        sourceWorkspace: "/tmp/demo",
        executionWorkspace: "/tmp/demo/.grokptah/worktrees/runs/run-1",
        baseRevision: "base",
        sourceFingerprint: "source",
        finalFingerprint: "abc123",
        promotionState: "discarded",
        promotedAt: null,
      },
    });
    const onDiscard = vi.fn(async () => undefined);
    const onRefresh = vi.fn();
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const { rerender } = render(
      <RunInspector
        runs={[isolated]}
        onRefresh={onRefresh}
        {...actions}
        onDiscard={onDiscard}
      />,
    );

    fireEvent.click(screen.getByText("Review diff"));
    expect(await screen.findByText(/1 changed files/)).toBeTruthy();
    expect(screen.getByText(/diff --git/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    await waitFor(() => expect(onDiscard).toHaveBeenCalledWith("desktop-run-1"));
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/1 changed files/)).toBeNull();
    expect(screen.queryByText(/diff --git/)).toBeNull();

    rerender(
      <RunInspector
        runs={[discarded]}
        onRefresh={onRefresh}
        {...actions}
        onDiscard={onDiscard}
      />,
    );
    expect(screen.getByText(/Isolated · discarded/)).toBeTruthy();
    expect(
      screen.getByText(/Only the managed isolated worktree was removed/i),
    ).toBeTruthy();
    expect(
      screen.getByText(/source workspace was not written or reverted/i),
    ).toBeTruthy();
    expect(screen.queryByText(/1 changed files/)).toBeNull();
    expect(screen.queryByText(/diff --git/)).toBeNull();
    expect(screen.queryByText("Apply exact reviewed patch")).toBeNull();
    expect(screen.queryByText("Keep for review")).toBeNull();
    expect(screen.queryByRole("button", { name: "Discard" })).toBeNull();
  });

  it("does not show Apply for an expired approval when Watch live is off", async () => {
    const isolated = run({
      clientId: "laptop",
      execution: {
        mode: "isolated_worktree",
        sourceWorkspace: "/tmp/demo",
        executionWorkspace: "/tmp/demo/.grokptah/worktrees/runs/named-1",
        baseRevision: "base",
        sourceFingerprint: "source",
        finalFingerprint: "abc123",
        promotionState: "ready",
        promotedAt: null,
      },
      approval: {
        approvalId: "approval-expired",
        runId: "desktop-run-1",
        sessionId: "session-1",
        workspace: "/tmp/demo",
        sourceFingerprint: "source",
        finalFingerprint: "abc123",
        changedFiles: review.changedFiles,
        issuedAt: "2026-08-11T12:00:00Z",
        expiresAt: "2026-08-11T12:01:00Z",
      },
    });
    const onPromote = vi.fn(async () => undefined);
    render(
      <RunInspector
        runs={[isolated]}
        watching={false}
        onRefresh={vi.fn()}
        {...actions}
        onPromote={onPromote}
      />,
    );

    fireEvent.click(screen.getByText("Review diff"));
    expect(await screen.findByText(/Approval expired/)).toBeTruthy();
    expect(await screen.findByRole("button", { name: "Approve for promotion" })).toBeTruthy();
    expect(screen.queryByText("Apply exact reviewed patch")).toBeNull();
    expect(onPromote).not.toHaveBeenCalled();
  });

  it("hides Apply after approval expires even when Watch live stays off", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-08-11T12:00:00.000Z"));
    const isolated = run({
      clientId: "laptop",
      execution: {
        mode: "isolated_worktree",
        sourceWorkspace: "/tmp/demo",
        executionWorkspace: "/tmp/demo/.grokptah/worktrees/runs/named-1",
        baseRevision: "base",
        sourceFingerprint: "source",
        finalFingerprint: "abc123",
        promotionState: "ready",
        promotedAt: null,
      },
      approval: {
        approvalId: "approval-live-expiry",
        runId: "desktop-run-1",
        sessionId: "session-1",
        workspace: "/tmp/demo",
        sourceFingerprint: "source",
        finalFingerprint: "abc123",
        changedFiles: review.changedFiles,
        issuedAt: "2026-08-11T12:00:00Z",
        expiresAt: "2026-08-11T12:00:00.400Z",
      },
    });
    const onPromote = vi.fn(async () => undefined);
    try {
      render(
        <RunInspector
          runs={[isolated]}
          watching={false}
          onRefresh={vi.fn()}
          {...actions}
          onPromote={onPromote}
        />,
      );

      fireEvent.click(screen.getByText("Review diff"));
      await act(async () => {
        await Promise.resolve();
      });
      expect(screen.getByText("Apply exact reviewed patch")).toBeTruthy();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
      });
      expect(screen.queryByText("Apply exact reviewed patch")).toBeNull();
      expect(screen.getByText(/Approval expired/)).toBeTruthy();
      expect(screen.getByRole("button", { name: "Approve for promotion" })).toBeTruthy();
      expect(onPromote).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("still shows Apply for a future approval when Watch live is off", async () => {
    const isolated = run({
      clientId: "laptop",
      execution: {
        mode: "isolated_worktree",
        sourceWorkspace: "/tmp/demo",
        executionWorkspace: "/tmp/demo/.grokptah/worktrees/runs/named-1",
        baseRevision: "base",
        sourceFingerprint: "source",
        finalFingerprint: "abc123",
        promotionState: "ready",
        promotedAt: null,
      },
      approval: {
        approvalId: "approval-future",
        runId: "desktop-run-1",
        sessionId: "session-1",
        workspace: "/tmp/demo",
        sourceFingerprint: "source",
        finalFingerprint: "abc123",
        changedFiles: review.changedFiles,
        issuedAt: "2026-08-11T12:00:00Z",
        expiresAt: "2099-08-11T12:05:00Z",
      },
    });
    render(
      <RunInspector
        runs={[isolated]}
        watching={false}
        onRefresh={vi.fn()}
        {...actions}
      />,
    );

    fireEvent.click(screen.getByText("Review diff"));
    expect(await screen.findByText(/Approval active until/)).toBeTruthy();
    expect(await screen.findByText("Apply exact reviewed patch")).toBeTruthy();
    expect(screen.queryByText("Approve for promotion")).toBeNull();
    expect(screen.queryByText("Keep for review")).toBeNull();
  });

  it("replays and paginates a durable run timeline", async () => {
    const onEvents = vi
      .fn()
      .mockResolvedValueOnce(eventPage)
      .mockResolvedValueOnce({ ...eventPage, entries: [], nextCursor: null });
    render(
      <RunInspector runs={[run()]} onRefresh={vi.fn()} {...actions} onEvents={onEvents} />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Replay events" }));
    expect(await screen.findByText(/Round 2\/8/)).toBeTruthy();
    expect(onEvents).toHaveBeenCalledWith("desktop-run-1", 0, 80);

    fireEvent.click(screen.getByRole("button", { name: "Load more events" }));
    expect(await screen.findByText(/Run timeline · 1 events/)).toBeTruthy();
    expect(onEvents).toHaveBeenLastCalledWith("desktop-run-1", 4, 80);
  });

  it("reports honest cursor expiry without hiding durable summaries", async () => {
    const onEvents = vi.fn(async () => ({
      entries: [],
      nextCursor: null,
      cursorExpired: true,
    }));
    render(
      <RunInspector runs={[run()]} onRefresh={vi.fn()} {...actions} onEvents={onEvents} />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Replay events" }));
    expect(await screen.findByText(/Older events are no longer retained/)).toBeTruthy();
    expect(screen.getByText("Handoff")).toBeTruthy();
  });

  it("renders a truthful public-run summary from allowlisted fields only", () => {
    render(
      <RunInspector
        runs={[
          publicRemoteRun({
            state: "queued",
            queuePosition: 2,
            usagePendingRequestCount: 1,
            usageComplete: false,
          }),
        ]}
        remote
        onRefresh={vi.fn()}
        {...actions}
      />,
    );

    expect(screen.getByText("Queued")).toBeTruthy();
    expect(screen.getByText("Run public-run-1")).toBeTruthy();
    expect(screen.getByText("1 files")).toBeTruthy();
    expect(screen.getByText("1 tests observed")).toBeTruthy();
    expect(screen.getByText("3 tokens · measuring")).toBeTruthy();
    expect(screen.getByText("Round 2/8")).toBeTruthy();
    expect(screen.getByText("2 requested · 1 granted · 1 denied")).toBeTruthy();
    expect(screen.getByRole("status")).toHaveTextContent("Waiting for an execution slot · position 2");
    expect(screen.getByText(/prompt, response, paths, and promotion details are not included/i)).toBeTruthy();
    expect(screen.queryByText("Fix the failing test")).toBeNull();
    expect(screen.queryByText("Handoff")).toBeNull();
    expect(screen.queryByText("Shared workspace")).toBeNull();
    expect(screen.queryByText("Isolated worktree")).toBeNull();
    expect(screen.queryByLabelText("Filter task runs by source")).toBeNull();
    expect(screen.queryByText("Review diff")).toBeNull();
    expect(screen.queryByText("Apply exact reviewed patch")).toBeNull();
    expect(screen.queryByText("Keep for review")).toBeNull();
    expect(screen.queryByLabelText("Fresh recovery prompt")).toBeNull();
  });

  it("does not surface poisoned private fields on a remote public run", () => {
    const poisoned = {
      ...publicRemoteRun(),
      promptPreview: SECRET_PROMPT,
      finalResponse: SECRET_RESPONSE,
      clientId: "mcp",
      retryOf: "interrupted-source",
      stopCause: "token_ceiling",
      bounds: { maxTotalTokens: 500 },
      aggregates: {
        changes: [{ path: SECRET_PATH, summary: "leaked" }],
        tests: [{ callId: "t1", command: SECRET_TOOL, status: "ended", exitCode: 0 }],
        verification: { status: "verified" },
      },
      progress: {
        round: 1,
        maxRounds: 4,
        lastTool: SECRET_TOOL,
        detail: SECRET_PATH,
      },
      execution: {
        mode: "isolated_worktree",
        promotionState: "ready",
      },
    } as RemotePublicRun;

    render(
      <RunInspector runs={[poisoned]} remote onRefresh={vi.fn()} {...actions} />,
    );

    const body = document.body.textContent ?? "";
    expect(body).not.toContain(SECRET_PROMPT);
    expect(body).not.toContain(SECRET_RESPONSE);
    expect(body).not.toContain(SECRET_PATH);
    expect(body).not.toContain(SECRET_TOOL);
    expect(screen.queryByText("Handoff")).toBeNull();
    expect(screen.queryByText("Review diff")).toBeNull();
    expect(screen.queryByText("Approve for promotion")).toBeNull();
    expect(screen.queryByText("Apply exact reviewed patch")).toBeNull();
    expect(screen.queryByText("Keep for review")).toBeNull();
    expect(screen.queryByText("Discard")).toBeNull();
    expect(screen.queryByText("Verification: verified")).toBeNull();
    expect(screen.queryByText("Stop cause: token ceiling")).toBeNull();
    expect(screen.queryByText(/Explicit retry of interrupted run/)).toBeNull();
    expect(screen.queryByText("1/1 tests passed")).toBeNull();
    expect(screen.getByText("1 tests observed")).toBeTruthy();
  });

  it("does not render a legacy DurableRun through the remote public summary", () => {
    render(
      <RunInspector
        runs={[run({ promptPreview: SECRET_PROMPT, finalResponse: SECRET_RESPONSE })]}
        remote
        onRefresh={vi.fn()}
        {...actions}
      />,
    );

    expect(screen.queryByText(SECRET_PROMPT)).toBeNull();
    expect(screen.queryByText(SECRET_RESPONSE)).toBeNull();
    expect(screen.queryByText("Handoff")).toBeNull();
    expect(screen.getByText("No Runs match this filter")).toBeTruthy();
  });

  it("keeps local DurableRun prompt, handoff, and isolated promotion controls", async () => {
    const isolated = run({
      execution: {
        mode: "isolated_worktree",
        sourceWorkspace: "/tmp/demo",
        executionWorkspace: "/tmp/demo/.grokptah/worktrees/runs/run-1",
        baseRevision: "base",
        sourceFingerprint: "source",
        finalFingerprint: "abc123",
        promotionState: "ready",
        promotedAt: null,
      },
    });
    render(<RunInspector runs={[isolated]} onRefresh={vi.fn()} {...actions} />);

    expect(screen.getByText("Fix the failing test")).toBeTruthy();
    expect(screen.getByText("Handoff")).toBeTruthy();
    expect(screen.getByText("Isolated worktree", { selector: ".run-execution-mode" })).toBeTruthy();
    expect(screen.getByLabelText("Filter task runs by source")).toBeTruthy();
    fireEvent.click(screen.getByText("Review diff"));
    expect(await screen.findByText("Apply exact reviewed patch")).toBeTruthy();
    expect(screen.getByText("Keep for review")).toBeTruthy();
  });

  it("does not replay or render raw remote journal events", async () => {
    const onEvents = vi.fn(async () => eventPage);
    render(
      <RunInspector
        runs={[publicRemoteRun({ state: "running", runId: "remote-journal" })]}
        remote
        liveEvents={{
          "remote-journal": [
            {
              seq: 4,
              ts: "2026-08-11T12:00:04Z",
              update: {
                type: "agent_message_chunk",
                session_id: "remote-session",
                text: SECRET_RESPONSE,
              },
            },
            {
              seq: 5,
              ts: "2026-08-11T12:00:05Z",
              update: {
                type: "file_edit",
                path: SECRET_PATH,
                summary: SECRET_PROMPT,
              },
            },
          ],
        }}
        onRefresh={vi.fn()}
        {...actions}
        onEvents={onEvents}
      />,
    );

    expect(screen.queryByRole("button", { name: "Replay events" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Refresh events" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Load more events" })).toBeNull();
    expect(screen.queryByText(/Run timeline/)).toBeNull();
    expect(screen.getByText(/event timeline is not included in this public summary/i)).toBeTruthy();
    expect(screen.queryByText(SECRET_RESPONSE)).toBeNull();
    expect(screen.queryByText(SECRET_PROMPT)).toBeNull();
    expect(screen.queryByText(SECRET_PATH)).toBeNull();
    expect(onEvents).not.toHaveBeenCalled();
  });

  it("does not enable retry or isolated mutation on a remote public run", () => {
    render(
      <RunInspector
        runs={[
          publicRemoteRun({
            runId: "remote-interrupted",
            state: "interrupted",
          }),
        ]}
        remote
        onRefresh={vi.fn()}
        {...actions}
      />,
    );

    expect(screen.getByText("Interrupted")).toBeTruthy();
    expect(screen.queryByLabelText("Fresh recovery prompt")).toBeNull();
    expect(screen.queryByRole("button", { name: "Retry interrupted run" })).toBeNull();
    expect(screen.queryByText("Review diff")).toBeNull();
    expect(screen.queryByText("Discard")).toBeNull();
    expect(screen.queryByText("Keep for review")).toBeNull();
    expect(screen.queryByText("Apply exact reviewed patch")).toBeNull();
    expect(screen.queryByRole("button", { name: "Steer now" })).toBeNull();
  });

  it("keeps a reviewed local desktop run without applying", async () => {
    const isolated = run({
      execution: {
        mode: "isolated_worktree",
        sourceWorkspace: "/tmp/demo",
        executionWorkspace: "/tmp/demo/.grokptah/worktrees/runs/run-1",
        baseRevision: "base",
        sourceFingerprint: "source",
        finalFingerprint: "abc123",
        promotionState: "ready",
        promotedAt: null,
      },
    });
    const onKeepForReview = vi.fn(async () => undefined);
    const onRefresh = vi.fn();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    render(
      <RunInspector
        runs={[isolated]}
        onRefresh={onRefresh}
        {...actions}
        onKeepForReview={onKeepForReview}
      />,
    );

    fireEvent.click(screen.getByText("Review diff"));
    expect(await screen.findByText(/Keep is irreversible/)).toBeTruthy();
    fireEvent.click(await screen.findByRole("button", { name: "Keep for review" }));
    expect(confirm).toHaveBeenCalledWith(expect.stringMatching(/irreversible/i));
    expect(onKeepForReview).toHaveBeenCalledWith("desktop-run-1");
    await waitFor(() => expect(onRefresh).toHaveBeenCalledTimes(1));
  });

  it("does not keep when the irreversible confirmation is declined", async () => {
    const isolated = run({
      execution: {
        mode: "isolated_worktree",
        sourceWorkspace: "/tmp/demo",
        executionWorkspace: "/tmp/demo/.grokptah/worktrees/runs/run-1",
        baseRevision: "base",
        sourceFingerprint: "source",
        finalFingerprint: "abc123",
        promotionState: "ready",
        promotedAt: null,
      },
    });
    const onKeepForReview = vi.fn(async () => undefined);
    vi.spyOn(window, "confirm").mockReturnValue(false);
    render(
      <RunInspector
        runs={[isolated]}
        onRefresh={vi.fn()}
        {...actions}
        onKeepForReview={onKeepForReview}
      />,
    );

    fireEvent.click(screen.getByText("Review diff"));
    fireEvent.click(await screen.findByRole("button", { name: "Keep for review" }));
    expect(onKeepForReview).not.toHaveBeenCalled();
  });

  it("does not report keep success when the local action fails", async () => {
    const isolated = run({
      execution: {
        mode: "isolated_worktree",
        sourceWorkspace: "/tmp/demo",
        executionWorkspace: "/tmp/demo/.grokptah/worktrees/runs/run-1",
        baseRevision: "base",
        sourceFingerprint: "source",
        finalFingerprint: "abc123",
        promotionState: "ready",
        promotedAt: null,
      },
    });
    const onKeepForReview = vi.fn(async () => {
      throw new Error("isolated worktree changed after review");
    });
    const onRefresh = vi.fn();
    vi.spyOn(window, "confirm").mockReturnValue(true);
    render(
      <RunInspector
        runs={[isolated]}
        onRefresh={onRefresh}
        {...actions}
        onKeepForReview={onKeepForReview}
      />,
    );

    fireEvent.click(screen.getByText("Review diff"));
    fireEvent.click(await screen.findByRole("button", { name: "Keep for review" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "isolated worktree changed after review",
    );
    expect(onRefresh).not.toHaveBeenCalled();
  });

  it("keeps Review available after keep without enabling Discard or Apply", async () => {
    const kept = run({
      execution: {
        mode: "isolated_worktree",
        sourceWorkspace: "/tmp/demo",
        executionWorkspace: "/tmp/demo/.grokptah/worktrees/runs/run-1",
        baseRevision: "base",
        sourceFingerprint: "source",
        finalFingerprint: "abc123",
        promotionState: "kept_for_review",
        promotedAt: null,
      },
    });
    const drifted: RunReview = {
      ...review,
      fingerprint: "drifted-now",
      retainedFingerprint: "abc123",
      presentFingerprint: "drifted-now",
      retentionVerification: "drifted",
    };
    const onReview = vi.fn(async () => drifted);
    render(
      <RunInspector runs={[kept]} onRefresh={vi.fn()} {...actions} onReview={onReview} />,
    );

    expect(screen.getByText(/Isolated · kept for review/)).toBeTruthy();
    expect(screen.getByText(/current verification, not immutable retention/i)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Review diff" })).toBeTruthy();
    expect(screen.queryByText("Keep for review")).toBeNull();
    expect(screen.queryByText("Apply exact reviewed patch")).toBeNull();
    expect(screen.queryByText("Discard")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Review diff" }));
    expect(await screen.findByText(/retention drifted/)).toBeTruthy();
    expect(screen.getByText(/differs from the present worktree/)).toBeTruthy();
    expect(screen.queryByText("Keep for review")).toBeNull();
    expect(screen.queryByText("Apply exact reviewed patch")).toBeNull();
    expect(screen.queryByText("Discard")).toBeNull();
  });

  it("does not enable Keep or Apply when the reviewed diff is truncated", async () => {
    const isolated = run({
      execution: {
        mode: "isolated_worktree",
        sourceWorkspace: "/tmp/demo",
        executionWorkspace: "/tmp/demo/.grokptah/worktrees/runs/run-1",
        baseRevision: "base",
        sourceFingerprint: "source",
        finalFingerprint: "abc123",
        promotionState: "ready",
        promotedAt: null,
      },
    });
    const truncated: RunReview = { ...review, diffTruncated: true };
    const onReview = vi.fn(async () => truncated);
    const onKeepForReview = vi.fn(async () => undefined);
    const onPromote = vi.fn(async () => undefined);
    render(
      <RunInspector
        runs={[isolated]}
        onRefresh={vi.fn()}
        {...actions}
        onReview={onReview}
        onKeepForReview={onKeepForReview}
        onPromote={onPromote}
      />,
    );

    fireEvent.click(screen.getByText("Review diff"));
    expect(await screen.findByText(/diff truncated/)).toBeTruthy();
    expect(screen.getByText(/exact patch is not fully visible/i)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Keep for review" })).toBeNull();
    expect(screen.queryByText("Apply exact reviewed patch")).toBeNull();
    expect(onKeepForReview).not.toHaveBeenCalled();
    expect(onPromote).not.toHaveBeenCalled();
  });

  it("does not enable Keep or Apply for a legacy desktop client id", async () => {
    const isolated = run({
      clientId: "desktop",
      execution: {
        mode: "isolated_worktree",
        sourceWorkspace: "/tmp/demo",
        executionWorkspace: "/tmp/demo/.grokptah/worktrees/runs/run-1",
        baseRevision: "base",
        sourceFingerprint: "source",
        finalFingerprint: "abc123",
        promotionState: "ready",
        promotedAt: null,
      },
    });
    render(<RunInspector runs={[isolated]} onRefresh={vi.fn()} {...actions} />);
    fireEvent.click(screen.getByText("Review diff"));
    expect(await screen.findByText(/1 changed files/)).toBeTruthy();
    expect(screen.queryByText("Keep for review")).toBeNull();
    expect(screen.queryByText("Approve for promotion")).toBeNull();
    expect(screen.queryByText("Apply exact reviewed patch")).toBeNull();
  });

  it("does not enable Keep, Approve, or Apply when origin is missing", async () => {
    const isolated = run({
      clientId: null,
      execution: {
        mode: "isolated_worktree",
        sourceWorkspace: "/tmp/demo",
        executionWorkspace: "/tmp/demo/.grokptah/worktrees/runs/run-1",
        baseRevision: "base",
        sourceFingerprint: "source",
        finalFingerprint: "abc123",
        promotionState: "ready",
        promotedAt: null,
      },
    });
    render(<RunInspector runs={[isolated]} onRefresh={vi.fn()} {...actions} />);
    fireEvent.click(screen.getByText("Review diff"));
    expect(await screen.findByText(/1 changed files/)).toBeTruthy();
    expect(screen.queryByText("Keep for review")).toBeNull();
    expect(screen.queryByText("Approve for promotion")).toBeNull();
    expect(screen.queryByText("Apply exact reviewed patch")).toBeNull();
  });

  it("does not show Apply for a named credential without durable approval", async () => {
    const isolated = run({
      clientId: "laptop",
      execution: {
        mode: "isolated_worktree",
        sourceWorkspace: "/tmp/demo",
        executionWorkspace: "/tmp/demo/.grokptah/worktrees/runs/run-1",
        baseRevision: "base",
        sourceFingerprint: "source",
        finalFingerprint: "abc123",
        promotionState: "ready",
        promotedAt: null,
      },
    });
    render(<RunInspector runs={[isolated]} onRefresh={vi.fn()} {...actions} />);
    fireEvent.click(screen.getByText("Review diff"));
    expect(await screen.findByRole("button", { name: "Approve for promotion" })).toBeTruthy();
    expect(screen.queryByText("Keep for review")).toBeNull();
    expect(screen.queryByText("Apply exact reviewed patch")).toBeNull();
  });

  it("uses the existing approval flow for an authorized named credential", async () => {
    const isolated = run({
      clientId: "laptop",
      execution: {
        mode: "isolated_worktree",
        sourceWorkspace: "/tmp/demo",
        executionWorkspace: "/tmp/demo/.grokptah/worktrees/runs/named-1",
        baseRevision: "base",
        sourceFingerprint: "source",
        finalFingerprint: "abc123",
        promotionState: "ready",
        promotedAt: null,
      },
    });
    const onApprove = vi.fn(async () => undefined);
    const onRefresh = vi.fn();
    const { rerender } = render(
      <RunInspector
        runs={[isolated]}
        onRefresh={onRefresh}
        {...actions}
        onApprove={onApprove}
      />,
    );

    fireEvent.click(screen.getByText("Review diff"));
    fireEvent.click(await screen.findByRole("button", { name: "Approve for promotion" }));
    expect(onApprove).toHaveBeenCalledWith("desktop-run-1");
    await waitFor(() => expect(onRefresh).toHaveBeenCalledTimes(1));

    rerender(
      <RunInspector
        runs={[
          run({
            clientId: "laptop",
            execution: isolated.execution,
            approval: {
              approvalId: "approval-named",
              runId: "desktop-run-1",
              sessionId: "session-1",
              workspace: "/tmp/demo",
              sourceFingerprint: "source",
              finalFingerprint: "abc123",
              changedFiles: review.changedFiles,
              issuedAt: "2026-08-11T12:00:00Z",
              expiresAt: "2099-08-11T12:05:00Z",
            },
          }),
        ]}
        onRefresh={onRefresh}
        {...actions}
        onApprove={onApprove}
      />,
    );
    fireEvent.click(screen.getByText("Review diff"));
    expect(await screen.findByText("Apply exact reviewed patch")).toBeTruthy();
    expect(screen.queryByText("Approve for promotion")).toBeNull();
    expect(screen.queryByText("Keep for review")).toBeNull();
  });

  it("does not enable Apply on a truncated MCP review even with an active approval", async () => {
    const mcpRun = run({
      clientId: "mcp",
      execution: {
        mode: "isolated_worktree",
        sourceWorkspace: "/tmp/demo",
        executionWorkspace: "/tmp/demo/.grokptah/worktrees/runs/mcp-1",
        baseRevision: "base",
        sourceFingerprint: "source",
        finalFingerprint: "abc123",
        promotionState: "ready",
        promotedAt: null,
      },
      approval: {
        approvalId: "approval-1",
        runId: "desktop-run-1",
        sessionId: "session-1",
        workspace: "/tmp/demo",
        sourceFingerprint: "source",
        finalFingerprint: "abc123",
        changedFiles: review.changedFiles,
        issuedAt: "2026-08-11T12:00:00Z",
        expiresAt: "2099-08-11T12:05:00Z",
      },
    });
    const onReview = vi.fn(async () => ({ ...review, diffTruncated: true }));
    render(
      <RunInspector runs={[mcpRun]} onRefresh={vi.fn()} {...actions} onReview={onReview} />,
    );

    fireEvent.click(screen.getByText("Review diff"));
    expect(await screen.findByText(/exact patch is not fully visible/i)).toBeTruthy();
    expect(screen.queryByText("Apply exact reviewed patch")).toBeNull();
    expect(screen.queryByText("Keep for review")).toBeNull();
  });

  it("uses terminal retained-worktree wording when a kept review is truncated", async () => {
    const kept = run({
      execution: {
        mode: "isolated_worktree",
        sourceWorkspace: "/tmp/demo",
        executionWorkspace: "/tmp/demo/.grokptah/worktrees/runs/run-1",
        baseRevision: "base",
        sourceFingerprint: "source",
        finalFingerprint: "abc123",
        promotionState: "kept_for_review",
        promotedAt: null,
      },
    });
    const truncated: RunReview = {
      ...review,
      diffTruncated: true,
      retainedFingerprint: "abc123",
      presentFingerprint: "abc123",
      retentionVerification: "matched",
    };
    const onReview = vi.fn(async () => truncated);
    render(
      <RunInspector runs={[kept]} onRefresh={vi.fn()} {...actions} onReview={onReview} />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Review diff" }));
    expect(await screen.findByText(/retained worktree review is truncated/i)).toBeTruthy();
    expect(
      screen.getAllByText(/Keep is terminal and did not write the source workspace/i).length,
    ).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText(/until a complete reviewable patch/i)).toBeNull();
    expect(screen.queryByText("Keep for review")).toBeNull();
    expect(screen.queryByText("Apply exact reviewed patch")).toBeNull();
    expect(screen.queryByText("Discard")).toBeNull();
  });

  it("renders missing retained worktree verification without implying a complete review", async () => {
    const kept = run({
      execution: {
        mode: "isolated_worktree",
        sourceWorkspace: "/tmp/demo",
        executionWorkspace: "/tmp/demo/.grokptah/worktrees/runs/run-1",
        baseRevision: "base",
        sourceFingerprint: "source",
        finalFingerprint: "abc123",
        promotionState: "kept_for_review",
        promotedAt: null,
      },
    });
    const missing: RunReview = {
      ...review,
      changedFiles: [],
      diff: "",
      diffTruncated: false,
      fingerprint: "abc123",
      retainedFingerprint: "abc123",
      presentFingerprint: null,
      retentionVerification: "worktree_missing",
    };
    const onReview = vi.fn(async () => missing);
    render(
      <RunInspector runs={[kept]} onRefresh={vi.fn()} {...actions} onReview={onReview} />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Review diff" }));
    expect(
      await screen.findAllByText("Diff unavailable — retained worktree is missing."),
    ).not.toHaveLength(0);
    expect(screen.queryByText("0 changed files")).toBeNull();
    expect(screen.queryByText("No changes")).toBeNull();
    expect(await screen.findByText(/isolated worktree is no longer present/i)).toBeTruthy();
    expect(screen.getByText(/recorded retained fingerprint abc123/i)).toBeTruthy();
    expect(screen.queryByText(/until a complete reviewable patch/i)).toBeNull();
    expect(screen.queryByText("Keep for review")).toBeNull();
    expect(screen.queryByText("Apply exact reviewed patch")).toBeNull();
    expect(screen.queryByText("Discard")).toBeNull();
  });

  it("presents matched retained worktree fingerprints as current verification, not immutable retention", async () => {
    const kept = run({
      execution: {
        mode: "isolated_worktree",
        sourceWorkspace: "/tmp/demo",
        executionWorkspace: "/tmp/demo/.grokptah/worktrees/runs/run-1",
        baseRevision: "base",
        sourceFingerprint: "source",
        finalFingerprint: "same-fp",
        promotionState: "kept_for_review",
        promotedAt: null,
      },
    });
    const matched: RunReview = {
      ...review,
      fingerprint: "same-fp",
      retainedFingerprint: "same-fp",
      presentFingerprint: "same-fp",
      retentionVerification: "matched",
    };
    const onReview = vi.fn(async () => matched);
    render(
      <RunInspector runs={[kept]} onRefresh={vi.fn()} {...actions} onReview={onReview} />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Review diff" }));
    expect(
      await screen.findByText(/present worktree same-fp currently matches the recorded retained fingerprint same-fp/i),
    ).toBeTruthy();
    expect(screen.getByText(/retention matched/i)).toBeTruthy();
    expect(
      screen.getByText(/This is current verification, not a guarantee that the worktree cannot change later/),
    ).toBeTruthy();
    expect(screen.queryByText(/immutable retention/i)).toBeNull();
    expect(screen.queryByText("Keep for review")).toBeNull();
    expect(screen.queryByText("Apply exact reviewed patch")).toBeNull();
    expect(screen.queryByText("Discard")).toBeNull();
  });

  it("does not claim a match when retained fingerprints are unequal under a matched status", async () => {
    const kept = run({
      execution: {
        mode: "isolated_worktree",
        sourceWorkspace: "/tmp/demo",
        executionWorkspace: "/tmp/demo/.grokptah/worktrees/runs/run-1",
        baseRevision: "base",
        sourceFingerprint: "source",
        finalFingerprint: "recorded-fp",
        promotionState: "kept_for_review",
        promotedAt: null,
      },
    });
    const malformed: RunReview = {
      ...review,
      fingerprint: "present-fp",
      retainedFingerprint: "recorded-fp",
      presentFingerprint: "present-fp",
      retentionVerification: "matched",
    };
    const onReview = vi.fn(async () => malformed);
    render(
      <RunInspector runs={[kept]} onRefresh={vi.fn()} {...actions} onReview={onReview} />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Review diff" }));
    expect(await screen.findByText("1 changed files")).toBeTruthy();
    expect(
      screen.getByText(/Review remains available to verify the present worktree/i),
    ).toBeTruthy();
    expect(screen.queryByText(/currently matches/i)).toBeNull();
    expect(screen.queryByText(/retention matched/i)).toBeNull();
    expect(screen.queryByText("Keep for review")).toBeNull();
    expect(screen.queryByText("Apply exact reviewed patch")).toBeNull();
    expect(screen.queryByText("Discard")).toBeNull();
  });

  it("ignores a delayed review after the lane scope changes", async () => {
    const isolated = run({
      execution: {
        mode: "isolated_worktree",
        sourceWorkspace: "/tmp/demo",
        executionWorkspace: "/tmp/demo/.grokptah/worktrees/runs/run-1",
        baseRevision: "base",
        sourceFingerprint: "source",
        finalFingerprint: "abc123",
        promotionState: "ready",
        promotedAt: null,
      },
    });
    let resolveReview: ((value: RunReview) => void) | undefined;
    const onReview = vi.fn(
      () =>
        new Promise<RunReview>((resolve) => {
          resolveReview = resolve;
        }),
    );
    const { rerender } = render(
      <RunInspector
        runs={[isolated]}
        scope={{ laneId: "session-1", workspacePath: "/tmp/demo" }}
        onRefresh={vi.fn()}
        {...actions}
        onReview={onReview}
      />,
    );

    fireEvent.click(screen.getByText("Review diff"));
    rerender(
      <RunInspector
        runs={[isolated]}
        scope={{ laneId: "session-2", workspacePath: "/tmp/other" }}
        onRefresh={vi.fn()}
        {...actions}
        onReview={onReview}
      />,
    );
    resolveReview?.(review);
    await waitFor(() => expect(onReview).toHaveBeenCalledTimes(1));
    expect(screen.queryByText("Apply exact reviewed patch")).toBeNull();
    expect(screen.queryByText("Keep for review")).toBeNull();
    expect(screen.queryByText(/1 changed files/)).toBeNull();
  });

  it("does not apply a delayed keep error after unmount", async () => {
    const isolated = run({
      execution: {
        mode: "isolated_worktree",
        sourceWorkspace: "/tmp/demo",
        executionWorkspace: "/tmp/demo/.grokptah/worktrees/runs/run-1",
        baseRevision: "base",
        sourceFingerprint: "source",
        finalFingerprint: "abc123",
        promotionState: "ready",
        promotedAt: null,
      },
    });
    let rejectKeep: ((reason: Error) => void) | undefined;
    const onKeepForReview = vi.fn(
      () =>
        new Promise<void>((_resolve, reject) => {
          rejectKeep = reject;
        }),
    );
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const { unmount } = render(
      <RunInspector
        runs={[isolated]}
        onRefresh={vi.fn()}
        {...actions}
        onKeepForReview={onKeepForReview}
      />,
    );

    fireEvent.click(screen.getByText("Review diff"));
    fireEvent.click(await screen.findByRole("button", { name: "Keep for review" }));
    unmount();
    expect(() => rejectKeep?.(new Error("late keep failure"))).not.toThrow();
  });

  it("moves accessible focus to kept status after keep succeeds", async () => {
    const isolated = run({
      execution: {
        mode: "isolated_worktree",
        sourceWorkspace: "/tmp/demo",
        executionWorkspace: "/tmp/demo/.grokptah/worktrees/runs/run-1",
        baseRevision: "base",
        sourceFingerprint: "source",
        finalFingerprint: "abc123",
        promotionState: "ready",
        promotedAt: null,
      },
    });
    const kept = run({
      execution: {
        mode: "isolated_worktree",
        sourceWorkspace: "/tmp/demo",
        executionWorkspace: "/tmp/demo/.grokptah/worktrees/runs/run-1",
        baseRevision: "base",
        sourceFingerprint: "source",
        finalFingerprint: "abc123",
        promotionState: "kept_for_review",
        promotedAt: null,
      },
    });
    const onKeepForReview = vi.fn(async () => undefined);
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const { rerender } = render(
      <RunInspector
        runs={[isolated]}
        onRefresh={vi.fn()}
        {...actions}
        onKeepForReview={onKeepForReview}
      />,
    );

    fireEvent.click(screen.getByText("Review diff"));
    fireEvent.click(await screen.findByRole("button", { name: "Keep for review" }));
    await waitFor(() => expect(onKeepForReview).toHaveBeenCalled());
    rerender(
      <RunInspector
        runs={[kept]}
        onRefresh={vi.fn()}
        {...actions}
        onKeepForReview={onKeepForReview}
      />,
    );
    await waitFor(() => {
      expect(document.activeElement).toHaveTextContent(/Keep is terminal/i);
    });
  });
});

describe("Run inspector navigation and evidence", () => {
  it("reveals an exact run without reviewing or replaying it", () => {
    const onReview = vi.fn();
    const onEvents = vi.fn();
    render(
      <RunInspector
        runs={[run(), run({ runId: "target" })]}
        onRefresh={vi.fn()}
        {...actions}
        onReview={onReview}
        onEvents={onEvents}
        reveal={{ id: "target", request: 1 }}
      />,
    );
    expect(document.activeElement).toHaveAttribute("data-run-id", "target");
    expect(onReview).not.toHaveBeenCalled();
    expect(onEvents).not.toHaveBeenCalled();
  });

  it("blocks promotion and keep when a review differs from the recorded patch", async () => {
    const isolated = run({
      execution: {
        mode: "isolated_worktree",
        sourceWorkspace: "/tmp/demo",
        executionWorkspace: "/tmp/check",
        baseRevision: "base",
        sourceFingerprint: "source",
        finalFingerprint: "changed",
        promotionState: "ready",
        promotedAt: null,
      },
    });
    render(<RunInspector runs={[isolated]} onRefresh={vi.fn()} {...actions} />);
    fireEvent.click(screen.getByText("Review diff"));
    expect(await screen.findByText(/patch differs/)).toBeTruthy();
    expect(screen.queryByText("Apply exact reviewed patch")).toBeNull();
    expect(screen.queryByText("Approve for promotion")).toBeNull();
    expect(screen.queryByText("Keep for review")).toBeNull();
  });
});

describe("Per-run usage", () => {
  function metric(label: string) {
    return screen.getByText(label, { selector: "dt" }).nextElementSibling;
  }

  it("shows the run's observed split, overage and unknown cost", () => {
    const record = run({ bounds: { ...run().bounds, maxTotalTokens: 2 } });
    render(<RunInspector runs={[record]} onRefresh={vi.fn()} {...actions} />);
    fireEvent.click(screen.getByText("Usage & cost"));
    expect(metric("Input tokens")).toHaveTextContent("1");
    expect(metric("Output tokens")).toHaveTextContent("2");
    expect(metric("Requests")).toHaveTextContent("1");
    expect(metric("Run ceiling")).toHaveTextContent("2");
    expect(metric("Remaining")).toHaveTextContent("0");
    expect(metric("Cost")).toHaveTextContent("Unknown");
    expect(screen.getByText(/over the run ceiling/)).toBeTruthy();
  });

  it("does not convert a legacy default of zero into measured usage", () => {
    const record = run({
      aggregates: {
        ...run().aggregates,
        usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0, requests: 0 },
        usageComplete: undefined,
      },
      bounds: { ...run().bounds, maxTotalTokens: 500 },
    });
    render(<RunInspector runs={[record]} onRefresh={vi.fn()} {...actions} />);
    expect(screen.getByText("Token usage unknown")).toBeTruthy();
    expect(metric("Recorded total")).toHaveTextContent("Unknown");
    expect(metric("Remaining")).toHaveTextContent("Unknown");
    expect(metric("Cost")).toHaveTextContent("Unknown");
  });

  it("withholds remaining tokens until all provider requests reconcile", () => {
    const record = run({ bounds: { ...run().bounds, maxTotalTokens: 500 } });
    const pending = run({
      ...record,
      aggregates: { ...record.aggregates, usagePendingRequests: 1 },
    });
    const view = render(<RunInspector runs={[pending]} onRefresh={vi.fn()} {...actions} />);
    fireEvent.click(screen.getByText("Usage & cost"));
    expect(screen.getByText(/1 provider request is pending/)).toBeTruthy();
    expect(metric("Remaining")).toHaveTextContent("Unknown");
    view.rerender(<RunInspector runs={[record]} onRefresh={vi.fn()} {...actions} />);
    expect(metric("Remaining")).toHaveTextContent("497");
  });

  it("shows only reported service counters and never infers a remote ceiling", () => {
    const record = publicRemoteRun({ usageComplete: false });
    render(<RunInspector runs={[record]} remote onRefresh={vi.fn()} {...actions} />);
    expect(screen.getByText("3 tokens · partial")).toBeTruthy();
    expect(metric("Recorded total")).toHaveTextContent("3");
    expect(metric("Run ceiling")).toHaveTextContent("Unknown");
    expect(metric("Cost")).toHaveTextContent("Unknown");
    expect(screen.queryByText("Remaining")).toBeNull();
  });
});

it("retains local live events on first mount and clears them when the scope changes", () => {
  const liveEvents = { "desktop-run-1": eventPage.entries };
  const props = { ...actions, onRefresh: vi.fn(), runs: [run()], liveEvents };
  const view = render(<RunInspector {...props} scope={{ laneId: "session-1" }} />);
  expect(screen.getByText(/Run timeline · 1 events/)).toBeTruthy();
  view.rerender(<RunInspector {...props} scope={{ laneId: "other-session" }} />);
  expect(screen.queryByText(/Run timeline/)).toBeNull();
});
