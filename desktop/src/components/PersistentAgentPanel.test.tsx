import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  PersistentAgent,
  PersistentAgentResumePlan,
  RemoteSessionTarget,
} from "../lib/protocol";
import { api } from "../lib/api";
import { PersistentAgentPanel } from "./PersistentAgentPanel";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const agent: PersistentAgent = {
  agentId: "agent-session-1",
  sessionId: "session-1",
  laneIds: ["session-1"],
  workspace: "/tmp/grokptah-demo",
  model: "grok-4.6",
  state: "waiting",
  currentRunId: null,
  latestCheckpointId: "checkpoint-1",
  continuationOrdinal: 1,
  createdAt: "2026-08-17T12:00:00Z",
  updatedAt: "2026-08-17T12:01:00Z",
};

const plan: PersistentAgentResumePlan = {
  agent,
  parentRunId: "desktop-run-1",
  checkpoint: {
    checkpointId: "checkpoint-1",
    agentId: agent.agentId,
    sessionId: agent.sessionId,
    runId: "desktop-run-1",
    parentCheckpointId: null,
    ordinal: 1,
    workspace: agent.workspace,
    contextSummary: "The previous turn completed the continuity probe.",
    contextHash: "a".repeat(64),
    eventSeq: 12,
    reason: "turn_completed",
    createdAt: agent.updatedAt,
  },
};

