import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from "react";
import { api } from "./api";
import { sameRoutine } from "./routineView";
import { createLatestRequestGuard } from "./latestRequest";
import type { DurableRoutine, RemoteRoutineSnapshot } from "./protocol";
import { workBoardScopeKey, type WorkBoardScope } from "./workBoardController";

type RoutineView = {
  items: DurableRoutine[];
  selectedId: string | null;
  snapshot: RemoteRoutineSnapshot | null;
  error: string | null;
  busy: boolean;
};

const empty: RoutineView = {
  items: [],
  selectedId: null,
  snapshot: null,
  error: null,
  busy: false,
};

/** Only a current Work list may select a routine or supply its action target. */
export function useWorkRoutines(scope: WorkBoardScope, enabled: boolean, readDetail = true) {
  const { sessionId, workspace, remote, remoteConnected, remoteLanePresent } = scope;
  const available =
    enabled && sessionId && (!remote || (remoteConnected && remoteLanePresent && workspace));
  const key = available ? workBoardScopeKey(scope) : null;
  // A fresh owner on every scope transition also fences late reads after A → B → A.
  const owner = useMemo(
    () => ({
      list: createLatestRequestGuard(),
      detail: createLatestRequestGuard(),
      pendingDetail: null as string | null,
    }),
    [key],
  );
  const [state, setState] = useState({ owner, view: empty });
  const view = state.owner === owner ? state.view : empty;
  useLayoutEffect(() => {
    setState({ owner, view: empty });
  }, [owner]);
  const update = useCallback(
    (change: (view: RoutineView) => Partial<RoutineView>) => {
      setState((current) =>
        current.owner === owner
          ? { owner, view: { ...current.view, ...change(current.view) } }
          : current,
      );
    },
    [owner],
  );

  const refresh = useCallback(async () => {
    if (!key || !sessionId) return;
    const request = owner.list.begin();
    update(() => ({ busy: true }));
    try {
      const items = remote
        ? await api.remoteServiceRoutineList(sessionId, workspace!)
        : await api.routineList(sessionId);
      if (!owner.list.isCurrent(request)) return;
      if (
        new Set(items.map((item) => item.routineId)).size !== items.length ||
        items.some(
          (item) =>
            item.sessionId !== sessionId ||
            item.schemaVersion !== 1 ||
            (workspace && item.workspace !== workspace),
        )
      ) {
        throw Error("Unexpected routine scope");
      }
      update((current) => {
        const selected = items.find((item) => item.routineId === current.selectedId) ?? items[0];
        return {
          items: [...items],
          selectedId: selected?.routineId ?? null,
          busy: false,
          error: null,
          snapshot: selected && sameRoutine(selected, current.snapshot) ? current.snapshot : null,
        };
      });
    } catch {
      if (owner.list.isCurrent(request)) {
        owner.detail.begin();
        owner.pendingDetail = null;
        update(() => ({
          ...empty,
          error: "Could not verify routines for this Lane. Refresh to try again.",
        }));
      }
    }
  }, [key, owner, remote, sessionId, update, workspace]);

  const refreshDetail = useCallback(
    async (routineId: string) => {
      if (!key || !sessionId) return;
      const request = owner.detail.begin();
      owner.pendingDetail = routineId;
      try {
        const snapshot = remote
          ? await api.remoteServiceRoutineGet(sessionId, workspace!, routineId)
          : await api.routineGet(sessionId, routineId);
        if (!owner.detail.isCurrent(request)) return;
        update((current) => {
          if (current.selectedId !== routineId) return {};
          const selected = current.items.find((item) => item.routineId === routineId);
          return selected && sameRoutine(selected, snapshot)
            ? { snapshot, error: null }
            : { snapshot: null, error: "Routine details changed. Refresh before taking action." };
        });
      } catch {
        if (owner.detail.isCurrent(request)) {
          update((current) =>
            current.selectedId === routineId
              ? {
                  snapshot: null,
                  error: "Could not load routine history. Refresh before taking action.",
                }
              : {},
          );
        }
      } finally {
        if (owner.detail.isCurrent(request)) owner.pendingDetail = null;
      }
    },
    [key, owner, remote, sessionId, update, workspace],
  );

  useEffect(() => {
    // Manual activations can add history without changing the routine
    // revision. Observe it with the existing Work poll, without starving a
    // slow in-flight read or fetching private detail from Command Center.
    if (readDetail && view.selectedId && owner.pendingDetail !== view.selectedId) {
      void refreshDetail(view.selectedId);
    }
  }, [owner, readDetail, refreshDetail, view.selectedId, view.items]);

  const select = (id: string) => {
    if (!view.items.some((item) => item.routineId === id)) return;
    if (view.selectedId === id && readDetail) void refreshDetail(id);
    else update(() => ({ selectedId: id, snapshot: null }));
  };
  return { view, refresh, refreshDetail, select };
}
