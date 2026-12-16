# Open PR and branch inventory

Snapshot 2026-12-11 against `main` at `ab444e9`. 137 open PRs, 162 remote branches besides `main`.

**Applied 2026-12-11 (confirmed by Chris Case):** all 131 PRs marked Close were closed with a comment; heads remain at `refs/pull/<n>/head`. All 155 branches marked for archive were tagged `archive/<branch>` at their recorded commits, verified, and deleted (run from the owner's machine; none skipped). Proposed handling: close with a comment that names the archive tag, push `archive/<branch>` tags so every commit stays reachable, then delete the branch.

## Summary

- **Close, reference only:** 9 PRs
- **Close (your call):** 50 PRs
- **Close:** 72 PRs
- **Keep:** 6 PRs
- **Branches with no PR:** 25 (`integration` kept; 24 proposed for archive + delete)

## Open PRs

| PR | Last update | Files | Proposed | Why | Title |
|---|---|---:|---|---|---|
| #563 | 2026-09-11 | 4 | Keep | Contained Browser clipboard kill-gate | Contained Browser clipboard kill-gate: origin and failure semantics |
| #564 | 2026-09-12 | 14 | Keep | stacked on #563 | proof: type-check contained browser snapshot ABI |
| #585 | 2026-10-14 | 14 | Keep | Workload reliability v2 (Oct); latest backend work | fix(workload): seal creation and converge original mutation outcomes |
| #586 | 2026-10-25 | 114 | Keep | repair stacked on #585 | fix(bridge): #586 repair — idempotency alias without digest rewrite |
| #598 | 2026-11-23 | 2 | Keep | Help result cues fix (Nov); finish and merge | Fix Semantic Help result cues and text scaling |
| #631 | 2026-12-11 | 5 | Keep | this plan | docs: Codex handoff waves for #308 Phase 4 |
| #340 | 2026-08-22 | 3 | Close, reference only | Overlaps W2-A Lanes library | SessionBrowser: Lane Operations workspace (Fable 5) |
| #341 | 2026-08-22 | 3 | Close, reference only | Overlaps W3-D tools drawer | ToolCallCard: Tool Activity Evidence Center |
| #342 | 2026-08-22 | 3 | Close, reference only | Overlaps W2-C Lane header | Lane Context Command Header |
| #360 | 2026-08-22 | 14 | Close, reference only | Overlaps C4 shell | Assemble operator UI wave for expert review |
| #367 | 2026-08-23 | 14 | Close, reference only | Overlaps C4 shell | Bounded operator-UI repair for the PR #360 expert audit |
| #375 | 2026-08-24 | 14 | Close, reference only | Overlaps C4 shell | Re-land bounded operator-UI repair (#367) onto assembled wave (#360) |
| #377 | 2026-08-24 | 21 | Close, reference only | Overlaps C4 shell (a11y) | Operator chrome a11y: light accent contrast, permission focus, overlay inert |
| #420 | 2026-08-26 | 131 | Close, reference only | Overlaps W2-C / W4-A | feat(ui): stage passive GrokPtah run status package |
| #421 | 2026-08-26 | 120 | Close, reference only | Overlaps W2-C / W4-A | fix(ui): interruption-safe operator consent/recovery presentation |
| #350 | 2026-08-22 | 18 | Close | Stacked on `claude/provider-seam-campaign-fb31ab`, which never reached main | Freeze provider routes on durable Runs |
| #351 | 2026-08-22 | 19 | Close | Stacked on `codex/provider-route-snapshot-v1`, which never reached main | Reserve native provider quota atomically |
| #354 | 2026-08-23 | 61 | Close | Stacked on `cursor/native-coding-release-candidate-v1`, which never reached main | test: replace remaining PublicRun include_str guards with behavior |
| #357 | 2026-08-23 | 13 | Close | Stacked on `grok/capability-truth-matrix-v1`, which never reached main | docs: correct Road-to-100 review defects |
| #358 | 2026-08-23 | 57 | Close | Stacked on `cursor/native-coding-release-candidate-v1`, which never reached main | fix(orchestration): park uncertain interrupted runs; isolate black-box fixture |
| #361 | 2026-08-23 | 11 | Close | Stacked on `grok/always-on-grokbot-cert-v1`, which never reached main | Repair always-on Grokbot process certification (child of #356) |
| #365 | 2026-08-23 | 56 | Close | Stacked on `cursor/native-coding-release-candidate-v1`, which never reached main | fix(orchestration): fence managed retries by provider send certainty |
| #366 | 2026-08-23 | 31 | Close | Stacked on `cursor/computer-use-isolation-contract-v1`, which never reached main | fix(computer-use): seal backend capability attestation |
| #368 | 2026-08-23 | 33 | Close | Stacked on `codex/computer-backend-attestation-v1`, which never reached main | feat(computer-use): coordinate agent surface leases |
| #369 | 2026-08-23 | 13 | Close | Stacked on `cursor/enterprise-review-benchmark-v1`, which never reached main | fix(certification): normalize verified macOS root aliases |
| #371 | 2026-08-23 | 69 | Close | Stacked on `cursor/pr352-security-boundary-fixes-v1`, which never reached main | Add least-privilege remote authority capabilities |
| #372 | 2026-08-23 | 33 | Close | Stacked on `codex/computer-surface-leases-v1`, which never reached main | fix(computer-use): fence uncertain physical input domains |
| #373 | 2026-08-23 | 67 | Close | Stacked on `codex/authority-capabilities-v1`, which never reached main | Close MCP session-oracle and Run-existence-oracle gaps (stacked on #371) |
| #376 | 2026-08-24 | 223 | Close | Stacked on `codex/cu-isolated-guest-bootstrap-v1`, which never reached main | Add Cloud Agent environment for Linux development |
| #378 | 2026-08-24 | 220 | Close | Stacked on `codex/cu-isolated-guest-bootstrap-v1`, which never reached main | fix(ci): repair PR 374 clippy, crate-root re-export, and guest tmp |
| #379 | 2026-08-24 | 26 | Close | Stacked on `cursor/operator-chrome-a11y-6cf5`, which never reached main | Fix inherited same-session cancel/admission teardown race |
| #380 | 2026-08-24 | 19 | Close | Semantic Help shipped on main via #491/#597; #598 carries the remaining fix | fix(help): close remaining P2 Help Center a11y findings |
| #381 | 2026-08-25 | 122 | Close | Stacked on `codex/external-worker-hardening-v1`, which never reached main | feat: durable external-worker ledger and fail-closed artifact gates |
| #382 | 2026-08-25 | 121 | Close | Stacked on `codex/external-worker-hardening-v1`, which never reached main | ci: make desktop release workflow parseable |
| #384 | 2026-08-25 | 122 | Close | Stacked on `codex/desktop-release-workflow-parser-fix-v1`, which never reached main | fix: keep external worker recovery fenced |
| #385 | 2026-08-25 | 122 | Close | Stacked on `codex/desktop-release-workflow-parser-fix-v1`, which never reached main | fix: sync nested bridge lockfile for grokptah-agent-sdk |
| #386 | 2026-08-25 | 122 | Close | Stacked on `codex/external-worker-monitor-recovery-v2`, which never reached main | fix: clear non-overlapping strict clippy warnings |
| #387 | 2026-08-25 | 124 | Close | Stacked on `codex/external-worker-monitor-recovery-v2`, which never reached main | feat: add Cursor Cloud worker list, archive, and unarchive |
| #388 | 2026-08-25 | 122 | Close | Stacked on `cursor/external-worker-list-archive-4bd3`, which never reached main | fix: clear four bridge strict clippy -D warnings |
| #389 | 2026-08-25 | 122 | Close | Stacked on `cursor/strict-clippy-warnings-a464`, which never reached main | test: pin ledger-unavailable fail-closed public taxonomy |
| #390 | 2026-08-25 | 122 | Close | Stacked on `cursor/strict-clippy-warnings-a464`, which never reached main | test: align hosted MCP public error assertions |
| #391 | 2026-08-25 | 125 | Close | Stacked on `cursor/external-worker-list-archive-4bd3`, which never reached main | fix: export list DTOs at SDK crate root and prove Cursor UTF-8 |
| #392 | 2026-08-25 | 21 | Close | Semantic Help shipped on main via #491/#597; #598 carries the remaining fix | fix(help): align Help Tab trap with roving tabindex and summaries |
| #393 | 2026-08-25 | 21 | Close | Semantic Help shipped on main via #491/#597; #598 carries the remaining fix | fix(help): close remaining Help Center contrast, type-scale, forced-color, and restore gates |
| #394 | 2026-08-25 | 126 | Close | Stacked on `cursor/external-worker-hardening-b019`, which never reached main | feat: offline enterprise-gateway campaign evidence contract |
| #395 | 2026-08-25 | 21 | Close | Semantic Help shipped on main via #491/#597; #598 carries the remaining fix | fix(help): close remaining contrast, type-scale, forced-color, and parse-restore findings |
| #396 | 2026-08-25 | 127 | Close | Stacked on `cursor/enterprise-gateway-evidence-0921`, which never reached main | fix(ci): make PR394 release workflow dispatchable |
| #397 | 2026-08-25 | 126 | Close | Stacked on `cursor/enterprise-gateway-evidence-0921`, which never reached main | fix: bounded enterprise-gateway campaign review corrections |
| #398 | 2026-08-25 | 126 | Close | Stacked on `cursor/enterprise-gateway-correction-5745`, which never reached main | fix: close PR 397 low findings on campaign HTTP taxonomy |
| #399 | 2026-08-25 | 220 | Close | Stacked on `cursor/ci-374-clippy-reexport-guest-tmp-acbc`, which never reached main | fix: packaged Computer Use wiring and Always-On operator registration |
| #400 | 2026-08-25 | 127 | Close | Stacked on `cursor/sdk-root-charset-67bc`, which never reached main | test: add ContextDesk-shaped consumer conformance fixture |
| #401 | 2026-08-25 | 31 | Close | Stacked on `codex/computer-backend-attestation-v1`, which never reached main | fix(computer-use): require matching attestation for existing-run dispatch |
| #402 | 2026-08-25 | 127 | Close | Stacked on `cursor/consumer-conformance-b64a`, which never reached main | fix: explicit includeArchived false and crate-root consumer fence |
| #403 | 2026-08-25 | 128 | Close | Stacked on `cursor/consumer-conformance-fix-4aa5`, which never reached main | fix: close SDK module, event, and includeArchived consumer fences |
| #404 | 2026-08-25 | 221 | Close | Stacked on `cursor/packaged-computer-use-correction-bba8`, which never reached main | fix: example SemanticElement import, packaged clippy bind, matching-tree golden |
| #405 | 2026-08-25 | 122 | Close | Stacked on `codex/external-worker-hardening-v1`, which never reached main | feat: install GrokPtah external-worker manager production path |
| #407 | 2026-08-25 | 122 | Close | Stacked on `cursor/external-worker-production-path-ec26`, which never reached main | fix(public): preserve unsupported error taxonomy |
| #409 | 2026-08-25 | 221 | Close | Stacked on `cursor/packaged-computer-use-correction-bba8`, which never reached main | test: repair PR399 hosted shared parity qualification |
| #410 | 2026-08-25 | 221 | Close | Stacked on `cursor/packaged-computer-use-correction-bba8`, which never reached main | test: repair PR399 hosted parity with exact two-commit identity |
| #411 | 2026-08-25 | 128 | Close | Stacked on `codex/external-worker-hardening-v1`, which never reached main | feat(editor): Grok Build account readiness contract and Run gating |
| #412 | 2026-08-25 | 151 | Close | Semantic Help shipped on main via #491/#597; #598 carries the remaining fix | Help: canonical corpus, offline hybrid retrieval, and a bounded answer contract |
| #413 | 2026-08-25 | 175 | Close | Semantic Help shipped on main via #491/#597; #598 carries the remaining fix | Help authority: action-time access control, claim-level citations, and a bounded task runtime |
| #419 | 2026-08-26 | 202 | Close | Semantic Help shipped on main via #491/#597; #598 carries the remaining fix | Help authority: host-minted grants and admissions, claim-bound citations, and a supervised answer executor |
| #422 | 2026-08-26 | 162 | Close | Semantic Help shipped on main via #491/#597; #598 carries the remaining fix | Semantic Help domain: digest-bound corpus, claim-bound citations, and an authority seam |
| #423 | 2026-08-26 | 118 | Close | Stacked on `codex/external-worker-hardening-v1`, which never reached main | fix(desktop): repair inherited hosted build gates |
| #424 | 2026-08-26 | 118 | Close | Stacked on `codex/desktop-agent-sdk-lock-repair-v1`, which never reached main | fix(events): make durable gap recovery deterministic |
| #425 | 2026-08-26 | 118 | Close | Stacked on `codex/desktop-agent-sdk-lock-repair-v1`, which never reached main | fix(bridge): fail-close durable journal reads after live lag |
| #426 | 2026-08-26 | 131 | Close | Stacked on `codex/pr423-continuity-repair-v1`, which never reached main | feat(authority): reconstruct host-owned execution spine and send fence |
| #427 | 2026-08-26 | 147 | Close | Stacked on `grok/self-host-continuity-v1`, which never reached main | feat(self-host): merge runtime authority foundation onto continuity repair |
| #428 | 2026-08-26 | 151 | Close | Semantic Help shipped on main via #491/#597; #598 carries the remaining fix | Semantic Help: Rust-owned authority, one corpus, one surface |
| #429 | 2026-08-28 | 129 | Close | Stacked on `codex/pr423-continuity-repair-v1`, which never reached main | feat(orchestration): durable host-supervised work graph |
| #430 | 2026-08-26 | 160 | Close | Stacked on `codex/pr423-continuity-repair-v1`, which never reached main | feat(computer-use): reconstruct the isolated visual substrate on the exact PR #424 head |
| #432 | 2026-08-26 | 161 | Close | Stacked on `claude/computer-use-substrate-pr424-obejz2`, which never reached main | Isolated visual cleanup: derive the guest-stopped fact instead of trusting it |
| #434 | 2026-08-26 | 126 | Close | Stacked on `codex/external-worker-hardening-v1`, which never reached main | Verify post-soak qualification evidence and bind release identity |
| #436 | 2026-08-27 | 130 | Close | Stacked on `codex/external-worker-hardening-v1`, which never reached main | docs(computer-use): v2 architecture, epic tree, and benchmark fixtures (planning only) |
| #437 | 2026-08-27 | 120 | Close | Stacked on `codex/external-worker-hardening-v1`, which never reached main | feat(desktop): adaptive small-model Computer Use controller |
| #438 | 2026-08-27 | 119 | Close | Stacked on `codex/external-worker-hardening-v1`, which never reached main | feat(computer-use): semantic observation grounding and sticky recovery |
| #439 | 2026-08-27 | 260 | Close | Stacked on `codex/cu-packaged-security-hardening-v1`, which never reached main | Fence packaged isolated-guest launch by descriptor set, lease, and deterministic receipts |
| #440 | 2026-08-27 | 175 | Close | Stacked on `codex/external-worker-hardening-v1`, which never reached main | DRAFT: adversarial Computer Use benchmark and qualification authority |
| #441 | 2026-08-28 | 122 | Close | Stacked on `codex/external-worker-hardening-v1`, which never reached main | test(sdk): qualify the SDK control-plane seam over the live MCP transport |
| #442 | 2026-08-27 | 120 | Close | Stacked on `codex/external-worker-hardening-v1`, which never reached main | feat(orchestration): make agent-loop stationarity and no-ops explicit |
| #448 | 2026-08-29 | 38 | Close | Stacked on `grok/cu-adaptive-eval-harness-v1`, which never reached main | eval: independently verify adaptive Computer Use campaign authority |
| #450 | 2026-08-28 | 43 | Close | Stacked on `integrate/cu-isolated-vm-lifecycle-v1`, which never reached main | Repair PR #447 lockfile truth and add isolated-visual CI coverage |
| #452 | 2026-08-28 | 66 | Close | Stacked on `grok/cu-packaged-vm-authority-integration-v1`, which never reached main | test(computer-use): repair #449 lock and CI truth |
| #454 | 2026-08-31 | 148 | Close | Stacked on `grok/self-host-authority-v1`, which never reached main | feat(self-host): put every physical provider send under attempt authority |
| #472 | 2026-08-29 | 33 | Close | Stacked on `claude/cu-sealed-current-frame-boundary-oqoq9c`, which never reached main | computer-use: durable, generation-bound adaptive profiles above the sealed boundary (#435) |
| #496 | 2026-08-29 | 75 | Close | Semantic Help shipped on main via #491/#597; #598 carries the remaining fix | Semantic Help, reconstructed on current main |
| #343 | 2026-08-22 | 7 | Close (your call) | Main-targeting draft from the Aug #492 authority/CU trains; conflicts with main; its issue stays open as the tracker | Account native admissions per provider identity |
| #344 | 2026-08-22 | 6 | Close (your call) | Main-targeting draft from the Aug #492 authority/CU trains; conflicts with main; its issue stays open as the tracker | Certify the manager plan lifecycle |
| #345 | 2026-08-22 | 1 | Close (your call) | Main-targeting draft from the Aug #492 authority/CU trains; conflicts with main; its issue stays open as the tracker | Certify manager supervisor fairness and the autonomous gate |
| #346 | 2026-08-22 | 1 | Close (your call) | Main-targeting draft from the Aug #492 authority/CU trains; conflicts with main; its issue stays open as the tracker | Parse manager directive envelopes strictly |
| #347 | 2026-08-22 | 1 | Close (your call) | Main-targeting draft from the Aug #492 authority/CU trains; conflicts with main; its issue stays open as the tracker | Certify manager tool scope enforcement |
| #348 | 2026-08-22 | 1 | Close (your call) | Main-targeting draft from the Aug #492 authority/CU trains; conflicts with main; its issue stays open as the tracker | Certify the privilege amplification guard |
| #349 | 2026-08-22 | 5 | Close (your call) | Main-targeting draft from the Aug #492 authority/CU trains; conflicts with main; its issue stays open as the tracker | Add Native Coding Readiness Center for provider qualification |
| #352 | 2026-08-22 | 49 | Close (your call) | Main-targeting draft from the Aug #492 authority/CU trains; conflicts with main; its issue stays open as the tracker | Native Coding Release Candidate: one host admission record |
| #353 | 2026-08-22 | 11 | Close (your call) | Main-targeting draft from the Aug #492 authority/CU trains; conflicts with main; its issue stays open as the tracker | docs: evidence-backed capability matrix and Road to 100% |
| #355 | 2026-08-23 | 30 | Close (your call) | Main-targeting draft from the Aug #492 authority/CU trains; conflicts with main; its issue stays open as the tracker | Computer Use isolation-contract stage 1 |
| #356 | 2026-08-23 | 11 | Close (your call) | Main-targeting draft from the Aug #492 authority/CU trains; conflicts with main; its issue stays open as the tracker | Always-on Grokbot lifecycle, restart, and soak certification |
| #359 | 2026-08-23 | 10 | Close (your call) | Main-targeting draft from the Aug #492 authority/CU trains; conflicts with main; its issue stays open as the tracker | feat: long-horizon durable memory core with logical-years certification |
| #362 | 2026-08-23 | 12 | Close (your call) | Main-targeting draft from the Aug #492 authority/CU trains; conflicts with main; its issue stays open as the tracker | Add sealed code-review benchmark certification-contract slice |
| #370 | 2026-08-23 | 11 | Close (your call) | Main-targeting draft from the Aug #492 authority/CU trains; conflicts with main; its issue stays open as the tracker | Always-on certification successor: exact process fence and honest scope |
| #374 | 2026-08-24 | 220 | Close (your call) | Main-targeting draft from the Aug #492 authority/CU trains; conflicts with main; its issue stays open as the tracker | Prove isolated guest lease, phases, and capture redaction |
| #406 | 2026-08-25 | 19 | Close (your call) | Main-targeting draft from the Aug #492 authority/CU trains; conflicts with main; its issue stays open as the tracker | fix: fence swarm control-plane authority |
| #408 | 2026-08-25 | 220 | Close (your call) | Main-targeting draft from the Aug #492 authority/CU trains; conflicts with main; its issue stays open as the tracker | Restore and harden Always-On certification-lab lifecycle probe |
| #414 | 2026-08-25 | 223 | Close (your call) | Main-targeting draft from the Aug #492 authority/CU trains; conflicts with main; its issue stays open as the tracker | Always-On certification: at-send carrier authority and exact identity evidence |
| #415 | 2026-08-26 | 133 | Close (your call) | Main-targeting draft from the Aug #492 authority/CU trains; conflicts with main; its issue stays open as the tracker | Durable long-running-agent admission: keyed seal authority, honest teardown, cross-process expiry |
| #417 | 2026-08-25 | 128 | Close (your call) | Main-targeting draft from the Aug #492 authority/CU trains; conflicts with main; its issue stays open as the tracker | External-worker production surface: MCP control, bounds enforcement, lifecycle, crash cuts |
| #418 | 2026-08-25 | 221 | Close (your call) | Main-targeting draft from the Aug #492 authority/CU trains; conflicts with main; its issue stays open as the tracker | Always-On: publish an at-send correlation the loopback can verify |
| #431 | 2026-08-28 | 28 | Close (your call) | Main-targeting draft from the Aug #492 authority/CU trains; conflicts with main; its issue stays open as the tracker | feat(sdk): versioned public capability boundary for embedding the agent harness |
| #433 | 2026-08-26 | 7 | Close (your call) | Main-targeting draft from the Aug #492 authority/CU trains; conflicts with main; its issue stays open as the tracker | Bind provider attempts to durable execution authority |
| #445 | 2026-08-28 | 25 | Close (your call) | Main-targeting draft from the Aug #492 authority/CU trains; conflicts with main; its issue stays open as the tracker | Declare packaged macOS Computer Use identity and helper-authority contract |
| #446 | 2026-08-29 | 33 | Close (your call) | Main-targeting draft from the Aug #492 authority/CU trains; conflicts with main; its issue stays open as the tracker | eval: Computer Use adaptive small/large model harness (#435, #272) |
| #447 | 2026-08-28 | 37 | Close (your call) | Main-targeting draft from the Aug #492 authority/CU trains; conflicts with main; its issue stays open as the tracker | Reconstruct isolated visual guest lifecycle on main |
| #449 | 2026-08-31 | 62 | Close (your call) | Main-targeting draft from the Aug #492 authority/CU trains; conflicts with main; its issue stays open as the tracker | Integrate corrected packaged-helper authority with isolated guest lifecycle |
| #459 | 2026-08-28 | 13 | Close (your call) | Main-targeting draft from the Aug #492 authority/CU trains; conflicts with main; its issue stays open as the tracker | feat(audit): durable append-only audit generations (v2 authority) |
| #460 | 2026-08-28 | 10 | Close (your call) | Main-targeting draft from the Aug #492 authority/CU trains; conflicts with main; its issue stays open as the tracker | Stale-authentication epoch + principal ownership for orchestration reads |
| #463 | 2026-08-29 | 59 | Close (your call) | Main-targeting draft from the Aug #492 authority/CU trains; conflicts with main; its issue stays open as the tracker | Packaged Computer Use authority: OS-verified identity, operator trust root, one host authority |
| #467 | 2026-08-28 | 21 | Close (your call) | Main-targeting draft from the Aug #492 authority/CU trains; conflicts with main; its issue stays open as the tracker | feat(orchestration): persist a structured stationarity stop detail |
| #468 | 2026-08-29 | 46 | Close (your call) | Main-targeting draft from the Aug #492 authority/CU trains; conflicts with main; its issue stays open as the tracker | fix(host): own the process lock in an explicit shutdown authority (#455) |
| #469 | 2026-08-29 | 23 | Close (your call) | Main-targeting draft from the Aug #492 authority/CU trains; conflicts with main; its issue stays open as the tracker | feat(orchestration): run the shipped audit ledger on the v2 authority (#462) |
| #470 | 2026-08-29 | 8 | Close (your call) | Main-targeting draft from the Aug #492 authority/CU trains; conflicts with main; its issue stays open as the tracker | feat(orchestration): reject dependency cycles, add review quorum and typed admission reasons |
| #471 | 2026-08-29 | 49 | Close (your call) | Main-targeting draft from the Aug #492 authority/CU trains; conflicts with main; its issue stays open as the tracker | feat(sdk): run the public contract against real service and Desktop hosts |
| #473 | 2026-08-29 | 18 | Close (your call) | Main-targeting draft from the Aug #492 authority/CU trains; conflicts with main; its issue stays open as the tracker | feat(computer-use): seal model proposals and bind completion to the current frame |
| #474 | 2026-08-28 | 21 | Close (your call) | Main-targeting draft from the Aug #492 authority/CU trains; conflicts with main; its issue stays open as the tracker | [REWRITE — donor hunks only] session prompt-queue principal ownership (#461) |
| #479 | 2026-08-28 | 36 | Close (your call) | Main-targeting draft from the Aug #492 authority/CU trains; conflicts with main; its issue stays open as the tracker | Selective adaptive Computer Use integration candidate |
| #482 | 2026-08-28 | 21 | Close (your call) | Main-targeting draft from the Aug #492 authority/CU trains; conflicts with main; its issue stays open as the tracker | feat(bridge): add canonical provider capability-generation authority |
| #483 | 2026-08-28 | 48 | Close (your call) | Main-targeting draft from the Aug #492 authority/CU trains; conflicts with main; its issue stays open as the tracker | [Issue #478] Add canonical crash-safe provider-attempt authority |
| #484 | 2026-08-28 | 25 | Close (your call) | Main-targeting draft from the Aug #492 authority/CU trains; conflicts with main; its issue stays open as the tracker | feat(audit): extend #484 with mandatory transactional Computer Use audit |
| #485 | 2026-08-28 | 21 | Close (your call) | Main-targeting draft from the Aug #492 authority/CU trains; conflicts with main; its issue stays open as the tracker | Implement host-issued principal and authentication generation spine (#477) |
| #486 | 2026-08-28 | 23 | Close (your call) | Main-targeting draft from the Aug #492 authority/CU trains; conflicts with main; its issue stays open as the tracker | Repair durable authority boundaries for #477 (linked to #485) |
| #488 | 2026-08-28 | 14 | Close (your call) | Main-targeting draft from the Aug #492 authority/CU trains; conflicts with main; its issue stays open as the tracker | Canonical host authority spine rewrite (G1–G4) |
| #489 | 2026-08-29 | 23 | Close (your call) | Main-targeting draft from the Aug #492 authority/CU trains; conflicts with main; its issue stays open as the tracker | authority: one host-issued principal and auth-generation spine (#477) |
| #490 | 2026-08-29 | 18 | Close (your call) | Main-targeting draft from the Aug #492 authority/CU trains; conflicts with main; its issue stays open as the tracker | computer-use: bind session authority to a provider capability generation (#458) |
| #494 | 2026-08-29 | 22 | Close (your call) | Main-targeting draft from the Aug #492 authority/CU trains; conflicts with main; its issue stays open as the tracker | authority: one physical provider-send lattice across every caller (#478) |
| #497 | 2026-08-29 | 19 | Close (your call) | Main-targeting draft from the Aug #492 authority/CU trains; conflicts with main; its issue stays open as the tracker | One canonical host authority spine (G1–G4) from exact main |
| #498 | 2026-08-31 | 11 | Close (your call) | Main-targeting draft from the Aug #492 authority/CU trains; conflicts with main; its issue stays open as the tracker | computer-use: strict model-output boundary and canonical adaptive vocabulary |
| #499 | 2026-08-29 | 17 | Close (your call) | Main-targeting draft from the Aug #492 authority/CU trains; conflicts with main; its issue stays open as the tracker | durable agent: raw-before-projection stationarity, wait witnesses, and cancellation that proves the turn idle |

## Branches with no open PR

| Branch | Last commit | Ahead of main | Merges cleanly | Proposed |
|---|---|---:|---|---|
| `claude/adaptive-computer-use-planner-2b7r4c` | 2026-08-27 | 128 | conflict | Archive tag + delete |
| `claude/computer-use-auth-correction-p7ju0a` | 2026-08-26 | 128 | conflict | Archive tag + delete |
| `claude/computer-use-pr399-qualify-pi750o` | 2026-08-25 | 364 | conflict | Archive tag + delete |
| `claude/external-worker-authority-hardening-taw9an` | 2026-08-26 | 129 | conflict | Archive tag + delete |
| `claude/grok-build-runtime-truth-v1-kn1xie` | 2026-08-25 | 131 | conflict | Archive tag + delete |
| `claude/grokptah-audit-repairs-83sffv` | 2026-08-25 | 128 | conflict | Archive tag + delete |
| `claude/grokptah-authority-reconciliation-cuijyt` | 2026-08-27 | 1 | conflict | Archive tag + delete |
| `claude/grokptah-codex-editor-slice-pzrlmc` | 2026-08-25 | 361 | conflict | Archive tag + delete |
| `claude/grokptah-durability-failures-8rk1ui` | 2026-08-25 | 129 | conflict | Archive tag + delete |
| `claude/grokptah-headless-authority-c06jgj` | 2026-08-26 | 128 | conflict | Archive tag + delete |
| `claude/grokptah-headless-entrypoint-qn4v2k` | 2026-08-27 | 130 | conflict | Archive tag + delete |
| `claude/grokptah-help-ui-integration-9hv63r` | 2026-08-27 | 129 | conflict | Archive tag + delete |
| `claude/grokptah-operator-reconciliation-vj4cd7` | 2026-08-27 | 128 | conflict | Archive tag + delete |
| `claude/grokptah-p0-gate-repairs-j6bhf6` | 2026-08-27 | 128 | conflict | Archive tag + delete |
| `claude/grokptah-provider-send-authority-6vqnq5` | 2026-08-27 | 130 | conflict | Archive tag + delete |
| `claude/grokptah-source-viewer-v1-dmik7e` | 2026-08-25 | 130 | conflict | Archive tag + delete |
| `claude/grokptah-trusted-host-seam-vkch5r` | 2026-08-26 | 128 | conflict | Archive tag + delete |
| `claude/modest-goldberg-tslg24` | 2026-08-25 | 1 | clean | Archive tag + delete |
| `claude/pr399-hosted-parity-h-reconstruction-v1` | 2026-08-25 | 363 | conflict | Archive tag + delete |
| `claude/pr399-hosted-parity-h3-reconstruction-v1` | 2026-08-25 | 364 | conflict | Archive tag + delete |
| `claude/provider-send-journal-reopen-vo4cf1` | 2026-08-26 | 129 | conflict | Archive tag + delete |
| `cursor/always-on-identity-reconciliation-v1` | 2026-08-25 | 377 | conflict | Archive tag + delete |
| `cursor/p0-agent-durability-4b6c` | 2026-08-25 | 167 | conflict | Archive tag + delete |
| `cursor/semantic-help-authority-v1` | 2026-08-26 | 160 | conflict | Archive tag + delete |
| `integration` | 2026-11-17 | 19 | clean | Keep; promote to main first (19 hardening commits, merges cleanly) |
