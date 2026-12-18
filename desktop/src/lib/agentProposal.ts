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

export const maxDraftBytes = 16 * 1024;
export const excludedActions = ["file changes", "shell", "merge or deploy", "external messages", "durable memory"];

export type Evidence = {
  format: "reviewed-evidence";
  version: 1;
  enabled: false;
  requestId: string;
  caseRef: string;
  question: string;
  observation: string;
  uncertainty: string;
  expectedCheck: string;
};

export function initialDraft(job: Job, target: string) {
  const template = jobTemplates[job];
  return {
    job, target, name: template.name, objective: template.objective, reads: template.reads,
    folder: ".", schedule: template.schedule, time: "09:00", minutes: "10", tokens: "8000",
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    evidence: undefined as Evidence | undefined,
  };
}
export type ProposalDraft = ReturnType<typeof initialDraft>;

// Reject common credential forms, including in imported text. This is a
// heuristic. Reviewers must still check the exact export before sharing it.
const looksSensitive = /-----BEGIN [^-]*PRIVATE KEY-----|\bbearer\s+\S+|\b(?:authorization|password|passwd|cookie|api[_ -]?key|[\w-]*token|[\w-]*secret[\w-]*)\s*["']?\s*[:=]|(?:^|[^a-z0-9])(?:sk-|xai-|github_pat_|gh[pousr]_|AKIA|xox[baprs]-|glpat-|AIza)\S+|[a-z]+:\/\/[^\s/]*@|[a-z0-9_+/=-]{48,}/i;

function plain(value: unknown, max: number, multiline = false): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= max &&
    value === value.trim() &&
    !/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u.test(multiline ? value.replaceAll("\n", "") : value);
}

function sensitive(value: string) {
  return looksSensitive.test(value.normalize("NFKC"));
}

function fields(value: unknown, keys: string[]): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

// Mirror the handoff's static exclusions. The desktop never receives the
// source case and cannot check a summary against the original material.
const likelyRawData = /\b[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\b|\b(?:\d{1,3}\.){3}\d{1,3}\b|\S+@\S+|[\\/]|\b\d{2}:\d{2}:\d{2}\b|\b\w+\.(?:log|internal|local|corp)\b/i;

function validEvidence(data: unknown): data is Evidence {
  return fields(data, ["format", "version", "enabled", "requestId", "caseRef", "question",
    "observation", "uncertainty", "expectedCheck"]) &&
    data.format === "reviewed-evidence" && data.version === 1 && data.enabled === false &&
    plain(data.requestId, 36) && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(data.requestId) &&
    plain(data.caseRef, 64) && /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(data.caseRef) &&
    plain(data.question, 500, true) && plain(data.observation, 1200, true) &&
    plain(data.uncertainty, 400, true) && plain(data.expectedCheck, 500, true) &&
    ![data.caseRef, data.question, data.observation, data.uncertainty, data.expectedCheck].some(
      (part) => sensitive(part) || likelyRawData.test(part.normalize("NFKC")),
    );
}

function validTimeZone(value: string) {
  if (!plain(value, 80) || sensitive(value)) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export function reviewProposal(draft: ProposalDraft, targets: ProposalTarget[]) {
  const target = targets.find((item) => item.key === draft.target);
  const name = draft.name.trim();
  const objective = draft.objective.trim();
  const folder = draft.folder.trim();
  const minutes = Number(draft.minutes);
  const tokens = Number(draft.tokens);
  const manual = draft.schedule === "manual";
  if (!target) return { error: "Choose an available Build Lane before review." };
  if (!plain(name, 64) || !plain(objective, 2000, true)) {
    return { error: "Enter a name and instructions in plain text." };
  }
  if ([name, objective, folder, target.lane].some(sensitive)) {
    return { error: "Remove possible credentials before reviewing or exporting." };
  }
  if (!plain(target.lane, 128) || !/^[A-Za-z0-9._-]+$/.test(target.lane)) {
    return { error: "The Lane identifier cannot be exported safely." };
  }
  if (folder !== "." && (!/^[\p{L}\p{N} _./-]{1,180}$/u.test(folder) ||
      folder.split("/").some((part) => !part.trim() || [".", ".."].includes(part.trim())))) {
    return { error: "Use a relative folder like docs or src/api, or . for the selected workspace." };
  }
  if (!draft.reads.length || new Set(draft.reads).size !== draft.reads.length ||
      draft.reads.some((r) => !Object.hasOwn(readOptions, r))) {
    return { error: "Select at least one proposed read capability." };
  }
  if (!["manual", "daily", "weekdays"].includes(draft.schedule) ||
      (!manual && (!/^([01]\d|2[0-3]):[0-5]\d$/.test(draft.time) || !validTimeZone(draft.timeZone)))) {
    return { error: "Choose a valid schedule, time and time zone." };
  }
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 60 ||
      !Number.isInteger(tokens) || tokens < 1 || tokens > 100000) {
    return { error: "Use 1–60 whole minutes and 1–100,000 whole tokens." };
  }
  if (draft.evidence !== undefined && !validEvidence(draft.evidence)) {
    return { error: "Remove invalid evidence or possible credentials." };
  }
  const proposal = {
    format: "desktop-agent-proposal", version: draft.evidence ? 2 : 1, status: "draft", enabled: false,
    name, objective, target: { runtime: target.runtime, laneId: target.lane, relativeFolder: folder },
    requestedReads: draft.reads.map((id) => readOptions[id]),
    exclusions: excludedActions,
    requestedSchedule: manual ? { cadence: "manual" } :
      { cadence: draft.schedule, time: draft.time, timeZone: draft.timeZone },
    requestedLimits: { minutes, totalTokens: tokens },
    delivery: "operator review", model: "unassigned", hostValidation: "required",
    ...(draft.evidence ? { evidence: draft.evidence } : {}),
  };
  const json = JSON.stringify(proposal, null, 2);
  if (new TextEncoder().encode(json).length > maxDraftBytes) {
    return { error: "Shorten the instructions to keep the export within 16 KiB." };
  }
  return { json, proposal };
}

export function checkRequest(
  draft: ProposalDraft,
  targets: ProposalTarget[],
  action: string,
  minutes: number,
  tokens: number,
) {
  if (excludedActions.includes(action)) return "Excluded by design. Instructions cannot grant this action.";
  if (!Object.hasOwn(readOptions, action) || !draft.reads.includes(action as Read)) {
    return "Outside requested reads. Select the capability to include it.";
  }
  const result = reviewProposal(draft, targets);
  if (!result.proposal) return result.error;
  if (![minutes, tokens].every((n) => Number.isSafeInteger(n) && n > 0)) return "Enter positive whole numbers.";
  if (minutes > result.proposal.requestedLimits.minutes) return "Exceeds the proposed time limit.";
  if (tokens > result.proposal.requestedLimits.totalTokens) return "Exceeds the proposed token limit.";
  return "Within the proposed reads and limits. No permission granted.";
}

// JSON.parse silently accepts duplicate keys. Count members outside string
// literals before and after parsing to reject ambiguous objects at any depth.
function memberCount(text: string) {
  const structure = text.replace(/"(?:\\.|[^"\\])*"/gs, "");
  return structure.split(":").length - 1;
}

