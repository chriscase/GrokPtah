import { act, cleanup, render, renderHook, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RoutineBoard } from "./RoutineBoard";
import { api } from "../lib/api";
import type { DurableRoutine, RemoteRoutineSnapshot } from "../lib/protocol";
import { useWorkRoutines } from "../lib/useWorkRoutines";
import { useWorkBoardPoll } from "../lib/useWorkBoardPoll";

const routine: DurableRoutine = {
  schemaVersion: 1,
  routineId: "routine-1",
  name: "manual-check",
  agentId: "agent-1",
  sessionId: "00000000-0000-0000-0000-000000000001",
  workspace: "/tmp/project",
  lifecycle: "enabled",
  trigger: { kind: "manual" },
  workTemplate: {
    kind: "routine",
    objective: "Create eligible Work",
    priority: 0,
    policy: {
      bounds: { maxPromptBytes: 1000, maxRounds: 4, maxDurationMs: 1000 },
      retry: { maxAttempts: 3, retryFailed: true, retryExpired: true, backoffMs: 0 },
      requiresApproval: false,
      maxConcurrentAttempts: 1,
    },
  },
  missedRunPolicy: "skip",
  concurrency: { maxInFlight: 1, overlap: "skip" },
  retry: { backoffMs: 5000, maxBackoffMs: 60000, circuitFailures: 5 },
  revision: 1,
  consecutiveFailures: 0,
  circuitOpen: false,
  createdBy: "desktop",
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
};

describe("RoutineBoard", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("reads the new Lane immediately when Command Center hands a running poll to Work", async () => {
    vi.useFakeTimers();
    const next = { ...routine, sessionId: "lane-b", name: "new-lane-check" };
    let resolveList!: (items: DurableRoutine[]) => void;
    let resolveDetail!: (snapshot: RemoteRoutineSnapshot) => void;
    const list = vi.spyOn(api, "routineList")
      .mockResolvedValueOnce([routine])
      .mockImplementationOnce(() => new Promise((resolve) => { resolveList = resolve; }));
    const detail = vi.spyOn(api, "routineGet")
      .mockImplementationOnce(() => new Promise((resolve) => { resolveDetail = resolve; }))
      .mockResolvedValueOnce({ routine: next, activations: [] });
    const client = {
      list: vi.fn(async () => ({ items: [], complete: true })),
      get: async () => null,
    };
    const { result, rerender } = renderHook(({ sessionId, inWork }) => {
      const scope = {
        sessionId, workspace: routine.workspace, remote: false,
        remoteConnected: false, remoteLanePresent: true,
      };
      const routines = useWorkRoutines(scope, inWork);
      useWorkBoardPoll({ enabled: true, scope, client, onRoutines: inWork ? routines.refresh : undefined });
      return routines.view;
    }, { initialProps: { sessionId: routine.sessionId, inWork: true } });

    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(result.current.items).toEqual([routine]);
    rerender({ sessionId: next.sessionId, inWork: false });
    expect(list).toHaveBeenCalledTimes(1);
    rerender({ sessionId: next.sessionId, inWork: true });
    expect(list).toHaveBeenLastCalledWith(next.sessionId);
    expect(client.list).toHaveBeenCalledTimes(2);
    expect(result.current).toMatchObject({ items: [], selectedId: null, snapshot: null, busy: true });
    expect(detail).toHaveBeenCalledTimes(1);
    await act(async () => { resolveList([next]); });
    expect(result.current.snapshot?.routine).toEqual(next);
    await act(async () => { resolveDetail({ routine, activations: [] }); });
    expect(result.current.snapshot?.routine).toEqual(next);
  });

  it("discards a late list when a remote runtime replaces a local Lane with the same ID", async () => {
    let resolveLocal!: (items: DurableRoutine[]) => void;
    const local = vi.spyOn(api, "routineList")
      .mockImplementation(() => new Promise((resolve) => { resolveLocal = resolve; }));
    const remote = vi.spyOn(api, "remoteServiceRoutineList").mockResolvedValue([]);
    const { result, rerender } = renderHook(({ hosted, connected }) => useWorkRoutines({
      sessionId: routine.sessionId, workspace: routine.workspace, remote: hosted,
      remoteConnected: connected, remoteLanePresent: true,
    }, true), { initialProps: { hosted: false, connected: false } });
    let pending!: Promise<void>;
    act(() => { pending = result.current.refresh(); });
    rerender({ hosted: true, connected: true });
    await act(async () => { await result.current.refresh(); });
    expect(remote).toHaveBeenCalledWith(routine.sessionId, routine.workspace);
    await act(async () => { resolveLocal([routine]); await pending; });
    expect(result.current.view.items).toEqual([]);
    rerender({ hosted: true, connected: false });
    await act(async () => { await result.current.refresh(); });
    expect(local).toHaveBeenCalledTimes(1);
  });

  it("requests fire and lifecycle changes without claiming to schedule", () => {
    const onFire = vi.fn().mockResolvedValue(undefined);
    render(
      <RoutineBoard
        items={[routine]}
        selectedRoutineId={routine.routineId}
        snapshot={{ routine, activations: [] }}
        mutationsEnabled
        onRefresh={() => undefined}
        onSelect={() => undefined}
        onFire={onFire}
        onSetLifecycle={vi.fn().mockResolvedValue(undefined)}
      />,
    );
    expect(
      screen.getByText(/runtime-home owner fires schedules/i),
    ).toBeInTheDocument();
    screen.getByRole("button", { name: "Fire now" }).click();
    expect(onFire).toHaveBeenCalledWith("routine-1");
  });
});
