import type { SessionTab } from "./protocol";
import type { WorkBoardScope } from "./workBoardController";

export const readOptions = {
  notes: "Read project notes",
  changes: "Read proposed changes",
  source: "Read source files",
  checks: "Read saved test results",
};
type Read = keyof typeof readOptions;

export const jobTemplates = {
  brief: {
    title: "Daily brief", name: "Nova", reads: ["notes"] as Read[],
    objective: "Summarize new project notes each morning. Cite the supporting documents, flag unresolved questions and list today's priorities.",
    schedule: "weekdays",
  },
  review: {
    title: "Code review", name: "Scout", reads: ["changes", "source", "checks"] as Read[],
    objective: "Review the proposed changes and saved test results. Prioritize correctness issues, cite file locations and suggest tests. Never edit files or merge.",
    schedule: "manual",
  },
  custom: {
    title: "Custom", name: "", reads: [] as Read[], objective: "", schedule: "manual",
  },
};
export type Job = keyof typeof jobTemplates;
export type ProposalTarget = {
  key: string;
  runtime: "desktop" | "service";
  lane: string;
  title: string;
  workspace: string;
};

// Keep workspace paths and display labels in the UI. Never include provider
// profiles, endpoint URLs, transcripts, connection objects or private policies.
export function proposalTargets(
  scope: WorkBoardScope,
  tabs: SessionTab[],
  archived: ReadonlySet<string>,
  blockedId?: string,
  remoteTitle?: string | null,
): ProposalTarget[] {
  if (scope.remote) {
    if (!scope.remoteLanePresent || !scope.remoteConnected || !scope.workspace || !scope.sessionId) return [];
    return [{
      key: JSON.stringify(["service", scope.sessionId, scope.workspace]),
      runtime: "service", lane: scope.sessionId, title: remoteTitle || "Service Lane", workspace: scope.workspace,
    }];
  }
  return tabs.flatMap((tab): ProposalTarget[] => {
    const workspace = (tab.id === scope.sessionId ? scope.workspace : null) || tab.cwd;
    if (!workspace || tab.kind !== "build" || archived.has(tab.id) || blockedId === tab.id ||
        (tab.workspaceStatus && tab.workspaceStatus !== "ready")) return [];
    return [{
      key: JSON.stringify(["desktop", tab.id, workspace]),
      runtime: "desktop", lane: tab.id, title: tab.title, workspace,
    }];
  });
}

export function initialDraft(job: Job, target: string) {
  const template = jobTemplates[job];
  return {
    job, target, name: template.name, objective: template.objective, reads: template.reads,
    folder: ".", schedule: template.schedule, time: "09:00", minutes: "10", tokens: "8000",
  };
}
export type ProposalDraft = ReturnType<typeof initialDraft>;

// Free text still needs human review. Reject common credential forms before
// generating any export, including when pasted into the project subfolder.
const looksSensitive = /-----BEGIN [^-]*PRIVATE KEY-----|\bbearer\s+\S+|\b(?:authorization|password|passwd|cookie|api[_ -]?key|[\w-]*token|[\w-]*secret[\w-]*)\s*["']?\s*[:=]|(?:^|[^a-z0-9])(?:sk-|xai-|github_pat_|gh[pousr]_|AKIA|xox[baprs]-)\S+|[a-z]+:\/\/[^\s/]*@|[a-z0-9_+/=-]{48,}/i;

export function reviewProposal(draft: ProposalDraft, targets: ProposalTarget[]) {
  const target = targets.find((item) => item.key === draft.target);
  const name = draft.name.trim();
  const objective = draft.objective.trim();
  const folder = draft.folder.trim();
  const minutes = Number(draft.minutes);
  const tokens = Number(draft.tokens);
  const manual = draft.schedule === "manual";
  if (!target) return { error: "Choose an available Build Lane before review." };
  if (!name || name.length > 64 || !objective || objective.length > 2000) {
    return { error: "Enter a name and instructions for the job." };
  }
  if ([name, objective, folder, target.lane].some((value) => looksSensitive.test(value))) {
    return { error: "Remove possible credentials before reviewing or exporting." };
  }
  if (folder !== "." && (!/^[\p{L}\p{N} _./-]{1,180}$/u.test(folder) ||
      folder.split("/").some((part) => !part.trim() || [".", ".."].includes(part.trim())))) {
    return { error: "Use a relative folder like docs or src/api, or . for the selected workspace." };
  }
  if (!draft.reads.length || draft.reads.some((r) => !Object.prototype.hasOwnProperty.call(readOptions, r))) {
    return { error: "Select at least one proposed read capability." };
  }
  if (!["manual", "daily", "weekdays"].includes(draft.schedule) ||
      (!manual && !/^([01]\d|2[0-3]):[0-5]\d$/.test(draft.time))) {
    return { error: "Choose a valid schedule and time." };
  }
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 60 ||
      !Number.isInteger(tokens) || tokens < 1 || tokens > 100000) {
    return { error: "Use 1–60 whole minutes and 1–100,000 whole tokens." };
  }
  const proposal = {
    format: "desktop-agent-proposal", version: 1, status: "draft", enabled: false,
    name, objective, target: { runtime: target.runtime, laneId: target.lane, relativeFolder: folder },
    requestedReads: draft.reads.map((id) => readOptions[id]),
    exclusions: ["file changes", "shell", "merge or deploy", "external messages", "durable memory"],
    requestedSchedule: manual ? { cadence: "manual" } :
      { cadence: draft.schedule, time: draft.time, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone },
    requestedLimits: { minutes, totalTokens: tokens },
    delivery: "operator review", model: "unassigned", hostValidation: "required",
  };
  return { json: JSON.stringify(proposal, null, 2), proposal };
}
