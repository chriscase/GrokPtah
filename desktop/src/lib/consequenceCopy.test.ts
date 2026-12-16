import { describe, expect, it } from "vitest";
import { archiveLaneCopy, restoreLaneCopy, retireAgentCopy } from "./consequenceCopy";

const history = "The transcript, Runs, checkpoints, approvals, evidence and Agent attribution.";

describe("archiveLaneCopy", () => {
  it("names a single Lane and explains how to undo Archive without losing work", () => {
    const copy = archiveLaneCopy({ laneTitles: ["Draft plan"] });
    expect(copy.title).toBe("Archive Lane “Draft plan”?");
    expect(copy.confirmLabel).toBe("Archive Lane");
    expect(copy.tone).toBe("default");
    expect(copy.consequences).toContain("This Lane leaves the Active list.");
    expect(copy.consequences).toContain("No Agent is affected.");
    expect(copy.consequences.join(" ")).toMatch(/Inspect.*Restore to undo Archive before starting or resuming/);
    expect(copy.preserved).toEqual([history, "No Workspace files or worktrees are deleted."]);
  });

  it.each([
    [2, "“A” and “B”"],
    [5, "“A”, “B”, “C”, “D”, and “E”"],
    [6, "“A”, “B”, “C”, “D”, “E”, and 1 more"],
    [8, "“A”, “B”, “C”, “D”, “E”, and 3 more"],
  ] as const)("limits the preview to five titles when archiving %i Lanes", (count, preview) => {
    const copy = archiveLaneCopy({ laneTitles: [..."ABCDEFGH"].slice(0, count) });
    expect(copy.title).toBe(`Archive ${count} Lanes?`);
    expect(copy.confirmLabel).toBe("Archive Lanes");
    expect(copy.tone).toBe("default");
    expect(copy.consequences).toContain(`${preview} leave the Active list.`);
    expect(copy.consequences).toContain("Only Lanes are affected. Agents stay unchanged.");
    expect(copy.consequences.join(" ")).toMatch(/Restore to undo Archive/);
    expect(copy.preserved).toEqual([history, "No Workspace files or worktrees are deleted."]);
  });

  it("requires an explicit selection", () => {
    expect(() => archiveLaneCopy({ laneTitles: [] })).toThrow(RangeError);
  });
});

it("Restore returns only the named Lane to Active without starting, resuming or approving work", () => {
  const copy = restoreLaneCopy({ laneTitle: "Draft plan" });
  expect(copy.title).toBe("Restore Lane “Draft plan”?");
  expect(copy.confirmLabel).toBe("Restore Lane");
  expect(copy.tone).toBe("default");
  expect(copy.consequences).toEqual([
    "This Lane returns to the Active list.",
    "No Run starts or resumes automatically. Approvals still require your decision.",
  ]);
  expect(copy.preserved).toEqual([history, "Workspace files and worktrees stay unchanged."]);
});

describe("retireAgentCopy", () => {
  it("marks Retire as proposed even when eligible and distinguishes it from Archive", () => {
    const copy = retireAgentCopy({ agentName: "Ada", activeRunCount: 0, liveApprovalCount: 0 });
    expect(copy.title).toBe("Retire Agent “Ada”?");
    expect(copy.confirmLabel).toBe("Retire Agent");
    expect(copy.tone).toBe("danger");
    expect(copy.proposedNotice).toMatch(/unavailable until.*Agent lifecycle field/);
    expect(copy.consequences).toContain("Retire prevents new Lanes and Runs for this Agent.");
    expect(copy.consequences.join(" ")).toMatch(/Archive removes Lanes.*Retire leaves each Lane/);
    expect(copy.preserved).toContain("Nothing is archived, deleted, moved, reassigned or rewritten.");
    expect(copy.blockedReason).toBeNull();
  });

  it.each([
    [1, 0, "Cancel or wait for 1 running Run first."],
    [0, 1, "Resolve 1 approval first."],
    [0, 2, "Resolve 2 approvals first."],
    [2, 3, "Cancel or wait for 2 running Runs and resolve 3 approvals first."],
    [1, 1, "Cancel or wait for 1 running Run and resolve 1 approval first."],
  ] as const)("explains the blockers for %i Runs and %i approvals", (activeRunCount, liveApprovalCount, reason) => {
    const copy = retireAgentCopy({ agentName: "Ada", activeRunCount, liveApprovalCount });
    expect(copy.blockedReason).toBe(reason);
    expect(copy.proposedNotice).toBeTruthy();
  });
});
