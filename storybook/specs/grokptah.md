# GrokPtah screen specifications

Use each heading as the Storybook hash, such as `#command`. Select a preview to inspect its initial state. Follow the linked components for keyboard behavior and alternate states. [The GrokPtah implementation plan](../plan/04-grokptah.md) maps E4 story numbers to service changes, existing code and acceptance tests. [Mobile handoffs](mobile.md) reference the same sample run.

**Desktop frame.** [PtahShell](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/PtahShell.tsx) and [its stylesheet](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/styles/ptah.css) use a 222 px navigation column, a 62 px header and separately scrolling navigation and content. At viewport widths from 760 to 1119 px, default to a 68 px icon rail with an expand action. Below 760 px open navigation as a 244 px drawer. At 540 px or less omit the host breadcrumb. Mark Agents for the builder, Tasks & queues for a run and Projects for a build. Label Service home as Infrastructure in navigation. Search with Ctrl/Cmd+K, open the first match with Enter and dismiss with Escape. The cross-product shortcuts and story controls belong to the review environment. GrokPtah must work independently.

**Layout conventions.** Apply [shared shell rules](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/styles/shell.css), [tokens](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/styles/tokens.css) and [dialog behavior](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/ui.tsx). Center content within 1440 px, with horizontal padding clamped between 18 and 48 px at 3vw. Use Inter for interface text and JetBrains Mono for commands and IDs. Keep status labels legible in both themes. Panels use a 1 px border and 14 px radius. Dialogs cap at 492 px wide and 88dvh tall with at least 16 px side margins. Width thresholds below refer to the **content container**, inclusive, after the navigation rail takes its space.

**State contract.** [Agents.tsx](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/Agents.tsx) and [Operations.tsx](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/Operations.tsx) share in-memory examples within a browser document. Reload restores the seed data. The service must own durable Agent identities, Lane contexts, Work objectives, bounded Run attempts and approvals. Subscribe by host and stable ID. Reconnecting restores observations without starting work. A missing, disconnected or unauthorized host must disable affected actions and explain recovery. Reset demo is solely a review control.

## command

**Command Center** · [CommandCenter.tsx](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/CommandCenter.tsx) · [command.css](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/styles/command.css) · E4-01 · E4-10

[![Command Center with a task prompt, one decision, four agents and recent work](../references/dark/command.webp)](../references/dark/command.webp)

