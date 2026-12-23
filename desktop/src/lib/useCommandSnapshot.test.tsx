import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "./api";
import type { DurableRun, PersistentAgent } from "./protocol";
import { useCommandSnapshot } from "./useCommandSnapshot";

const scope = {
  sessionId: "checkout", workspace: "/service", remote: false,
  remoteConnected: false, remoteLanePresent: true,
};
const local = { connected: false, connectionState: "disconnected" as const };
const agent = {
  agentId: "atlas", sessionId: "checkout", state: "active", displayName: "Atlas",
  continuationOrdinal: 3, createdAt: "2026-11-01", updatedAt: "2026-11-02",
  model: "PRIVATE PROFILE",
} satisfies PersistentAgent;

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Command Center read projection", () => {
  it("excludes model details, prompt previews and other workspaces", async () => {
    const run = {
      ...scope, runId: "run-1", state: "running", promptPreview: "PRIVATE PROMPT",
      updatedAt: "2026-11-02",
    } as DurableRun;
    vi.spyOn(api, "persistentAgentList").mockResolvedValue([agent]);
    vi.spyOn(api, "runList").mockResolvedValue([run, { ...run, runId: "other", workspace: "/other" }]);
    const { result } = renderHook(() => useCommandSnapshot(scope, local));
    await act(async () => {});
    expect(result.current.runs.rows).toEqual([{ runId: "run-1", state: "running", updatedAt: "2026-11-02" }]);
    expect(result.current.agents.rows[0].displayName).toBe("Atlas");
    expect(JSON.stringify(result.current)).not.toContain("PRIVATE");
  });

  it("drops late responses after a runtime change and never substitutes a desktop list", async () => {
    let resolve!: (agents: PersistentAgent[]) => void;
    const list = vi.spyOn(api, "persistentAgentList").mockImplementation(() =>
      new Promise((done) => { resolve = done; }));
    const read = vi.spyOn(api, "runList").mockResolvedValue([]);
    const { result, rerender } = renderHook(({ remote }) => useCommandSnapshot(
      { ...scope, remote }, remote ? { connected: false, connectionState: "error" } : local,
    ), { initialProps: { remote: false } });
    rerender({ remote: true });
    await act(async () => { resolve([agent]); });
    expect(result.current.agents.rows).toEqual([]);
    expect(result.current.agents.message).toContain("unavailable");
    expect(list).toHaveBeenCalledOnce();
    expect(read).toHaveBeenCalledOnce();
  });
});
