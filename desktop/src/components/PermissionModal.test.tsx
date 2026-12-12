import { describe, expect, it, vi, afterEach } from "vitest";
import { cleanup, render, screen, fireEvent, waitFor } from "@testing-library/react";
import { useState } from "react";
import { PermissionModal } from "./PermissionModal";
import {
  dequeuePermission,
  enqueuePermission,
  headPermission,
} from "../lib/permissionQueue";
import type { PermissionRequest } from "../lib/protocol";
import type { DenyHistoryEntry } from "../lib/denyHistory";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function makeReq(
  id: string,
  session_id: string,
  tool = "run_terminal_cmd",
  detail: Record<string, unknown> = {},
): PermissionRequest {
  return {
    id,
    session_id,
    tool_name: tool,
    summary: `Allow ${tool} on ${session_id}?`,
    detail: { session_id, ...detail },
  };
}

/**
 * Stand-in for App's queue + modal: shows head, answers target request.session_id.
 */
function PermissionHarness({
  initial,
  focusedSessionId,
  onAnswer,
  denyHistory = [],
}: {
  initial: PermissionRequest[];
  focusedSessionId: string;
  onAnswer: (requestId: string, decision: string, sessionId: string) => void;
  denyHistory?: DenyHistoryEntry[];
}) {
  const [queue, setQueue] = useState(initial);
  const head = headPermission(queue);
  if (!head) return <div data-testid="no-permission">none</div>;
  return (
    <PermissionModal
      request={head}
      queuedBehind={Math.max(0, queue.length - 1)}
      fallbackSessionId={focusedSessionId}
      denyHistory={denyHistory}
      onRespond={async (requestId, decision, sessionId) => {
        onAnswer(requestId, decision, sessionId);
        setQueue((q) => dequeuePermission(q, requestId));
      }}
    />
  );
}

describe("PermissionModal (#141)", () => {
  it("answers a permission for a non-focused session (not the focused tab)", async () => {
    const answers: Array<{ requestId: string; decision: string; sessionId: string }> =
      [];
    const background = makeReq("req-bg", "session-background-aaaa");
    render(
      <PermissionHarness
        initial={[background]}
        focusedSessionId="session-focused-bbbb"
        onAnswer={(requestId, decision, sessionId) =>
          answers.push({ requestId, decision, sessionId })
        }
      />,
    );

    expect(screen.getByTestId("permission-modal")).toHaveAttribute(
      "data-session-id",
      "session-background-aaaa",
    );
    expect(screen.getByTestId("permission-session").textContent).toContain(
      "session-",
    );

    fireEvent.click(screen.getByTestId("permission-allow"));
    await waitFor(() => expect(answers).toHaveLength(1));
    expect(answers[0]).toEqual({
      requestId: "req-bg",
      decision: "allow",
      sessionId: "session-background-aaaa",
    });
    // Must NOT use the focused session.
    expect(answers[0].sessionId).not.toBe("session-focused-bbbb");
  });

  it("shows the owning Lane scope instead of relying on focused-tab context", () => {
    render(
      <PermissionModal
        request={makeReq("req-scoped", "session-background-aaaa")}
        scope={{
          laneId: "session-background-aaaa",
          laneTitle: "Background migration",
          agentLabel: "Release Warden",
          runtimeTarget: "local_service",
          runtimeConnection: "connected",
          workspacePath: "/srv/grokptah/project",
          runLabel: "Permission requested",
        }}
        onRespond={vi.fn()}
      />,
    );

    const scope = screen.getByRole("group", { name: "Lane scope" });
    expect(scope).toHaveTextContent("Lane Background migration");
    expect(scope).toHaveTextContent("Agent Release Warden");
    expect(scope).toHaveTextContent("Runtime Local service / VM · Connected");
    expect(scope).toHaveTextContent("Workspace srv / grokptah / project");
    expect(scope).toHaveTextContent("Run Permission requested");
  });

  it("surfaces two concurrent permission requests in order", async () => {
    const answers: Array<{ requestId: string; sessionId: string }> = [];
    let q = enqueuePermission([], makeReq("r1", "sess-1", "write_file"));
    q = enqueuePermission(q, makeReq("r2", "sess-2", "run_terminal_cmd"));

    render(
      <PermissionHarness
        initial={q}
        focusedSessionId="sess-focused"
        onAnswer={(requestId, _d, sessionId) =>
          answers.push({ requestId, sessionId })
        }
      />,
    );

    expect(screen.getByTestId("permission-queue-hint").textContent).toMatch(
      /\+1 more waiting/,
    );
    expect(screen.getByTestId("permission-tool").textContent).toBe("write_file");
    expect(screen.getByTestId("permission-modal")).toHaveAttribute(
      "data-request-id",
      "r1",
    );

    fireEvent.click(screen.getByTestId("permission-deny"));
    await waitFor(() => {
      const modal = screen.getByTestId("permission-modal");
      expect(modal).toHaveAttribute("data-request-id", "r2");
    });
    expect(answers).toEqual([{ requestId: "r1", sessionId: "sess-1" }]);
    expect(screen.getByTestId("permission-tool").textContent).toBe(
      "run_terminal_cmd",
    );
    // Second modal should not show queue hint when only one left.
    expect(screen.queryByTestId("permission-queue-hint")).toBeNull();

    fireEvent.click(screen.getByTestId("permission-allow"));
    await waitFor(() => {
      expect(answers).toHaveLength(2);
      expect(screen.queryByTestId("permission-modal")).toBeNull();
    });
    expect(answers).toEqual([
      { requestId: "r1", sessionId: "sess-1" },
      { requestId: "r2", sessionId: "sess-2" },
    ]);
  });

  it("shows exec-risk reason and deny history (#175)", () => {
    const history: DenyHistoryEntry[] = [
      {
        at: Date.now(),
        tool_name: "run_terminal_cmd",
        summary: "Allow shell: rm -rf /",
        session_id: "sess-1",
        risk: "high-risk shell pattern",
        risk_tier: "deny",
      },
    ];
    render(
      <PermissionHarness
        initial={[
          makeReq("r-risk", "sess-1", "run_terminal_cmd", {
            risk: "nested shell -c (opaque script)",
            risk_tier: "ask",
          }),
        ]}
        focusedSessionId="sess-1"
        onAnswer={() => {}}
        denyHistory={history}
      />,
    );
    expect(screen.getByTestId("permission-risk").textContent).toMatch(
      /nested shell/,
    );
    expect(screen.getByTestId("permission-deny-history")).toBeTruthy();
    expect(
      screen.getByTestId("permission-deny-history-item").textContent,
    ).toMatch(/run_terminal_cmd/);
  });
});

