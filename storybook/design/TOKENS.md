# Studio design tokens

`tokens.json` is the versioned source for desktop components and native design handoff. Both applications use the same spacing, type roles, focus geometry, target sizes and motion settings. ContextDesk uses the violet base palette. GrokPtah overrides selected roles in teal. Omitted product colors inherit from the same mode in the base palette.

## Generate and verify

Run from either repository root using Node 22 or newer. The generator reads that repository’s `desktop/package.json` and writes only its `desktop/src/styles/studio-tokens.css`. It needs no package installation, sibling checkout, service or network connection.

```sh
node storybook/scripts/tokens.mjs
node storybook/scripts/tokens.mjs --check
node --test storybook/design/tokens.test.mjs
node storybook/scripts/tokens.mjs --json
```

The last command prints a platform-neutral JSON table for the selected product, with dark and light colors already resolved. Lengths are logical pixels at default scale, line heights are unitless ratios and durations use milliseconds. Colors use sRGB hex with optional trailing alpha. A native client should map `sans` and `mono` to available local fonts and respect user text scaling.

## Apply a role

Import the generated stylesheet in the component entry point and use `.studio-desk` or `.studio-ptah` on its outer element. Use the matching wrapper on any portaled content that needs these values. The stylesheet sets custom properties only. It never changes the host’s theme attribute, storage, fonts or global selectors.

| Use | Properties |
| --- | --- |
| Surfaces and dividers | `--studio-bg`, `--studio-sidebar`, `--studio-panel`, `--studio-raised`, `--studio-hover`, `--studio-line`, `--studio-border` |
| Copy and actions | `--studio-text`, `--studio-muted`, `--studio-dim`, `--studio-accent`, `--studio-soft`, `--studio-primary`, `--studio-on-primary` |
| Status with a label or icon | `--studio-green`, `--studio-blue`, `--studio-amber`, `--studio-red` |
| Font shorthands | `--studio-type-title`, `--studio-type-heading`, `--studio-type-body`, `--studio-type-label`, `--studio-type-caption`, `--studio-type-code` |
| Sizing and elevation | `--studio-space-1` through `--studio-space-7`, `--studio-radius-sm`, `--studio-radius-md`, `--studio-radius-lg`, `--studio-radius-dialog`, `--studio-shadow` |
| Interaction | `--studio-target`, `--studio-target-touch`, `--studio-motion`, `--studio-focus`, `--studio-focus-width`, `--studio-focus-offset` |

Use the target for both minimum width and height. It rises from 36 to 44 pixels if a coarse pointer is available. The motion duration drops to zero for reduced motion. Components must apply these values to their controls. Pair solid primary fills with on-primary text. The contrast checks cover normal-size text and status colors on each opaque base surface, plus text on hover and solid actions, with a minimum ratio of 4.5 to 1. Check translucent backgrounds and gradients separately after compositing.

## Theme compatibility and updates

Both hosts set `data-theme` on the document element. Missing and unknown themes receive dark values. ContextDesk’s slate, sand, forest and grokptah themes take their colors and shadow from the existing skin files. These themes use the host’s muted text for small annotations. Theme selection and first paint remain with the existing host. The gold grokptah skin in ContextDesk is independent of the GrokPtah application.

Update the semver in the JSON when releasing a token change. Keep the generator and `storybook/design/` together in each checkout. Regenerate and test the local CSS when adopting a release. ContextDesk also checks the Storybook palettes and all six current skin IDs. The GrokPtah tests use only the local token source and generated stylesheet.
