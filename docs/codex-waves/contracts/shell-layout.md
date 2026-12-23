# Shell layout contract (issue #308, Phase 4)

Status: contract for story **C1** (Claude). Wave 2 Codex prompts build on the
paths and hook named here. C1 must land exactly this surface, or update this
file in the same pull request, before Wave 2 starts.

C1 is a **behavior-preserving** extraction of `desktop/src/App.tsx`. It does
not change navigation, copy, layout, or styles. Its purpose is to give every
later story its own file, so parallel pull requests do not collide in a
5,400-line component.

## Module layout after C1

| Path | Purpose | Owner after C1 |
|---|---|---|
| `desktop/src/App.tsx` | Composition root only: providers + `AppShell` | C1, then C4 |
| `desktop/src/shell/AppShell.tsx` | Frame: titlebar, left rail, stage, right panel slots | C1, then C4 |
| `desktop/src/shell/LaneWorkspaceContext.tsx` | `LaneWorkspaceProvider` and `useLaneWorkspace()` (below) | C1 only. Codex stories read it, never edit it |
| `desktop/src/shell/LaneStage.tsx` | Focused Lane column: `LaneContextHeader`, `<LaneBannerSlot/>`, `SessionPane`, `<Composer/>` | C1, then C4 |
| `desktop/src/shell/LaneBannerSlot.tsx` | Stub that renders `null` | W2-C |
| `desktop/src/shell/Composer.tsx` | The extracted composer (`.composer-wrap` subtree) | W2-B |
| `desktop/src/shell/navigation.ts` | `Destination` type and flag helpers (below) | C1, then C4 |
| `desktop/src/shell/panels/FilesPanel.tsx` | Right-panel “files” tab body | W2-D |
| `desktop/src/shell/panels/GitPanel.tsx` | “git” tab body | W2-D |
| `desktop/src/shell/panels/McpPanel.tsx` | “mcp” tab body | W2-D |
| `desktop/src/shell/panels/PluginsPanel.tsx` | “plugins” tab body | W2-D |
| `desktop/src/shell/panels/SkillsPanel.tsx` | “skills” tab body | W2-D |
| `desktop/src/shell/panels/RulesPanel.tsx` | “rules” tab body | W2-D |
| `desktop/src/shell/panels/TasksPanel.tsx` | “tasks” tab body | W2-D |
| `desktop/src/shell/panels/WorkPanel.tsx` | “work” tab body (WorkBoard, RoutineBoard) | C1 (unchanged in waves 1–2) |
| `desktop/src/shell/panels/AgentsPanel.tsx` | “agents” tab body (PersistentAgentPanel) | C1 (unchanged in waves 1–2) |
| `desktop/src/screens/LanesScreen.tsx` | Stub: `StateCard` “Lanes library is coming” | W2-A |
| `desktop/src/screens/RuntimeScreen.tsx` | Stub | W2-E |
| `desktop/src/screens/AgentsScreen.tsx` | Stub | W3-G |
| `desktop/src/styles/app.css` | Global tokens and legacy styles | C1/C4 only |
| `desktop/src/styles/components/` | One CSS file per new component, imported by that component | The component's story |
| `desktop/src/test/fixtures/lanes.ts` | Shared Lane/Agent/Run fixtures | C2. Stories add their own fixture file next to it |

## Navigation flag

```ts
// desktop/src/shell/navigation.ts
export type Destination = "work" | "lanes" | "agents" | "runtime";
export const DESTINATIONS_FLAG = "grokptah.ux.destinations"; // localStorage key
export function destinationsEnabled(): boolean;              // "1" ⇒ true; default false
export function useDestination(): [Destination, (d: Destination) => void];
```

With the flag off (default) the app looks exactly as before C1. With the flag
on, a minimal segmented control in the titlebar switches the stage between the
existing Lane work surface (`work`) and the three screen stubs. C4 replaces this
control with the D1 rail. Screens render inside the stage and receive no props:
they read everything from `useLaneWorkspace()`.

