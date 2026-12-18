# One phone companion for two independent services

Start with one small, read-only client. Someone who only runs GrokPtah can check a long-running task on the train. Someone who only runs ContextDesk can check a cited answer. A person using both can choose to send a reviewed excerpt to an agent. Pairing one product grants no authority over the other.

The phone screens use synthetic fixtures. For production, target React Native with native key storage, accessible navigation and an explicit adapter per host. Keep model credentials, source access and execution on the respective hosts. References use [ContextDesk at 9c8ce82](https://github.com/chriscase/ContextDesk/tree/9c8ce8250fadd020123da1874cb7e9e46eb8e1be) and [GrokPtah at ab444e9](https://github.com/chriscase/GrokPtah/tree/ab444e960fd215aff654161fcf3a1168666cc07d). GrokPtah crate paths below are relative to its `crates/codegen/` directory.

## E5-01 Start with either product
- **Story** As a phone user, I want to install one client and choose my services so I can use either without creating another account.
- **Screens** #mobile #pair #pocket
- **Fit** New
- **Owner** Companion app and shared design system
- **Depends** E1-01, E1-02, E1-03, E1-04, E1-06
- **Today** `storybook/src/Mobile.tsx` and `MobileTools.tsx` simulate a handset with browser controls. `packages/client/src/engine.ts` covers import and triage services. Neither provides a native phone client.
- **Change** Add a separate mobile package with typed navigation, shared design tokens and two independently optional service adapters. Accept a versioned host capability list. Show Home, Ask, Agents, Inbox and Spaces with a specific connection action for unavailable features. Load the selected space before restoring a route.
- **Acceptance** 1. First launch offers either product or both without soliciting model keys. 2. A GrokPtah-only install makes zero ContextDesk calls and vice versa. 3. A slow second host leaves the first usable. Unknown capability versions disable the affected feature.
- **Verify** Test the four connection combinations with fake transports, large text, screen reader names and 320, 390 and 430 px widths.
- **Rollout** Ship the shell in a preview channel with synthetic adapters. Enable each live adapter separately.

## E5-02 Issue scoped device grants
- **Story** As a host owner, I want to revoke one phone without rotating every credential so I can contain a lost device.
- **Screens** #pair #pocket #service #sync
- **Fit** New
- **Owner** cd-server identity and GrokPtah service maintainers
- **Depends** E1-04, E5-01
- **Today** ContextDesk `crates/cd-server/src/main.rs` checks bearer keys, workspace lists and roles. GrokPtah `grokptah-service/src/lib.rs` supports named credentials. Its `docs/ADR-002-runtime-boundaries.md` describes the current operator-equivalent authority. Existing keys are unsuitable for a phone.
- **Change** Add independent device registration, renewal and revocation to each host. Bind a short-lived grant to host identity, principal, device public key, workspace, permitted methods, expiry and grant revision. Require authenticated encrypted transport and proof of device key possession. Check revocation and effective permissions at every method and subscription.
- **Acceptance** 1. A progress-only phone cannot submit work or approve anything. 2. Wrong host, workspace, method, expiry or revoked revision denies access. Revocation closes subscriptions and stops refresh. 3. Device listings show last use without secret material.
- **Verify** Add cross-host replay, concurrent revoke and stale refresh contract tests against disposable service instances.
- **Rollout** Keep current desktop credentials intact. Disable mobile admission by default on hosts lacking scoped authorization.

## E5-03 Pair by invitation and verify the host
- **Story** As a new user, I want to scan a code or type a short invitation so I can pair a phone without editing network settings.
- **Screens** #pair #pocket #join
- **Fit** New
- **Owner** Mobile onboarding and both host adapters
- **Depends** E5-02
- **Today** `crates/cd-server/src/main.rs` exposes `/v1/chat/pair` for a separate external chat workflow. GrokPtah `docs/HEADLESS_SERVICE.md` describes administrator-provisioned clients. Neither is a general phone enrollment flow.
- **Change** Let an authenticated host owner mint a single-use, short-lived invitation. Encode the verified host address and opaque challenge reference in a QR code. Offer manual entry against a verified host with rate limits. Show host fingerprint, account, services, space and effective rights before exchange. Protect device keys using Keychain or Android Keystore. Pair each product independently.
- **Acceptance** 1. Declining camera access leaves manual entry available. 2. Expired, reused or mismatched invitations create no grant. Cancelling drops pending material. 3. If only one exchange succeeds, list that connection and offer retry for the other.
- **Verify** Automate expired code, wrong fingerprint, partial pairing and replay tests with mocked key storage and clock.
- **Rollout** Begin with read grants. Keep an explicit unpair path on both phone and host.

## E5-04 Switch spaces and devices without mixing data
- **Story** As someone using work and private hosts, I want an obvious active destination so my travel notes never appear in an engineering search.
- **Screens** #pocket #mobile #spaces #sync
- **Fit** Extend
- **Owner** Companion storage and ContextDesk sync
- **Depends** E5-03
- **Today** `docs/adr/0002-server-authoritative-sync.md` records pending client work. Historical epic #287 is closed. `crates/cd-core/src/memory/facade.rs` excludes personal-scope rows from `changes_since`. A private server workspace is a separate, deliberately hosted collection.
- **Change** List authorized memberships and paired devices. Partition encrypted caches, drafts, search history and cursors by product, host, account, space and grant revision. Close streams on selection changes and discard late results. Keep personal-scope memory on its original device. Allow only policy-approved cached summaries with expiry, visible freshness and local unlock.
- **Acceptance** 1. Opening Personal hides work titles, badges, recents and notifications immediately. 2. Selecting another device changes the displayed authority before loading. 3. A revoked membership clears its cache. Offline access ends at the policy deadline. Device-only notes never sync.
- **Verify** Extend `personal_write_never_in_changes_since` coverage and test races with identical record IDs across two hosts.
- **Rollout** Enable online switching first. Add offline reads after expiry, purge and lock tests pass.

## E5-05 Ask a question and inspect each citation
- **Story** As a teammate away from my desk, I want a short answer with original passages so I can verify a setup instruction.
- **Screens** #mobile #answer #pocket
- **Fit** Extend
- **Owner** Companion research adapter and cd-server
- **Depends** E5-04
- **Today** `crates/cd-server/src/main.rs` exposes POST research with workspace, session, query and degraded model status. Its existing streaming route takes the query in a URL. `desktop/src/components/SourceCitations.tsx` provides desktop presentation.
- **Change** Use authenticated request bodies, unique session and turn IDs, cancellation and bounded host-authored references. Send only an authorized source selection. Return source identity, locator, revision, excerpt digest and access status. Resolve each cited passage against fresh authorization. Keep provider and connector credentials on the server.
- **Acceptance** 1. A Copilot question opens the matching onboarding passage in a sheet. 2. A denied source, missing revision or degraded provider is identified without substituting evidence. 3. Switching spaces cancels outstanding answers. Offline mode identifies previously saved responses and disables live sends.
- **Verify** Exercise unavailable sources, fabricated citation indices, cancellation and follow-up isolation. Check that request URLs and telemetry omit prompt text.
- **Rollout** Release nonstreaming answers first. Add streaming only with equivalent privacy and cancellation guarantees.

## E5-06 Follow a remote run across reconnects
- **Story** As an agent operator, I want to check a run while my laptop sleeps so I can see what completed and where it stopped.
- **Screens** #watch #mobile #run
- **Fit** Extend
- **Owner** GrokPtah service, read SDK and companion
- **Depends** E5-04
- **Today** `grokptah-agent-sdk/src/service.rs` exposes public progress, handoff and paged events through `ReadObservatory`. `transport.rs` requires a caller-provided transport. Public events intentionally omit tool text, paths, patches and commands.
- **Change** Project scoped progress through an authenticated host adapter. Resolve the session, opaque workspace and run together. Render state, event time, bounded totals and last successful update. Resume after the last acknowledged sequence and deduplicate repeats. Require a separate capability for change details.
- **Acceptance** 1. A service-hosted run remains visible without a paired desktop. A sleeping desktop-only host shows its last known state. 2. Cursor expiry shows a gap and refetches a snapshot. 3. Reconnection starts no work. An unknown or inaccessible run returns the same unavailable view.
- **Verify** Replay duplicate, reordered, expired and unsupported public-event fixtures. Assert absence of raw command or path fields.
- **Rollout** Release monitoring without mutation controls. Fall back to manual refresh on older read projections.

## E5-07 Build a morning brief and actionable inbox
- **Story** As a busy user, I want to see what needs attention in one space so I can follow up without checking each service.
- **Screens** #mobile #inbox #watch
- **Fit** New
- **Owner** Companion notifications and host projections
- **Depends** E5-05, E5-06
- **Today** `crates/cd-server/src/watchers.rs` and GrokPtah `grokptah-agent-bridge/src/mcp_control.rs` have separate event and work surfaces. The phone inbox in `storybook/src/MobileTools.tsx` is synthetic.
- **Change** Normalize permitted summaries into origin, space, item ID, revision, kind, timestamp, action state and deep link. Merge available services on the phone, deduplicate by scoped identity and persist read position. Show pending decisions first. Keep notification previews generic and fetch details after unlock and fresh authorization.
- **Acceptance** 1. Morning brief opens the exact source item. Empty and partially unavailable sections are distinct. 2. Changing spaces updates counts without exposing previous titles. 3. Duplicated events make one card. A withdrawn request cannot trigger an action through an old notification.
- **Verify** Test clock boundaries, denied notification permission, duplicate events, missing hosts and stale deep links with a fake notification service.
- **Rollout** Start with foreground refresh. Make background delivery optional per host and space.

## E5-08 Read a frozen incident brief
- **Story** As an on-call engineer, I want a small evidence timeline so I can understand a case before joining the War Room.
- **Screens** #alert #answer #war
- **Fit** Extend
- **Owner** War Room server and mobile incident reader
- **Depends** E5-05, E5-07
- **Today** `collab/web/src/EvidenceSnapshotCockpit.tsx` tracks snapshot ID, fingerprint, visibility and verification. `collab/web/src/protected-api.ts` handles browser authentication loss and mutation protection. War Room authorization is separate from workspace membership.
- **Change** Add a read-only, separately authenticated mobile projection with case ID, snapshot fingerprint, timestamp provenance, permitted evidence references and unresolved questions. Recheck case membership and evidence visibility on every resolution. Keep follow-up questions bound to that snapshot and permitted analysis host.
- **Acceptance** 1. Trace 8fa21d shows two authorized events 377 ms apart, with cause unconfirmed. 2. A revised snapshot offers an explicit switch. Hidden events and disconnected sources never appear as verified. 3. A workspace-only user cannot open a restricted case or send it to another model.
- **Verify** Test snapshot mismatch, partial visibility, unknown timezone and revoked case access. Compare the mobile and desktop event IDs.
- **Rollout** Offer authenticated browser handoff where native access is unsupported. Enable in-app summaries before follow-up analysis.

## E5-09 Capture and review a note
- **Story** As a mobile user, I want to turn a voice memo, photo or shared link into a reviewed note so I can retain a useful detail in the right place.
- **Screens** #capture #pocket #inbox
- **Fit** New
- **Owner** Native capture, cd-core memory and cd-server
- **Depends** E5-04
- **Today** `crates/cd-server/src/main.rs` requires admin access for `sync_apply`, tracks mutation IDs and reports indeterminate writes. `crates/cd-core/src/memory/facade.rs` separates local and workspace stores. Phone acquisition is new.
- **Change** Request microphone or photo access only on selection. Prefer on-device transcription or OCR. Treat URLs as text without automatic fetch. Review editable text, source, named audience and destination before saving. Discard temporary media. Recheck write permission and bind confirmation to space, digest and mutation ID.
- **Acceptance** 1. Cancelling or discarding sends nothing. A denied sensor offers text entry. 2. Offline drafts remain encrypted locally and require fresh review before upload. 3. Readers cannot publish. Duplicate confirmation creates one note. Indeterminate results require reconciliation before retry.
- **Verify** Test changed destinations, stripped metadata, oversized media, offline recovery and duplicate submissions with synthetic files.
- **Rollout** Start with text and links. Add camera and voice separately after privacy and cleanup tests.

## E5-10 Delegate a bounded task
- **Story** As an operator, I want to hand off a short assignment with optional evidence so an agent can work while I am away.
- **Screens** #assign #inbox #queue
- **Fit** Extend
- **Owner** GrokPtah work admission and mobile task composer
- **Depends** E5-06, E5-07
- **Today** `grokptah-agent-bridge/src/mcp_control.rs` defines `ptah_create_work`, work pages and policy input. The public SDK in `grokptah-agent-sdk/src/service.rs` is read-only. A phone-specific grant is required.
- **Change** Add a scoped submit operation that validates agent, workspace, objective digest, allowed tools, time, token and cost limits. Bind one confirmation to an idempotent request ID. Send no ContextDesk evidence by default. Optional excerpts require source export permission, destination disclosure, redaction and review. Return a Work ID and state.
- **Acceptance** 1. A GrokPtah-only user can queue one read-only task. 2. A repeated tap or lost acknowledgement yields one Work item. Queueing is distinct from execution. 3. Changed policy, offline status, missing export permission or a stale agent revision prevents submission.
- **Verify** Match phone and desktop Work IDs after reconnect. Test duplicate requests and inspect outgoing fields with the excerpt checkbox cleared.
- **Rollout** Enable bounded read-only tasks after monitoring. Keep higher autonomy and recurring schedules on desktop.

## E5-11 Inspect exactly what a request would change
- **Story** As a reviewer, I want the proposed command, changes and limits together so I can judge one request without authorizing it.
- **Screens** #watch #approval #build
- **Fit** New
- **Owner** GrokPtah permission service and mobile review
- **Depends** E5-06
- **Today** `grokptah-agent-bridge/src/permission.rs` defines pending permission requests with optional run ID. Public event projections in `grokptah-agent-sdk/src/service.rs` cannot supply commands or diffs. Promotion of a reviewed run is a separate action.
- **Change** Add a narrowly authorized review endpoint returning pending request version, expiry, run, host, workspace, canonical operation, input digest, relevant file versions, bounded redacted diff and enforced limits. Expose only host-verified restrictions. Refuse mobile decisions on missing run identity, concealed material arguments or truncated critical changes.
- **Acceptance** 1. Run 184 shows the proposed test patch and exact test invocation. Viewing a diff grants nothing. 2. A replaced patch invalidates the open preview. 3. A progress-only grant exposes no patch, arguments or repository paths. Oversized changes offer desktop review.
- **Verify** Test changed digests, missing IDs, deceptive Unicode, secret redaction, denied access and a long patch on a narrow viewport.
- **Rollout** Release read-only inspection first. Keep existing host-side review available.

## E5-12 Confirm once and reconcile the receipt
- **Story** As an operator, I want a receipt so I never run a command twice.
- **Screens** #approval #inbox #run
- **Fit** New
- **Owner** GrokPtah host authority, native authentication and audit
- **Depends** E5-02, E5-11
- **Today** `grokptah-agent-bridge/src/permission.rs` has Allow, Deny and AlwaysAllow. ContextDesk `crates/cd-server/src/main.rs` restricts generic permission responses by session origin. Neither supplies the proposed mobile decision protocol.
- **Change** Permit only one-time allow or deny. Require fresh device verification and a signed host challenge bound to the reviewed digest, request revision, principal, host, workspace, run and expiry. Atomically consume the request and record a durable idempotent receipt. Never queue offline decisions. Separate authorization from execution and promotion.
- **Acceptance** 1. Cancelled biometric verification sends nothing. 2. An expired, revoked, already answered or changed request cannot execute. Show the latest receipt or require a new review. 3. A lost response reconciles by decision ID. Concurrent phone and desktop attempts yield at most one execution.
- **Verify** Race allow against deny and revocation. Simulate offline, host crash, biometric cancellation and receipt replay with fake clocks and device keys.
- **Rollout** Enable per host only after fail-closed and replay tests. A server switch disables remote decisions while preserving host review and audit history.
