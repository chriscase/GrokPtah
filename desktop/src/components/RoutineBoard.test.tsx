import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RoutineBoard } from "./RoutineBoard";
import { api } from "../lib/api";
import { schedule } from "../lib/routineView";
import type { DurableActivation, DurableRoutine, RemoteRoutineSnapshot } from "../lib/protocol";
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

const interval: DurableRoutine = {
  ...routine,
  trigger: {
    kind: "interval",
    every_ms: 3600000,
    anchor: "2026-03-08T06:00:00Z",
    timezone: "America/Chicago",
  },
  nextFireAt: "2026-03-08T07:00:00Z",
  missedRunPolicy: "catch_up",
};

function activation(overrides: Partial<DurableActivation> = {}): DurableActivation {
  return {
    schemaVersion: 1,
    routineId: routine.routineId,
    routineRevision: 1,
    activationId: "one",
    triggerKind: "manual",
    dedupeKey: "manual:one",
    scheduledAt: routine.createdAt,
    receivedAt: routine.createdAt,
    firedAt: routine.createdAt,
    disposition: "created_work",
    workId: "work-1",
    createdBy: "test",
    capturedPolicy: {
      routineRevision: 1,
      agentId: routine.agentId,
      computerUseAllowed: false,
      autoApproveTools: false,
    },
    ...overrides,
  };
}

function boardProps(record: DurableRoutine = routine, activations: DurableActivation[] = []) {
  return {
    items: [record],
    selectedRoutineId: record.routineId,
    snapshot: { routine: record, activations },
    mutationsEnabled: true,
    onSelect: vi.fn(),
    onRefresh: vi.fn(),
    onFire: vi.fn(async (_id: string) => {}),
    onSetLifecycle: vi.fn(async () => {}),
  };
}

