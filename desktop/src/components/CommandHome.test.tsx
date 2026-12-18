import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { commandLaunchEnabled } from "../lib/commandLaunch";
import { errorActivity, idleActivity } from "../lib/activity";
import { workListEntryToItem, type SessionTab } from "../lib/protocol";
import { workBoardScopeKey, type WorkBoardScope, type WorkBoardView } from "../lib/workBoardController";
import { CommandHome, type CommandHomeProps } from "./CommandHome";

const scope: WorkBoardScope = {
  sessionId: "lane-f821cc52",
  workspace: "/home/operator/repos/service",
  remote: false,
  remoteConnected: false,
  remoteLanePresent: true,
};

const work: WorkBoardView = {
  scopeKey: workBoardScopeKey(scope),
  items: [
    workListEntryToItem({
      workId: "work-73",
      kind: "implementation",
      objective: "Verify checkout pool regression",
      assignedAgentId: "atlas",
      state: "awaiting_approval",
      priority: 1,
      revision: 4,
      attemptCount: 1,
      createdAt: "2026-11-11T14:29:00Z",
      updatedAt: "2026-11-11T14:43:30Z",
    }, scope.sessionId!, scope.workspace!),
  ],
  error: null,
  busy: false,
  traversal: "complete",
  freshness: "polling",
  selectedWorkId: null,
  snapshot: null,
  continuation: null,
  detailError: null,
  detailStatus: "current",
};

const lane: SessionTab = {
  id: scope.sessionId!,
  title: "Checkout latency",
  kind: "build",
  busy: true,
  unseen: false,
  needsPermission: false,
  activity: { ...idleActivity(), live: true, phase: "thinking", label: "Thinking" },
  plan: null,
  completionEvidence: null,
  completionTurnId: null,
  transcript: [{ kind: "user", text: "PRIVATE PROMPT" }],
};
const fixture = {
  scope,
  work,
  runtime: "Local desktop",
  laneTitle: lane.title,
  tabs: [
    lane,
    {
      ...lane, id: "lane-d23c0f6f", title: "Review release notes", kind: "chat", busy: false,
      activity: { ...errorActivity("PRIVATE ERROR"), interrupted: true },
    },
    {
      ...lane, id: "lane-a2bc2190", title: "API migration", busy: false,
      activity: idleActivity(), workspaceStatus: "missing",
    },
  ],
  activeId: lane.id,
  archived: new Set<string>(),
  queues: {
    entries: {
      [lane.id]: [{
        id: "queue-1", version: 1, kind: "prompt", text: "PRIVATE QUEUE BODY",
        source: "composer", created_at: "2026-11-11T14:43:40Z", priority: false,
      }],
    },
    revisions: { [lane.id]: 1 },
  },
} satisfies Omit<CommandHomeProps, "onClose" | "onOpenLane" | "onOpenPanel" | "onStartChat">;

function props(overrides: Partial<CommandHomeProps> = {}): CommandHomeProps {
  return {
    ...fixture,
    onClose: vi.fn(),
    onOpenLane: vi.fn(),
    onOpenPanel: vi.fn(),
    onStartChat: vi.fn(),
    ...overrides,
  };
}

