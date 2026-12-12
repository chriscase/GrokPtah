# ContextDesk & GrokPtah artwork

Open [the artwork library](index.html) with this directory intact. Select a tile to save an SVG or a transparent PNG. The light theme switches ten SVGs and previews CSS adjustments to the two canvases. PNGs always contain the original pixels. If local HTML is disabled, run `npm run dev` in `storybook/` and open `/art/index.html` on that server.

The library contains **32 standalone SVGs** and **two Canvas 2D renderers**. The editable originals are the React components in [src](https://github.com/chriscase/ContextDesk/tree/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src). Use the component when its color, dimensions or state should respond to the app. Use the exported files in design tools, documentation and other clients. The illustrations are exportable separately from their page masks, shadows and overlays.

## Placing the artwork

- Keep the viewBox, opacity and aspect ratio. All SVG colors resolve inside the file. The plain filename is the dark version or a shared asset. Where available, select `-light.svg` for light surfaces.
- Use an empty `alt` for decoration or an image beside the same name. Give a standalone identity or image link an accessible name. Keep the product and agent names as live text.
- A separate `<img>` isolates the SVG's gradients and patterns. When inlining several copies, generate unique IDs per instance and update every matching `url(#…)` and `href="#…"`. In React use `useId()`.
- Match the [tokens](../design/TOKENS.md) and the actual parent surface. ContextDesk uses dark `#0d1018` and `#151924` or light `#f6f7fc` and white. GrokPtah overrides these with `#0a1018` and `#121c27` or `#f4f8fa` and white. See [tokens.css](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/styles/tokens.css) and [ptah.css](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/styles/ptah.css).

### Product marks

| File                                 | Editable source                                  | Construction                                                                                                                                                      |
| ------------------------------------ | ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [ContextDesk](marks/contextdesk.svg) | [ui.tsx](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/ui.tsx) · `Mark`                 | 36 × 36. Open C around a faceted cube. Gradient from (0, 0) to (.75, 1) through `#d7ccff`, `#a482ff` at 45% and `#6854fd`. Keep the cyan right facet.             |
| [GrokPtah](marks/grokptah.svg)       | [PtahMark.tsx](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/PtahMark.tsx) · `PtahMark` | 40 × 40. Preserve the even-odd cutout. Gradient from (.1, 0) to (.94, .88) through `#b1fff3`, `#41ddcd` at 44% and `#6d77ff`. Keep the inset mint and teal faces. |

Both marks keep the same colors in either theme. Copy the paths directly for an exact match. Size them to 20 px for the product switch, 30 or 32 px for the header and 76 px in setup.

### Agent signatures

[Agents.tsx](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/Agents.tsx) exports `Signature`. The five names have stable visual identities. Keep their index with the agent when sorting. Display state and permissions separately.

| Index     | Dark                            | Light                                 | Ellipses |
| --------- | ------------------------------- | ------------------------------------- | -------: |
| 0 · Atlas | [#63dfd1](signatures/atlas.svg) | [#006e69](signatures/atlas-light.svg) |       10 |
| 1 · Vega  | [#90e2ae](signatures/vega.svg)  | [#227248](signatures/vega-light.svg)  |       12 |
| 2 · Iris  | [#72baff](signatures/iris.svg)  | [#2e65b4](signatures/iris-light.svg)  |       14 |
| 3 · Quill | [#ffba73](signatures/quill.svg) | [#a45505](signatures/quill-light.svg) |       16 |
| 4 · Echo  | [#ff8591](signatures/echo.svg)  | [#bf3346](signatures/echo-light.svg)  |       18 |

Start with a 44 × 44 square and a circle of radius 22 at (22, 22) with 9% opacity. For index `n` draw `10 + 2n` unfilled ellipses, stroke width 1 at 86% opacity. Even indices use center (22, 22), horizontal radius 15 and a 180° sweep. Odd indices use (22, 17), horizontal radius 10 and a 360° sweep. Set vertical radius to `5 + 0.75n` and rotate each ellipse by `i × sweep / count` around (22, 22), starting at zero. Use 42 px in the roster, 33 px in narrow lists, 36 px in the builder or 24 px in command rows.

## SVG illustrations

Files below live in [illustrations](illustrations). All geometry uses fixed paths or deterministic loops, with no random seed. Screen references are Storybook hash routes.

- **Device orbits** · `setup-contextdesk`, `setup-grokptah` · [Setup.tsx](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/Setup.tsx) `Orbit`, `#setup`. In 420 × 320, place 78 stars at `(10 + 77i mod 401, 160 + 138 sin(4i))`. Center 29 ellipses at (210, 160), radii `181 − 1.72i` and `62 + 1.15i`, angle `5i − 27` degrees. Double the stroke every seventh ring. Layer the mark over the central disk, then the three devices. Cap at 440 px or 175 px on narrow layouts.
- **First run** · `first-run-folders`, `first-run-model`, `first-run-checks` · [FirstRun.tsx](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/FirstRun.tsx) `Layers`, `#welcome`. Stack the 360 × 330 tiles at `(180, 115 + 53i)` from i = 2 down to 0. Dim future layers to 50%. Display at 114% width with a −7% left margin and `drop-shadow(0 6px 14px #748eff52)`. Compact widths are 136 and 100 px.
- **Service host** · `service-host` with light variant · [Agents.tsx](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/Agents.tsx) `HostIllustration`, `#agents` and `#service`. In 320 × 148, tile a 42 × 21 grid, mirror the circuits, stack layers at x = 160 and y = 87, 70, 53. Use 150 px height in the host card or 50% width in service setup. Apply `mask-image: linear-gradient(90deg, transparent, #000 22% 78%, transparent)`.
- **Workspace scenes** · `space-engineering`, `space-company`, `space-personal`, `space-local` · [Spaces.tsx](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/Spaces.tsx) `Panorama`, `#spaces`. Each 310 × 108 banner uses 48 stars and a three-stop gradient. Engineering uses 26 flowing paths, Company 18 towers, Personal a sun over three bands and Local 22 rotated ellipses. Crop with `xMidYMid slice` at 98, 76 or 62 px high.
- **Personal hills** · `personal-hills` · [Personal.tsx](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/Personal.tsx) `Hills`, `#personal`. In 1100 × 248, center the sun at (850, 81) behind five hills sampled every 10 units for 120 points each. Use `xMaxYMax slice` with a `linear-gradient(90deg, #15102fb0, transparent 75%)` overlay behind text.
- **Recent work** · `card-wave`, `card-layers`, `card-orbit` with light variants · [Home.tsx](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/Home.tsx) `Etching`, `#home`. In 190 × 100, draw 26 fading cubic paths, 16 projected rounded squares or 23 ellipses spaced 8° apart. Place 59% wide, 100 px maximum height, top −9 px and right −12 px. Set opacity to .76 and mask with `linear-gradient(215deg, #000 0%, #000a 43%, transparent 78%)`.
- **Mobile companion** · `mobile-orbit` with light variant · [Mobile.tsx](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/Mobile.tsx) `OrbitArt`, `#mobile`. Center 56 ellipses in 160 × 160 with radii 59 and `24 + 11 cos(iπ / 14)`. Rotate by `180i / 56` degrees. Use .8 strokes along the green, blue, accent and primary gradient. Position at top −24 px and right 0, 134 px square, or 110 px at top −18 px when compact.

## Canvas illustrations

The generated scripts work in a browser without React or a build step. Load them after the canvases. Each drawing call resets its canvas to the original backing resolution. Size the surface with CSS.

```html
<canvas id="desk" aria-hidden="true" style="width:100%"></canvas>
<canvas id="agent" aria-hidden="true" style="width:100%"></canvas>
<script src="canvas/contextdesk.js"></script>
<script src="canvas/grokptah.js"></script>
<script>
  drawContextDeskLandscape(document.getElementById('desk'))
  drawGrokPtahOrbit(document.getElementById('agent'))
</script>
```

Both generators advance `seed = (seed * 16807) % 2147483647` before returning `seed / 2147483647`. Preserve the order of draws, conditional random calls, gradients and alpha changes. For a native port use the scripts as the numeric specification and the library PNGs as visual references. Antialiasing can differ across engines.

**ContextDesk landscape** · [Landscape.tsx](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/Landscape.tsx) `draw` → [contextdesk.js](canvas/contextdesk.js), `#home`. Seed **283**, logical 1440 × 380, backing 2880 × 760. Scale by two and composite with `lighter`. Start with three glows and 1,400 particles. For each of three wave profiles draw 61 rows of 266 dots plus scatter and a luminous crest. [home.css](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/styles/home.css) sets the container height to `clamp(280px, 24vw, 396px)`. Fill the container, mask horizontally with `linear-gradient(to right, transparent 10%, #0002 30%, black 62%)` and fade its parent with `linear-gradient(180deg, black 40%, transparent 100%)`. In light mode apply `saturate(1.2)` and .83 opacity.

**GrokPtah orbit** · [CommandCenter.tsx](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/CommandCenter.tsx) `Orbit` → [grokptah.js](canvas/grokptah.js), `#command`. Seed **934**, logical 620 × 312, backing 1240 × 624. Use transform `(2, 0, 0, 2, 636, 312)`. Place two glows, 940 stars and five tilted orbits with two nodes each. For the additive torus draw 124 contours of 441 samples and illuminate every fourth point. [command.css](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/styles/command.css) positions the canvas at 56% width, right −3%, vertically centered. Mask with `radial-gradient(ellipse 55% 50%, black 68%, transparent)`. Light mode uses `saturate(1.4) brightness(.75)` and `mix-blend-mode: multiply`.

## Updating and checking the files

Edit the TSX or tokens first. Run these commands from `storybook/` with Node and Chromium available. The test helper uses `CHROMIUM_PATH`, system Chromium at `/usr/bin/chromium` or Playwright's installed Chromium.

```sh
npm ci
npm run build
node art/extract.mjs --check
```

For an intentional change, run `node art/extract.mjs` after the build to refresh the exports. Inspect the diff and both themes in the library, then repeat the check. When adding artwork, update the route and selector in [extract.mjs](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/art/extract.mjs) and its tile in [index.html](index.html).

The exporter renders the built stories offline via [browser.mjs](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/tests/browser.mjs), resolves CSS colors, namespaces SVG references and verifies image decoding and visible pixels. It also checks agent order and ellipse counts. The TypeScript parser extracts each Canvas drawing routine and the browser compares its PNG with the mounted story pixel for pixel in the same session. Check mode compares all 35 outputs including the icon license and writes no files.

## Provenance

The product marks, signatures, custom paths and procedural illustrations originate in this Storybook and follow the repository [Apache-2.0 license](../../LICENSE). Preserve license and attribution when redistributing. The design proposals convey no trademark permission.

The two setup composites include Lucide Laptop, Server and Smartphone. The first-run variants include FolderOpen, Cpu or ShieldCheck. Ship [LICENSE-LUCIDE.txt](LICENSE-LUCIDE.txt) with these five files or their derivatives. The extractor copies the Lucide and Feather notices directly from the locked `lucide-react` package. The artwork embeds no fonts or remote images.

Third-party provider marks stay with their integration labels in [ui.tsx](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/ui.tsx). Graphs, sparklines, traces and waveforms stay with their data, captions and interactions in the source screens, including [Incident](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/Incident.tsx), [EvidenceMap](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/EvidenceMap.tsx), [Agents](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/Agents.tsx) and [MobileTools](https://github.com/chriscase/ContextDesk/blob/36dba0ba636ccd3e78c1e70ad4451140fc59ac71/storybook/src/MobileTools.tsx). Reuse those components when a view needs to reflect changing data.
