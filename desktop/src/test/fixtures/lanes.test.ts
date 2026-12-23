import { describe, expect, it, vi } from "vitest";
import { deriveLaneUiState } from "../../lib/laneState";
import { LANES_BY_STATE, makeLane, makeLaneWorkspace } from "./lanes";

describe("LANES_BY_STATE", () => {
  it.each(Object.entries(LANES_BY_STATE))("%s derives to its own state", (state, { lane, signals }) => {
    expect(lane.id).toBe(`lane-${state}`);
    expect(deriveLaneUiState({ lane, ...signals })).toBe(state);
  });
});

describe("makeLaneWorkspace", () => {
  it("focuses the running Lane and names its Agent", () => {
    const workspace = makeLaneWorkspace();
    expect(workspace.activeLane?.id).toBe("lane-running");
    expect(workspace.activeScope).toMatchObject({ laneId: "lane-running", agentLabel: "Atlas" });
    expect(workspace.signalsFor("lane-running").busy).toBe(true);
  });

  it("keeps the focused Lane and its scope consistent with overrides", () => {
    const byId = makeLaneWorkspace({ activeLaneId: "lane-stale" });
    expect(byId.activeLane?.id).toBe("lane-stale");
    expect(byId.activeScope.runtimeTarget).toBe("local_service");

    const lane = makeLane({ id: "lane-custom", title: "Custom" });
    expect(makeLaneWorkspace({ activeLane: lane })).toMatchObject({
      activeLaneId: "lane-custom",
      activeScope: { laneId: "lane-custom", laneTitle: "Custom" },
    });
    expect(makeLaneWorkspace({ lanes: [lane] }).activeLaneId).toBe("lane-custom");
    expect(makeLaneWorkspace({ lanes: [] })).toMatchObject({ activeLaneId: null, activeLane: null });
    expect(makeLaneWorkspace({ activeLaneId: null }).activeLane).toBeNull();
  });

  it("merges per-Lane signals and gives unknown Lanes the defaults", () => {
    const workspace = makeLaneWorkspace({ signals: { "lane-queued": { queuedPosition: 7 } } });
    expect(workspace.signalsFor("lane-queued")).toMatchObject({
      latestRunState: "queued",
      queuedPosition: 7,
    });
    expect(workspace.signalsFor("lane-unknown").latestRunState).toBeNull();
  });

  it("rejects opening an archived Lane and passes overridden actions through", async () => {
    await expect(makeLaneWorkspace().openLane("lane-archived")).rejects.toThrow(/Restore/);
    await expect(makeLaneWorkspace().openLane("lane-ready")).resolves.toBeUndefined();

    const restoreLane = vi.fn(async () => {});
    await makeLaneWorkspace({ restoreLane }).restoreLane("lane-archived");
    expect(restoreLane).toHaveBeenCalledWith("lane-archived");
  });
});
