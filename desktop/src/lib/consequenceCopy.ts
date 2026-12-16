export interface ConsequenceCopy {
  title: string;
  consequences: string[];
  preserved: string[];
  confirmLabel: string;
  tone: "default" | "danger";
  proposedNotice?: string;
}

const laneHistory = "The transcript, Runs, checkpoints, approvals, evidence and Agent attribution.";

export function archiveLaneCopy({ laneTitles }: { laneTitles: string[] }): ConsequenceCopy {
  const count = laneTitles.length;
  if (count === 0) throw new RangeError("Archive requires at least one Lane.");

  const bulk = count > 1;
  const titles = laneTitles.slice(0, 5).map((title) => `“${title}”`);
  if (count > 5) titles.push(`${count - 5} more`);

  return {
    title: bulk ? `Archive ${count} Lanes?` : `Archive Lane ${titles[0]}?`,
    consequences: [
      bulk
        ? `${new Intl.ListFormat("en").format(titles)} leave the Active list.`
        : "This Lane leaves the Active list.",
      bulk ? "Only Lanes are affected. Agents stay unchanged." : "No Agent is affected.",
      "You can Inspect archived Lanes. Use Restore to undo Archive before starting or resuming work.",
    ],
    preserved: [laneHistory, "No Workspace files or worktrees are deleted."],
    confirmLabel: bulk ? "Archive Lanes" : "Archive Lane",
    tone: "default",
  };
}

export function restoreLaneCopy({ laneTitle }: { laneTitle: string }): ConsequenceCopy {
  return {
    title: `Restore Lane “${laneTitle}”?`,
    consequences: [
      "This Lane returns to the Active list.",
      "No Run starts or resumes automatically. Approvals still require your decision.",
    ],
    preserved: [laneHistory, "Workspace files and worktrees stay unchanged."],
    confirmLabel: "Restore Lane",
    tone: "default",
  };
}

export function retireAgentCopy({
  agentName,
  activeRunCount,
  liveApprovalCount,
}: {
  agentName: string;
  activeRunCount: number;
  liveApprovalCount: number;
}): ConsequenceCopy & { blockedReason: string | null } {
  const runs =
    activeRunCount > 0
      ? `Cancel or wait for ${activeRunCount} running ${activeRunCount === 1 ? "Run" : "Runs"}`
      : "";
  const approvals =
    liveApprovalCount > 0
      ? `${runs ? "resolve" : "Resolve"} ${liveApprovalCount} ${liveApprovalCount === 1 ? "approval" : "approvals"}`
      : "";
  const steps = [runs, approvals].filter(Boolean).join(" and ");

  return {
    title: `Retire Agent “${agentName}”?`,
    proposedNotice: "Retire is unavailable until the Runtime implements the Agent lifecycle field.",
    consequences: [
      "Retire prevents new Lanes and Runs for this Agent.",
      "Archive removes Lanes from the Active list. Retire leaves each Lane in its current list.",
    ],
    preserved: [
      "All Lanes, Runs, checkpoints, transcripts and memory records.",
      "Nothing is archived, deleted, moved, reassigned or rewritten.",
    ],
    confirmLabel: "Retire Agent",
    tone: "danger",
    blockedReason: steps ? `${steps} first.` : null,
  };
}
