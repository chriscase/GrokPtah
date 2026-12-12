# GrokPtah desktop implementation

[Design target](../specs/grokptah.md#command) · [15 implementation stories](../plan/04-grokptah.md) · [Epic #633](https://github.com/chriscase/GrokPtah/issues/633) · [Companion app](https://github.com/chriscase/ContextDesk/tree/integrate/design-studio/mobile)

GrokPtah is an independent desktop app. Open **Lanes → Command Center** to see active work and choose **Open on launch** to return after session restoration. Clear it to keep the normal workbench at startup. Escape clears a search or leaves the dashboard. The original permission dialog takes priority.

![Command Center showing open Lanes, a request and the agent roster](command-dark.png)

## Follow a request

1. Confirm the runtime and Lane above the search field. Use Ctrl+K or Cmd+K to filter. The dashboard shows the current Work scope, open desktop Lanes and available records. It cannot establish a complete history across installations.
2. In **Work queue**, review the loaded item counts. Search narrows the totals to matching items. The Home counters cover desktop Lanes and queued prompts. Opening a request selects its exact ID in Work. A disconnection or stale scope prevents acting through that entry.
3. Choose an interrupted Lane or a specific Run. Review events, permissions and **Usage & cost**. Partial measurements and missing prices stay explicit. Selecting a record never retries the previous turn.
4. Open **Agents & service** to inspect the roster and policy. Policy updates re-read the visible policy before submission. The runtime must provide an atomic revision check to fully prevent competing writes.
5. In **Routines**, inspect the saved trigger, time, catch-up behavior, limits and activation history. Interval projections use the runtime's next timestamp. Calendar and one-time entries show the stored next fire. The current desktop creates manual routines. Operator actions use the existing runtime API and the runtime owns scheduling.

| Compact light layout | Scoped queue | Routine inspector |
| --- | --- | --- |
| [![Light dashboard](command-light.png)](command-light.png) | [![Queue with its own counts](work-queue.png)](work-queue.png) | [![Routine timing and history](routine.png)](routine.png) |

## Plan a general-purpose agent

Choose **Build an agent**. Try **Daily brief**, **Code review** or **Custom**. Pick an eligible Build Lane and specify a relative folder, instructions, proposed reads, schedule and limits. Review exactly what would be exported. Check free text for private information. The credential filter catches common forms only.

**Save JSON** and **Copy proposal** export a disabled draft. A proposal carries a Lane identifier and relative folder. It omits the connection, absolute workspace, credentials and transcript. Leaving the editor discards the in-memory draft. Nothing is installed, scheduled or run. Applying a proposal needs a versioned host operation that resolves identity and destination again, validates permissions and limits, and records a separate authorization.

| Draft | Review |
| --- | --- |
| [![Daily brief with an existing Lane](agent-builder.png)](agent-builder.png) | [![Disabled code review proposal](review-compact.png)](review-compact.png) |

## Import a reviewed summary

In [ContextDesk War Room](https://github.com/chriscase/ContextDesk/blob/integrate/design-studio/storybook/implementation/README.md#pass-a-question-to-grokptah), an authorized case operator manually authors and approves a local summary. Try the [synthetic JSON](../../desktop/scripts/fixtures/reviewed-evidence.json) without connecting to either service.

1. Choose **Build an agent → Import JSON**. Read the preview before **Use as draft** replaces the current draft. Treat all evidence as unverified. An alias or request ID proves neither authorship nor permission to access the original case.
2. Choose a fresh Build Lane, name the agent and enter your own instructions. Select proposed reads again. The question, observation, uncertainty and expected check stay separate from instructions.
3. **Check a sample request** compares one hypothetical action, duration and token count against this draft. It makes no model or tool calls. A passing example confers no authority.
4. **Review proposal** shows a disabled document. With evidence the proposal uses version 2, which embeds the unsigned version 1 summary. Plain proposals use version 1. Both are limited to 16 KiB. Reopening either requires new Lane selection. Evidence-bearing imports clear the requested reads too.

| Unverified context | Local limits check |
| --- | --- |
| [![Imported case summary](evidence.png)](evidence.png) | [![Sample over token limit](limits-compact.png)](limits-compact.png) |

## Review an isolated change

Open **Work → Verified change** on a local Build Lane. Enter a concrete objective and one allowed relative path per line. Review readiness before starting a supervised attempt. For an existing assignment, select the exact Work item and refresh its status. Inspect the changed paths, required checks, source revision, candidate digest and approval. The [patch viewer](../../desktop/src/components/ChangeDiff.tsx) is also available for supported Run evidence. Choose a file, switch between split and unified lines or expand the review. Escape returns focus.

An incomplete patch blocks Apply. A different selection withdraws the current decision. Apply and Discard each recheck the candidate and submit the reviewed Work revision and digest through the existing local service. Discard has its own confirmation. The separate coding worktree controls expose a digest only. They cannot reconstruct a patch from it.

| Split review | Unified review |
| --- | --- |
| [![Split patch](patch-split.png)](patch-split.png) | [![Unified patch](patch-unified.png)](patch-unified.png) |

[Embedded review](patch-panel.png) · [Assignment tests](../../desktop/src/components/VerifiedChangeAssignment.test.tsx) · [IPC contract tests](../../desktop/src/lib/verifiedChangeRevision.test.ts)

## Check a model

In **Settings → Models & usage**, inspect the selected model and endpoint, credential state, billing information and capability evidence. **Review qualification** explains the synthetic prompts and potential charges. Only confirm for a saved model on the intended route. No account is linked or provider tested by viewing this screen. No new subscription entitlement is assumed.

| Route review | Capability results |
| --- | --- |
| [![Saved model route](models.png)](models.png) | [![Capability results](qualification.png)](qualification.png) |

## Implementation map

| Stories | Current path | Remaining scope |
| --- | --- | --- |
| E4-01, E4-04, E4-05 | [Command Center](../../desktop/src/components/CommandHome.tsx), [scoped reads](../../desktop/src/lib/useCommandSnapshot.ts) and [agent panel](../../desktop/src/components/PersistentAgentPanel.tsx) | Cross-runtime identity, historical replay and durable steering after reconnect |
| E4-02, E4-03 | Existing service connection and [model routes](../../desktop/src/components/ProviderRoutes.tsx) | Installer recovery, server-verified provider identity, quota and supported account flows |
| E4-06, E4-07 | [Permission review](../../desktop/src/components/PermissionModal.tsx), [Run Inspector](../../desktop/src/components/RunInspector.tsx) and [measured usage](../../desktop/src/components/RunUsage.tsx) | Atomic policy revision, authoritative price and budget enforcement, device approval receipts |
| E4-08, E4-09 | Existing tools and knowledge paths retain authority | New per-source grant management, knowledge review and revocation workflows |
| E4-10, E4-11 | Scoped Work selection, [routine review](../../desktop/src/components/RoutineBoard.tsx) and [refresh checks](../../desktop/src/lib/useWorkRoutines.ts) | Multi-worker recovery proof, creating scheduled triggers and disconnected scheduler verification |
| E4-12 | [Builder](../../desktop/src/components/AgentBuilder.tsx) and [draft validation](../../desktop/src/lib/agentProposal.ts) | Host validation, activation, pause, audit and rollback |
| E4-13, E4-14, E4-15 | Split and unified diffs, digest and revision rechecks, existing Git and terminal surfaces, import of a manually reviewed unsigned summary | Live isolation and recovery proof, Lane-scoped terminal redesign, signed evidence and authenticated return receipts |

## Verification

The [browser walkthrough](../../README.md#quick-start) uses the Command Center, patch viewer and agent builder with in-memory fixtures. In `desktop/` after `npm ci`, run `npm run demo` for loopback or `npm run demo:static` for one file. Run `STUDIO_SCREENSHOT_DIR=/tmp/grokptah-demo npm run test:demo` with Playwright Chromium. The [split patch](demo-patch.png) and [builder](demo-builder.png) in the project README use `gp-demo-patch.png` and `gp-demo-builder.png` from this test. The [Command Center](command-dark.png) and [evidence](evidence.png) images use the desktop harness below.

In `desktop/`, run `npm ci`, `npm run typecheck`, `npm test -- --maxWorkers=2` and `npm run build`. Run `node scripts/command-browser.mjs` with Playwright Chromium or a `CHROMIUM_PATH` override. Set `STUDIO_SCREENSHOT_DIR` to a private output directory to capture the full and compact dashboards, queues and proposals.

The browser harness loads the built desktop bundle with a simulated Tauri bridge, rejects external requests, checks downloaded bytes, reopens the evidence-bearing proposal, checks that reads and Lane are cleared and watches for execution requests. Screenshots use synthetic records, including focused component fixtures for settings, patches and routines. Native downloads, real credentials, a live service and provider billing require separate validation.

[Orbit](../../desktop/src/components/CommandOrbit.tsx) and [identity glyphs](../../desktop/src/components/AgentSignature.tsx) derive from the [approved artwork](../art/README.md). The orbit is decorative. Glyphs are keyed by agent identity, and status is always conveyed separately. The pinned [design snapshot](../README.md) can be checked offline.
