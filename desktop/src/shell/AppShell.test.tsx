import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeAgent, makeLane } from "../test/fixtures/lanes";
import type { LaneWorkspace } from "./LaneWorkspaceContext";
import { DESTINATIONS_FLAG } from "./navigation";

const T = "2026-01-15T11:00:00.000Z";
const bridge = vi.hoisted(() => ({
  replies: {} as Record<string, (args: any) => unknown>,
  calls: [] as string[],
  emit: (_update: unknown) => {},
}));

vi.mock("@tauri-apps/api/core", () => ({
  invoke: async (command: string, args: unknown) => {
    bridge.calls.push(command);
    if (command in bridge.replies) return bridge.replies[command](args ?? {});
    return /list|folders|tags/.test(command) ? [] : null;
  },
}));
vi.mock("@tauri-apps/api/event", () => ({
  listen: async (name: string, handler: (event: { payload: unknown }) => void) => {
    if (name === "session://update") bridge.emit = (payload) => handler({ payload });
    return () => {};
  },
}));
// xterm needs a real browser.
vi.mock("../components/TerminalPane", () => ({ TerminalPane: () => <div>terminal</div> }));

let workspace: LaneWorkspace;
vi.mock("../screens/LanesScreen", async () => {
  const { useLaneWorkspace } = await import("./LaneWorkspaceContext");
  return {
    LanesScreen: () => {
      workspace = useLaneWorkspace();
      return <h1>Probe</h1>;
    },
  };
});

const { default: App } = await import("../App");

const REMOTE = {
  connected: true,
  connectionState: "connected",
  baseUrl: "http://localhost:1",
  runtimeTarget: "local_service",
};