describe("Approval safety", () => {
  it("locks decisions until the queued request changes", () => {
    const onRespond = vi.fn(() => new Promise<void>(() => {}));
    const view = render(<PermissionModal request={makeReq("a", "s1")} onRespond={onRespond} />);
    fireEvent.click(screen.getByTestId("permission-allow"));
    fireEvent.click(screen.getByTestId("permission-allow"));
    fireEvent.click(screen.getByTestId("permission-deny"));
    expect(onRespond).toHaveBeenCalledTimes(1);
    view.rerender(<PermissionModal request={makeReq("b", "s2")} onRespond={onRespond} />);
    expect(screen.getByTestId("permission-deny")).not.toBeDisabled();
    fireEvent.click(screen.getByTestId("permission-deny"));
    expect(onRespond).toHaveBeenLastCalledWith("b", "deny", "s2");
  });

  it("blocks grants when the visible Lane disagrees with the request", () => {
    const onRespond = vi.fn();
    render(
      <PermissionModal
        request={makeReq("a", "s1")}
        scope={{ laneId: "s2" }}
        onRespond={onRespond}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(/owning session/);
    expect(screen.getByTestId("permission-allow")).toBeDisabled();
    expect(screen.queryByTestId("permission-always")).toBeNull();
    fireEvent.click(screen.getByTestId("permission-deny"));
    expect(onRespond).toHaveBeenCalledWith("a", "deny", "s1");
  });

  it("permits retry after a failed delivery without exposing the raw error", async () => {
    const onRespond = vi.fn().mockRejectedValue(new Error("private connection details"));
    render(<PermissionModal request={makeReq("a", "s1")} onRespond={onRespond} />);
    fireEvent.click(screen.getByTestId("permission-allow"));
    expect(await screen.findByRole("alert")).toHaveTextContent(/No confirmation/);
    expect(screen.queryByText(/private connection details/)).toBeNull();
    expect(screen.getByTestId("permission-deny")).not.toBeDisabled();
  });
});
