# GrokPtah as an independent agent workspace

Give someone who wants a daily research brief the same control over scope, scheduling and spend as an engineer supervising a code change. A persistent Agent can own many conversations or work contexts called Lanes. Work records the objective. Each Run is a bounded attempt. A project can be a folder of documents without a Git repository.

Paths and issue references below belong to [GrokPtah at ab444e9](https://github.com/chriscase/GrokPtah/tree/ab444e960fd215aff654161fcf3a1168666cc07d) unless specified. Coordinate with the existing [agent platform epic](https://github.com/chriscase/GrokPtah/issues/301) and [desktop redesign](https://github.com/chriscase/GrokPtah/issues/308). Recheck their open work against the implementation branch before assigning it. These stories describe proposed changes. Only the final integration requires ContextDesk.

## E4-01 Open directly into work that needs attention
- **Story** As an operator, I want to see pending decisions, active work and interrupted runs so I know where to start.
- **Screens** #command #run #agents
- **Fit** Extend
- **Owner** GrokPtah desktop and bridge
- **Depends** E1-01, E1-02, E1-03, E1-05
- **Today** `desktop/src/App.tsx`, `desktop/src/components/FleetStrip.tsx` and `RunInspector.tsx` cover parts of this flow. Coordinate shell and recovery work with #599, #625, #628, #614 and #618.
- **Change** Project the existing session, Work and public Run records into a standalone home. Group by urgency and runtime. Preserve selection by runtime, Lane and Run ID. Open the exact event, test or blocker. Offer reconnect, explicit checkpoint continuation and new attempt as different actions. Resume activity after the last event sequence.
- **Acceptance** 1. A first launch without ContextDesk offers a local conversation, a new Agent or a service connection. 2. When the stream drops, show the last update and disable mutations. After cursor expiry refetch with a visible gap. Reconnect starts zero runs. 3. An authorized continuation shows its parent and distinct Run ID.
- **Verify** Add `CommandHome` keyboard tests at 820 and 1440 px and a duplicate-event replay fixture.
- **Rollout** Route through a shell flag. Keep existing session links and inspector available.

## E4-02 Connect one private runtime and recover it safely
- **Story** As a self-hosting user, I want guided setup on my laptop or a private server so work can continue after I close the desktop.
- **Screens** #service #command
- **Fit** Extend
- **Owner** GrokPtah service, deployment and desktop
- **Depends** E1-04, E1-06, E4-01
- **Today** `deploy/systemd/grokptah-service.service`, `docs/HEADLESS_SERVICE.md` and `desktop/src-tauri/src/remote_service.rs` support a single writer. Named credentials currently confer operator access. See #477 and #464.
- **Change** Offer local defaults or guided private installation. Validate a dedicated account, a writable home, allowed workspaces, encrypted remote transport and authenticated readiness. Keep credentials in native storage. Show last contact, supervisor errors and capacity. Add revocable per-device scopes and credential generations before offering limited clients. Document drain, consistent backup, upgrade and restore.
- **Acceptance** 1. Connect to studio-01 without editing JSON. Reject exposed HTTP, untrusted certificates and competing writers. 2. Closing the desktop leaves hosted work available. Restore preserves history and never replays an interrupted invocation. 3. Revocation rejects the next read and closes active subscriptions without cancelling unrelated work.
- **Verify** Exercise a disposable service through disconnect, token rotation, readiness failure and restore.
- **Rollout** Keep loopback defaults. Hide pairing on operator-only hosts.

## E4-03 Qualify each model and billing route
- **Story** As an owner, I want to know where requests go and how usage is charged before enabling an agent.
- **Screens** #service #builder #costs
- **Fit** Extend
- **Owner** GrokPtah provider maintainers
- **Depends** E4-02
- **Today** `docs/PROVIDER_PROFILES.md` covers named compatible gateways and native credential references. `docs/PROVIDER_PRODUCT_BOUNDARIES.md` distinguishes Grok Build from Grok Bot. Discovery alone proves no entitlement.
- **Change** Show local, API and eligible account routes separately. Bind a capability probe to host, profile revision and exact model. Report verified text, tools, streaming and accounting independently. Check current vendor terms per deployment. Evaluate the OpenAI plan preview only for eligible installations, Anthropic API or supported cloud credentials for embedded agents, and xAI API billing independently of X subscriptions. Keep keys outside transcripts and browser clients.
- **Acceptance** 1. A catalog-only model stays unverified. A text-only model permits chat and explains why a tool routine is blocked. 2. Revocation, quota exhaustion or changing the endpoint pauses dependent admissions and names the remedy. No silent provider or billing switch occurs. 3. Local-only mode makes no external probe.
- **Verify** Replay fake gateway capability, consent denial and rate-limit responses without live credentials.
- **Rollout** Preserve profiles. Gate new authentication paths individually.

## E4-04 Manage durable identities across Lanes
- **Story** As a team lead, I want to pause or retire an Agent without losing its conversations, responsibilities or evidence.
- **Screens** #agents #run #command
- **Fit** Extend
- **Owner** GrokPtah orchestration and desktop
- **Depends** E4-02
- **Today** `crates/codegen/grokptah-agent-bridge/src/orchestration/types.rs` stores immutable AgentSpec revisions, Lane associations and a legacy session ID. `desktop/src/components/PersistentAgentPanel.tsx` provides inspection and resume. Coordinate with #627, #616, #617 and #619.
- **Change** Separate lifecycle from current health. Add revision-checked pause, reactivate, retire and restore commands for local and service runtimes. Show role, model, workspace, current and archived Lanes, pending Work and last checkpoint. Preview affected schedules and active attempts before confirmation. Validate workspace and owner when attaching an ad hoc Lane.
- **Acceptance** 1. A legacy single-session record appears exactly once. Archiving either of two Lanes preserves the Agent and Work. 2. Pausing prevents new starts while showing running attempts. Retirement with live work or unresolved isolated approvals explains the block. 3. Stale requests refresh without overwriting a newer lifecycle. Reactivation launches nothing.
- **Verify** Exercise two clients racing pause and attach, plus legacy deserialization and archived Lane fixtures.
- **Rollout** Default existing identities to active. Keep lifecycle controls read-only until the host advertises support.

## E4-05 Keep conversations and steering on the intended target
- **Story** As a researcher, I want to ask a question, inspect a plan and direct a worker without accidentally sending text to another project.
- **Screens** #conversations #queue #run
- **Fit** Extend
- **Owner** GrokPtah conversation UI and host
- **Depends** E4-04
- **Today** `crates/codegen/grokptah-agent-bridge/src/session.rs` distinguishes Chat and Build and records plan state. `desktop/src/components/PromptQueuePanel.tsx` handles prompts. See #605, #606, #610, #461 and #629.
- **Change** Show Chat, Plan and read-only Research with explicit scope and source links. Keep existing session kinds compatible through a separate mode field. Label each composer with Agent, Lane, workspace and runtime. Bind drafts, queued text and steering to the authenticated owner and exact target. Require deliberate submission to turn an accepted plan into Work.
- **Acceptance** 1. Chat responds without a tool loop. Research cites authorized material or says evidence is unavailable. Approving an outline alone executes nothing in the new flow. 2. Switching panes preserves both drafts and queue order. 3. An archived, revoked or disconnected target shows a blocked reason. No automatic send follows reconnection.
- **Verify** Test competing composers, stale queue revisions, permission loss and keyboard-only archive and restore.
- **Rollout** Preserve transcript IDs and older plan behavior behind the existing UI until migration.

## E4-06 Explain autonomy and bind each approval to one action
- **Story** As the accountable operator, I want to delegate routine work while retaining control over sensitive actions.
- **Screens** #approvals #agents #builder #run
- **Fit** Extend
- **Owner** GrokPtah host authority and desktop
- **Depends** E4-04
- **Today** `crates/codegen/grokptah-agent-bridge/src/permission.rs` exposes in-memory decisions. `docs/NATIVE_AGENT_EXECUTION.md` constrains managed runs. #612 and #477 cover review and authenticated identity.
- **Change** Map read-only, supervised and bounded autonomous work to explicit read, edit, execute, network and publication rules. Show the effective intersection with host, workspace and Work restrictions. Separate tool permission, completion review and code promotion. Bind decisions to the principal, credential generation, host, Lane, Run, policy revision, workspace, action digest and expiry. Persist single-use receipts before dispatch. Reconcile uncertain outcomes before retry.
- **Acceptance** 1. Atlas requests `npm test -- checkout` once for two minutes without network or push. Denial executes nothing. Two approvals yield one dispatch and the same receipt. 2. Changed arguments, expired requests and stale clients cannot reuse approval. 3. Higher autonomy cannot bypass a host denial or enable Computer Use.
- **Verify** Race approve against revoke, disconnect and host restart with an execution counter.
- **Rollout** Keep blocking local prompts. Disable remote decisions where scope or receipts are unsupported.

## E4-07 Meter work and stop at declared limits
- **Story** As an owner, I want activity, estimated cost and remaining limits by Agent so unattended work stays within a budget.
- **Screens** #costs #command #run #service
- **Fit** Extend
- **Owner** GrokPtah provider accounting and orchestration
- **Depends** E4-03, E4-06
- **Today** `crates/codegen/grokptah-agent-bridge/src/orchestration/public_run.rs` reports usage completeness, pending requests and counts. Token stops already exist. See #478 and #466 for uncertain provider sends.
- **Change** Aggregate authenticated usage by Run, model, Agent and time window. Distinguish estimates with rate version and currency from billed amounts. Record reservations against a shared daily budget before dispatch and settle once per provider attempt. Enforce round, duration, concurrency and token ceilings. Require a verifiable upper bound for a hard monetary cap. Explain missing accounting, stale data and reset time.
- **Acceptance** 1. Two competing runs cannot spend the same remaining allowance. A subagent consumes its parent allocation. 2. Missing usage stays unknown. Unresolved charges retain reservations and block further capped sends. 3. Reaching a limit leaves prior results visible and requires an authorized change or reset to continue.
- **Verify** Simulate duplicate receipts, concurrent reservations, restart, unpriced models and the daily boundary with a fake clock.
- **Rollout** Ship visibility first. Keep unverified hard-cap settings unavailable.

## E4-08 Inspect and grant tools by source
- **Story** As an Agent author, I want to see exactly what a skill, plugin or MCP server contributes so I can grant only the capabilities a task needs.
- **Screens** #tools #agents #builder
- **Fit** Extend
- **Owner** GrokPtah extension runtime and desktop
- **Depends** E4-06
- **Today** `crates/codegen/grokptah-agent-bridge/src/discover.rs` discovers local skills, plugins and MCP configuration. `desktop/src/lib/api.ts` exposes listing, project trust, diagnosis and install operations. Align with #613.
- **Change** Provide an inventory by origin, version, publisher, workspace, enabled state and effective Agent grants. Separate instructions from executable tools. Preview process, arguments, data destinations and permissions before installation or first use. Keep secrets in host storage. Require trust before launching project-defined servers or diagnostic commands. Invalidate prior consent on material changes.
- **Acceptance** 1. Opening an untrusted checkout lists its configuration without launching anything. 2. Enabling a read-only issue query leaves issue creation denied, including indirect calls from a skill. 3. A changed plugin or unavailable server blocks dependent steps, explains remediation and permits disabling without losing history.
- **Verify** Exercise a recording stdio fixture, a changed manifest and a skill attempting to grant itself tools.
- **Rollout** Preserve installed entries. Add read-only inventory before activating per-Agent grants.

## E4-09 Review knowledge in the right scope
- **Story** As a researcher, I want to inspect and correct what an Agent remembers so a private observation cannot silently influence another worker.
- **Screens** #knowledge #conversations #agents
- **Fit** Extend
- **Owner** GrokPtah memory service and desktop
- **Depends** E4-04, E4-06
- **Today** `docs/MEMORY_SCOPES.md` and `crates/codegen/grokptah-agent-bridge/src/memory.rs` key facts by source workspace and authorized scope. Team grants default to none. Memory persists independently of worktree disposition.
- **Change** Show Project and Agent private facts with provenance, author, revision and recall examples. Show team scope only under explicit sharing policy. Stage suggested changes for review, bind acceptance to scope and expected revision, and support correction or removal with recall invalidation. Distinguish imported citations from operator-authored instructions. Keep source references subject to fresh access checks.
- **Acceptance** 1. Atlas can recall its private fact in an isolated worktree. Vega cannot search, count or recall it. 2. Discarded suggestions stay absent. A stale edit opens a comparison. 3. Discarding code leaves approved facts intact. A ContextDesk Space membership alone grants no team access.
- **Verify** Add a two-Agent recall test across worktree disposal, restart, conflict and revocation.
- **Rollout** Keep existing project facts readable. Mark missing provenance as unknown.

## E4-10 Coordinate a durable queue across several workers
- **Story** As a coordinator, I want to assign work, inspect dependencies and intervene on failure so multiple Agents can contribute without duplicating tasks.
- **Screens** #queue #command #agents #run
- **Fit** Extend
- **Owner** GrokPtah orchestration and Work board
- **Depends** E4-05, E4-07
- **Today** `desktop/src/components/WorkBoard.tsx`, `docs/WORKLOAD_RELIABILITY_V1_EVIDENCE.md` and `docs/MANAGER_PLANS.md` cover paged Work, decision receipts and bounded plans. Reconcile #305, #520 and #521 with that evidence. #481 covers worker control.
- **Change** Separate prompts from Work and show dependency graph, assigned worker, heartbeat, lease state, attempts and artifacts. Expose review, hold, release, retry and replan using owner checks and expected revisions. Define hold on unclaimed work as a durable admission block. Manager proposals need host validation. Label autonomous dispatch explicitly.
- **Acceptance** 1. A researcher and reviewer can run independent steps. A dependent summary waits for both. Cycles fail validation. 2. A held item stays unclaimable across restart. Expired workers cannot finalize an attempt. 3. A failed child requests replan. Retrying a lost response creates no second assignment. Expired cursors refresh without mixing pages.
- **Verify** Extend Work board traversal tests and simulate two competing supervisors with a fake clock.
- **Rollout** Keep single-item mode. Enable scheduling only after recovery tests pass.

## E4-11 Schedule bounded routines that survive disconnects
- **Story** As a repository maintainer, I want a daily check for failed CI with a clear missed-run policy so I can leave my laptop closed.
- **Screens** #routines #queue #service #costs
- **Fit** Extend
- **Owner** GrokPtah runtime scheduler and desktop
- **Depends** E4-08, E4-10
- **Today** `docs/DURABLE_ROUTINES.md` defines activations and calendar handling. `desktop/src/components/RoutineBoard.tsx` supports operator requests. External GitHub triggers are unsupported in this contract.
- **Change** Preview the next three occurrences for anchored intervals or timezone-aware schedules. Capture workspace, Agent revision, tool scope, budget, overlap policy, expiry, retries and output destination. Use an authorized read-only CI query on schedule. The runtime home alone deduplicates occurrences and creates Work. Show each skip, backoff and resulting attempt with an explicit pause or disable action.
- **Acceptance** 1. A daily UTC check fires once with two clients connected and with both offline. A missed or overlapping occurrence follows the selected skip policy. 2. A paused routine permits explicit manual fire. Disabled rejects both triggers. 3. Repeated failures open the circuit and expose recovery without restarting prior model calls.
- **Verify** Add calendar gap, repeated hour, duplicate occurrence and crash-after-activation tests using a fake clock.
- **Rollout** Preserve existing manual definitions. Require opt-in for scheduling.

## E4-12 Describe an Agent and inspect the proposal
- **Story** As a first-time user, I want to describe a job in plain language and edit a structured preview before anything becomes active.
- **Screens** #builder #agents #routines #tools
- **Fit** New
- **Owner** GrokPtah agent editor and orchestration
- **Depends** E4-03, E4-09, E4-11
- **Today** `crates/codegen/grokptah-agent-bridge/src/orchestration/types.rs` defines AgentSpec. `docs/NATIVE_AGENT_EXECUTION.md` describes opt-in execution. Empty managed allowlists can mean unrestricted access.
- **Change** Convert chat or a manual form into a versioned proposal with objective, project, model, trigger, allowed actions, exclusions, memory, limits and delivery. Ask for missing scope. Validate on the host and show the effective policy and changes after every edit. Simulate with fixtures. Save a disabled draft and activate separately against the reviewed digest.
- **Acceptance** 1. “Check CI daily, investigate failures, propose a fix and summarize. Never merge” yields scoped reads and a separate approval for isolated edits. 2. Missing repository, ambiguous recipient, empty capability selection or excessive limits prevent activation. 3. Malicious instructions in logs cannot grant tools. Repeated confirmation creates one Agent and one routine. Partial failure leaves both inactive.
- **Verify** Test malformed proposals, revision drift, duplicate submission and provider-free manual setup.
- **Rollout** Start with disabled drafts and deterministic templates. Gate activation independently.

## E4-13 Review a change against an isolated project
- **Story** As an engineer, I want to inspect changed files, tests and the exact proposed patch before applying anything to my checkout.
- **Screens** #projects #build #run #approvals
- **Fit** Extend
- **Owner** GrokPtah coding worktree crate, bridge and desktop
- **Depends** E4-06, E4-10
- **Today** `docs/CODING_WORKTREE_SESSION.md`, `desktop/src/components/VerifiedChangePanel.tsx` and `docs/NATIVE_AGENT_EXECUTION.md` distinguish reversible worktrees from isolated managed runs. Coordinate with #611 and #612.
- **Change** List authorized projects with branch, base revision, dirty state and active worktrees. Bind managed edits to an approved file list, one attempt and no automatic retry. Offer split and unified diffs, file navigation, observed test command, exit status and timestamp. Preserve the correct host workflow for keep, discard, accept or separate exact-diff approval and promotion.
- **Acceptance** 1. A non-Git runbook remains usable for research. Missing roots offer repair. 2. Changed base, patch digest or out-of-scope files block application. Unrun tests display unknown. 3. Discard preserves unrelated edits. Passing tests never merge, push or publish code.
- **Verify** Extend `crates/codegen/grokptah-coding-worktree/tests/session_invariants.rs` with dirty-base, stale-patch and restart cases.
- **Rollout** Begin with read-only review. Retain legacy disposition paths for older runs.

## E4-14 Keep Git and terminal tabs scoped to the Lane
- **Story** As a developer, I want tests running beside a shell and a diff so I can diagnose failures without switching workspaces by accident.
- **Screens** #build #projects #tools
- **Fit** Extend
- **Owner** GrokPtah desktop and native terminal host
- **Depends** E4-13
- **Today** `desktop/src/components/TerminalPane.tsx` already supports multiple PTYs, tool streams and backlog sequence numbers. `desktop/src-tauri/src/pty_host.rs` manages terminals. `desktop/src/lib/api.ts` exposes stage-all and commit. See #613.
- **Change** Bind tabs and Git operations to host-validated Lane and worktree handles. Label shell, working directory, branch and execution target. Distinguish interactive operator tabs from read-only Agent output. Add per-file staging and staged-diff confirmation with base and index checks. Retain terminal processes on collapse and warn before closing a running tab.
- **Acceptance** 1. Switching among two shells and a test stream preserves output without duplication. Typing cannot reach the wrong process. 2. Remote review never silently opens a local shell. 3. An index change invalidates commit review. A reviewed commit excludes unselected files and performs no push.
- **Verify** Simulate concurrent PTY output, exit during reattach, directory loss and a stale index.
- **Rollout** Retain existing local terminal support. Hide remote input until explicitly authorized.

## E4-15 Hand off reviewed evidence and return a result
- **Story** As an investigator, I want to propose a regression test from a case and follow its outcome without exposing the rest of my sources.
- **Screens** #review #war #queue #run #service
- **Fit** New
- **Owner** GrokPtah SDK and ContextDesk cd-core
- **Depends** E1-04, E4-02, E4-06, E4-10, E4-13
- **Today** `docs/AGENT_SDK_READ_SEAM.md` supplies read-only methods without transport. ContextDesk `crates/cd-core/src/mcp_client.rs` speaks stdio. Check #464 and #475 before integrating either host.
- **Change** First expose selected public progress through an opt-in authenticated Rust adapter. Separately negotiate a draft import capability. Preview destination, case ID, snapshot version, redacted excerpts, uncertainty and expected test. ContextDesk requires human confirmation and a scoped export grant. GrokPtah deduplicates by request ID and content digest. Require independent Work admission and explicit release of a sanitized result.
- **Acceptance** 1. INC-248 creates one inactive proposal after retry, with no raw logs, secrets or shell grant. 2. An unauthorized recipient or stale snapshot stops export. An older service offers observation only. 3. A returned receipt links the original version and distinguishes evidence from inference. Revocation stops updates.
- **Verify** Contract-test two disposable hosts, lost acknowledgments, cross-scope denial and payload inspection.
- **Rollout** Release observation first. Disable transfer independently while preserving audit receipts.
