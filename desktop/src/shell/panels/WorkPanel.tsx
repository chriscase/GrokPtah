import { api } from "../../lib/api";
import { workBoardScopeKey } from "../../lib/workBoardController";
import {
  runtimeConnectionLabel,
  runtimeTargetLabel,
} from "../../components/LaneContextHeader";
import { WorkBoard } from "../../components/WorkBoard";
import { RoutineBoard } from "../../components/RoutineBoard";
import type { ShellController } from "../useShellController";

export function WorkPanel({ shell }: { shell: ShellController }) {
  const {
    activeSessionId,
    setRightTab,
    workRevealRequest,
    remoteServiceStatus,
    setRemoteTargetSessionId,
    executionTarget,
    setExecutionTarget,
    remoteLanes,
    activeLane,
    activeLaneArchived,
    selectedRemoteLane,
    workBoardScope,
    routineBoard,
    selectedRoutineId,
    workBoard,
    workItems,
    selectedWorkId,
    workSnapshot,
    workError,
    workBusy,
    workTraversal,
    workScope,
    mutateWork,
    mutateRoutine,
    focusSession,
    loadRight,
    refreshRoutines,
    setDestination,
  } = shell;

  return (
    <>
      <WorkBoard
        items={workItems}
        selectedWorkId={selectedWorkId}
        revealRequest={workRevealRequest}
        snapshot={workSnapshot}
        scope={workScope}
        busy={workBusy}
        error={workError}
        traversalStatus={workTraversal}
        pagesHeld={workBoard.view.freshness === "held"}
        detailStatus={workBoard.view.detailStatus}
        detailError={workBoard.view.detailError}
        onRetryDetail={() => {
          if (selectedWorkId) void workBoard.refreshDetail(selectedWorkId);
        }}
        onLoadMore={() => void workBoard.loadMore()}
        onRetryTraversal={() => void workBoard.restart()}
        mutationsEnabled={Boolean(
          !activeLaneArchived &&
            workScope.laneId &&
            workScope.workspacePath &&
            (executionTarget !== "remote" || remoteServiceStatus.connected),
        )}
        sourceLabel={
          executionTarget === "remote"
            ? `${runtimeTargetLabel(workScope.runtimeTarget ?? undefined)} · ${runtimeConnectionLabel(workScope.runtimeConnection ?? undefined)}`
            : "Local durable store"
        }
        onRefresh={() => void workBoard.restart()}
        onSelect={(workId) => {
          workBoard.select(workId);
        }}
        onCreate={(kind, objective, priority, requiresApproval) =>
          mutateWork((sessionId, workspace, remote) =>
            remote
              ? api.remoteServiceWorkCreate(sessionId, workspace, kind, objective, priority, requiresApproval).then(() => undefined)
              : api.workCreate(sessionId, kind, objective, priority, requiresApproval).then(() => undefined),
          )}
        onAssign={(workId, assignedAgentId, expectedRevision) =>
          mutateWork((sessionId, workspace, remote) =>
            remote
              ? api.remoteServiceWorkAssign(sessionId, workspace, workId, assignedAgentId, expectedRevision).then(() => undefined)
              : api.workAssign(sessionId, workId, assignedAgentId, expectedRevision).then(() => undefined),
          )}
        onRetry={(workId, reason, expectedRevision) =>
          mutateWork((sessionId, workspace, remote) =>
            remote
              ? api.remoteServiceWorkRetry(sessionId, workspace, workId, reason, expectedRevision).then(() => undefined)
              : api.workRetry(sessionId, workId, reason, expectedRevision).then(() => undefined),
          )}
        onApprove={(workId, note, expectedRevision) =>
          mutateWork((sessionId, workspace, remote) =>
            remote
              ? api.remoteServiceWorkApprove(sessionId, workspace, workId, note, expectedRevision).then(() => undefined)
              : api.workApprove(sessionId, workId, note, expectedRevision).then(() => undefined),
          )}
        onCancel={(workId, reason, expectedRevision) =>
          mutateWork((sessionId, workspace, remote) =>
            remote
              ? api.remoteServiceWorkCancel(sessionId, workspace, workId, reason, expectedRevision).then(() => undefined)
              : api.workCancel(sessionId, workId, reason, expectedRevision).then(() => undefined),
          )}
        onOpenLane={(sessionId) => {
          if (remoteLanes.some((lane) => lane.id === sessionId)) {
            setRemoteTargetSessionId(sessionId);
            setExecutionTarget("remote");
            return;
          }
          setDestination("work");
          focusSession(sessionId);
        }}
        onOpenRun={() => {
          setRightTab("tasks");
          void loadRight("tasks");
        }}
        onVerifiedChange={async (action, input) => {
          const lane =
            executionTarget === "remote" && selectedRemoteLane ? selectedRemoteLane : activeLane;
          const sessionId = lane?.session_id ?? activeSessionId;
          if (!sessionId) throw new Error("Select a Build Lane first");
          if (executionTarget === "remote") {
            throw new Error("Verified change assignment starts on the local host");
          }
          if (action === "status") {
            if (!input.workId) throw new Error("Refresh review needs a started assignment");
            return api.verifiedChangeStatus(sessionId, input.workId);
          }
          if (action === "apply" || action === "discard") {
            if (!input.workId || !input.candidateDigest) {
              throw new Error("Apply and discard need the exact candidate digest");
            }
            const revision = input.expectedRevision;
            if (revision === undefined || !Number.isSafeInteger(revision) || revision < 0) {
              throw new Error("Refresh the Work revision before acting");
            }
            const call = action === "apply" ? api.verifiedChangeApply : api.verifiedChangeDiscard;
            return call(sessionId, input.workId, input.candidateDigest, revision);
          }
          const call = action === "start" ? api.verifiedChangeStart : api.verifiedChangePrepare;
          return call(
            sessionId,
            input.agentId,
            input.objective,
            input.allowedFiles,
            input.checkProfileId,
          );
        }}
      />
      <RoutineBoard
        key={workBoardScopeKey(workBoardScope)}
        items={routineBoard.view.items}
        selectedRoutineId={selectedRoutineId}
        snapshot={routineBoard.view.snapshot}
        busy={routineBoard.view.busy}
        error={routineBoard.view.error}
        defaultAgentId={workScope.agentLabel ?? ""}
        mutationsEnabled={Boolean(
          !activeLaneArchived &&
            workBoardScope.sessionId &&
            workBoardScope.workspace &&
            workBoardScope.remoteLanePresent &&
            (executionTarget !== "remote" || remoteServiceStatus.connected),
        )}
        onRefresh={() => void refreshRoutines()}
        onSelect={routineBoard.select}
        onCreate={(name, agentId, objective) =>
          mutateRoutine((sessionId, workspace, remote) =>
            remote
              ? api.remoteServiceRoutineCreate(sessionId, workspace, name, agentId, objective).then(() => undefined)
              : api.routineCreate(sessionId, name, agentId, objective).then(() => undefined),
          )
        }
        onSetLifecycle={(routineId, lifecycle, expectedRevision) =>
          mutateRoutine((sessionId, workspace, remote) =>
            remote
              ? api
                  .remoteServiceRoutineSetLifecycle(
                    sessionId,
                    workspace,
                    routineId,
                    lifecycle,
                    expectedRevision,
                  )
                  .then(() => undefined)
              : api
                  .routineSetLifecycle(sessionId, routineId, lifecycle, expectedRevision)
                  .then(() => undefined),
          )
        }
        onFire={(routineId) =>
          mutateRoutine((sessionId, workspace, remote) =>
            remote
              ? api.remoteServiceRoutineFire(sessionId, workspace, routineId).then(() => undefined)
              : api.routineFire(sessionId, routineId).then(() => undefined),
          )
        }
      />
    </>
  );
}
