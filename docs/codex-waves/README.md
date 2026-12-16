# Codex handoff waves (#308, Phase 4)

This folder hands the Product UX modernization roadmap
(`docs/ux-design/phase-2/integration/IMPLEMENTATION-ROADMAP.md`) to Codex in
dependency-ordered waves, with Claude owning shared foundations, contracts,
design-critical surfaces and security work.

| File | What it is |
|---|---|
| `prompts.md` | Source of truth: plan, defaults, house rules, waves, stories (status, issue, owned files, prompt) and the Claude track |
| `build.mjs` | Dependency-free generator: `node docs/codex-waves/build.mjs` writes `index.html`; `--check` fails if it is stale |
| `index.html` | Generated page: transit map, one Copy button per story (house rules + story prompt), status badges, ownership table |
| `contracts/shell-layout.md` | The module layout and `useLaneWorkspace()` contract Claude's C1 lands before Wave 2 |

## Updating as waves land

1. Change a story's `status:` in `prompts.md` (`ready`, `in-progress`, `in-review`, `merged`, `blocked`, `planned`, `mapped`).
2. When a wave's gate is met, write the next wave's prompts against what actually merged, switch those stories from `mapped` to `ready`, and update the wave's `gate:` line if it changed.
3. Rebuild with `node docs/codex-waves/build.mjs` and commit `prompts.md` and `index.html` together.

Every story has a GitHub issue (`issue:`); the build refuses Codex stories without one.