describe("Schedule review", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("projects only aligned UTC intervals, even across a clock change", () => {
    const before = Date.parse("2026-03-08T06:30:00Z");
    expect(schedule(interval, before).upcoming).toEqual([
      "2026-03-08T08:00:00.000Z",
      "2026-03-08T09:00:00.000Z",
    ]);
    expect(schedule({ ...interval, lifecycle: "paused" }, before).upcoming).toEqual([]);
    expect(schedule({ ...interval, consecutiveFailures: 1 }, before).upcoming).toEqual([]);
    expect(schedule({ ...interval, nextFireAt: "2026-03-08T07:03:00Z" }, before).upcoming).toEqual(
      [],
    );
    expect(schedule(interval, Date.parse(interval.nextFireAt!)).due).toBe(true);
    const expired = {
      ...routine,
      trigger: { kind: "one_shot", at: routine.createdAt, expires_at: "2026-01-02T00:00:00Z" },
      nextFireAt: routine.createdAt,
    };
    expect(schedule(expired, before)).toMatchObject({ expired: true, due: false });
  });

  it("renders calendar wall time, scope and recorded results without extrapolating a calendar", () => {
    const record = {
      ...interval,
      trigger: { kind: "calendar", hour: 2, minute: 5, weekday: 0, timezone: "America/Chicago" },
    };
    const props = boardProps(record, [
      activation(),
      activation({
        activationId: "two",
        disposition: "skipped_overlap",
        firedAt: "2026-01-12T01:00:00Z",
        workId: null,
      }),
    ]);
    render(<RoutineBoard {...props} />);
    expect(screen.getByRole("article")).toHaveTextContent("Monday · 02:05 America/Chicago");
    expect(screen.getByText(/Catch up on up to eight/)).toBeTruthy();
    expect(screen.getByText(routine.workspace)).toBeTruthy();
    expect(screen.getByText(routine.sessionId)).toBeTruthy();
    expect(screen.getByText("Skipped · in-flight limit")).toBeVisible();
    expect(screen.getByText("Work work-1")).not.toBeVisible();
    expect(screen.queryByLabelText("Following interval slots")).toBeNull();
    expect(props.onFire).not.toHaveBeenCalled();
  });

  it("allows an explicit manual request while paused and uses the current revision to resume", async () => {
    const props = boardProps({ ...interval, lifecycle: "paused", revision: 7 });
    render(<RoutineBoard {...props} />);
    fireEvent.click(screen.getByText("Fire now"));
    expect(props.onFire).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Confirm fire"));
    expect(props.onFire).toHaveBeenCalledWith(interval.routineId);
    await waitFor(() => expect(screen.getByText("Resume")).not.toBeDisabled());
    fireEvent.click(screen.getByText("Resume"));
    expect(props.onSetLifecycle).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Confirm resume"));
    await waitFor(() =>
      expect(props.onSetLifecycle).toHaveBeenCalledWith(interval.routineId, "enabled", 7),
    );
  });

  it("invalidates a disable review when the record changes and blocks firing an open circuit", () => {
    const props = boardProps();
    const view = render(<RoutineBoard {...props} />);
    fireEvent.click(screen.getByText("Disable"));
    expect(screen.getByText("Confirm disable")).toBeTruthy();
    view.rerender(<RoutineBoard {...boardProps({ ...routine, revision: 2 })} />);
    expect(screen.queryByText("Confirm disable")).toBeNull();
    view.rerender(
      <RoutineBoard
        {...boardProps({ ...routine, revision: 3, lifecycle: "paused", circuitOpen: true })}
      />,
    );
    expect(screen.queryByText("Fire now")).toBeNull();
    expect(screen.getByText(/Circuit open/)).toBeTruthy();
    view.rerender(
      <RoutineBoard {...boardProps({ ...routine, revision: 4, lifecycle: "disabled" })} />,
    );
    expect(screen.queryByText("Fire now")).toBeNull();
    expect(screen.getByText("Enable")).toBeTruthy();
    expect(props.onSetLifecycle).not.toHaveBeenCalled();
  });

  it("hides controls and history for foreign receipts, mismatched snapshots and unsupported triggers", () => {
    const props = boardProps(routine, [activation({ routineId: "other" })]);
    const view = render(<RoutineBoard {...props} />);
    expect(screen.queryByText("Work work-1")).toBeNull();
    expect(screen.queryByText("Fire now")).toBeNull();
    view.rerender(<RoutineBoard {...boardProps()} items={[{ ...routine, revision: 3 }]} />);
    expect(screen.queryByText("Pause")).toBeNull();
    view.rerender(
      <RoutineBoard
        {...boardProps({ ...routine, trigger: { kind: "external", adapter: "github" } })}
      />,
    );
    expect(screen.queryByText("Fire now")).toBeNull();
  });

  it("does not replay an uncertain fire or expose the transport error", async () => {
    const props = boardProps();
    let reject!: (reason: Error) => void;
    props.onFire.mockImplementation(
      () =>
        new Promise<void>((_, fail) => {
          reject = fail;
        }),
    );
    render(<RoutineBoard {...props} />);
    fireEvent.click(screen.getByText("Fire now"));
    fireEvent.click(screen.getByText("Fire now"));
    expect(props.onFire).toHaveBeenCalledTimes(1);
    await act(async () => {
      reject(new Error("raw token"));
    });
    expect(screen.getByRole("alert")).toHaveTextContent(/unconfirmed/);
    expect(screen.queryByText(/raw token/)).toBeNull();
    expect(screen.getByText("Fire now")).toBeDisabled();
    expect(props.onFire).toHaveBeenCalledTimes(1);
  });

  it("refreshes activation history on unchanged records without a second scheduler", async () => {
    vi.spyOn(api, "routineList").mockResolvedValue([routine]);
    const get = vi
      .spyOn(api, "routineGet")
      .mockResolvedValueOnce({ routine, activations: [] })
      .mockResolvedValueOnce({ routine, activations: [activation()] })
      .mockResolvedValueOnce({ routine: { ...routine, workspace: "/foreign" }, activations: [] });
    const { result } = renderHook(() =>
      useWorkRoutines(
        {
          sessionId: routine.sessionId,
          workspace: routine.workspace,
          remote: false,
          remoteConnected: false,
          remoteLanePresent: true,
        },
        true,
      ),
    );
    await act(async () => {
      await result.current.refresh();
    });
    expect(result.current.view.snapshot?.activations).toEqual([]);
    await act(async () => {
      await result.current.refresh();
    });
    expect(result.current.view.snapshot?.activations).toEqual([activation()]);
    await act(async () => {
      await result.current.refresh();
    });
    expect(get).toHaveBeenCalledTimes(3);
    expect(result.current.view.snapshot).toBeNull();
    expect(result.current.view.error).toMatch(/changed/);
  });

  it("drops the previous scope after an unverified list and never fetches foreign detail", async () => {
    vi.spyOn(api, "remoteServiceRoutineList").mockResolvedValue([
      { ...routine, sessionId: "different" },
    ]);
    const detail = vi.spyOn(api, "remoteServiceRoutineGet");
    const { result } = renderHook(() =>
      useWorkRoutines(
        {
          sessionId: routine.sessionId,
          workspace: routine.workspace,
          remote: true,
          remoteConnected: true,
          remoteLanePresent: true,
        },
        true,
      ),
    );
    await act(async () => {
      await result.current.refresh();
    });
    expect(result.current.view.items).toEqual([]);
    expect(result.current.view.error).toMatch(/verify/);
    expect(detail).not.toHaveBeenCalled();
  });
});
