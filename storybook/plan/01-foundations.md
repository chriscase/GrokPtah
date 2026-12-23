# One design family with two independent products

A person moving from a cited answer to an agent run should recognize familiar controls and know immediately which application, host and workspace will act. Keep ContextDesk focused on evidence and GrokPtah focused on delegated work. Either product must install, start and upgrade on its own.

The implementation references are [ContextDesk](https://github.com/chriscase/ContextDesk/tree/9c8ce8250fadd020123da1874cb7e9e46eb8e1be) and [GrokPtah](https://github.com/chriscase/GrokPtah/tree/ab444e960fd215aff654161fcf3a1168666cc07d). Paths refer to ContextDesk unless labeled GrokPtah. Treat the Storybook as a review surface. Production behavior belongs to each host.

## E1-01 Define shared design tokens and distinct identities
- **Story** As a user, I want familiar controls and distinct marks so I can recognize overlapping applications.
- **Screens** #foundations #home #command #mobile
- **Fit** Extend
- **Owner** Product design and frontend maintainers in both repositories
- **Depends** None
- **Today** ContextDesk has six skins in `desktop/src/lib/skins.ts`, structural tokens in `desktop/src/styles/tokens.css` and a separate War Room palette in `collab/web/src/styles/tokens.css`. GrokPtah has dark and light variables in `desktop/src/styles/app.css`.
- **Change** Specify a versioned JSON token set for spacing, type roles, surface contrast, focus, motion, elevation and target sizes. Generate CSS aliases and a platform-neutral value table for native clients. Layer the violet ContextDesk and teal GrokPtah accents and distinct marks over shared roles. Keep the product name from `branding.toml` and retain GrokPtah’s own brand entry point.
- **Acceptance** 1. Both palettes support light and dark. Product names remain visible without color. 2. Existing skin IDs survive restart and first paint. 3. A missing brand override resolves to a tested base value.
- **Verify** Extend contrast checks across all skins, verify 4.5 to 1 normal text contrast and render both marks at 16, 24 and 48 pixels.
- **Rollout** Introduce aliases first. Preserve installed appearance preferences and existing fonts until replacement metrics and licenses pass review.

## E1-02 Make common interactions accessible across devices
- **Story** As a keyboard or touch user, I want dialogs, menus and forms to behave predictably so I can review sensitive choices without accidental submission.
- **Screens** #foundations #connect #access #approvals #approval
- **Fit** Extend
- **Owner** Frontend component maintainers and accessibility reviewers
- **Depends** E1-01
- **Today** `desktop/src/hooks/useDismissibleLayer.tsx` coordinates nested overlays. `packages/ui/src/index.ts` currently exports a package identifier. GrokPtah has its own `desktop/src/components/StyledSelect.tsx` and `PermissionModal.tsx`.
- **Change** Specify labeled fields, buttons, chips, dialogs, popovers, drawers and splitters with controlled values and accessible names. Define focus entry, dismissal reasons, return targets, error association and pending behavior. Use native controls where possible. Preserve host-owned request IDs in approval callbacks. Require explicit submission for any grant.
- **Acceptance** 1. Escape closes only the top overlay and restores focus. Dismissal never approves. 2. Every control works by keyboard and has a visible focus indicator. Touch actions have a 44-pixel target. 3. Reduced motion and 200% zoom preserve all actions and validation messages.
- **Verify** Test nested menus, removed triggers, touch dismissal and repeated Enter. Extend GrokPtah’s `PermissionModal.test.tsx` with two concurrent requests.
- **Rollout** Adopt fields on read-only screens first. Replace sensitive dialogs only after dismissal and request ownership tests pass.

## E1-03 Adapt navigation without losing work
- **Story** As a multitasking user, I want layouts to retain my selection so I can resume the same task.
- **Screens** #foundations #home #logs #command #build #web #mobile
- **Fit** Extend
- **Owner** Desktop shell, War Room and companion frontend maintainers
- **Depends** E1-02
- **Today** `desktop/src/hooks/useResponsiveSidebar.ts` manages the desktop rail. War Room preserves routes in `collab/web/src/app-location.ts`. GrokPtah’s `desktop/src/lib/layout.ts` sizes up to six session docks using available stage width.
- **Change** Give each product a local destination registry with stable IDs, capability requirements, shortcut, title and parent. Use available pane width to choose full rail, compact rail or drawer. Preserve existing deep links, detached tools and multi-dock layout. Key draft, scroll and selection by host, workspace and resource identity. Resolve access before restoring any content.
- **Acceptance** 1. Resize during a stream without losing the selected event or active draft. 2. Back closes a transient drawer before leaving its task. 3. A revoked link returns an access message without a title leak. Each app works with the other absent.
- **Verify** Test widths from 360 to 2560 pixels, split panes, browser history and keyboard shortcuts during text composition.
- **Rollout** Migrate route aliases per product. Restore the previous shell without rewriting session or workspace IDs.

## E1-04 Agree on cross-product contracts before linking hosts
- **Story** As a user, I want to see each host’s capabilities so I know who can act before sharing data.
- **Screens** #foundations #review #service #run #pair #approval
- **Fit** New
- **Owner** ContextDesk contracts, GrokPtah SDK and host security maintainers
- **Depends** None
- **Today** `packages/contracts/src` and `packages/client/src/engine.ts` contain versioned engine types and adapter errors. GrokPtah’s `docs/AGENT_SDK_READ_SEAM.md` documents read-only methods over caller-provided transport. Neither supplies a joint grant protocol.
- **Change** Define versioned capability, reference and receipt schemas. Include product, installation, workspace, object type, opaque ID and revision. Mutations additionally bind actor, device, request ID, payload digest, expiry and expected revision. Authenticate transport and reauthorize at the destination. Keep observation, draft transfer, work admission and tool approval independently negotiable.
- **Acceptance** 1. Older hosts offer only mutually supported operations. 2. Invalid scope, schema or expiry prevents execution. 3. An identical retry returns its recorded receipt. A changed payload under the same ID conflicts. A reference conveys no permission.
- **Verify** Run shared positive and negative JSON fixtures through both decoders. Simulate lost responses, stale revisions, cross-host ID collisions and credential revocation.
- **Rollout** Ship read-only discovery first. Disable each mutation separately and keep native workflows usable during version skew.

## E1-05 Measure visual and interaction quality in production surfaces
- **Story** As a contributor, I want reproducible checks against real components so an attractive mockup does not hide a product regression.
- **Screens** #foundations #ask #logs #war #command #builder #approval
- **Fit** Extend
- **Owner** Design QA and test infrastructure maintainers
- **Depends** E1-01, E1-02, E1-03
- **Today** `desktop/visual/foundation.test.tsx` checks production CSS, fonts, screenshots and axe. `storybook/tests/flows.mjs` exercises an offline gallery. GrokPtah’s `desktop/src/lib/theme.test.ts` checks theme declarations and application wiring.
- **Change** Maintain deterministic fixtures for empty, long, loading, error, denied and completed states. Pin browser, fonts, clock, locale and motion settings. Record screenshots and accessibility results by product, revision, viewport and theme. Separate mockup, browser-rendered product and packaged-host evidence. Preserve intentional scrolling inside tables and terminals.
- **Acceptance** 1. Catch unresolved tokens, lost focus, clipped controls and unintended page overflow. 2. A stale screenshot or fixture change identifies the affected route. 3. Test fixtures use no credentials, live services or customer data.
- **Verify** Cover 390, 820 and 1366 pixel widths plus a wide dock layout. Exercise dark, light, reduced motion and enlarged text. Rehearse a deliberate clipping regression.
- **Rollout** Keep push checks lightweight. Run full visual and packaged checks at existing promotion gates. Retain reviewed baselines for rollback.

## E1-06 Standardize first run and recovery
- **Story** As a new user, I want clear storage choices so I can start without a server or model key.
- **Screens** #foundations #setup #welcome #server #join #service #pair
- **Fit** Extend
- **Owner** Product onboarding, desktop launch and deployment maintainers
- **Depends** E1-02, E1-04
- **Today** ContextDesk has `crates/cd-core/src/preflight.rs`, a desktop setup wizard and `collab/web/src/SetupWizard.tsx`. GrokPtah’s `desktop/src/components/LaunchSplash.tsx` waits for application readiness. A splash alone cannot verify service access.
- **Change** Give both guides the same sequence of choosing a destination, checking prerequisites, previewing changes and confirming. Each host provides check ID, required capability, result, timestamp, retry action and optional recovery link. Save only the completed step and non-sensitive choices. Recheck permissions before resuming. Explain local, private server and organization destinations individually.
- **Acceptance** 1. A fresh desktop opens a local sample without editing files or creating an account. 2. Web and phone offer authorized connection or a clearly labeled demo. 3. A lost invitation or offline host offers recovery without losing unrelated progress. A failed probe never reports readiness.
- **Verify** Test clean install, interrupted setup, unavailable keychain, expired invitation and an existing configured profile.
- **Rollout** Skip completed steps for upgraded users. Keep Settings and existing preflight commands accessible.

## E1-07 Explain state, uncertainty and recovery consistently
- **Story** As a reviewer, I want stale information marked so I can tell whether an action actually completed.
- **Screens** #foundations #sources #sync #review #queue #watch #inbox
- **Fit** Extend
- **Owner** Product writing, accessibility and client adapter maintainers
- **Depends** E1-02, E1-04
- **Today** GrokPtah’s `desktop/src/components/StateCard.tsx` already distinguishes queued, interrupted, disconnected and approval states. ContextDesk has typed engine errors in `packages/client/src/engine.ts` and event details in `crates/cd-core/src/activity.rs`.
- **Change** Map native statuses to a common display contract containing state, source, last observation, known progress, safe details, action and announcement priority. Keep underlying domain codes available for diagnostics. Show uncertainty separately from connectivity. Offer a status lookup before retrying a write with an unknown outcome.
- **Acceptance** 1. Offline cached data shows age and source. A connection failure cannot masquerade as an empty list. 2. Denied, cancelled and expired outcomes offer appropriate recovery. 3. A partial stream announces meaningful transitions once. A newer server revision supersedes stale optimistic state.
- **Verify** Replay duplicate, missing and out-of-order events in both clients. Inspect accessible names, status announcements and redacted diagnostic output.
- **Rollout** Replace status text one surface at a time. Unrecognized codes render an explicit unknown state with safe recovery.

## E1-08 Adopt components independently and keep reviews repeatable
- **Story** As an open-source maintainer, I want versioned visual conventions so I can release each product independently.
- **Screens** #foundations #home #command #web #mobile
- **Fit** Extend
- **Owner** Frontend package maintainers and release engineering
- **Depends** E1-05, E1-06, E1-07
- **Today** `packages/react/src/index.ts` and `packages/ui/src/index.ts` reserve package names. GrokPtah’s `desktop/public-package.json` exposes offline helpers. ContextDesk’s `storybook/src/stories.ts` and `storybook/tests/previews.mjs` drive the gallery.
- **Change** Version tokens, public component behavior, synthetic examples and license notices together. Keep tested local copies or pinned artifacts in each repository. Add new ContextDesk IPC only under `desktop/src/lib/engine`. Keep GrokPtah transport out of public UI exports. For each migrated route, record the mockup link, owner, implementation revision, supported states, screenshots and intentional differences.
- **Acceptance** 1. Either clean checkout builds without its sibling or private assets. 2. Updating one consumer preserves older compatible consumers. 3. The offline gallery never imports host adapters or suggests that a prototype grants access.
- **Verify** Run isolated consumer builds, ContextDesk boundary tests, GrokPtah’s public package verifier and offline gallery journeys. Compare generated previews before accepting changes.
- **Rollout** Pilot one read-only screen per product. Pin known-good artifacts and support independent rollback before expanding adoption.