describe("CommandHome", () => {
  // jsdom has no native dialog implementation. Mirror initial focus and open state.
  beforeEach(() => {
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
      this.querySelector("button")!.focus();
    };
    HTMLDialogElement.prototype.close = function () { this.open = false; };
  });
  afterEach(() => {
    cleanup();
    Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
    Reflect.deleteProperty(HTMLDialogElement.prototype, "close");
  });

  it("opens an exact decision or interrupted Lane by keyboard without submitting anything", async () => {
    const user = userEvent.setup();
    const data = props();
    render(<CommandHome {...data} />);
    const dialog = screen.getByRole("dialog", { name: "Command Center" });
    expect(dialog).toHaveTextContent("3 open Lanes · 1 running · 1 queued");
    expect(dialog).not.toHaveTextContent(/PRIVATE/);
    expect(data.onOpenPanel).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Close Command Center" })).toHaveFocus();
    const decision = screen.getByRole("button", { name: /Verify checkout/ });
    screen.getByRole("button", { name: "Run Inspector" }).focus();
    await user.tab();
    expect(decision).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(data.onOpenPanel).toHaveBeenCalledWith("work", "work-73");
    await user.tab();
    await user.tab();
    expect(screen.getByRole("button", { name: /Interrupted turn/ })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(data.onOpenLane).toHaveBeenCalledWith(data.tabs[1]);
    expect(data.onStartChat).not.toHaveBeenCalled();
    fireEvent(dialog, new Event("cancel"));
    expect(data.onClose).toHaveBeenCalledOnce();
  });

  it("opts into next launch, filters only the displayed data and allows a return to the old launch", async () => {
    const user = userEvent.setup();
    const data = props();
    expect(commandLaunchEnabled()).toBe(false);
    render(<CommandHome {...data} />);
    await user.click(screen.getByRole("checkbox", { name: "Open on launch" }));
    expect(commandLaunchEnabled()).toBe(true);
    await user.keyboard("{Control>}k{/Control}");
    expect(screen.getByRole("searchbox")).toHaveFocus();
    await user.keyboard("release notes{Enter}");
    expect(screen.getByRole("button", { name: /Interrupted turn/ })).toHaveFocus();
    expect(screen.queryByText(/Verify checkout/)).not.toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.getByText(/Verify checkout/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Work queue" }));
    expect(screen.queryByText("Review release notes")).not.toBeInTheDocument();
    expect(screen.getByText(/1 loaded item · 0 running · 0 queued · 1 needing attention/)).toBeInTheDocument();
    expect(screen.getByText(/Verify checkout/)).toBeInTheDocument();
    await user.click(screen.getByRole("checkbox", { name: "Open on launch" }));
    expect(commandLaunchEnabled()).toBe(false);
    expect(data.onOpenPanel).not.toHaveBeenCalled();
    expect(data.onOpenLane).not.toHaveBeenCalled();
    expect(data.onStartChat).not.toHaveBeenCalled();
  });

  it("keeps duplicate titles distinct and updates the open projection", async () => {
    const user = userEvent.setup();
    const archived = { ...lane, id: "archived", busy: false };
    const data = props({ tabs: [lane, archived], archived: new Set([archived.id]) });
    const { rerender } = render(<CommandHome {...data} />);
    await user.click(screen.getByRole("button", { name: /Archived/ }));
    expect(data.onOpenLane).toHaveBeenCalledWith(archived);
    rerender(<CommandHome {...data} tabs={[lane]} blockedId={lane.id} />);
    expect(screen.queryByText("Archived")).not.toBeInTheDocument();
    expect(screen.getByText("Scope unavailable")).toBeInTheDocument();
  });

  it("fences a previous projection even if a remote Lane shares a local ID and path", () => {
    const data = props({ scope: { ...scope, remote: true, remoteConnected: true }, runtime: "Hosted service" });
    const { rerender } = render(<CommandHome {...data} />);
    expect(screen.queryByText(/Verify checkout/)).not.toBeInTheDocument();
    const remote = { ...work, scopeKey: workBoardScopeKey(data.scope) };
    rerender(<CommandHome {...data} work={remote} scope={{ ...data.scope, remoteConnected: false }} />);
    expect(screen.getByText(/Service disconnected/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Verify checkout/ })).toBeDisabled();
    rerender(<CommandHome {...data} work={{ ...remote, traversal: "expired", error: "PRIVATE" }} />);
    expect(screen.getByText(/out of date/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Verify checkout/ })).toBeDisabled();
    expect(screen.queryByText("PRIVATE")).not.toBeInTheDocument();
    rerender(<CommandHome {...data} work={{ ...remote, traversal: "partial", freshness: "held" }} />);
    expect(screen.getByText(/loaded pages only/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Verify checkout/ })).toBeEnabled();
  });

  it("offers local chat, agent and service setup, and the original inspector without a Lane", async () => {
    const user = userEvent.setup();
    const data = props({ tabs: [], scope: { ...scope, sessionId: null, workspace: null } });
    render(<CommandHome {...data} />);
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.queryByText(/Verify checkout/)).not.toBeInTheDocument();
    await user.click(dialog.getByText("New local chat"));
    await user.click(dialog.getByText("Agents & service"));
    await user.click(dialog.getByText("Run Inspector"));
    expect(data.onStartChat).toHaveBeenCalledOnce();
    expect(data.onOpenPanel).toHaveBeenCalledWith("agents");
    expect(data.onOpenPanel).toHaveBeenCalledWith("tasks");
  });
});