function decodeProposal(data: unknown): ProposalDraft | undefined {
  const v2 = !!data && typeof data === "object" && "version" in data && data.version === 2;
  if (!fields(data, ["format", "version", "enabled", "status", "name", "objective", "target",
    "requestedReads", "exclusions", "requestedSchedule", "requestedLimits", "delivery", "model",
    "hostValidation", ...(v2 ? ["evidence"] : [])])) return;
  if (data.format !== "desktop-agent-proposal" || (!v2 && data.version !== 1) ||
      data.enabled !== false || data.status !== "draft" || data.delivery !== "operator review" ||
      data.model !== "unassigned" || data.hostValidation !== "required" ||
      JSON.stringify(data.exclusions) !== JSON.stringify(excludedActions)) return;

  const { target, requestedSchedule: schedule, requestedLimits: limits } = data;
  if (!fields(target, ["runtime", "laneId", "relativeFolder"]) ||
      (target.runtime !== "service" && target.runtime !== "desktop") ||
      !plain(target.laneId, 128) || !plain(target.relativeFolder, 180) ||
      !fields(limits, ["minutes", "totalTokens"]) || !Number.isSafeInteger(limits.minutes) ||
      !Number.isSafeInteger(limits.totalTokens) || !plain(data.name, 64) || !plain(data.objective, 2000, true) ||
      !Array.isArray(data.requestedReads) || data.requestedReads.length > Object.keys(readOptions).length) return;
  const draft = initialDraft("custom", "");
  draft.name = data.name;
  draft.objective = data.objective;
  draft.minutes = String(limits.minutes);
  draft.tokens = String(limits.totalTokens);
  draft.folder = target.relativeFolder;
  const options = Object.keys(readOptions) as Read[];
  draft.reads = [];
  for (const label of data.requestedReads) {
    const read = options.find((key) => readOptions[key] === label);
    if (!read) return;
    draft.reads.push(read);
  }
  if (fields(schedule, ["cadence", "time", "timeZone"])) {
    if ((schedule.cadence !== "daily" && schedule.cadence !== "weekdays") ||
        !plain(schedule.time, 5) || !plain(schedule.timeZone, 80)) return;
    draft.schedule = schedule.cadence;
    draft.time = schedule.time;
    draft.timeZone = schedule.timeZone;
  } else if (!fields(schedule, ["cadence"]) || schedule.cadence !== "manual") return;
  if (v2) {
    if (!validEvidence(data.evidence)) return;
    draft.evidence = data.evidence;
  }

  // Validate the old identifier against export constraints without resolving it
  // or returning it to the editor. A new operator target is always mandatory.
  const prior: ProposalTarget = {
    key: "validation", runtime: target.runtime, lane: target.laneId, title: "", workspace: "",
  };
  if (!reviewProposal({ ...draft, target: prior.key }, [prior]).proposal) return;
  if (draft.evidence) draft.reads = [];
  return draft;
}

export function parseDraftFile(text: string): ProposalDraft | undefined {
  if (new TextEncoder().encode(text).length > maxDraftBytes) return;
  try {
    const data: unknown = JSON.parse(text);
    if (memberCount(text) !== memberCount(JSON.stringify(data))) return;
    if (validEvidence(data)) return { ...initialDraft("custom", ""), evidence: data };
    return decodeProposal(data);
  } catch {
    // Parser errors may quote sensitive content. Never render them.
    return;
  }
}
