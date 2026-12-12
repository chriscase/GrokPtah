# GrokPtah design handoff

Start with [the 24-screen index](references/README.md) for full-size dark and light images, layout and interaction specifications, and acceptance criteria. The [Command Center](specs/grokptah.md#command) is a proposed entry into the existing Lane experience. The reference images use synthetic data. The real desktop keeps its existing startup behavior and offers the new view from the Lanes sidebar.

See [the desktop implementation gallery](implementation/README.md) for the Lanes entry point, current component captures, verification and remaining work.

[![GrokPtah Command Center design target](references/dark/command.webp)](specs/grokptah.md#command)

| Work | Implementation guide | GitHub |
| --- | --- | --- |
| Shared foundation | [Color roles, targets, typography, motion](design/TOKENS.md) · [Original SVG and Canvas library](art/README.md) · [E1](plan/01-foundations.md) | [ContextDesk #1229](https://github.com/chriscase/ContextDesk/issues/1229) |
| Independent agent application | [14 desktop screens](specs/grokptah.md) · [15 E4 stories](plan/04-grokptah.md) | [Storybook delivery #633](https://github.com/chriscase/GrokPtah/issues/633) · [UX #308](https://github.com/chriscase/GrokPtah/issues/308) · [Agent platform #301](https://github.com/chriscase/GrokPtah/issues/301) |
| Shared companion | [10 mobile screens](specs/mobile.md) · [12 E5 stories](plan/05-mobile.md) | [ContextDesk #1232](https://github.com/chriscase/ContextDesk/issues/1232) |

## Use the existing product decisions

Read the [Phase 2 review](../docs/ux-design/phase-2/README.md), [implementation roadmap](../docs/ux-design/phase-2/integration/IMPLEMENTATION-ROADMAP.md) and [runtime model](../docs/AGENT_LANE_RUNTIME_MODEL.md). Preserve the agreed contracts. Work on focused execution in the existing workbench, persistent identity in the agent roster and multi-Lane supervision in the expert workspace. The gallery adds a common visual language and workflows. Do not transplant its memory stores, fixture labels or sample permissions.

| Design route | Existing product ownership | First verification |
| --- | --- | --- |
| `#command`, `#queue`, `#approvals`, `#run` | Existing Work poll, scoped Work board, permission prompt and run inspection | Switch runtime with a response in flight. A stale request cannot execute or change a selection on the next host. Open the exact Work ID. |
| `#agents`, `#conversations`, `#projects`, `#build` | Agent identity, Lane session, isolated workspace, terminal and diff owners | Open both ad hoc and agent-owned Lanes. Verify the target before send. Preserve archive, checkpoint and inspection behavior. |
| `#builder`, `#routines`, `#costs` | Versioned Agent proposal, host scheduler, usage records | A research brief needs no Git project. CI can request a sandboxed patch. Never merge, deploy or raise grants based on a prompt. Treat unknown spend as unknown. |
| `#knowledge`, `#tools`, `#service` | Allowed sources, tool authority, authenticated service connection | An excluded source stays absent. A read permission cannot create a write. Reconnection resumes observation without a new Run. |
| `#pair`, `#watch`, `#approval`, `#assign` | Independently paired companion and service-specific grants | Preserve the read-only SDK boundary. Require new per-device privileges, online revalidation and idempotent receipts before enabling real changes. |

Read the [offline discovery proposal](contracts/README.md) before connecting either product to the companion. Exercise the shared fixtures in this checkout. A matching service identity still requires separate enrollment and authorization.

## Visual and production checks

The teal family uses the resolved light and dark values from [tokens.json](design/tokens.json) under `.studio-ptah`. Use `--studio-accent` for emphasized text. The prototype's bright primary uses a 115° gradient from `#75ebd5` to `#50d4cd` with `#0a302e` lettering. Use the matching on-primary role for a solid primary. Never infer job health from the decorative orbit. Use live text and icons to convey state.

Inspect the [artwork sheet](art/index.html) locally with the folder intact. It includes both product marks, five agent signatures, illustrations and two deterministic renderers. Keep artwork paths and licenses together. The export and regeneration instructions in [art/README.md](art/README.md) use the upstream Storybook checkout.

To review the interactive example, open the [pinned ContextDesk Storybook source](https://github.com/chriscase/ContextDesk/tree/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook) and follow its build instructions. Select **GrokPtah** or open `dist/GrokPtah.html`. This checkout has the local engineering references even when offline. No runtime or build dependency on ContextDesk is introduced.

Check this repository from its root with Node 22.12+ or Node 24.

```sh
node storybook/scripts/snapshot.mjs --check
node storybook/scripts/tokens.mjs --check
node --test storybook/design/tokens.test.mjs
node --experimental-strip-types --test storybook/contracts/discovery.test.mjs
```

For a refresh, review the new upstream diff first. The following command copies the design files from a local Git revision, records checksums and rewrites prototype links to that commit. Keep the revision in the interactive source link above current. Check for obsolete files in the diff and compare existing product behavior before adopting any new token values.

```sh
node storybook/scripts/snapshot.mjs --from ../ContextDesk <full-reviewed-commit-sha>
node storybook/scripts/tokens.mjs
```

[Snapshot provenance](snapshot.json) identifies each imported file. The ContextDesk source is Apache-2.0 licensed. Preserve the [Lucide and Feather notices](art/LICENSE-LUCIDE.txt) for embedded icons.
