import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { VerifiedChangeView } from "../lib/verifiedChange";
import { WorkBoard } from "./WorkBoard";

afterEach(cleanup);
const candidate: VerifiedChangeView = {
  workId: "work-1",
  workRevision: 7,
  candidateDigest: "sha256:abc",
  allowedFiles: ["a.rs"],
  changedPaths: ["a.rs"],
  sourceRevision: "abc",
  boundedDiff: "patch text",
  workState: "awaiting_approval",
  phases: {
    workerStopped: true,
    changeProposed: true,
    checksPassed: true,
    humanApproved: true,
    applied: false,
  },
  requiredChecks: [{ checkId: "validation", cwd: "oracle", timeoutMs: 1000 }],
  checkResults: [{ checkId: "validation", outcome: "passed", exitCode: 0, durationMs: 250 }],
};
const props = {
  items: [],
  selectedWorkId: null,
  snapshot: null,
  mutationsEnabled: true,
  verifiedChange: candidate,
  scope: { laneId: "lane-1", runtimeTarget: "local_desktop" as const, workspacePath: "/repo" },
  onRefresh: vi.fn(),
  onSelect: vi.fn(),
};

describe("Verified assignment review", () => {
  it("keeps commas inside repository paths through preparation and start", async () => {
    const request = vi.fn()
      .mockResolvedValueOnce({ readiness: { ready: true, workersDispatched: 0, providerInvocations: 0 } })
      .mockResolvedValueOnce(candidate);
    render(<WorkBoard {...props} verifiedChange={null} onVerifiedChange={request} />);
    fireEvent.click(screen.getByText("Verified change", { selector: "summary" }));
    fireEvent.change(screen.getByLabelText("Objective"), { target: { value: "Fix the report" } });
    fireEvent.change(screen.getByLabelText("Check profile"), { target: { value: "regression" } });
    fireEvent.change(screen.getByLabelText("Allowed files"), {
      target: { value: "src/report,detail.rs\r\n\nfixtures/a,b,c.txt" },
    });
    const expected = expect.objectContaining({ allowedFiles: ["src/report,detail.rs", "fixtures/a,b,c.txt"] });
    fireEvent.click(screen.getByText("Prepare"));
    await waitFor(() => expect(screen.getByText("Start one attempt")).toBeEnabled());
    fireEvent.click(screen.getByText("Start one attempt"));
    await screen.findByText("patch text");
    expect(request).toHaveBeenNthCalledWith(1, "prepare", expected);
    expect(request).toHaveBeenNthCalledWith(2, "start", expected);
  });

  it.each([
    { boundedDiff: "partial\n...[diff truncated]\n" },
    { changedPaths: ["other.rs"] },
    { phases: { ...candidate.phases, humanApproved: false } },
    { phases: { ...candidate.phases, checksPassed: false } },
    { checkResults: [] },
  ])("blocks incomplete or unapproved evidence %#", (override) => {
    const request = vi.fn();
    render(
      <WorkBoard
        {...props}
        verifiedChange={{ ...candidate, ...override }}
        onVerifiedChange={request}
      />,
    );
    expect(screen.getByText("Apply exact candidate")).toBeDisabled();
    expect(request).not.toHaveBeenCalled();
  });
  it("rejects a changed revision on host revalidation without applying the replacement", async () => {
    const request = vi
      .fn()
      .mockResolvedValue({ ...candidate, workRevision: 8, candidateDigest: "sha256:changed" });
    render(<WorkBoard {...props} onVerifiedChange={request} />);
    fireEvent.click(screen.getByText("Apply exact candidate"));
    expect(await screen.findByText(/candidate or its approval changed/)).toBeTruthy();
    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith("status", expect.objectContaining({ workId: "work-1" }));
    expect(screen.getByText("Apply exact candidate")).toBeDisabled();
  });
  it("will not dispatch a pending discard when the Lane changes during verification", async () => {
    let resolve!: (result: VerifiedChangeView) => void;
    const request = vi.fn(
      () =>
        new Promise<VerifiedChangeView>((r) => {
          resolve = r;
        }),
    );
    const ui = render(<WorkBoard {...props} onVerifiedChange={request} />);
    fireEvent.click(screen.getByText("Discard exact candidate"));
    expect(request).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Confirm discard"));
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
    ui.rerender(
      <WorkBoard
        {...props}
        scope={{ ...props.scope, laneId: "lane-2" }}
        verifiedChange={null}
        onVerifiedChange={request}
      />,
    );
    await act(async () => {
      resolve(candidate);
    });
    expect(request).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("patch text")).toBeNull();
  });
  it("keeps a read-only Lane from applying or discarding a candidate", () => {
    render(<WorkBoard {...props} mutationsEnabled={false} onVerifiedChange={vi.fn()} />);
    expect(screen.queryByText("Apply exact candidate")).toBeNull();
    expect(screen.queryByText("Discard exact candidate")).toBeNull();
    expect(screen.getByText(/Exit 0 · 250 ms/)).toBeTruthy();
  });
});