## `useLaneWorkspace()`

All fields are read-only snapshots, recomputed by the provider. Actions return
promises that reject with an `Error` whose `message` is user-safe; raw
diagnostics go on `error.cause`.

```ts
import type {
  LaneSummary, PersistentAgent, RemoteServiceStatus, DurableRunState,
} from "../lib/protocol";
import type { LaneScope } from "../components/LaneScopeLine";

export type LoadStatus = "loading" | "ready" | "error";

export interface LaneSignals {
  latestRunState: DurableRunState | null;
  queuedPosition: number | null;
  pendingApprovals: number;
  hasVerifiedCheckpoint: boolean;
  streamStale: boolean;
  busy: boolean;
}

export interface LaneWorkspace {
  // collections
  lanes: LaneSummary[];                  // includes archived Lanes
  lanesStatus: LoadStatus;
  lanesError: string | null;             // user-safe text
  lanesErrorDetail: string | null;       // raw text for Technical details
  agentsById: Record<string, PersistentAgent>;
  remoteStatus: RemoteServiceStatus;

  // focus
  activeLaneId: string | null;
  activeLane: LaneSummary | null;
  activeScope: LaneScope;                // same shape LaneScopeLine renders
  scopeSwitching: boolean;               // true while workspace activation is pending
  scopeBlockedReason: string | null;     // user-safe reason, e.g. missing workspace

  // per-Lane signals the UI already knows (best effort, never fetched per row)
  signalsFor(laneId: string): LaneSignals;

  // actions (all explicit; none of them restores an archived Lane implicitly)
  refreshLanes(): Promise<void>;
  openLane(laneId: string): Promise<void>;          // rejects for archived Lanes
  inspectLane(laneId: string): Promise<void>;       // read-only, never restores
  archiveLane(laneId: string): Promise<void>;
  restoreLane(laneId: string): Promise<void>;
  chooseWorkspace(laneId: string): Promise<void>;   // opens the native folder dialog
  reconnectRemote(): Promise<void>;
  setDestination(d: import("./navigation").Destination): void;
}

export function useLaneWorkspace(): LaneWorkspace;
export function LaneWorkspaceProvider(props: {
  value: LaneWorkspace; children: React.ReactNode;
}): JSX.Element;
```

Tests render components under `LaneWorkspaceProvider` with a value built from
`desktop/src/test/fixtures/lanes.ts` (`makeLaneWorkspace(overrides)`), so no
component test needs Tauri.

## Agent lifecycle (C3) hand-off

Until C3 merges, `PersistentAgent` has no lifecycle field and UI code must treat
lifecycle as `"active"`. C3 adds `lifecycle?: "active" | "paused" | "retired"`
to `PersistentAgent` in `desktop/src/lib/protocol.ts`; a missing value means
`"active"`.

## Evidence harness (C2) hand-off

`npm run ux:capture -- --scene <id>` (from `desktop/`) renders a scene from
`desktop/evidence/ux/scenes/` with fixture data in headless Chromium on Linux
at 1440×900 and 760×1000, dark and light, and writes PNGs to
`desktop/evidence-out/ux/<scene>/`. UI stories add their own scene file
`desktop/evidence/ux/scenes/<story-id>.tsx`, commit its PNGs and show them in
the PR. How to write a scene: `desktop/evidence/ux/README.md`.

C2 landed before C1, so two things are left for C1:

- `desktop/src/test/fixtures/lanes.ts` declares its own copy of `Destination`,
  `LoadStatus`, `LaneSignals` and `LaneWorkspace`. C1 deletes those copies and
  imports the types from `desktop/src/shell/`.
- Scenes that call `useLaneWorkspace()` need `LaneWorkspaceProvider`. Once it
  exists, a scene wraps its frame in the provider with a `makeLaneWorkspace()`
  value.
