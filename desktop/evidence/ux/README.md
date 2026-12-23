# UX screenshots

Renders real components with invented data in headless Chromium, so a UI pull
request can show what it changes without the desktop app or a Mac.

```sh
cd desktop
npm ci
npm run ux:capture -- --scene W2-A
```

Each frame of the scene is saved at 1440×900 and 760×1000, dark and light, as
`desktop/evidence-out/ux/<scene>/<frame>-<size>-<theme>.png`. Repeat `--scene`
to capture several, or leave it out to capture all of them. `--out <dir>`
writes somewhere else, which is how to get "before" pictures of an existing
scene from `main`.

Commit the PNGs of your own scene and show them in the pull request. Do not
commit another scene's PNGs: fonts differ between machines, so they change
without a reason.

## Writing a scene

Add `scenes/<story-id>.tsx`. The capture tool finds it by file name, and
`npm run typecheck` covers it.

```tsx
import { within } from "@testing-library/dom";
import userEvent from "@testing-library/user-event";
import { makeLaneWorkspace } from "../../../src/test/fixtures/lanes";
import { defineScene } from "../scene";

export default defineScene({
  "active-view": { render: () => <MyView workspace={makeLaneWorkspace()} /> },
  "archived-view": {
    render: () => <MyView workspace={makeLaneWorkspace()} />,
    // Optional: reach a state that only a user can reach.
    act: async (root) => {
      await userEvent.click(within(root).getByRole("tab", { name: /Archived/ }));
    },
  },
});
```

- Data comes from `src/test/fixtures/lanes.ts`, the same fixtures component
  tests use. Never use real paths, names or transcripts.
- `app.css` and `LiveAnnouncerProvider` are already in place. Any other
  provider belongs in the scene.
- The clock is fixed at `FIXTURE_NOW`, the time zone is UTC, and motion is
  reduced, so the same code gives the same picture.
- The command fails if a frame throws, logs an error, calls Tauri, requests
  anything from the network, or does not finish. It warns if a frame is larger
  than the window, because the rest of it is not in the picture.

## Chromium

The tool uses `UX_CAPTURE_CHROMIUM` if it is set, then
`$PLAYWRIGHT_BROWSERS_PATH/chromium` if it exists, then Playwright's own
browser (`npx playwright install chromium`).
