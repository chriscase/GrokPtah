# Plan

```meta
title: Product UX modernization (#308, Phase 4), split into five waves
epic: 308
repo: chriscase/GrokPtah
base: main
updated: Dec 26
lede: Wave 2 and C3 are ready: six Codex stories run in parallel.
next: Paste six prompts into Codex, one task each, all at once: the five Wave 2 prompts (W2-A to W2-E) and C3, the Agent lifecycle contract, which used to be Claude's. C3 suggests Astra 6.3 at high effort. None of them edits the same files. Since Dec 26 Codex builds the rest of the Claude track too, as each gate is met, and Claude reviews every PR adversarially.
```

Issue #308 Phases 1–3 are done and committed (audit, three design directions,
contract review, decided product questions). Slice 1 of the roadmap (shared
state grammar, explicit Lane scope, archive inspect-without-restore) shipped in
PRs #309 and #312. This plan hands Slices 2–6 to Codex in dependency-ordered
waves, with Claude owning the shell, contracts, evidence harness, design-critical
surfaces and Computer Use (#273, Slice 7).

Design sources (all committed):
`docs/ux-design/phase-2/integration/IMPLEMENTATION-ROADMAP.md`,
`docs/ux-design/phase-2/integration/OPEN-DECISIONS.md` (decided D01–D20),
`docs/ux-design/phase-2/components-and-states.md`,
`docs/ux-design/phase-2/prototype/` (open `index.html` in a browser),
`docs/ux-design/phase-2/captures/`,
`docs/AGENT_LANE_RUNTIME_MODEL.md`,
`docs/ux-design/phase-2/delegated/GROK-BUILD-CONTRACT-REVIEW.md`,
`docs/codex-waves/contracts/shell-layout.md`.

# Defaults

- **Goal / epics:** #308 Product UX modernization, Phase 4 (roadmap Slices 2–7). It is the one open epic with a committed, decided design package (D01–D20, roadmap, prototype, captures). The other open epics (#267, #301, #492) are authority and security trains that require independent exact-head review, which is a poor fit for parallel Codex work.
- **Slice 1 counts as shipped** (PRs #309 and #312: Lane projection, explicit Lane scope, StateCard, LaneScopeLine, archive inspect-without-restore). Its leftovers are folded into W2-C and W2-D.
- **Base branch:** `main`. An `integration` branch exists with backend hardening commits, but the latest UI and Help PRs target `main`, and nothing in this plan touches that train.
- **Folder:** `docs/codex-waves/` holds `prompts.md` (source), `build.mjs` (generator), `index.html` (generated page) and `contracts/`.
- **Full prompts for Waves 1–2 only.** Wave 3 mounts into the DrawerDock that Claude's C4 has not built yet, so its prompts are written against what actually merges.
- **Who builds what (changed Dec 26):** Codex now builds the stories that were Claude's, from C3 on. Claude reviews each PR adversarially and writes the per-wave UX review. Where a story needs a file Codex is otherwise barred from, its prompt names the exception, and the plan keeps any other story that edits that file from running at the same time. Hard stories suggest Astra 6.3 at high effort.
- **Originally, Claude kept** the shell split (C1), the evidence harness (C2), the Agent lifecycle contract (C3), the D1 shell and drawer dock (C4), the supervision contract (C5), Computer Use (C6, existing #273) and per-wave UX reviews plus Help corpus wording (C7).
- **Reserved files:** `App.tsx`, `app.css`, `protocol.ts`, `api.ts`, `LaneWorkspaceContext.tsx`, `package.json`/lockfile, workflows and the Help corpus are never edited by Codex.
- **Locales:** the desktop has no locale files; copy is inline English. The house rule still requires updating every locale file if one appears. Semantic Help corpus edits go to C7.
- **Lint:** there is no JavaScript linter; the lint gate is `npm run typecheck` plus Rust `fmt` and `clippy -D warnings`. Codex must not add a linter.
- **Migrations:** UI stories change no persisted format. The only one in scope is C3 (Claude). The sort-after-merged rule stays in the house rules anyway.
- **Screenshots:** the Phase 2 capture script needs macOS Chrome, so C2 (#645) added a Linux headless capture, `npm run ux:capture`. Stories commit their own scene's PNGs.
- **Command Center (#634):** your Command Center landed before Wave 2. Its files are off limits to Codex. The two new Wave 2 screens (Lanes, Runtime) use its studio tokens and the `storybook/` specs, while the composer, header and panels keep the `app.css` look until C4 restyles the shell. In the Tasks panel, W2-D changes only the two task lists, because #634 already gave the Runs part its scope line and states.
- **Issues:** one per story, including mapped ones, labelled `enhancement`, `desktop`, `P1`; each Codex PR uses `Closes #<issue>`.
- **Agent lifecycle (C3) gates Wave 3, not Wave 2.** Wave 2 treats a missing lifecycle as active.
- **Cleanup:** the stale PRs and branches are handled before Wave 1 (C0). Archive tags make every branch restorable, and nothing is closed or deleted without your confirmation.
- **UX review gate:** each wave ends with an expert UX and accessibility review on the merged head (C7). P0 or P1 findings block the next wave, as #308 requires.
- **Merging:** Claude reviews each Codex PR in place, adversarially (no duplicate PRs), flags shared-file overlaps, and posts findings or a scoped clearance on the exact head against its base, saying which tests it actually ran. Codex (Bob) makes the corrections; Claude doesn't push fixes or start duplicate builds. A PR merges after green CI on its exact head and your OK (your merge rules, kept Dec 26), and no wave opens until you confirm.

# House rules

You are implementing one story in the GrokPtah repository (`chriscase/GrokPtah`), a Tauri 2 + React 18 + Vite desktop app (`desktop/`) over Rust crates (`crates/codegen/grokptah-*`). Follow every rule below.

**Branch and PR**
- Start from the latest `main`. Create branch `codex/<issue>-<slug>`. One story per branch.
- Open a **draft** pull request into `main`. Title: `<story id>: <story title> (#<issue>)`. The body must contain `Closes #<issue>` and `Part of #308`.
- Never open a second PR for the same story. Push follow-up commits to the same branch. Do not force-push after review has started.

**Stale branches and old PRs**
- Branch only from the latest `origin/main`. Never base work on, merge, rebase onto or cherry-pick from any other branch, open or closed PR, or `archive/*` tag. A PR your prompt names as "reference only" may be read for ideas, but you must write the code fresh against `main`.
- If a remote branch `codex/<issue>-*` already exists for your issue, or an open PR already references it, stop and report that in your reply instead of creating another.

**Full checks (run all of them, not only focused tests)** — from `desktop/`:
1. `npm ci`
2. `npm run typecheck`
3. `npm test` (the whole Vitest suite, no filters)
4. `npm run build` (production build; the existing chunk-size warning is expected)
5. `git diff --check` from the repo root.

If you touched Rust, also run, in each crate you touched: `cargo fmt --check`, `cargo clippy --locked --all-targets -- -D warnings`, `cargo test --locked -- --test-threads=1`; and in `desktop/src-tauri`: `cargo test --locked` and `cargo build --locked`. Lint gate: there is no JavaScript linter in this repo; do not add one. TypeScript lint = `npm run typecheck`; Rust lint = fmt + clippy with `-D warnings`. Commands and rationale: `docs/VERIFICATION.md`.

**If a check is blocked** (for example the Tauri crate needs macOS/Xcode or webkit2gtk, or there is no network), publish the draft PR anyway and list each blocked command with its exact error under "Checks not run". Never skip, disable, weaken or quarantine a test to get green.

**Shared files and ownership**
- Edit only the files your story lists under "Files" plus new files you create. Every shared file or module has exactly one owning story, named in your prompt and in the ownership table in `docs/codex-waves/index.html`.
- Do not edit, even for one line: `desktop/src/App.tsx`, `desktop/src/styles/app.css`, `desktop/src/lib/protocol.ts`, `desktop/src/lib/api.ts`, `desktop/src/shell/LaneWorkspaceContext.tsx`, `desktop/package.json`, `desktop/package-lock.json`, `.github/workflows/*`, and the Semantic Help corpus `crates/common/grokptah-help-contract/src/data.rs`. These belong to Claude's stories. The only exception is a story whose prompt has a "Shared-file exception for this story only" section, and only for the files it names.
- Add no new npm or cargo dependencies.
- If you need a change in a file you do not own, do not make it. Describe it in the PR under "Needs from other stories".
- Do not edit any other file under `desktop/src/shell/` (C1's `AppShell.tsx`, `LaneStage.tsx`, `RightPanel.tsx`, `Sidebar.tsx`, `ShellOverlays.tsx`, `useShellController.ts`, `useLaneWorkspaceValue.ts`, `sessionUpdates.ts`, `navigation.ts`, `panels/types.ts` and the panels another story owns) unless your story's Files list names it.
- Do not edit the Command Center files from #634 either: `desktop/src/components/CommandHome.tsx`, `CommandOrbit.tsx`, `AgentBuilder.tsx`, `AgentSignature.tsx`, `ProviderRoutes.tsx`, `desktop/src/lib/useCommandSnapshot.ts`, `desktop/src/lib/commandLaunch.ts`, and the stylesheets `desktop/src/styles/command-home.css`, `agent-builder.css`, `operator.css`, `routines.css`, `change-review.css` and `provider-routes.css`. `desktop/src/styles/studio-tokens.css` is generated by `storybook/scripts/tokens.mjs`; never edit it by hand.
- Styles: put new CSS in `desktop/src/styles/components/<ComponentName>.css` and import it from the component. `App.tsx` pins the order of the Command Center stylesheets, and component stylesheets load after them; do not reorder imports to win a style conflict. Do not hard-code colors and do not add tokens.
  - A new screen (your prompt says so) uses the Command Center's studio tokens. Its root element carries the class `studio-ptah`, the component imports `../styles/studio-tokens.css`, and the CSS uses the `--studio-*` roles in `storybook/design/TOKENS.md`. Size controls with `var(--studio-target)`, and draw focus with `--studio-focus`, `--studio-focus-width` and `--studio-focus-offset`.
  - Everything else stays inside the existing work surface until Claude's C4 restyles it. It uses the `app.css` tokens: `--state-neutral`, `--state-info`, `--state-attention`, `--state-danger`, `--ok`, and the text, surface and border variables.
  - State colors come from the Wave 1 `StateChip`, `RuntimeChip` and `LaneBanner`. Use those components instead of recoloring state yourself.

**Copy and locales**
- The desktop has no locale or translation files today; user-facing copy is inline English. If a locale or string-catalog file exists on `main` when you start, add every new string to every locale file.
- Use the product vocabulary exactly: Lane, Agent, Ad hoc, Run, Runtime, Workspace, Archive, Restore, Retire, Inspect, Technical details. Source: `docs/AGENT_LANE_RUNTIME_MODEL.md` and `docs/ux-design/phase-2/integration/OPEN-DECISIONS.md`.
- If your copy changes something the Semantic Help corpus describes, do not edit the corpus. List it under "Help corpus follow-up" in the PR.

**Migrations and persisted data**
- UI stories must not change persisted formats or Tauri commands. If your story adds a migration or a schema version, name and number it so it sorts after the newest one on `main` at the time you push, and re-check after rebasing.

**Product rules you must not break**
- Every contextual action stays scoped to an explicit Lane id. Never infer scope from which tab has focus.
- Archived Lanes are inspect-only until an explicit Restore. Nothing restores implicitly.
- Approvals stay bound to Run id and file fingerprint. No automatic approval, promotion or resume.
- Raw paths, ids, OS errors and transport details go under a "Technical details" disclosure, never in the primary message (D14).
- Accessibility: state is always icon + text (never color alone), visible `:focus-visible`, real `<button>`/`<a>`, accessible names on icon controls, Escape closes overlays and returns focus, `prefers-reduced-motion` disables animation.

**Tests**: add Vitest + Testing Library tests beside each component or module (`*.test.ts(x)`). Tests must not require Tauri.

**Screenshots** (UI stories): write `desktop/evidence/ux/scenes/<story id>.tsx` as `desktop/evidence/ux/README.md` describes, run `npm run ux:capture -- --scene <story id>`, and commit the PNGs under `desktop/evidence-out/ux/<story id>/`. Show them in the PR body. Commit only your own scene's PNGs. Wrap each frame in `LaneWorkspaceProvider` with a `makeLaneWorkspace()` value. If the capture cannot run, say so under "Checks not run", with the exact error.

**PR body sections**: Summary · Issue · Files touched · Shared-file statement (which owned files you edited and confirmation you edited no others) · Checks run (command → result) · Checks not run · Screenshots (UI stories) · Needs from other stories · Help corpus follow-up.

# Cleanup

```meta
gate: Claude does this (C0). Done 2026-12-11 except promoting `integration` to `main`.
```

The repository has 137 open PRs and 162 remote branches besides `main`. 131 of those PRs were last touched in August or early September, and most no longer merge cleanly with `main`. Codex must never build on any of them. Full table: `docs/codex-waves/cleanup-inventory.md`.

- **Keep (6):** #598 (Help fix, Nov), #585 and its repair #586 (workload reliability v2, Oct), #563 and #564 (Contained Browser clipboard), #631 (this plan).
- **Close, keep as reference (9):** earlier UI drafts that overlap planned stories: #340 → W2-A, #342 → W2-C, #341 → W3-D, #420 and #421 → W2-C/W4-A, #360, #367, #375, #377 → C4. Story prompts may name them as reference only.
- **Close (72):** 62 PRs stacked on branches that never reached `main`, plus 10 superseded Semantic Help PRs (Help shipped via #491 and #597).
- **Close, your call (50):** main-targeting drafts from the August authority and Computer Use trains (#492). They conflict with `main`; their issues (#477, #478, #457, #458, #461, #462, #443, #444 and others) stay open as the trackers.
- **Branches:** 24 branches with no PR are stale stacks from August. `integration` holds 19 unmerged hardening commits from November that merge cleanly. Promote it to `main` before Wave 1, so Codex branches start from current code.
- **Status (2026-12-11):** the 131 PRs are closed, each with a comment; every head stays reachable at `refs/pull/<n>/head`. All 155 stale branches were then archived as `archive/<branch>` tags (each verified at its recorded commit) and deleted. Eight branches remain: `main`, `integration`, this plan's branch and the heads of the five open PRs.
- **Method:** each closed PR gets a comment that names its archive tag. Every branch is first pushed as `archive/<branch>`, so every commit stays reachable, and only then is it deleted. Nothing is lost, and any branch can be restored from its tag.

# Wave 1 — Building blocks

```meta
id: 1
gate: This plan's PR merged to main (adds docs/codex-waves/ and its contracts), and the confirmed cleanup (C0) done, including integration promoted to main.
note: Leaf modules only. No story in this wave edits App.tsx, app.css or any existing shell file, so all six run in parallel.
```

## W1-A — Lane state derivation and attention order

```meta
status: merged
track: Model
summary: Pure functions mapping a Lane plus known signals to one user-facing state, its copy, its next action and its attention rank.
owns: desktop/src/lib/laneState.ts
files: desktop/src/lib/laneState.ts, desktop/src/lib/laneState.test.ts
issue: 599
```

**Goal.** Create one pure module that turns what the desktop knows about a Lane into exactly one user-facing state, the copy for it, one next action, and an attention rank. Later stories (Lane banner, Lanes library) consume it; nothing renders it yet.

**Issue.** #{issue} (part of #308).

**Files.** Create `desktop/src/lib/laneState.ts` and `desktop/src/lib/laneState.test.ts`. Touch nothing else.

**Contract.** Export exactly:

```ts
import type { LaneSummary, DurableRunState } from "./protocol";

export type AgentLifecycle = "active" | "paused" | "retired";
export type LaneUiState =
  | "archived" | "retired_agent" | "awaiting_approval" | "interrupted"
  | "workspace_missing" | "disconnected" | "stale" | "failed" | "queued"
  | "running" | "completed" | "ready";
export type LaneActionId =
  | "restore" | "inspect" | "review_approval" | "resume_checkpoint" | "retry_run"
  | "choose_workspace" | "reconnect" | "refresh" | "view_progress"
  | "cancel_queued" | "open_lane" | "start_run";
export type StateTone = "neutral" | "info" | "attention" | "danger" | "success";

export interface LaneStateInput {
  lane: LaneSummary;
  agentLifecycle?: AgentLifecycle | null;  // missing ⇒ "active"
  latestRunState?: DurableRunState | null;
  queuedPosition?: number | null;
  pendingApprovals?: number;               // default 0
  hasVerifiedCheckpoint?: boolean;         // default false
  streamStale?: boolean;                   // default false
}
export interface LaneStateCopy {
  label: string;          // short chip label, e.g. "Awaiting approval"
  message: string;        // one primary message
  primaryAction: LaneActionId | null;
  primaryActionLabel: string | null;
  tone: StateTone;
}
export function deriveLaneUiState(input: LaneStateInput): LaneUiState;
export function laneStateCopy(state: LaneUiState, input?: LaneStateInput): LaneStateCopy;
export function attentionRank(state: LaneUiState): number;   // lower = more urgent
export function needsAttention(state: LaneUiState): boolean;
export function compareLanesByAttention(a: LaneStateInput, b: LaneStateInput): number;
```

**Rules.**
- `deriveLaneUiState` precedence (first match wins): `lane.archived` → archived; agent lifecycle `retired` → retired_agent; `pendingApprovals > 0` → awaiting_approval; latest run `interrupted` → interrupted; `lane.workspace_status` is `missing`, `inaccessible` or `not_directory` → workspace_missing; `lane.runtime_connection` is `disconnected` or `error` → disconnected; `streamStale` or `runtime_connection === "reconnecting"` → stale; latest run `failed` or `limit_reached` → failed; `queued` → queued; `running` → running; `completed` → completed; otherwise ready. A `cancelled` latest run maps to ready.
- Copy comes from the "User-facing state matrix" in `docs/AGENT_LANE_RUNTIME_MODEL.md`. Examples: archived → message "Lane is archived; history is preserved", action `restore` "Restore"; interrupted with `hasVerifiedCheckpoint` → "Work stopped; checkpoint available", action `resume_checkpoint` "Resume from checkpoint"; interrupted without a checkpoint → action `retry_run` "Retry Run"; queued with a position → message includes "Position 2 in queue". Resume vocabulary must match D15 in `docs/ux-design/phase-2/integration/OPEN-DECISIONS.md`.
- `attentionRank` follows D13: awaiting_approval 0, interrupted 1, workspace_missing 2, disconnected 2, stale 3, failed 4, queued 5, running 6, completed 7, ready 8, retired_agent 9, archived 10. `needsAttention` is true for ranks 0–4.
- `compareLanesByAttention` sorts by rank, then by `lane.updated_at` descending, then by `lane.id` for stability.
- No React, no Tauri, no I/O.

**Acceptance criteria.**
- Table-driven tests cover every `LaneUiState`, every precedence conflict listed above (for example archived + pending approval ⇒ archived; approval + missing workspace ⇒ awaiting_approval), the checkpoint/no-checkpoint split, the queued-position message, and stable sorting.
- Every `LaneStateCopy` has a non-empty label and message; `primaryActionLabel` is null exactly when `primaryAction` is null.

**Done checks.** House-rule full checks, plus `npx vitest run src/lib/laneState.test.ts` passing.

## W1-B — State and Runtime chips

```meta
status: merged
track: Components
summary: Presentational StateChip and RuntimeChip components matching the prototype's chip grammar.
owns: desktop/src/components/StateChip.tsx, desktop/src/components/RuntimeChip.tsx
files: desktop/src/components/StateChip.tsx, desktop/src/components/StateChip.test.tsx, desktop/src/components/RuntimeChip.tsx, desktop/src/components/RuntimeChip.test.tsx, desktop/src/styles/components/StateChip.css
issue: 600
```

**Goal.** Build the two small chips every later surface uses to show state: `StateChip` (icon + label for any state) and `RuntimeChip` (where work executes and whether it is connected). Presentational only; nothing mounts them yet.

**Issue.** #{issue} (part of #308).

**Files.** Create `desktop/src/components/StateChip.tsx`, `RuntimeChip.tsx`, their `.test.tsx` files, and `desktop/src/styles/components/StateChip.css` (shared by both chips). Import `runtimeTargetLabel` and `runtimeConnectionLabel` from `desktop/src/components/LaneContextHeader.tsx` without editing that file.

**Design references.** `stateChip` and `runtimeChip` in `docs/ux-design/phase-2/prototype/ui.js` and `prototype/styles.css`; component table in `docs/ux-design/phase-2/components-and-states.md`; existing mark glyphs in `desktop/src/components/StateCard.tsx`.

**Contract.**

```ts
export type ChipTone = "neutral" | "info" | "attention" | "danger" | "success";
export interface StateChipProps {
  tone: ChipTone;
  label: string;          // always rendered as visible text
  mark?: string;          // glyph, aria-hidden; default per tone
  pulse?: boolean;        // running indicator; disabled under prefers-reduced-motion
  size?: "sm" | "md";     // default "sm"
  title?: string;
}
export function StateChip(props: StateChipProps): JSX.Element;

import type { RuntimeTarget, RuntimeConnectionState } from "../lib/protocol";
export type RuntimeChipConnection = RuntimeConnectionState | "stale";
export interface RuntimeChipProps {
  target: RuntimeTarget | null | undefined;      // null ⇒ "Local desktop"
  connection: RuntimeChipConnection | null | undefined; // null ⇒ "Connected"
  compact?: boolean;      // hides the connection sub-label visually but keeps it for AT
}
export function RuntimeChip(props: RuntimeChipProps): JSX.Element;
```

**Rules.** Tone colors map to `--state-neutral`, `--state-info`, `--state-attention`, `--state-danger`, and `--ok` for success; text contrast must stay ≥ 4.5:1 in both `[data-theme="dark"]` and `[data-theme="light"]` (use the tone as border/mark color and the normal text color for the label if needed). `stale` renders "Last known state". Connection `reconnecting` uses attention tone; `disconnected` and `error` use danger. The chip root has `data-tone` and `data-connection` attributes for tests. Use the `.sr-only` class that already exists in `app.css` for visually hidden text.

**Acceptance criteria.**
- Each tone renders mark + visible label; the mark is `aria-hidden`.
- `pulse` adds a class whose animation is disabled by a `prefers-reduced-motion: reduce` rule in `StateChip.css`.
- RuntimeChip renders the three targets and five connections with the right labels; `compact` keeps the connection label in the accessibility tree.
- Tests assert labels, attributes and accessible text.

**Done checks.** House-rule full checks.

## W1-C — Lane banner

```meta
status: merged
track: Components
summary: LaneBanner component — what happened, what is preserved, one primary action, technical details behind a disclosure.
owns: desktop/src/components/LaneBanner.tsx
files: desktop/src/components/LaneBanner.tsx, desktop/src/components/LaneBanner.test.tsx, desktop/src/styles/components/LaneBanner.css
issue: 601
```

**Goal.** Build the Lane-level condition strip from the design: one message about what happened, an optional line about what is preserved, exactly one primary action, optional secondary actions, and technical details hidden by default.

**Issue.** #{issue} (part of #308).

**Files.** Create `desktop/src/components/LaneBanner.tsx`, `LaneBanner.test.tsx`, `desktop/src/styles/components/LaneBanner.css`.

**Design references.** `banner()` in `docs/ux-design/phase-2/prototype/ui.js`; captures `docs/ux-design/phase-2/captures/d1-missing-workspace.png`, `d1-interrupted-checkpoint.png`, `d1-stale-stream.png`, `d2-lane-archived.png`; D14 in `docs/ux-design/phase-2/integration/OPEN-DECISIONS.md`.

**Contract.**

```ts
export type BannerTone = "info" | "attention" | "danger" | "review" | "muted";
export interface BannerAction { label: string; onClick: () => void; disabled?: boolean; disabledReason?: string; }
export interface LaneBannerProps {
  tone: BannerTone;
  title: string;                  // what happened, one sentence
  preserved?: string;             // e.g. "Transcript, Runs and checkpoints are preserved."
  primaryAction?: BannerAction;
  secondaryActions?: BannerAction[];   // at most 2; rendered as quiet buttons
  technicalDetail?: string | null;     // inside <details><summary>Technical details</summary>
  laneTitle?: string;             // used in the region's accessible name
}
export function LaneBanner(props: LaneBannerProps): JSX.Element;
```

**Rules.** Root is a `<section>` with `aria-label` "Lane status: <laneTitle>" (or "Lane status"). Tone `danger` uses `role="alert"` on the title; other tones use `role="status"` with `aria-live="polite"`. Buttons are real `<button type="button">`; a disabled action shows its `disabledReason` as visible text linked with `aria-describedby`. More than two secondary actions is a dev-time error (`console.error`) and only the first two render. Icon glyph per tone is `aria-hidden`. Narrow width (≤ 880px): actions wrap below the text with no horizontal scroll.

**Acceptance criteria.**
- Tests: each tone's role; preserved line renders when given; technical details collapsed by default and expandable; disabled action exposes its reason; secondary action cap.
- No color-only meaning: every tone has a glyph and the title text.

**Done checks.** House-rule full checks.

## W1-D — Consequence dialog and lifecycle copy

```meta
status: merged
track: Components
summary: Native-dialog confirmation that states consequences and what is preserved, plus copy builders for Archive, Restore and (proposed) Retire.
owns: desktop/src/components/ConsequenceDialog.tsx, desktop/src/lib/consequenceCopy.ts
files: desktop/src/components/ConsequenceDialog.tsx, desktop/src/components/ConsequenceDialog.test.tsx, desktop/src/lib/consequenceCopy.ts, desktop/src/lib/consequenceCopy.test.ts, desktop/src/styles/components/ConsequenceDialog.css
issue: 602
```

**Goal.** One confirmation dialog for lifecycle actions that tells the user what will happen and what is kept, and can block confirmation with a stated reason. Plus pure copy builders for Archive Lane, Restore Lane and Retire Agent (marked Proposed).

**Issue.** #{issue} (part of #308).

**Files.** Create the five files listed in the header. Touch nothing else.

**Design references.** "Lifecycle-action grouping (F-05)" in `docs/ux-design/phase-2/components-and-states.md`; `modalContent()` in `docs/ux-design/phase-2/prototype/views.js`; D05 and D06 in `docs/ux-design/phase-2/integration/OPEN-DECISIONS.md`; "Archive semantics" in `docs/AGENT_LANE_RUNTIME_MODEL.md`.

**Contract.**

```ts
export interface ConsequenceCopy {
  title: string;
  consequences: string[];     // "What happens"
  preserved: string[];        // "What is kept"
  confirmLabel: string;
  tone: "default" | "danger";
  proposedNotice?: string;    // renders a "Proposed lifecycle contract" note when set
}
export interface ConsequenceDialogProps extends ConsequenceCopy {
  open: boolean;
  blockedReason?: string | null;   // disables confirm and shows the reason
  busy?: boolean;                  // disables both buttons, shows "Working…"
  onConfirm: () => void;
  onCancel: () => void;
}
export function ConsequenceDialog(props: ConsequenceDialogProps): JSX.Element | null;

// desktop/src/lib/consequenceCopy.ts
export function archiveLaneCopy(input: { laneTitles: string[] }): ConsequenceCopy;   // 1..n Lanes
export function restoreLaneCopy(input: { laneTitle: string }): ConsequenceCopy;
export function retireAgentCopy(input: { agentName: string; activeRunCount: number; liveApprovalCount: number }): ConsequenceCopy & { blockedReason: string | null };
```

**Rules.**
- Use a native `<dialog>` opened with `showModal()` when `open` becomes true and closed when false. jsdom lacks `showModal`; polyfill it inside the test file only.
- On open, focus Cancel (not Confirm). On close, return focus to the element that was focused before opening. Escape calls `onCancel`. The dialog has `aria-labelledby` (title) and `aria-describedby` (consequence list).
- Archive copy must say the Lane leaves the Active list, that transcript, Runs, checkpoints, approvals, evidence and Agent attribution are kept, that it is reversible with Restore, and that no workspace files or worktrees are deleted. Bulk archive (n > 1) lists the titles (up to 5, then "and N more") and says only Lanes are affected (D06).
- Retire copy carries `proposedNotice` (D05: not implemented until the lifecycle field exists), contrasts itself with Archive, states nothing is archived, deleted, moved, reassigned or rewritten, and returns `blockedReason` when `activeRunCount > 0` or `liveApprovalCount > 0` ("Cancel or wait for N running Runs and resolve N approvals first").
- No "Delete permanently" copy anywhere.

**Acceptance criteria.** Tests cover open/close, focus on Cancel, focus return, Escape, blocked state, busy state, and the exact content rules above for each copy builder (singular and plural archive).

**Done checks.** House-rule full checks.

## W1-E — Workspace display names without scratch noise

```meta
status: merged
track: Model
summary: Move workspaceDisplayName into lib/workspaceDisplay.ts and hide scratch/worktree implementation paths behind friendly labels (D07, Fable finding 6).
owns: desktop/src/lib/workspaceDisplay.ts, desktop/src/components/LaneContextHeader.tsx
files: desktop/src/lib/workspaceDisplay.ts, desktop/src/lib/workspaceDisplay.test.ts, desktop/src/components/LaneContextHeader.tsx
issue: 603
```

**Goal.** User-facing workspace labels should show a short, meaningful project name. Scratch folders and managed worktrees must not surface as `.tmpXYZ` or `/var/folders/...` noise; the full path stays available for Technical details.

**Issue.** #{issue} (part of #308).

**Files.** Create `desktop/src/lib/workspaceDisplay.ts` and its test. In `desktop/src/components/LaneContextHeader.tsx`, replace the body of the exported `workspaceDisplayName` with a re-export of the new function (keep the exported name and signature so `LaneScopeLine.tsx` and others keep compiling). Change nothing else in that file; Wave 2 story W2-C owns it next.

**Design references.** D07 in `docs/ux-design/phase-2/integration/OPEN-DECISIONS.md`; `docs/ux-design/phase-2/captures/d2-lanes-archived-view.png` (scratch label hygiene, `lane-7` in `prototype/data.js`); finding 6 in `docs/ux-audit/FABLE-5-REVIEW.md`. Managed worktrees live under `<project>/.grokptah/worktrees/<id>` (see `crates/codegen/grokptah-agent-bridge/src/worktree_gc.rs`).

**Contract.**

```ts
export type WorkspaceKind = "none" | "project" | "scratch" | "worktree";
export interface WorkspaceDisplay {
  kind: WorkspaceKind;
  label: string;          // primary user-facing text
  detail: string | null;  // secondary text, e.g. "Isolated worktree of grokptah"
  technicalPath: string | null; // the raw path, for Technical details only
}
export function describeWorkspace(path: string | null | undefined): WorkspaceDisplay;
export function workspaceDisplayName(path: string | null | undefined): string; // = describeWorkspace(path).label
```

**Rules.**
- `null`/empty ⇒ kind none, label "No workspace selected".
- Scratch: any segment starting with `.tmp` or `tmp.`, or paths under `/tmp/`, `/var/folders/`, `/private/var/folders/`, `/private/tmp/`, or Windows `\AppData\Local\Temp\` ⇒ kind scratch, label "Scratch workspace".
- Worktree: path containing `/.grokptah/worktrees/<id>` ⇒ kind worktree, label = project folder name (the segment before `.grokptah`), detail "Isolated worktree".
- Project: label = last path segment; detail = the parent segment when the last segment is generic (`src`, `app`, `repo`, `workspace`, `code`), e.g. "app — in grokptah". Handle `/` and `\` separators and trailing separators.
- Home-directory prefixes are never shown in `label`.

**Acceptance criteria.** Table-driven tests for each rule including Windows paths, trailing slashes and nested `.tmp` segments. Existing tests that assert old `workspaceDisplayName` output must still pass or be updated only where the new rule intentionally changes output (say which in the PR).

**Done checks.** House-rule full checks.

## W1-F — Rate-limited live announcer

```meta
status: merged
track: Components
summary: A11y live-region announcer for state transitions — coalesced, rate-limited, polite vs assertive.
owns: desktop/src/lib/announcer.ts, desktop/src/components/LiveAnnouncer.tsx
files: desktop/src/lib/announcer.ts, desktop/src/lib/announcer.test.ts, desktop/src/components/LiveAnnouncer.tsx, desktop/src/components/LiveAnnouncer.test.tsx
issue: 604
```

**Goal.** Screen-reader users need to hear important state changes (Run finished, approval needed, connection lost) without being flooded by streaming updates. Build the announcer the design deferred to production.

**Issue.** #{issue} (part of #308).

**Files.** Create the four files in the header. Do not mount it in the app; C1/C4 mount it.

**Design references.** "Deferred to a production pass — live-region strategy" in `docs/ux-design/phase-2/components-and-states.md`; Slice 1/5 accessibility columns in `docs/ux-design/phase-2/integration/IMPLEMENTATION-ROADMAP.md`.

**Contract.**

```ts
// desktop/src/lib/announcer.ts
export type Politeness = "polite" | "assertive";
export interface Announcement { message: string; politeness?: Politeness; key?: string; }
export interface Announcer {
  announce(a: Announcement): void;
  subscribe(listener: (state: { polite: string; assertive: string }) => void): () => void;
  dispose(): void;
}
export function createAnnouncer(opts?: { minIntervalMs?: number; dedupeWindowMs?: number; now?: () => number; schedule?: (fn: () => void, ms: number) => unknown; cancel?: (h: unknown) => void }): Announcer;

// desktop/src/components/LiveAnnouncer.tsx
export function LiveAnnouncerProvider(props: { announcer?: Announcer; children: React.ReactNode }): JSX.Element;
export function useAnnounce(): (a: Announcement) => void;   // no-op outside a provider
```

**Rules.** Defaults: `minIntervalMs` 1500, `dedupeWindowMs` 5000. Within the interval, polite messages coalesce (last write per `key` wins; messages without a key queue in order, max 3, oldest dropped). Assertive messages bypass the interval but still dedupe. The same message+key within the dedupe window is dropped. The provider renders two visually hidden regions using the existing `.sr-only` class: `<div role="status" aria-live="polite" aria-atomic="true">` and `<div role="alert" aria-live="assertive" aria-atomic="true">`. To make repeated identical text re-announce after the dedupe window, clear the region then set the text on the next tick. Messages longer than 240 characters are truncated with "…".

**Acceptance criteria.** Fake-timer tests for coalescing, ordering, cap, dedupe, assertive bypass, truncation, dispose, and the hook being a no-op outside the provider. Provider test asserts both regions exist with the right roles.

**Done checks.** House-rule full checks.

# Wave 2 — Lanes library, composer target, header and panels

```meta
id: 2
gate: All Wave 1 stories merged (done), the Command Center (#634, done) and Claude's C2 screenshot tool (#645, done), plus Claude's C1 split of App.tsx (#625, see docs/codex-waves/contracts/shell-layout.md). C1 merged on Dec 23 as #647, so the gate is met.
note: Each story owns files that C1 creates, so all five run in parallel. Rewritten on Dec 23 on top of the Command Center (#634): the two new screens use its studio tokens, and nothing in this wave edits a Command Center file.
```

## W2-A — Lanes library screen

```meta
status: ready
track: Screens
summary: Active / Attention / Archived / All views with search that keeps its query, Lane rows, and Open / Inspect / Archive / Restore (Slice 3, one Lane at a time), in the Command Center's visual language.
owns: desktop/src/screens/LanesScreen.tsx, desktop/src/lib/laneLibrary.ts, desktop/src/components/LaneRow.tsx
files: desktop/src/screens/LanesScreen.tsx, desktop/src/screens/LanesScreen.test.tsx, desktop/src/lib/laneLibrary.ts, desktop/src/lib/laneLibrary.test.ts, desktop/src/components/LaneRow.tsx, desktop/src/components/LaneRow.test.tsx, desktop/src/styles/components/LanesScreen.css, desktop/evidence/ux/scenes/W2-A.tsx, desktop/evidence-out/ux/W2-A/
issue: 605
```

**Goal.** Replace the anonymous session inventory with a Lanes library: Active, Attention, Archived and All views, search that keeps its query across views, and rows that show who owns each Lane, where it runs, its state and its next action. This is Slice 3 of the roadmap except bulk archive (Wave 3).

**Issue.** #{issue} (part of #308).

**Files.** Replace C1's stub `desktop/src/screens/LanesScreen.tsx`. Create `desktop/src/lib/laneLibrary.ts`, `desktop/src/components/LaneRow.tsx`, their tests, `desktop/src/styles/components/LanesScreen.css`, the scene `desktop/evidence/ux/scenes/W2-A.tsx` and its PNGs under `desktop/evidence-out/ux/W2-A/`.

**Relation to the Command Center.** `desktop/src/components/CommandHome.tsx` (#634) is a read-only overview dialog. Its "Desktop Lanes" page shows only the open tabs and derives status with its own `laneStatus()`. This screen is the full library: every Lane, archived ones included, with actions. Do not edit `CommandHome.tsx`, `command-home.css` or any other Command Center file, and do not import from them. Claude's C4 links the Command Center to this screen and aligns its status words with `laneState.ts`.

**Contracts.** Read data and call actions only through `useLaneWorkspace()` (`docs/codex-waves/contracts/shell-layout.md`): `lanes`, `lanesStatus`, `lanesError`, `lanesErrorDetail`, `agentsById`, `signalsFor`, `refreshLanes`, `openLane`, `inspectLane`, `archiveLane`, `restoreLane`, `setDestination`. Also use:
- `deriveLaneUiState`, `laneStateCopy`, `needsAttention` and `compareLanesByAttention` from `desktop/src/lib/laneState.ts`. Import `needsAttention` from there, not the different function of the same name in `WorkBoard.tsx`.
- `StateChip` and `RuntimeChip`.
- `ConsequenceDialog` with `archiveLaneCopy` and `restoreLaneCopy`.
- `describeWorkspace` from `desktop/src/lib/workspaceDisplay.ts`.
- `StateCard` for collection states.
- `useAnnounce` for the result count.

**Design references.**
- The `#command` and `#conversations` sections of `storybook/specs/grokptah.md`, with images in `storybook/references/{dark,light}/`, set the visual language: panel borders, 14px radius, search with Ctrl/Cmd+K.
- `storybook/design/TOKENS.md`.
- `screenLanes`, `laneRow` and `laneIndicators` in `docs/ux-design/phase-2/prototype/views.js` set the content and behavior.
- Captures `d2-lane-archived.png` and `d2-lanes-archived-view.png`.
- The Slice 3 row of `IMPLEMENTATION-ROADMAP.md`, and D06, D07 and D13 in `OPEN-DECISIONS.md`.

**Styling.** The screen root gets `className="studio-ptah lanes-screen"`, and the component imports `../styles/studio-tokens.css` before its own CSS. Use the `--studio-*` roles for surfaces, type, spacing, radius, targets (`min-height: var(--studio-target)`), focus and motion. State colors come only from `StateChip` and `RuntimeChip`; do not recolor them.

**Behavior.**
- `laneLibrary.ts` exports `type LaneView = "active" | "attention" | "archived" | "all"`, `filterLanes(inputs, view, query)`, `countByView(inputs)` and `matchesQuery(input, query, agentName)`.
  - Active means not archived. Attention means not archived and `needsAttention`.
  - Search matches the title, the Agent display name (or "Ad hoc") and the workspace label. It ignores case and accents.
  - Results are sorted with `compareLanesByAttention`.
- Pass each Lane's Agent lifecycle into `deriveLaneUiState` from `agentsById[lane.agent_id]?.lifecycle`. A missing value means `"active"`, as the C3 hand-off section says.
- `agentsById` covers one host only: the connected service, or else this desktop. When a Lane's `agent_id` is not in it, show the id as the Agent name and treat the lifecycle as active.
- Toolbar:
  - a tablist with the four views and their counts, using `aria-selected`, with arrow keys moving between tabs;
  - a search box with a visible label, focused by Ctrl/Cmd+K while the screen is shown and cleared by Escape;
  - a polite result count, such as "12 Lanes" or "No Lanes match “foo”".
  - Switching views keeps the query.
- Each row (`LaneRow`) shows:
  - the title (objective is not in `LaneSummary` yet, so leave it out);
  - the Agent name or "Ad hoc";
  - the workspace label, with the raw path only in the row's `title` attribute;
  - `RuntimeChip`, and `StateChip` with the state label;
  - a next-action button from `laneStateCopy`;
  - the relative updated time (fixed clock in tests and scenes);
  - a Chat badge when `kind === "chat"`.
- Archived rows look muted, with a dashed border, and offer Inspect and Restore. Active rows offer Open and Archive. Every row button has an accessible name that names its Lane ("Archive Lane “Fix login”").
- A service-owned Lane (its `runtime_target` is set and is not `local_desktop`) offers Open only. `inspectLane`, `archiveLane` and `restoreLane` reject for it, so show no button for them, and add a short note in the row: "Archive and Restore for service Lanes are not available yet."
- A `null` signal means unknown, not "never ran". Show no Run state rather than a wrong one.
- Actions:
  - Open calls `openLane`, then `setDestination("work")` once it resolves. `openLane` resolves even when the workspace can't be activated; the Lane is focused and the work surface shows why. No action changes the destination by itself. For a service-owned Lane, `openLane` selects it as the "Run on" target.
  - Inspect calls `inspectLane` and never restores.
  - Archive and Restore go through `ConsequenceDialog`. On failure, show the error inside the dialog and keep it open. `archiveLane` rejects while a turn is running, so that message must reach the user. `restoreLane` also focuses the Lane, but the screen stays on the library.
- Collection states:
  - `lanesStatus === "loading"` shows a loading `StateCard`.
  - `"error"` shows an error `StateCard` with Retry (`refreshLanes`) and `lanesErrorDetail` under Technical details, never an empty state. The provider keeps the last known Lanes on error, so show them below the error card, marked as possibly out of date.
  - Each view has its own empty copy: "No active Lanes", with a count of archived Lanes if any; "Nothing needs attention"; "No archived Lanes".
- At a container width of 880px or less, rows become one column, actions stay visible, and the page body never scrolls sideways. Use a container query on the screen root, not a viewport media query.

**Acceptance criteria.**
- Unit tests for filtering, counting, search normalization and sort order.
- Component tests under `LaneWorkspaceProvider` with `makeLaneWorkspace()`. They cover each view, search kept across views, Inspect never calling `restoreLane`, the archive dialog flow, error versus empty states, and accessible names.
- Scene `W2-A` with frames for active, attention, archived, search with no match, and error. Commit its PNGs and show them in the PR.

**Done checks.** House-rule full checks plus `npm run ux:capture -- --scene W2-A`.

## W2-B — Composer target line and blocked reasons

```meta
status: ready
track: Work surface
summary: Composer always shows "Sends to <Lane> on <Runtime>" and, when it cannot send, one stated reason (D08, D16, Slice 2).
owns: desktop/src/shell/Composer.tsx, desktop/src/lib/composerGate.ts
files: desktop/src/shell/Composer.tsx, desktop/src/shell/Composer.test.tsx, desktop/src/lib/composerGate.ts, desktop/src/lib/composerGate.test.ts, desktop/src/styles/components/Composer.css, desktop/evidence/ux/scenes/W2-B.tsx, desktop/evidence-out/ux/W2-B/
issue: 606
```

**Goal.** Before every send, the user can see which Lane and which Runtime the prompt goes to. When sending is not possible, the composer says why in one line, instead of failing silently or after the fact.

**Issue.** #{issue} (part of #308).

**Files.**
- `desktop/src/shell/Composer.tsx`, which C1 extracted and which you now own.
- New `desktop/src/lib/composerGate.ts` and its test, and `Composer.test.tsx`.
- `desktop/src/styles/components/Composer.css`.
- Scene `W2-B.tsx` and its PNGs.

Leave the model, effort and "Run on" selectors, the queue and the steering behavior exactly as they are.

**Contracts.**
- `ComposerProps`, in the "Props of the files Codex owns" section of `docs/codex-waves/contracts/shell-layout.md`. C1 passes every prop; you never edit `LaneStage.tsx`. `runTarget` is the Lane that Send goes to, whether that is the "Run on" Lane or the focused one. The props `blocked`, `archived`, `switching` and `blockedMessage` are the current gating, which `composerGate()` replaces. Keep the props; change what the composer does with them.
- `useLaneWorkspace()` fields `activeLane`, `activeScope`, `scopeSwitching`, `scopeBlockedReason`, `scopeBlockedDetail`, `agentsById`, `remoteStatus`, `restoreLane`, `chooseWorkspace` and `reconnectRemote`.
- `RuntimeChip` and `describeWorkspace`.
- Agent lifecycle may be missing; treat that as active, per the C3 hand-off section of `docs/codex-waves/contracts/shell-layout.md`.

**Design references.**
- `composer()` in `docs/ux-design/phase-2/prototype/ui.js`.
- Captures `d1-focused-lane-running.png`, `d1-missing-workspace.png` and `narrow-d1-focused-lane.png`.
- D08, D11 and D16 in `OPEN-DECISIONS.md`.
- The "Production" line of `#conversations` in `storybook/specs/grokptah.md`: recheck the destination if the selection changes while the user is writing, and keep the draft on disconnect.

**Styling.** The composer stays inside the existing work surface, which still uses `app.css`, until C4 restyles the shell. Use the `app.css` tokens named in the house rules. Do not add `studio-ptah` here.

**Behavior.**
- `composerGate.ts` exports `composerGate(input): { canSend: boolean; reason: string | null; action: "restore" | "choose_workspace" | "reconnect" | null }`.
- The inputs, in order of precedence:
  1. no active Lane
  2. archived Lane
  3. scope switching
  4. scope blocked reason
  5. workspace status not ready
  6. Runtime connection disconnected or in error for the Run target
  7. Agent lifecycle retired or paused
- With no Lane open, C1 passes `switching` and `blocked` as true, and today's composer wrongly says "Switching Lane workspace…". Checking "no active Lane" first fixes that. Read switching from `useLaneWorkspace().scopeSwitching`, not from the prop.
- Example copy:
  - "Archived Lanes are read-only. Restore this Lane to send."
  - "Switching workspace…"
  - "This Lane's workspace is unavailable."
  - "The hosted service is disconnected. Reconnect to send."
  - "This Agent is retired; its history stays readable."
  - "This Agent is paused. Resume it from Agents to send."
- A paused Agent has no Lane state of its own in `laneState.ts`, so the gate is the only place that blocks it.
- A target line above the input replaces the current `→ title` line: "Sends to **<Lane title>** on <RuntimeChip>", built from `runTarget`. Long titles end in an ellipsis and keep the full title in `title`.
- Show the blocked reason from `scopeBlockedReason`, never the raw `blockedMessage`. Put `scopeBlockedDetail` under Technical details.
- If the target Lane or Runtime changes while the textarea holds a draft, mark the target line as changed ("Target changed to …"), announce it politely, and keep the draft.
- When `canSend` is false:
  - Send is disabled.
  - The reason shows as visible text, tied to the textarea with `aria-describedby`.
  - An optional action button (Restore, Choose folder or Reconnect) calls the matching context action. If the action rejects, show its user-safe message in place of the reason. `reconnectRemote` rejects when the app holds no credentials, and its message says to connect again in the Agents panel. Restore and Choose folder reject for a service-owned Lane, so do not offer them there.
  - Typing in the textarea stays allowed, so no draft is lost.
- Queue and steer controls keep their current gating. Do not widen what is allowed while a Lane is archived.

**Acceptance criteria.**
- Unit tests for every gate branch and for the precedence order.
- Component tests:
  - target line text for local and remote targets;
  - the changed-target notice;
  - send disabled with its reason and action;
  - draft text kept while blocked;
  - no regression in existing composer tests. Move or adapt tests from `App.tsx`-level suites only if C1 already moved them.
- Scene `W2-B` with frames for a local target, a remote target, archived, missing workspace and disconnected. Commit its PNGs.

**Done checks.** House-rule full checks plus `npm run ux:capture -- --scene W2-B`.

## W2-C — Lane header chips and state banner

```meta
status: ready
track: Work surface
summary: LaneContextHeader uses StateChip/RuntimeChip per segment, and LaneBannerSlot shows the one primary Lane state with its next action and announces transitions.
owns: desktop/src/components/LaneContextHeader.tsx, desktop/src/shell/LaneBannerSlot.tsx
files: desktop/src/components/LaneContextHeader.tsx, desktop/src/components/LaneContextHeader.test.tsx, desktop/src/shell/LaneBannerSlot.tsx, desktop/src/shell/LaneBannerSlot.test.tsx, desktop/src/styles/components/LaneContextHeader.css, desktop/evidence/ux/scenes/W2-C.tsx, desktop/evidence-out/ux/W2-C/
issue: 607
```

**Goal.** The focused Lane shows who owns it (Lane · Agent · Runtime · Workspace · Run) with consistent chips. When something needs the user, one banner says what happened, what is kept, and the single next action.

**Issue.** #{issue} (part of #308).

**Files.**
- `desktop/src/components/LaneContextHeader.tsx`, which you own in this wave. Keep the exported helpers `runtimeTargetLabel`, `runtimeConnectionLabel` and `workspaceDisplayName` and their signatures: `App.tsx`, `CommandHome`'s caller and `RunInspector`'s caller use them.
- `desktop/src/shell/LaneBannerSlot.tsx`, replacing C1's stub.
- Tests, `desktop/src/styles/components/LaneContextHeader.css`, and scene `W2-C.tsx` with its PNGs.

The existing header styles live in `app.css`. Do not edit them; override them in your new CSS file if needed. Use `app.css` tokens, not studio ones, until C4.

**Contracts.**
- `LaneContextHeader` keeps its current props, and `LaneBannerSlot` takes none. Both read `useLaneWorkspace()`: `activeLane`, `activeScope`, `scopeBlockedDetail`, `signalsFor`, `agentsById`, `restoreLane`, `inspectLane`, `chooseWorkspace`, `reconnectRemote` and `refreshLanes`.
- A `null` signal means unknown, because Runs are known for open tabs only. Never show a Run-based state from a `null` signal.
- `deriveLaneUiState` and `laneStateCopy`.
- `LaneBanner`, `StateChip`, `RuntimeChip`, `describeWorkspace` and `useAnnounce`.

**Design references.**
- `contextHeader()` and `banner()` in `docs/ux-design/phase-2/prototype/ui.js`.
- Captures `d1-focused-lane-running.png`, `d1-missing-workspace.png`, `d1-interrupted-checkpoint.png`, `d1-queued-run.png`, `d1-stale-stream.png` and `d2-lane-disconnected-vm.png`.
- "Context ownership rule" in `docs/AGENT_LANE_RUNTIME_MODEL.md`.

**Behavior.**
- Header: each segment shows its value and a `StateChip`.
  - Lane: its state label.
  - Agent: "Ad hoc", or the name plus lifecycle.
  - Runtime: `RuntimeChip`.
  - Workspace: its label, with `describeWorkspace(...).detail` as secondary text and the raw path only under Technical details.
  - Run: its label.
  - Keep the existing remote "Run Lane" distinction and the archived Restore control.
- Banner slot: compute the state with `deriveLaneUiState` from the active Lane, `signalsFor(activeLaneId)` and the Agent's lifecycle from `agentsById`. An `agent_id` missing from `agentsById` (it covers one host only) shows the id as the name and counts as active.
  - Render a `LaneBanner` only for archived, retired_agent, awaiting_approval, interrupted, workspace_missing, disconnected, stale, failed and queued.
  - Render nothing for running, completed and ready.
  - Always pass `laneTitle`, so that two banners never share the name "Lane status".
- Map the actions:
  - restore → `restoreLane`
  - inspect → `inspectLane` (failed and archived Runs offer Inspect, never Retry)
  - choose_workspace → `chooseWorkspace`, with `scopeBlockedDetail` under Technical details
  - reconnect → `reconnectRemote`
  - When an action rejects, show its user-safe message in the banner and keep the action available. Restore, Inspect and Choose workspace reject for a service-owned Lane (its `runtime_target` is set and is not `local_desktop`), so show them disabled there, with the reason "Not available for service Lanes yet".
  - refresh → `refreshLanes`
  - Actions with no context method yet (`resume_checkpoint`, `retry_run`, `review_approval` and `cancel_queued`) show a disabled primary action with the reason "Available in the Run history drawer" until Wave 3 or 4 wires them.
- Each state has a line saying what is kept. For example:
  - archived: "Transcript, Runs, checkpoints and approvals are preserved."
  - disconnected: "Runs continue on the service; this window will catch up from the last saved event."
- Announce state transitions with `useAnnounce`: assertive for awaiting_approval and failed, polite otherwise. Never announce on first render.
  - Use the key `lane-state:<laneId>`, and include the state in the message, so that returning to an earlier state within 5 seconds is still heard. The announcer drops a repeat of the same key and message inside its 5-second window.
  - Do not rely on `LaneBanner`'s own live region: it is not announced when it mounts.

**Acceptance criteria.**
- Tests for each banner state and its action wiring.
- No banner for running, completed or ready.
- Announcement on transition only, including a quick A → B → A return.
- Header chips and accessible names.
- Archived Restore still works and never fires on render.
- Scene `W2-C` with at least missing workspace, interrupted with checkpoint, stale and archived. Commit its PNGs.

**Done checks.** House-rule full checks plus `npm run ux:capture -- --scene W2-C`.

## W2-D — Panel state grammar sweep

```meta
status: ready
track: Panels
summary: Files, Git, MCP, Plugins, Skills and Rules panels, and the two task lists in Tasks, show a scope line and use StateCard for loading, empty and error, with raw errors under Technical details.
owns: desktop/src/shell/panels/FilesPanel.tsx, desktop/src/shell/panels/GitPanel.tsx, desktop/src/shell/panels/McpPanel.tsx, desktop/src/shell/panels/PluginsPanel.tsx, desktop/src/shell/panels/SkillsPanel.tsx, desktop/src/shell/panels/RulesPanel.tsx, desktop/src/shell/panels/TasksPanel.tsx, desktop/src/lib/panelState.ts
files: desktop/src/shell/panels/FilesPanel.tsx, desktop/src/shell/panels/GitPanel.tsx, desktop/src/shell/panels/McpPanel.tsx, desktop/src/shell/panels/PluginsPanel.tsx, desktop/src/shell/panels/SkillsPanel.tsx, desktop/src/shell/panels/RulesPanel.tsx, desktop/src/shell/panels/TasksPanel.tsx, desktop/src/shell/panels/panels.test.tsx, desktop/src/lib/panelState.ts, desktop/src/lib/panelState.test.ts
issue: 608
```

**Goal.** Every right-panel tool shows which Lane it acts on and uses one state vocabulary: exactly one of loading, error (with Retry and Technical details), empty (with a useful action) or content. This fixes the audit's "error and empty at the same time" failure (F-01) in the remaining panels.

**Issue.** #{issue} (part of #308).

**Files.**
- The seven panel files C1 extracted: Files, Git, MCP, Plugins, Skills, Rules and Tasks. You own them.
- In `TasksPanel.tsx`, only the "Multi-agent" and "Background / scheduled" lists are yours to change. They still show plain "(no …)" text. Its first part, `RunInspector`, already has a scope line and `StateCard` states from the Command Center work (#634). Pass its `inspector` props through unchanged, and do not edit `RunInspector.tsx`.
- A shared `desktop/src/lib/panelState.ts` helper, and tests.

Do not edit `WorkPanel.tsx`, `AgentsPanel.tsx`, `RightPanel.tsx` or `panels/types.ts`, or the components they render: `RunInspector`, `WorkBoard`, `RoutineBoard` and `PersistentAgentPanel`.

**Contracts.**
- `PanelBaseProps` from `desktop/src/shell/panels/types.ts`: `load.loading`, `load.error` (raw text) and `onReload()`. Each panel exports `<Name>PanelProps`, which extends it. C1 fills `load` but the extracted panels don't show it yet; showing it is this story. Before C1, these errors only reached the console.
- `useLaneWorkspace().activeScope`, for `LaneScopeLine compact` at the top of each panel.
- `StateCard` variants from `desktop/src/components/StateCard.tsx`. `RunInspector.tsx` shows the pattern to match: a compact scope line, then one `StateCard` or the content.
- D14 in `OPEN-DECISIONS.md`.

**Design references.**
- `drawerScopeLine()` and `stateCard()` in `docs/ux-design/phase-2/prototype/ui.js`.
- The "State machine coverage" table in `docs/ux-design/phase-2/components-and-states.md`.
- Findings F-01 and F-03 in `docs/ux-audit/PHASE-1-UX-AUDIT.md`.
- The `#tools` section of `storybook/specs/grokptah.md`: an untrusted or unavailable source shows separately from one the user turned off.

**Behavior.**
- `panelState.ts` exports:
  - `resolvePanelState({ loading, error, isEmpty }): "loading" | "error" | "empty" | "content"`, with precedence error > loading > empty > content.
  - `userSafeError(raw: unknown): { message: string; detail: string | null }`. It turns raw errors (OS codes, paths, stack-like text, "os error 35", lock errors) into a short message, and keeps the raw text as `detail`. A store-lock error maps to "GrokPtah's saved work is already open in another window or service." (contract review §4.3).
- Each panel renders `LaneScopeLine compact` first, then exactly one state. In Tasks, the scope line already comes from `RunInspector`, so the two lists below it get only their own states.
- Error comes from `userSafeError(load.error)`, with Retry calling `onReload()`.
- `RightPanel` shows the "Switching Lane workspace" and "Archived Lane" cards in place of Files, Git, MCP and Rules, so those four mount only when the Lane's workspace is live. Do not repeat those cards inside a panel.
- Empty states name a useful action where one exists. MCP: "Add a server". Git: "Initialize repository", only if that action already exists in the panel; otherwise no button.
- An untrusted MCP server still shows its trust gate first.
- Keep every existing control and behavior. This is a presentation change, and the panels keep the `app.css` look.

**Acceptance criteria.**
- Unit tests for the `resolvePanelState` precedence and the `userSafeError` mappings.
- One table-driven component test per panel for loading, error, empty and content. Each asserts a single state at a time and the scope line. For Tasks, test the two lists and assert that `RunInspector` still gets its props.
- Existing panel behavior tests still pass.

**Done checks.** House-rule full checks.

## W2-E — Runtime targets screen (read-only)

```meta
status: ready
track: Screens
summary: Runtime screen listing Local desktop and the connected service with connection, workspace authority, what syncs, capabilities and Reconnect (Slice 5, read-only), in the Command Center's visual language.
owns: desktop/src/screens/RuntimeScreen.tsx, desktop/src/lib/runtimeTargets.ts
files: desktop/src/screens/RuntimeScreen.tsx, desktop/src/screens/RuntimeScreen.test.tsx, desktop/src/lib/runtimeTargets.ts, desktop/src/lib/runtimeTargets.test.ts, desktop/src/styles/components/RuntimeScreen.css, desktop/evidence/ux/scenes/W2-E.tsx, desktop/evidence-out/ux/W2-E/
issue: 609
```

**Goal.** Make local and hosted operation honest and visible: one screen that says where work can run, whether each target is connected, who owns workspaces there, and what does and does not sync.

**Issue.** #{issue} (part of #308).

**Files.** Replace C1's stub `desktop/src/screens/RuntimeScreen.tsx`. Create `desktop/src/lib/runtimeTargets.ts`, tests, CSS, and scene `W2-E.tsx` with its PNGs.

**Contracts.**
- `useLaneWorkspace()` fields `remoteStatus` (`RemoteServiceStatus` in `desktop/src/lib/protocol.ts`), `lanes`, `reconnectRemote` and `setDestination`.
- Ownership and sync facts come from §4.1 and §4.2 of `docs/ux-design/phase-2/delegated/GROK-BUILD-CONTRACT-REVIEW.md`, which is authoritative.
- D09–D11 in `OPEN-DECISIONS.md`, and "Runtime target" in `docs/AGENT_LANE_RUNTIME_MODEL.md`.

**Relation to the Command Center.** The Command Center shows the Agent host in one line ("Connected service" or "Local desktop"). This screen is the detail behind that line. Do not edit `CommandHome.tsx`; C4 links the two.

**Design references.**
- The `#service` section of `storybook/specs/grokptah.md` and `storybook/references/{dark,light}/service.webp`: a 2fr main column and a side column of at least 290px, stacking at 740px of container width. Leave out the pairing and device parts; they are not in this product yet.
- `screenRuntime()` in `docs/ux-design/phase-2/prototype/views.js`, and capture `d3-runtime-targets.png`.

**Styling.** The screen root gets `className="studio-ptah runtime-screen"` and imports `../styles/studio-tokens.css` before its own CSS. Use the `--studio-*` roles, and keep state colors to `StateChip` and `RuntimeChip`. No decorative artwork stands in for state.

**Behavior.**
- `runtimeTargets.ts` exports `buildRuntimeTargets(remoteStatus, lanes): RuntimeTargetView[]` with `{ id, kind, displayName, connection, workspaceAuthority, syncs: string[], doesNotSync: string[], supports: Record<"queues"|"steering"|"terminals"|"computer_use"|"approvals"|"promotion", boolean>, laneCount, lastError }`.
  - Local desktop is always present and connected.
  - The service entry appears when `remoteStatus.baseUrl` is set or `connected` is true. Its kind comes from `remoteStatus.runtimeTarget`, defaulting to `local_service`.
  - Terminals and Computer Use are false for service targets (contract §4.1).
  - The sync lists keep the meaning of §4.2, in short plain phrases.
- Each target has a card with:
  - its name and `RuntimeChip`;
  - a workspace authority line ("Desktop folders" or "Service allow-list");
  - "What syncs" and "What stays on this device" lists;
  - a capability table with a `<caption>` and `scope` headers;
  - a count of Lanes on this Runtime, as a button that switches to the Lanes destination;
  - the last error, under Technical details.
- Never show the bearer token or a full base URL query string. Show only the scheme and host.
- A Reconnect button on a disconnected service card calls `reconnectRemote()`. Show progress and a user-safe failure. After an explicit disconnect or a restart, the app holds no credentials, and `reconnectRemote` rejects with a message that says to connect again in the Agents panel. Show that message.
- No Lane retargeting controls here (D11).

**Acceptance criteria.**
- Unit tests for building targets (no service, connected hosted service, disconnected local service, error state) and for URL redaction.
- Component tests for the cards, table semantics, the Reconnect flow and its failure.
- Scene `W2-E` with frames for local only, connected service and disconnected service with an error. Commit its PNGs.

**Done checks.** House-rule full checks plus `npm run ux:capture -- --scene W2-E`.

# Wave 3 — Drawers, bulk archive and Agents spine

```meta
id: 3
gate: All Wave 2 stories merged, plus C4 (focused Lane shell + DrawerDock contract) and C3 (Agent lifecycle field and gates).
note: Prompts are written after Wave 2 lands, against the DrawerDock API C4 actually merges.
```

## W3-A — Queue and steering drawer

```meta
status: mapped
track: Drawers
summary: Move PromptQueuePanel and steering into the Lane-scoped Queue drawer (scope line first, positions, cancel queued).
owns: desktop/src/drawers/QueueDrawer.tsx
issue: 610
```

Outline: mount in C4's DrawerDock; scope line first; steering note to the active Run; ordered queued prompts with positions; cancel queued; badge count. Reference `drawerBody('queue')` in `prototype/ui.js`.

## W3-B — Changes and tests drawer

```meta
status: mapped
track: Drawers
summary: Changed files with +/− counts and observed test evidence with timestamps, scoped to the Lane.
owns: desktop/src/drawers/ChangesDrawer.tsx
issue: 611
```

Outline: reuse VerifiedChangePanel/CodingWorktreeDisposition data; "not observed" vs "none" distinction; promotion readiness.

## W3-C — Approvals drawer

```meta
status: mapped
track: Drawers
summary: Approval cards bound to Run id + file fingerprint with Review diff first / Approve / Deny; badge count; modal stays for blocking permission prompts.
owns: desktop/src/drawers/ApprovalsDrawer.tsx
issue: 612
```

Outline: never auto-approve; fingerprint revalidation messaging; capture `d1-approvals-drawer.png`.

## W3-D — Terminal and MCP/tools drawers

```meta
status: mapped
track: Drawers
summary: Terminal labelled with the Lane's workspace; MCP & tools with trust gate first and doctor behind details.
owns: desktop/src/drawers/TerminalDrawer.tsx, desktop/src/drawers/ToolsDrawer.tsx
issue: 613
```

Outline: TerminalPane keeps live attach semantics; panels from W2-D re-hosted.

## W3-E — Run history drawer

```meta
status: mapped
track: Drawers
summary: Durable Runs with state, origin, lineage (continues / retry-of), checkpoint inspect; wires the banner's resume/retry actions.
owns: desktop/src/drawers/RunHistoryDrawer.tsx
issue: 614
```

Outline: RunInspector content inside the drawer; Resume from checkpoint vs Retry Run distinguished (D15).

## W3-F — Bulk archive and restore

```meta
status: mapped
track: Screens
summary: Multi-select Lanes in the library by visible criteria, bulk Archive with consequence dialog (Lanes only, D06), Restore from Archived view.
owns: desktop/src/screens/LanesScreen.tsx
issue: 615
```

Outline: selection model in laneLibrary; no bulk retire; announce results; partial-failure reporting.

## W3-G — Agents roster

```meta
status: mapped
track: Agents
summary: Agents destination with roster cards — role, lifecycle and health as separate chips, current/last Lane runtime, Lane counts, checkpoint or "none yet".
owns: desktop/src/screens/AgentsScreen.tsx, desktop/src/components/AgentCard.tsx
issue: 616
```

Outline: `agentCard` and `screenAgents` in `prototype/views.js`; empty vs load-failed (store lock) states; captures `d2-agent-roster.png`, `d2-agents-empty.png`, `d2-agents-load-failed.png`.

## W3-H — Agent detail and lifecycle dialogs

```meta
status: mapped
track: Agents
summary: Agent detail with grouped active/archived Lanes, Pause / Retire / Unretire through ConsequenceDialog using C3's gates.
owns: desktop/src/screens/AgentDetail.tsx
issue: 617
```

Outline: retire blocked on queued/running Runs or live isolated approvals (D05); Proposed marker removed only where C3 shipped the gate.

# Wave 4 — Recovery, assignment and legacy retirement

```meta
id: 4
gate: All Wave 3 stories merged.
note: Mapped only.
```

## W4-A — Recovery actions and "Continue in another Lane"

```meta
status: mapped
track: Work surface
summary: Reconnect, Resume from checkpoint, Retry Run, Start new Run and Continue in another Lane as distinct operations with their own preconditions (D11, D15).
owns: desktop/src/components/ContinueElsewhereDialog.tsx
issue: 618
```

Outline: composer "Continue on another Runtime…" opens a dialog that creates or selects a different Lane; nothing moves.

## W4-B — Assign an ad-hoc Build Lane to an Agent

```meta
status: mapped
track: Agents
summary: D04 assignment UI over persistent_agent_attach_session — Build-only, non-rewriting, states the primary-resume limitation.
owns: desktop/src/components/AssignLaneDialog.tsx
issue: 619
```

Outline: no Chat attachment; no Agent-to-Agent reassignment.

## W4-C — Start Lane with Runtime choice

```meta
status: mapped
track: Screens
summary: "Start Lane" flow that chooses Runtime and workspace before the first prompt (D08), from the Lanes library and Agent detail.
owns: desktop/src/components/StartLaneDialog.tsx
issue: 620
```

Outline: runtime radio with live connection chips; service workspaces from the allow-list.

## W4-D — Retire the legacy Sessions sidebar and Live rail

```meta
status: mapped
track: Panels
summary: Remove the compatibility Sessions sidebar/Live rail once the D1 shell and Lanes library cover their jobs; migrate saved layout state.
owns: desktop/src/components/SessionBrowser.tsx, desktop/src/components/FleetStrip.tsx
issue: 621
```

Outline: keep search/history reachable through Lanes; migration of persisted tab/dock state is versioned.

# Wave 5 — Expert supervision mode

```meta
id: 5
gate: All Wave 4 stories merged, plus C5 (supervision zones + pinned Inspector contract).
note: Mapped only.
```

## W5-A — Supervision zones with per-zone composer

```meta
status: mapped
track: Supervision
summary: Two (max three) self-labelled zones, each owning its Lane and composer; Focus exit preserves Lane context and queue position (D03, D18).
owns: desktop/src/screens/SupervisionScreen.tsx
issue: 622
```

Outline: capture `d3-supervision-workspace.png`.

## W5-B — Inspector pin control and narrow stacking

```meta
status: mapped
track: Supervision
summary: Inspector changes only through its keyboard-operable pin control; narrow layout stacks zones then Inspector in reading order.
owns: desktop/src/components/SupervisionInspector.tsx
issue: 623
```

Outline: capture `narrow-d3-supervision-workspace.png`.

## W5-C — Supervision regression and a11y suite

```meta
status: mapped
track: Supervision
summary: Simultaneous queue, approval, diff/test and focus transitions stay scoped per zone; heading order and focus-never-mutates tests.
owns: desktop/src/screens/SupervisionScreen.test.tsx
issue: 624
```

Outline: Slice 6 regression column of the roadmap.

# Claude track

## C0 — Repository cleanup before Wave 1

```meta
wave: 1
gates: 1
status: merged
track: Claude
summary: Archive-tag, close and delete stale PRs and branches per the confirmed inventory; promote integration to main.
owns: docs/codex-waves/cleanup-inventory.md
issue: 632
```

Waits for your confirmation of the proposed list in `docs/codex-waves/cleanup-inventory.md`.

## C1 — Shell decomposition and LaneWorkspace context

```meta
wave: 1
gates: 2
status: merged
track: Claude
summary: Behavior-preserving split of App.tsx into shell/, panels/ and screen stubs, plus useLaneWorkspace() and the destinations flag.
owns: desktop/src/App.tsx, desktop/src/shell/AppShell.tsx, desktop/src/shell/useShellController.ts, desktop/src/shell/LaneWorkspaceContext.tsx, desktop/src/shell/LaneStage.tsx, desktop/src/shell/RightPanel.tsx, desktop/src/shell/ShellOverlays.tsx, desktop/src/shell/navigation.ts, desktop/src/styles/app.css
issue: 625
```

Shared foundation, merged on Dec 23 as #647. The exact surface, updated on Dec 23 for the Command Center, is `docs/codex-waves/contracts/shell-layout.md`. It mounts `LiveAnnouncerProvider`, keeps the Command Center a modal over every destination, and gives Composer and the panels their props. Its merge met Gate 2.

## C2 — UX evidence harness

```meta
wave: 1
gates: 2
status: merged
track: Claude
summary: Fixture-driven scene renderer and Linux headless capture (npm run ux:capture) so every UI PR carries before/after screenshots.
owns: desktop/evidence/ux/, desktop/src/test/fixtures/lanes.ts, desktop/package.json
issue: 626
```

Contract/test infrastructure. Adds `makeLaneWorkspace()` fixtures and the `ux:capture` script.

## C3 — Agent lifecycle contract

```meta
wave: 1
gates: 3
status: ready
owner: codex
track: Claude
summary: Codex, on Astra 6.3 (high effort). Add an Agent lifecycle (active / paused / retired) with mutation gates in the bridge, service and protocol. Retire is blocked by live Runs or isolated approvals. Claude reviews adversarially.
owns: crates/codegen/grokptah-agent-bridge/src/orchestration/types.rs (AgentRecord), crates/codegen/grokptah-agent-bridge/src/orchestration/service.rs (lifecycle methods), crates/codegen/grokptah-service (Agent projection), desktop/src-tauri (lifecycle commands), desktop/src/lib/protocol.ts, desktop/src/lib/api.ts
files: crates/codegen/grokptah-agent-bridge/src/orchestration/types.rs, crates/codegen/grokptah-agent-bridge/src/orchestration/service.rs, crates/codegen/grokptah-agent-bridge/src/orchestration/store.rs, crates/codegen/grokptah-agent-bridge/tests/agent_lifecycle.rs, crates/codegen/grokptah-service/src/, desktop/src-tauri/src/, desktop/src/lib/protocol.ts, desktop/src/lib/api.ts, desktop/src/lib/agentLifecycle.test.ts
issue: 627
```

**Recommended model.** This is a cross-crate change to a persisted format, with authority rules. Run it on Astra 6.3 at high effort.

**Goal.** A durable Agent can be paused (it keeps its identity and history, but starts no new Run) and retired (permanent and read-only, while its history stays readable). The bridge and service enforce this, not only the UI. Wave 2 already reads `PersistentAgent.lifecycle`, and treats a missing value as active.

**Issue.** #{issue} (part of #308). This is contract prerequisite 5 in `docs/ux-design/phase-2/integration/IMPLEMENTATION-ROADMAP.md`.

**Shared-file exception for this story only.** The house rules bar Codex from `desktop/src/lib/protocol.ts` and `desktop/src/lib/api.ts`. This story may edit them, and only to add the lifecycle field, the two commands and their types. No Wave 2 story edits those files, so nothing running at the same time collides. Do not edit any other barred file, and do not touch `desktop/src/shell/` or any component.

**Contract (write it first, in `docs/codex-waves/contracts/agent-lifecycle.md`).**
- `AgentRecord` gains `lifecycle: AgentLifecycle` (`Active`, `Paused` or `Retired`), serialized as `"active" | "paused" | "retired"` with `#[serde(default)]` = `Active`. That way old records read as active and no migration is needed. If you find you do need a schema version, follow the house migration rule.
- `lifecycle` is separate from `AgentState`, which describes the latest work (Active, Waiting, Interrupted, Failed, Completed). Do not merge the two.
- Transitions:
  - Active ↔ Paused, both ways.
  - Active or Paused → Retired, one way only.
  - Retired → anything is rejected.
- Gates, enforced in the bridge's orchestration service, so the desktop, the hosted service and any SDK client all hit them:
  - A paused or retired Agent cannot start, resume, retry or receive a Run, a routine fire, or Work assignment. Each attempt returns a typed error with a user-safe message ("This Agent is paused. Resume it to start work.").
  - Pausing does not stop a Run that is already running. It stops the next one.
  - Retire is rejected while the Agent has a live Run (queued, running or awaiting approval) or an isolated approval that has not been decided. The error says how many of each, matching `retireAgentCopy` in `desktop/src/lib/consequenceCopy.ts`.
  - Lifecycle changes are authorized like other Agent mutations (see `authorize_persistent_agent_request`) and recorded with who changed them and when.
- Projection: the service's Agent projection and the desktop `PersistentAgent` type in `protocol.ts` gain `lifecycle?: "active" | "paused" | "retired"`. Missing means active, as `docs/codex-waves/contracts/shell-layout.md` already says.
- Commands: `set_persistent_agent_lifecycle(agentId, lifecycle, requestId)` in the Tauri layer and the service API, idempotent by `requestId`, with a wrapper in `api.ts`. Nothing in the UI calls it yet. W3-H builds the dialogs.

**Tests.**
- Rust integration tests in `crates/codegen/grokptah-agent-bridge/tests/agent_lifecycle.rs`:
  - every allowed and every rejected transition;
  - each gate (start, resume, retry, routine fire, Work assignment) for paused and for retired;
  - retire blocked by a live Run and by an undecided isolated approval, with the counts in the error;
  - an old record without the field loading as active;
  - a replayed `requestId` returning the first result;
  - authorization denied for a caller who doesn't own the Agent.
- Service tests for the projection and the API.
- A Vitest test that the `api.ts` wrapper passes its arguments through.

**Done checks.** House-rule full checks, plus the Rust checks in each crate you touched. The bridge's unit tests compile only on macOS; on Linux run its integration tests with `cargo test --locked --test agent_lifecycle -- --test-threads=1`, and list anything you could not run.

**Expect an adversarial review.** Claude will try to start work on a paused Agent through every entry point (desktop, service, SDK, routines, Work assignment), retire one with a Run in flight, and replay requests. Close those paths before you mark the PR ready.

## C4 — Focused Lane Workbench shell and drawer dock

```meta
wave: 2
gates: 3
status: planned
owner: codex
track: Claude
summary: The Command Center becomes the Home destination, and the shell takes its visual language: a rail with Home / Work / Lanes / Agents / Runtime, the focused Lane column, Home linked to the new screens, and the DrawerDock every Wave 3 drawer mounts into.
owns: desktop/src/shell/AppShell.tsx, desktop/src/shell/Sidebar.tsx, desktop/src/shell/LaneStage.tsx, desktop/src/shell/RightPanel.tsx, desktop/src/shell/ShellOverlays.tsx, desktop/src/shell/DrawerDock.tsx, desktop/src/shell/navigation.ts, desktop/src/styles/app.css, desktop/src/components/CommandHome.tsx, desktop/src/lib/commandLaunch.ts, docs/codex-waves/contracts/shell-layout.md
issue: 628
```

Owner changed on Dec 26: Codex builds it (suggest Astra 6.3, high effort), and Claude reviews adversarially. The full Codex prompt is written when Wave 2 has merged, because C4 restyles files Wave 2 owns. It then edits `App.tsx`, `app.css` and the shell files for that story only, while no other story is running. The outline below is what that prompt will cover. Rewritten on Dec 23 for the Command Center (#634); it gates Wave 3.

- **Home destination (your decision, Dec 23).** The Command Center becomes the app's home screen, not a window over it. Add `"home"` to `Destination` in `navigation.ts` and make it the launch destination, which replaces the "Open on launch" checkbox. `CommandHome` renders in the stage as a screen instead of a `<dialog>`. Its own side navigation merges into the rail, and its "Back to workspace" button and its Esc handling go away. Moving it out of `ShellOverlays.tsx` updates the "Command Center and destinations" section of `contracts/shell-layout.md` in the same PR. Ctrl/Cmd+K search keeps working on the home screen. The Agent builder stays a page of Home.
- **Rail.** Replace C1's segmented control with the rail from `storybook/specs/grokptah.md` ("Desktop frame"): a 222px navigation column, a 68px icon rail from 760 to 1119px of width with an expand action, and a 244px drawer below 760px. Destinations: Home (the Command Center), Work, Lanes, Agents and Runtime. Turn the destinations flag on by default. The Sessions sidebar stays behind a compatibility flag until W4-D.
- **Tokens.** Move the shell frame, Lane column and right panel to the `--studio-*` roles under one `studio-ptah` root, with `app.css` keeping only legacy and global rules. `StateChip`, `RuntimeChip`, `LaneBanner` and `StateCard` get a studio-token mapping for the `--state-*` roles, so they look the same in both places. Check contrast in both themes against `storybook/design/TOKENS.md`.
- **Home links.** "View all" on its Desktop Lanes page opens the Lanes screen, its Agents page links to the Agents destination, and the Agent host line opens the Runtime screen. Its `laneStatus()` is replaced by `deriveLaneUiState` and `laneStateCopy`, so the state words match the rest of the app. It stays read-only, and opening a Lane from it switches to Work.
- **DrawerDock.** The contract every Wave 3 drawer mounts into: one drawer at a time per Lane, each scoped to an explicit Lane id, with a `LaneScopeLine` header, Escape closing it and returning focus, and its state kept across destination switches. Live regions stay outside any modal, because content behind a modal dialog is inert and is not announced.
- **Evidence.** A `C4` scene of Home and the frame at all three widths, and a before/after review under C7.
- **Wave 3 follow-up.** W3-G (Agents roster) is written after C4 merges, against Home's Agents page, so the two don't become two different rosters.

## C5 — Supervision mode contract

```meta
wave: 4
gates: 5
status: planned
owner: codex
track: Claude
summary: Zone ownership and pinned-Inspector contract for D3 (D18), including the focus-never-mutates rule, before Codex builds Wave 5.
owns: desktop/src/shell/supervision.ts
issue: 629
```

Owner changed on Dec 26: Codex builds it, and Claude reviews adversarially. Design-critical; it defines the zone model and pin semantics. Its prompt is written when Wave 3 has merged.

## C6 — Lane-scoped Computer Use operator controls

```meta
wave: 5
gates: 0
status: planned
owner: codex
track: Claude
issue: 273
summary: Slice 7 — Computer Use drawer with target, grant, budgets, freshness and sticky Pause / Stop / Take over / Steer, failing closed (#273).
owns: desktop/src/components/ComputerCockpit.tsx
```

Owner changed on Dec 26: Codex builds it (suggest Astra 6.3, high effort), and Claude reviews adversarially against #273 and the threat model, trying to break every fail-closed path. Its prompt is written once C4's DrawerDock merges, because the controls live in a drawer.

## C7 — Wave UX reviews and Help terminology

```meta
wave: 2
gates: 0
status: planned
track: Claude
summary: Append-only expert UX/accessibility review record per wave on the assembled head (PASS/BLOCK), and Semantic Help corpus updates for the new vocabulary.
owns: docs/ux-review/, crates/common/grokptah-help-contract/src/data.rs
issue: 630
```

Runs at every wave gate; P0/P1 findings block the next wave (#308 comment, 2026-08-23). Since Dec 26 Claude keeps only the review itself, which is the adversarial part. The Help corpus wording becomes a short Codex prompt at each wave's end, built from the review's findings.