describe("Selection-bound verified change decisions", () => {
  const items = ["work-1", "work-2"].map((workId, index) => ({
    schemaVersion: 1,
    workId,
    kind: index ? "implementation" : "isolated-review",
    objective: "Review " + workId,
    sessionId: props.scope.laneId,
    workspace: props.scope.workspacePath,
    createdBy: "coordinator",
    priority: 0,
    dependencies: [],
    policy: {
      bounds: { maxPromptBytes: 1024, maxRounds: 2, maxDurationMs: 1000 },
      retry: { maxAttempts: 1, retryFailed: false, retryExpired: false, backoffMs: 0 },
      requiresApproval: true,
      maxConcurrentAttempts: 1,
    },
    state: "awaiting_approval" as const,
    revision: 7,
    attemptCount: 1,
    createdAt: "2026-08-18T11:00:00Z",
    updatedAt: "2026-08-18T12:00:00Z",
  }));

  it.each(["apply", "discard"])("withdraws a pending %s on same-Lane selection changes", async (action) => {
    let resolve!: (value: VerifiedChangeView) => void;
    const request = vi.fn()
      .mockResolvedValueOnce(candidate)
      .mockImplementationOnce(() => new Promise<VerifiedChangeView>((done) => { resolve = done; }));
    const board = (selectedWorkId: string) => (
      <WorkBoard {...props} items={items} selectedWorkId={selectedWorkId}
        verifiedChange={null} onVerifiedChange={request} />
    );
    const ui = render(board("work-1"));
    fireEvent.click(screen.getByText("Verified change", { selector: "summary" }));
    fireEvent.click(screen.getByText("Review selected work · work-1"));
    if (action === "apply") {
      fireEvent.click(await screen.findByText("Apply exact candidate"));
    } else {
      fireEvent.click(await screen.findByText("Discard exact candidate"));
      fireEvent.click(screen.getByText("Confirm discard"));
    }
    expect(request.mock.calls.map(([kind]) => kind)).toEqual(["status", "status"]);
    ui.rerender(board("work-2"));
    expect(screen.queryByText("patch text")).toBeNull();
    ui.rerender(board("work-1"));
    await act(async () => { resolve(candidate); });
    expect(request.mock.calls.map(([kind]) => kind)).toEqual(["status", "status"]);
    expect(screen.queryByText("patch text")).toBeNull();
    expect(screen.getByText("Review selected work · work-1")).toBeEnabled();
  });

  it("does not reuse a discard confirmation or show a mismatched initial candidate", () => {
    const request = vi.fn();
    const board = (selectedWorkId: string, revealRequest: number) => (
      <WorkBoard {...props} items={items} selectedWorkId={selectedWorkId}
        revealRequest={revealRequest} onVerifiedChange={request} />
    );
    const ui = render(board("work-1", 1));
    fireEvent.click(screen.getByText("Discard exact candidate"));
    ui.rerender(board("work-1", 1));
    expect(screen.getByText("Confirm discard")).toBeTruthy();
    ui.rerender(board("work-1", 2));
    expect(screen.queryByText("Confirm discard")).toBeNull();
    fireEvent.click(screen.getByText("Discard exact candidate"));
    ui.rerender(board("work-2", 2));
    expect(screen.queryByText("Confirm discard")).toBeNull();
    expect(screen.queryByText("Apply exact candidate")).toBeNull();
    expect(screen.queryByText("patch text")).toBeNull();
    expect(request).not.toHaveBeenCalled();
  });

  it("ignores a delayed review fetch and prevents concurrent Work decisions", async () => {
    let resolve!: (value: VerifiedChangeView) => void;
    const request = vi.fn(() => new Promise<VerifiedChangeView>((done) => { resolve = done; }));
    const board = (index: number) => (
      <WorkBoard {...props} items={items} selectedWorkId={items[index].workId}
        snapshot={{ work: items[index], attempts: [] }} onApprove={vi.fn()} onCancel={vi.fn()}
        verifiedChange={null} onVerifiedChange={request} />
    );
    const ui = render(board(0));
    expect(screen.getByText("Approve completion")).toBeTruthy();
    fireEvent.click(screen.getByText("Review selected work · work-1"));
    expect(screen.queryByText("Approve completion")).toBeNull();
    expect(screen.queryByText("Cancel Work")).toBeNull();
    ui.rerender(board(1));
    await act(async () => { resolve(candidate); });
    expect(screen.getByText("Approve completion")).toBeTruthy();
    expect(screen.queryByText("patch text")).toBeNull();
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("keeps already sent mutations locked without displaying the late result in another review", async () => {
    let resolve!: (value: VerifiedChangeView) => void;
    const request = vi.fn().mockResolvedValueOnce(candidate)
      .mockImplementationOnce(() => new Promise<VerifiedChangeView>((done) => { resolve = done; }));
    const board = (index: number) => (
      <WorkBoard {...props} items={items} selectedWorkId={items[index].workId}
        snapshot={{ work: items[index], attempts: [] }} onApprove={vi.fn()}
        onVerifiedChange={request} />
    );
    const ui = render(board(0));
    fireEvent.click(screen.getByText("Apply exact candidate"));
    await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
    expect(request.mock.calls[1][0]).toBe("apply");
    ui.rerender(board(1));
    expect(screen.queryByText("Approve completion")).toBeNull();
    expect(screen.queryByText("patch text")).toBeNull();
    await act(async () => { resolve({ ...candidate, safeAction: "Applied work-1" }); });
    expect(screen.queryByText("Applied work-1")).toBeNull();
    expect(screen.getByText("Approve completion")).toBeTruthy();
  });
});