- **Layout** Cap the page at 1410 px. In the lead panel, keep the title and composer within 55% of the width up to 640 px. Clip the decorative 1240 × 624 orbit canvas on the right. Follow with a pending-only amber request, four agent cards with 15 px gaps and five recent work rows. At 910 px widen the introduction to 64%, use two cards per row and omit the source column. At 670 px use the full width for the introduction, fade the orbit and retain task title and state. At 425 px remove the tiny activity bars.
- **Interaction** Open the host status, conversations, builder or automations directly. Require a nonblank task of up to 220 characters and an agent who is neither paused nor blocked. Review the assignee before creating one queued item. Atlas, W-048 and the request open [run](#run). Other rows open the matching agent or queue detail.
- **Production** Resolve fixture indexes to durable IDs in production. On first launch with no eligible agent, keep conversation and creation available.

## builder

**Agent builder** · [Builder.tsx](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/Builder.tsx) · [builder.css](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/styles/builder.css) · E4-03 · E4-06 · E4-12

[![Agent builder with a natural-language objective and editable proposal](../references/dark/builder.webp)](../references/dark/builder.webp)

- **Layout** Within 1360 px, split the conversational brief and proposal 1.18 to 1. Reserve 365 px for the proposal and scale the gap from 20 to 65 px. At 830 px stack the proposal below the brief. At 425 px stack paired settings.
- **Interaction** Offer CI investigator, Research brief, Personal planner and Custom. Limit the objective to 480 characters and refinements to 180. The fixture recognizes a few phrases. Broader permissions require the explicit Read only, Ask before changes or Bounded autonomy control. Changing project resets model and access to local and read-only. Keep private notes local. Block blank fields, duplicate agent names regardless of case and unsent refinements. Require integer limits of 1–60 minutes and 1–100 thousand tokens. Show the API budget for hosted models. Preview the three proposed steps and exclusions before saving. On-demand agents start Ready and scheduled agents start Paused.
- **Production** Revalidate policy, project revision, model capabilities and spending limits on the host. A preview neither authenticates a provider nor enables a schedule.

## conversations

**Conversations** · [Operations.tsx · Conversations](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/Operations.tsx) · [operations.css](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/styles/operations.css) · E4-05

[![Conversation list and Checkout recovery plan with three steps](../references/dark/conversations.webp)](../references/dark/conversations.webp)

- **Layout** Use a thread column at 27% clamped to 225–310 px, a 19 px gap and a fluid conversation at least 500 px high. Cap the user bubble at 91%. Keep the composer after the transcript. At 715 px place the list above the thread with a 225 px scroll limit. At 470 px allow the heading controls to wrap.
- **Interaction** Search title, mode and original question. In Plan, open Checkout recovery, review the three steps and queue one objective for Atlas in checkout-api. Replace the submission action with a queue link after confirmation. Test execution still needs approval. Research links to the frozen evidence. Chat links to the isolated build. New conversations and follow-ups are removable local drafts in this preview.
- **Production** Bind actual messages to the selected runtime, Agent, Lane and conversation. Recheck the destination if selection changes during composition. Preserve the draft on disconnect. Deduplicate plan submission and display the existing Work ID after an ambiguous response.

## queue

**Tasks & queues** · [Operations.tsx · Queue](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/Operations.tsx) · [operations.css](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/styles/operations.css) · E4-10

[![Work queue split into Waiting, In progress, Needs input and Closed](../references/dark/queue.webp)](../references/dark/queue.webp)

- **Layout** Lay out four equal columns with 16 px gaps and 18 px card padding. Switch to two columns at 910 px and one at 470 px. Preserve the same reading order. Waiting contains queued and blocked work, In progress contains running work, Needs input contains review and failed work, and Closed contains done and cancelled work. Show each count and an explicit empty column after filtering.
- **Interaction** Filter by agent. New task takes an owner and a trimmed objective up to 140 characters. Open a card or `#queue/49` for detail. Offer hold, release, cancel and retry according to state. Route the Atlas approval case to [run](#run). Approval moves W-048 to Running and denial to Blocked.
- **Production** The preview edits an array. Production needs paged Work records, revision-checked transitions and idempotent creation. A retry creates a distinct attempt. If another operator claims the task, refresh its state and explain why the previous action is unavailable.

## routines

**Automations** · [Operations.tsx · Routines](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/Operations.tsx) · [operations.css](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/styles/operations.css) · E4-11

[![UTC daily schedule with agent names, hourly marks and enabled or paused states](../references/dark/routines.webp)](../references/dark/routines.webp)

- **Layout** Align each row in a flexible 180 px minimum label, a 1.6fr timeline and a 120 px status cell. Render 24 hourly marks with taller active ticks and the cadence in text. Reduce the 28 px gap to 16 px at 910 px. At 715 px hide the scale, move the marks to a second row and reserve 110 px for status. At 470 px use an 8 px gap.
- **Interaction** List scheduled agents and independent routines. Create an objective, choose its agent and select hourly, every four hours or daily at 06:00, 09:00 or 18:00 UTC. Review before saving. Editing, pausing and enabling affect future admissions. Queue once creates a separate Work item subject to the same limits and approvals.
- **Production** The marks illustrate a schedule. The service must persist the time zone, calculate actual next occurrences, deduplicate each slot and report skipped missed or overlapping occurrences. Pausing leaves in-flight work visible.

## projects

**Projects** · [Operations.tsx · Projects](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/Operations.tsx) · [operations.css](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/styles/operations.css) · E4-13 · E4-14

[![Three projects above a file and agent list and a numbered source preview](../references/dark/projects.webp)](../references/dark/projects.webp)

- **Layout** Place checkout-api, runbooks and docs in three equal cards with 15 px gaps. Below, give the file tree and assigned agents 27% of the width clamped to 225–310 px. Use a 40 px line-number gutter and 13 px monospace source. At 715 px wrap the selector, simplify summaries and place file choices above the reader. Keep long lines horizontally scrollable inside the reader.
- **Interaction** Selecting a project resets file selection and refreshes agent assignments. In checkout-api open the seven-line change, Terminal or Worktree in [build](#build) with the corresponding inspector tab selected. Other project types can remain readable without Git actions.
- **Production** The example files are embedded strings. Resolve real paths against the authorized project root and bind the inspection to a Lane and revision. If the root moves, permissions change or Git is unavailable, report that condition and preserve any still-authorized document browsing.

## knowledge

**Knowledge** · [Operations.tsx · Knowledge](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/Operations.tsx) · [operations.css](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/styles/operations.css) · E4-09

[![Scoped facts with provenance and a panel explaining which agents can read them](../references/dark/knowledge.webp)](../references/dark/knowledge.webp)

- **Layout** Give the facts panel 1.8fr and the reader list a minimum 270 px with an 18 px gap. Place the list below the facts at 715 px. At 470 px allow search to fill the row. Keep scope, owner and provenance visible with every editable item.
- **Interaction** Switch among Project, Agent private and Team. Filter by owner and text. Present the authorized reader list for the active scope. Team sharing is off in this example, so explain the restriction and suppress editing there. Add or edit a fact after trimming it and checking for blanks or duplicates within that owner and scope. Confirm removal before hiding the fact.
- **Production** The example mutates session data. The service must authorize both read and write against stable owner IDs, store provenance and invalidate recalled facts on permission changes or deletion. Discarding a worktree cannot undo a separately committed knowledge change.

## tools

**Skills & tools** · [Operations.tsx · Tools](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/Operations.tsx) · [operations.css](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/styles/operations.css) · E4-08

[![Searchable tool and skill cards grouped by origin with availability indicators](../references/dark/tools.webp)](../references/dark/tools.webp)

- **Layout** Use three cards across with 15 px gaps and a 37 px icon badge. Show source, identity, summary and availability in text. At 910 px use two columns. At 470 px use one column and a full-width search control.
- **Interaction** Switch between All, Skills, MCP and Built-in. Match names, keys and summaries. Show a no-match message. Open the initially disabled Issue browser to inspect its key and policy. Cancel leaves its state untouched. Enabling or disabling applies to new sessions. Existing agent restrictions and per-action approval requirements still apply.
- **Production** The fixture tracks disabled names. Production should key each entry by origin, immutable version and capability. Check trust and effective Agent permissions on the host before dispatch. Show unavailable, changed or untrusted sources separately from a deliberate disable. Refresh the policy before accepting a change to a stale entry.

## approvals

**Approvals** · [Operations.tsx · Approvals](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/Operations.tsx) · [operations.css](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/styles/operations.css) · E4-06 · E5-11

[![Approval request with an exact command, host, limits and decision actions](../references/dark/approvals.webp)](../references/dark/approvals.webp)

- **Layout** Use a 0.85fr list with a 250 px minimum, an 18 px gap and a 2fr detail panel. Stack at 715 px and compact the tabs at 470 px. Distinguish Requests from History. Show a clear empty state when all requests have decisions.
- **Interaction** Review Atlas on studio-01, run #184, the isolated checkout-api worktree and `npm test -- checkout` once for two minutes without network or push. Inspect the patch, view the run or open [mobile review](mobile.md#approval). Deny records a refusal immediately here. Allow once opens a second confirmation. Move the resolved request to History with actor and outcome. Earlier decisions are read-only.
- **Production** The shared browser fixture projects the result to desktop and phone. The service must atomically validate actor, request digest, expiry, current worktree and policy revision. A repeated decision returns the recorded receipt. A changed command requires fresh review. Test permission confers no authority to promote changes.

## costs

**Activity & costs** · [Operations.tsx · Costs](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/Operations.tsx) · [operations.css](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/styles/operations.css) · E4-03 · E4-07

[![Estimated API spend, stacked token activity and a per-run breakdown](../references/dark/costs.webp)](../references/dark/costs.webp)

- **Layout** Place a spend panel of at least 240 px beside a 1.5fr chart. Pair the 38 px total with 135 px stacked token bars and a five-column run list. At 910 px hide the route column. At 715 px stack panels and omit the agent column. At 470 px put the ID on its own line. Retain omitted fields in run details.
- **Interaction** Filter Today or 7 days by agent. Recompute totals, chart and rows together. Show an empty interval explicitly. Open a row for input tokens, output tokens and estimated cost. Run #184 links to [run](#run).
- **Production** The example prices one million input tokens at USD 2 and output tokens at USD 8. Local API spend excludes machine costs. Production must preserve the provider, effective price revision and billing route for each attempt. Label missing usage or unknown prices as unavailable. Enforce budgets at admission and during execution on the host.

## agents

**Agents** · [Agents.tsx · Roster](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/Agents.tsx) · [agents.css](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/styles/agents.css) · E4-01 · E4-04

[![Agent roster with host capacity, activity history, cadence and current state](../references/dark/agents.webp)](../references/dark/agents.webp)

- **Layout** Pair a host summary of at least 270 px with a 2.1fr activity panel. Keep the chart 106 px high with 24-hour and seven-day views. Follow with roster rows showing signature, objective, workspace, cadence, state and activity. At 914 px drop row activity. At 740 px stack summaries, shrink the chart to 68 px and omit cadence. At 545 px hide workspace and legend, limiting the objective to two lines.
- **Interaction** Filter the list or open [builder](#builder). Atlas opens [run](#run). Other agents open details to inspect scope and limits, toggle a routine or request a start. Running agents link back to the host. Explain when all four sample slots are reserved.
- **Production** Use durable AgentSpec revisions and Lane associations in production. Compute capacity at admission, including reservations. A routine pause stops future starts while running attempts remain inspectable. Refresh on lifecycle conflicts and preserve the selected identity across reordering.

## run

**Run #184** · [Agents.tsx · Run](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/Agents.tsx) · [agents.css](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/styles/agents.css) · E4-01 · E4-06

[![Atlas run timeline paused for one checkout test with host and budget context](../references/dark/run.webp)](../references/dark/run.webp)

- **Layout** Give the timeline 2fr and the secondary column at least 290 px with an 18 px gap. At 740 px put the secondary cards side by side below the timeline. At 545 px stack those cards and wrap actions. Keep the current step and its action adjacent.
- **Interaction** Show two complete steps, a test decision and a future report. Snapshot #04 links the payments warning and gateway timeout 377 ms apart on the same trace. Preserve the uncertainty about cause. Open the prepared test in [build](#build). Show Atlas, studio-01, Lane, project and 8,460 of 20,000 tokens alongside the command. Allow once requires confirmation. Approval changes the step to running tests. Denial pauses the attempt and blocks its Work item.
- **Production** Only a terminal host event can establish test success. Reconnect by run and event sequence, deduplicate replay and flag gaps. If a phone resolves the request, replace desktop actions with the existing receipt.

## build

**Build session** · [Agents.tsx · Build](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/Agents.tsx) · [agents.css](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/styles/agents.css) · E4-13 · E4-14 · E4-15

[![Checkout regression test conversation alongside the isolated patch inspector](../references/dark/build.webp)](../references/dark/build.webp)

- **Layout** Split the thread and inspector 0.95 to 1.35 with an 18 px gap, 68 px headers and a 44 px tab strip. At 914 px use a 1 to 1.1 split. At 740 px stack the inspector below the conversation. At 545 px use 11 px monospace diff text and keep horizontal overflow inside the code view.
- **Interaction** Show the reviewed ContextDesk handoff in the transcript. Diff adds seven lines in `tests/checkout.test.ts` to expect a 503 when the pool is full. Terminal mirrors waiting, denial or running status. Worktree shows the detached checkout from main at `42b978a`. Keep drafted follow-ups removable.
- **Production** The terminal is illustrative and read-only. A live implementation must attach to the existing Lane session without rerunning commands. Bind patches to a worktree and base revision. Invalidate review if either changes. Require separate promotion approval and return only the reviewed result to the originating case.

## service

**Service home** · [Agents.tsx · Service](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/Agents.tsx) · [agents.css](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/styles/agents.css) · E4-02 · E5-02

[![Private service overview with paired clients, runtime details and allowed workspaces](../references/dark/service.webp)](../references/dark/service.webp)

- **Layout** Use the run screen’s 2fr main column and 290 px minimum side column. At 914 px limit the host illustration to 40%. At 740 px stack the columns. At 545 px use a vertical host summary and constrain the artwork to 75% width and 120 px height.
- **Interaction** Inspect studio-01, its last event cursor 4172, four-slot limit, workspaces and paired devices. Simulate disconnect to retain the last snapshot and disable pairing and revocation. Require a unique phone name up to 28 characters. Offer progress viewing or additional test review. Cancel safely or confirm revocation for another device. Protect the current client.
- **Production** This list and [phone pairing](mobile.md#pair) are independent simulations. Current named service credentials have operator authority. Keep limited pairing unavailable until encrypted transport, device-specific grants, scope checks and revocation exist. Maintain a single service writer and reconnect without replaying interrupted actions.