describe("PersistentAgentPanel", () => {
  it("inspects a checkpoint and requires an explicit resume prompt", async () => {
    const onInspect = vi.fn(async () => plan);
    const onResume = vi.fn(async () => "Resumed successfully");
    vi.spyOn(window, "confirm").mockReturnValue(true);

    render(
      <PersistentAgentPanel
        agents={[agent]}
        activeLaneId={agent.sessionId}
        onRefresh={vi.fn()}
        onOpenSession={vi.fn()}
        onInspect={onInspect}
        onResume={onResume}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Inspect checkpoint" }));
    expect(await screen.findByText(plan.checkpoint.contextSummary)).toBeTruthy();

    const resumeButton = screen.getByRole("button", { name: "Resume agent" });
    expect(resumeButton).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Resume prompt for agent-session-1"), {
      target: { value: "Continue from the verified checkpoint" },
    });
    expect(resumeButton).not.toBeDisabled();
    fireEvent.click(resumeButton);

    await waitFor(() =>
      expect(onResume).toHaveBeenCalledWith(
        agent,
        "Continue from the verified checkpoint",
      ),
    );
    expect(onInspect).toHaveBeenCalledWith(agent.sessionId);
  });

  it("does not enable resume for an active agent", async () => {
    const active = { ...agent, state: "active" as const };
    render(
      <PersistentAgentPanel
        agents={[active]}
        activeLaneId={active.sessionId}
        onRefresh={vi.fn()}
        onOpenSession={vi.fn()}
        onInspect={vi.fn(async () => ({ ...plan, agent: active }))}
        onResume={vi.fn(async () => "never")}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Inspect checkpoint" }));
    const resumeButton = await screen.findByRole("button", { name: "Resume agent" });
    fireEvent.change(screen.getByLabelText("Resume prompt for agent-session-1"), {
      target: { value: "Do not run" },
    });
    expect(resumeButton).toBeDisabled();
  });

  it("connects a remote service without exposing the token in status", async () => {
    const onConnectRemote = vi.fn(async () => undefined);
    render(
      <PersistentAgentPanel
        agents={[]}
        activeLaneId={null}
        onRefresh={vi.fn()}
        onOpenSession={vi.fn()}
        onInspect={vi.fn(async () => plan)}
        onResume={vi.fn(async () => "never")}
        onConnectRemote={onConnectRemote}
        onDisconnectRemote={vi.fn(async () => undefined)}
      />,
    );

    fireEvent.change(screen.getByLabelText("Remote service URL"), {
      target: { value: "https://service.example" },
    });
    fireEvent.change(screen.getByLabelText("Remote service token"), {
      target: { value: "secret-token" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Connect remote service" }));

    await waitFor(() =>
      expect(onConnectRemote).toHaveBeenCalledWith(
        "https://service.example",
        "secret-token",
      ),
    );
    expect(screen.getByLabelText("Remote service token")).toHaveValue("");
  });

  it("creates and selects a scoped remote execution session", async () => {
    const session: RemoteSessionTarget = {
      sessionId: "remote-session-1",
      title: "VM Build",
      workspace: "/srv/grokptah",
      updatedAt: "2026-08-17T12:00:00Z",
      busy: false,
    };
    const onCreateRemoteSession = vi.fn(async () => session);
    const onSelectRemoteSession = vi.fn();
    render(
      <PersistentAgentPanel
        agents={[]}
        activeLaneId={null}
        onRefresh={vi.fn()}
        onOpenSession={vi.fn()}
        onInspect={vi.fn(async () => plan)}
        onResume={vi.fn(async () => "never")}
        remoteStatus={{ connected: true, baseUrl: "https://service.example" }}
        onConnectRemote={vi.fn(async () => undefined)}
        onSelectRemoteSession={onSelectRemoteSession}
        onCreateRemoteSession={onCreateRemoteSession}
        remoteSessions={[]}
      />,
    );

    fireEvent.change(screen.getByLabelText("Remote session workspace"), {
      target: { value: "/srv/grokptah" },
    });
    fireEvent.change(screen.getByLabelText("Remote session title"), {
      target: { value: "VM Build" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create remote session" }));

    await waitFor(() =>
      expect(onCreateRemoteSession).toHaveBeenCalledWith("/srv/grokptah", "VM Build"),
    );
    await waitFor(() =>
      expect(onSelectRemoteSession).toHaveBeenCalledWith(session.sessionId),
    );
  });
});

describe("Agent roster", () => {
  function callbacks() {
    return {
      activeLaneId: null,
      onRefresh: vi.fn(),
      onOpenSession: vi.fn(),
      onInspect: vi.fn(async () => plan),
      onResume: vi.fn(async () => "resumed"),
    };
  }

  it("reveals a late-arriving agent once without opening or inspecting", async () => {
    const props = callbacks();
    const reveal = { id: "agent-2", request: 4 };
    const view = render(<PersistentAgentPanel agents={[]} {...props} reveal={reveal} />);
    const agents = [agent, { ...agent, agentId: "agent-2", displayName: "Iris" }];
    view.rerender(<PersistentAgentPanel agents={agents} {...props} reveal={reveal} />);
    const selected = screen.getByRole("article", { name: "Agent details" });
    expect(selected).toHaveAttribute("data-agent-id", "agent-2");
    expect(selected).toHaveFocus();
    const search = screen.getByLabelText("Find agents");
    search.focus();
    view.rerender(<PersistentAgentPanel agents={agents} {...props} reveal={{ ...reveal }} />);
    expect(search).toHaveFocus();
    expect(props.onInspect).not.toHaveBeenCalled();
    expect(props.onOpenSession).not.toHaveBeenCalled();
  });

  it("rejects a checkpoint belonging to a different agent before showing its contents", async () => {
    const props = callbacks();
    props.onInspect.mockResolvedValue({
      ...plan,
      checkpoint: { ...plan.checkpoint, agentId: "other" },
    });
    render(<PersistentAgentPanel agents={[agent]} {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Inspect checkpoint" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/checkpoint or policy/);
    expect(screen.queryByText(plan.checkpoint.contextSummary)).toBeNull();
    expect(props.onResume).not.toHaveBeenCalled();
  });

  it("discards the previous review when a new checkpoint arrives", async () => {
    const props = callbacks();
    const view = render(<PersistentAgentPanel agents={[agent]} {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Inspect checkpoint" }));
    expect(await screen.findByText(plan.checkpoint.contextSummary)).toBeTruthy();
    view.rerender(
      <PersistentAgentPanel agents={[{ ...agent, latestCheckpointId: "new" }]} {...props} />,
    );
    expect(screen.queryByText(plan.checkpoint.contextSummary)).toBeNull();
    expect(screen.queryByRole("button", { name: "Resume agent" })).toBeNull();
  });
});

it("keeps a disconnected coordinator identity read-only and redacted", () => {
  const cached = { ...agent, schemaVersion: "grokptah.coordinator.agent.v1" };
  render(
    <PersistentAgentPanel
      agents={[cached]}
      activeLaneId={null}
      onRefresh={vi.fn()}
      onOpenSession={vi.fn()}
      onInspect={vi.fn()}
      onResume={vi.fn()}
      remoteStatus={{ connected: false, connectionState: "disconnected" }}
    />,
  );
  expect(screen.queryByText(agent.workspace!)).toBeNull();
  expect(screen.queryByText(agent.model!)).toBeNull();
  expect(screen.getByRole("button", { name: "Inspect checkpoint" })).toBeDisabled();
  expect(screen.queryByText(/Managed execution/)).toBeNull();
});

describe("Managed execution preflight", () => {
  const props = {
    activeLaneId: null,
    onRefresh: vi.fn(),
    onOpenSession: vi.fn(),
    onInspect: vi.fn(),
    onResume: vi.fn(),
  };

  it("requires explicit confirmation and checks the latest policy first", async () => {
    const get = vi.spyOn(api, "persistentAgentGet").mockResolvedValue({
      ...agent,
      agentSpecRevision: 9,
    });
    const write = vi.spyOn(api, "persistentAgentSetManagedExecution").mockResolvedValue(null);
    render(<PersistentAgentPanel agents={[agent]} {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Enable" }));
    expect(get).not.toHaveBeenCalled();
    expect(screen.getByText(/Work kinds: All/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Confirm enable" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("target or policy changed");
    expect(get).toHaveBeenCalledWith(agent.agentId);
    expect(write).not.toHaveBeenCalled();
  });

  it("abandons pending writes when switching agents", async () => {
    let resolve!: (agent: PersistentAgent) => void;
    vi.spyOn(api, "persistentAgentGet").mockReturnValue(
      new Promise((r) => {
        resolve = r;
      }),
    );
    const write = vi.spyOn(api, "persistentAgentSetManagedExecution").mockResolvedValue(null);
    const second = { ...agent, agentId: "other", displayName: "Iris" };
    render(<PersistentAgentPanel agents={[agent, second]} {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Enable" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm enable" }));
    fireEvent.click(screen.getByRole("button", { name: /Iris/ }));
    resolve(agent);
    await Promise.resolve();
    expect(write).not.toHaveBeenCalled();
  });
});