beforeEach(() => {
  Element.prototype.scrollIntoView = () => {};
  bridge.calls.length = 0;
  const summaries = [
    makeLane({ id: "one", title: "First", agent_id: "agent-atlas", cwd: "/home/op/one" }),
    makeLane({ id: "two", title: "Second", kind: "chat" }),
    makeLane({ id: "old", title: "Shelved", archived: true }),
  ];
  const find = ({ id, sessionId }: { id?: string; sessionId?: string }) =>
    summaries.find((lane) => lane.id === (id ?? sessionId));
  bridge.replies = {
    agent_status: () => ({ running: true, project_cwd: "/home/op/one", model: "m", effort: "low" }),
    auth_state: () => ({ signed_in: false }),
    product_info: () => ({ name: "GrokPtah", bridgeVersion: "1", autoUpdateEnabled: false }),
    workspace_state: () => ({
      open_tab_ids: ["one"],
      active_lane_id: "one",
      sessions: summaries.filter((lane) => !lane.archived),
      lanes: summaries,
    }),
    session_list: () => summaries.filter((lane) => !lane.archived),
    session_list_all: () => summaries,
    session_list_by_kind: () => summaries.filter((lane) => !lane.archived),
    lane_list: () => summaries,
    session_load: find,
    session_inspect: find,
    file_tree: () => [],
    session_transcript: () => [],
    session_completion_history: () => [],
    background_tasks: () => [],
    session_queue_list: () => ({ entries: [], revision: 0 }),
    run_list: ({ sessionId }) =>
      sessionId === "one"
        ? [
            { runId: "a", state: "completed", createdAt: "2026-01-14T11:00:00.000Z" },
            { runId: "b", state: "queued", queuePosition: 2, createdAt: T },
          ]
        : [],
    persistent_agent_list: () => [
      makeAgent({ sessionId: "one", latestCheckpointId: "checkpoint" }),
    ],
    remote_service_status: () => ({ connected: false, connectionState: "disconnected" }),
  };
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

async function openApp({ destinations = true } = {}) {
  if (destinations) localStorage.setItem(DESTINATIONS_FLAG, "1");
  render(<App />);
  await waitFor(() => expect(bridge.calls).toContain("persistent_agent_list"));
}

async function openProbe() {
  await openApp();
  fireEvent.click(screen.getByRole("button", { name: "Lanes", pressed: false }));
  await waitFor(() => expect(workspace.agentsById).toHaveProperty("agent-atlas"));
}

/** Runs an action to its end and returns its error, if any. */
async function run(action: () => Promise<void>): Promise<Error | null> {
  let failure: Error | null = null;
  await act(async () => {
    await action().catch((error: Error) => {
      failure = error;
    });
  });
  return failure;
}

describe("destinations", () => {
  it("offers no switch while the flag is off", async () => {
    await openApp({ destinations: false });
    expect(screen.queryByRole("group", { name: "Destination" })).toBeNull();
    expect(screen.getByRole("main")).toHaveClass("main");
  });

  it("covers the Lane without unmounting it", async () => {
    await openProbe();
    expect(screen.getByRole("heading", { name: "Probe" })).toBeInTheDocument();
    const stage = document.querySelector<HTMLElement>("main.main");
    expect(stage).not.toBeVisible();

    act(() => workspace.setDestination("work"));
    expect(screen.queryByRole("heading", { name: "Probe" })).toBeNull();
    expect(document.querySelector("main.main")).toBe(stage);
    expect(stage).toBeVisible();
  });

  it("returns to the Lane when one is opened from the sidebar", async () => {
    await openProbe();
    fireEvent.click(document.querySelector(".session-item-main")!);
    await waitFor(() => expect(document.querySelector("main.main")).toBeVisible());
  });
});

describe("useLaneWorkspace in the app", () => {
  it("describes Lanes, focus and signals", async () => {
    await openProbe();
    await waitFor(() => expect(workspace.signalsFor("one").latestRunState).toBe("queued"));

    expect(workspace.lanesStatus).toBe("ready");
    expect(workspace.lanes.map(({ id }) => id).sort()).toEqual(["old", "one", "two"]);
    expect(workspace.activeLane?.title).toBe("First");
    expect(workspace.activeScope.workspacePath).toBe("/home/op/one");
    expect(workspace.scopeSwitching).toBe(false);
    expect(workspace.signalsFor("one")).toEqual({
      latestRunState: "queued",
      queuedPosition: 2,
      pendingApprovals: 0,
      hasVerifiedCheckpoint: true,
      streamStale: false,
      busy: false,
    });
    expect(workspace.signalsFor("two").latestRunState).toBeNull();
  });

  it("re-renders consumers for a changed signal but not for streamed text", async () => {
    await openProbe();
    act(() => bridge.emit({ type: "agent_message_chunk", session_id: "one", text: "a" }));
    const streaming = workspace;
    expect(streaming.signalsFor("one").busy).toBe(true);
    act(() => bridge.emit({ type: "agent_message_chunk", session_id: "one", text: "b" }));
    expect(workspace).toBe(streaming);

    act(() =>
      bridge.emit({
        type: "permission_required",
        session_id: "one",
        request: { id: "p", session_id: "one", tool_name: "bash", summary: "ls", detail: {} },
      }),
    );
    expect(workspace.signalsFor("one").pendingApprovals).toBe(1);
    expect(workspace.openLane).toBe(streaming.openLane);
  });

  it("opens live Lanes, and archived ones only to inspect them", async () => {
    await openProbe();
    expect((await run(() => workspace.openLane("old")))?.message).toMatch(/Restore it/);
    expect(workspace.activeLaneId).toBe("one");

    expect(await run(() => workspace.openLane("two"))).toBeNull();
    expect(workspace.activeLaneId).toBe("two");

    bridge.calls.length = 0;
    expect(await run(() => workspace.inspectLane("old"))).toBeNull();
    expect(workspace.activeLaneId).toBe("old");
    expect(bridge.calls).not.toContain("session_load");
    expect(bridge.calls).not.toContain("session_archive");
  });

  it("keeps raw errors out of messages", async () => {
    await openProbe();
    bridge.replies.session_archive = () => {
      throw "cannot archive a Lane with an active turn — stop it first";
    };
    const busy = await run(() => workspace.archiveLane("one"));
    expect(busy?.message).toBe("This Lane is still working. Stop it before archiving.");
    expect(busy?.cause).toMatch(/active turn/);

    bridge.replies.lane_list = () => {
      throw "os error 35";
    };
    expect((await run(() => workspace.refreshLanes()))?.message).not.toMatch(/os error/);
    expect(workspace.lanesStatus).toBe("error");
    expect(workspace.lanesErrorDetail).toBe("os error 35");
    expect(workspace.lanes).toHaveLength(3);
  });

  it("explains a workspace that cannot be activated, and recovers with a new folder", async () => {
    await openProbe();
    const load = bridge.replies.session_load;
    bridge.replies.session_load = () => {
      throw "os error 2";
    };
    expect(await run(() => workspace.openLane("one"))).toBeNull();
    expect(workspace.scopeBlockedReason).toBe("This Lane's workspace is unavailable.");
    expect(workspace.scopeBlockedDetail).toBe("os error 2");

    bridge.replies.pick_session_folder = () => null;
    expect(await run(() => workspace.chooseWorkspace("one"))).toBeNull();
    expect(workspace.scopeBlockedReason).not.toBeNull();

    bridge.replies.session_load = load;
    bridge.replies.pick_session_folder = () => makeLane({ id: "one", cwd: "/home/op/new" });
    expect(await run(() => workspace.chooseWorkspace("one"))).toBeNull();
    expect(workspace.scopeBlockedReason).toBeNull();
  });

  it("reconnects with held credentials, and says what to do without them", async () => {
    await openProbe();
    bridge.replies.remote_service_session_list = () => {
      throw "remote service is not connected";
    };
    expect((await run(() => workspace.reconnectRemote()))?.message).toMatch(/Agents panel/);
    expect(workspace.remoteStatus.connected).toBe(false);

    bridge.replies.remote_service_status = () => REMOTE;
    bridge.replies.remote_service_session_list = () => [
      { sessionId: "svc", title: "Remote", workspace: "/srv/w", updatedAt: T, busy: false },
    ];
    expect(await run(() => workspace.reconnectRemote())).toBeNull();
    expect(workspace.remoteStatus.connected).toBe(true);
    await waitFor(() => expect(workspace.lanes.map(({ id }) => id)).toContain("svc"));

    // Selecting a service-owned Lane never moves the focused local Lane.
    expect(await run(() => workspace.openLane("svc"))).toBeNull();
    expect(workspace.activeLaneId).toBe("one");
    expect((await run(() => workspace.archiveLane("svc")))?.message).toMatch(/remote service/);
  });
});
