import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from "react";
import { api } from "./api";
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

const empty: RoutineView = { items: [], selectedId: null, snapshot: null, error: null, busy: false };

/** Only a current Work list may select a routine or supply its action target. */
export function useWorkRoutines(scope: WorkBoardScope, enabled: boolean) {
  const { sessionId, workspace, remote, remoteConnected, remoteLanePresent } = scope;
  const available = enabled && sessionId && (!remote || (remoteConnected && remoteLanePresent && workspace));
  const key = available ? workBoardScopeKey(scope) : null;
  // A fresh owner on every scope transition also fences late reads after A → B → A.
  const owner = useMemo(() => ({
    list: createLatestRequestGuard(),
    detail: createLatestRequestGuard(),
  }), [key]);
  const [state, setState] = useState({ owner, view: empty });
  const view = state.owner === owner ? state.view : empty;
  useLayoutEffect(() => {
    setState({ owner, view: empty });
  }, [owner]);
  const update = useCallback((change: (view: RoutineView) => Partial<RoutineView>) => {
    setState((current) => current.owner === owner
      ? { owner, view: { ...current.view, ...change(current.view) } }
      : current);
  }, [owner]);

  const refresh = useCallback(async () => {
    if (!key || !sessionId) return;
    const request = owner.list.begin();
    update(() => ({ busy: true }));
    try {
      const items = remote
        ? await api.remoteServiceRoutineList(sessionId, workspace!)
        : await api.routineList(sessionId);
      if (!owner.list.isCurrent(request)) return;
      update((current) => {
        const selectedId = items.some((item) => item.routineId === current.selectedId)
          ? current.selectedId : items[0]?.routineId ?? null;
        return {
          items, selectedId, busy: false, error: null,
          snapshot: selectedId === current.selectedId ? current.snapshot : null,
        };
      });
    } catch (error) {
      if (owner.list.isCurrent(request)) {
        update(() => ({ busy: false, error: `Could not refresh routines: ${String(error)}` }));
      }
    }
  }, [key, owner, remote, sessionId, update, workspace]);

  const refreshDetail = useCallback(async (routineId: string) => {
    if (!key || !sessionId) return;
    const request = owner.detail.begin();
    try {
      const snapshot = remote
        ? await api.remoteServiceRoutineGet(sessionId, workspace!, routineId)
        : await api.routineGet(sessionId, routineId);
      if (owner.detail.isCurrent(request)) {
        update((current) => current.selectedId === routineId ? { snapshot, error: null } : {});
      }
    } catch (error) {
      if (owner.detail.isCurrent(request)) {
        update((current) => current.selectedId === routineId
          ? { snapshot: null, error: `Could not open routine: ${String(error)}` } : {});
      }
    }
  }, [key, owner, remote, sessionId, update, workspace]);

  useEffect(() => {
    if (view.selectedId) void refreshDetail(view.selectedId);
  }, [refreshDetail, view.selectedId]);

  const select = (id: string) => {
    if (view.selectedId === id) void refreshDetail(id);
    else update(() => ({ selectedId: id, snapshot: null }));
  };
  return { view, refresh, refreshDetail, select };
}
