export interface VerifiedChangeView {
  repositoryId?: string;
  sourceRevision?: string;
  agentId?: string;
  executionHost?: string;
  allowedFiles?: string[];
  executor?: string;
  modelSelectionKey?: string;
  cliVersion?: string | null;
  cliContract?: string | null;
  limits?: {
    maxPromptBytes?: number;
    maxRounds?: number;
    maxDurationMs?: number;
    maxTotalTokens?: number;
  };
  requiredChecks?: Array<{ checkId: string; cwd: string; timeoutMs: number }>;
  checkProfileId?: string;
  checkProfileRevision?: number;
  approvalRequired?: boolean;
  readiness?: {
    ready?: boolean;
    reasons?: string[];
    workersDispatched?: number;
    providerInvocations?: number;
    platform?: string;
    mutationMode?: string;
  };
  phases?: {
    workerStopped?: boolean;
    changeProposed?: boolean;
    checksPassed?: boolean;
    humanApproved?: boolean;
    applied?: boolean;
  };
  safeAction?: string;
  workId?: string | null;
  workRevision?: number | null;
  attemptCount?: number;
  runId?: string | null;
  attemptId?: string | null;
  stopReason?: string | null;
  diffDigest?: string | null;
  candidateDigest?: string | null;
  workState?: string;
  changedPaths?: string[];
  boundedDiff?: string;
  checkResults?: Array<{
    checkId: string;
    outcome: string;
    exitCode?: number | null;
    durationMs?: number;
    outputDigest?: string;
    outputTruncated?: boolean;
  }>;
}

export function verifiedChangeReady(view: VerifiedChangeView | null | undefined): boolean {
  return (
    view?.readiness?.ready === true &&
    view.readiness.workersDispatched === 0 &&
    view.readiness.providerInvocations === 0 &&
    !view.workId
  );
}

// The service exposes boundedDiff with a sentinel, not the internal
// CandidateVerification.diff_truncated flag.
export function partialChange(view: VerifiedChangeView) {
  return /(?:^|\n)\.\.\.\[diff truncated\]\s*$/.test(view.boundedDiff ?? "");
}

export function mayDiscard(view: VerifiedChangeView) {
  return (
    !!view.workId &&
    !!view.candidateDigest &&
    Number.isSafeInteger(view.workRevision) &&
    (view.workRevision ?? -1) >= 0 &&
    !view.phases?.applied &&
    !["cancelled", "succeeded"].includes(view.workState ?? "")
  );
}

export function applicationBlock(view: VerifiedChangeView): string | null {
  if (view.candidateDigest && (!Number.isSafeInteger(view.workRevision) || (view.workRevision ?? -1) < 0))
    return "Refresh the Work revision before acting.";
  if (!mayDiscard(view)) return "No pending candidate.";
  if (partialChange(view)) return "A complete patch is required before applying.";
  if (!view.boundedDiff || !view.sourceRevision || view.sourceRevision === "unavailable") {
    return "Source revision or patch unavailable.";
  }
  if (!view.changedPaths?.length || !view.allowedFiles?.length) return "File scope is unconfirmed.";
  if (view.changedPaths.some((path) => !view.allowedFiles?.includes(path))) {
    return "The candidate changes files outside the allowed scope.";
  }
  if (!view.phases?.workerStopped || !view.phases.changeProposed)
    return "Waiting for a stopped worker and a proposed change.";
  if (
    !view.phases.checksPassed ||
    view.requiredChecks?.some(
      (check) =>
        !view.checkResults?.some(
          (result) => result.checkId === check.checkId && result.outcome === "passed",
        ),
    )
  ) {
    return "Checks are incomplete, failed or no longer current.";
  }
  if (!view.phases.humanApproved) return "Human approval is required.";
  return null;
}

export function sameCandidate(previous: VerifiedChangeView, next: VerifiedChangeView) {
  return (
    previous.workId === next.workId &&
    previous.workRevision === next.workRevision &&
    previous.candidateDigest === next.candidateDigest &&
    previous.diffDigest === next.diffDigest &&
    previous.repositoryId === next.repositoryId &&
    previous.sourceRevision === next.sourceRevision &&
    previous.boundedDiff === next.boundedDiff &&
    previous.agentId === next.agentId &&
    previous.checkProfileId === next.checkProfileId &&
    previous.checkProfileRevision === next.checkProfileRevision &&
    JSON.stringify(previous.changedPaths) === JSON.stringify(next.changedPaths) &&
    JSON.stringify(previous.allowedFiles) === JSON.stringify(next.allowedFiles)
  );
}
