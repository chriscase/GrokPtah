/**
 * Renders one frame of one scene for capture.mjs.
 *
 * `?scene=<id>` lists the scene's frames. `&frame=<name>&theme=<dark|light>`
 * renders one. The result is reported on <html>: `data-ux-frames`,
 * `data-ux-ready` or `data-ux-error`.
 */
import { StrictMode } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { LiveAnnouncerProvider } from "../../src/components/LiveAnnouncer";
import { applyAppearanceChrome, loadAppearanceChrome } from "../../src/lib/appearance";
import "../../src/styles/app.css";
import type { UxScene } from "./scene";

const scenes = import.meta.glob<{ default: UxScene }>("./scenes/*.tsx");
const params = new URLSearchParams(window.location.search);
const html = document.documentElement;

async function show(): Promise<void> {
  const { default: scene } = await scenes[`./scenes/${params.get("scene")}.tsx`]();
  const name = params.get("frame");
  if (name === null) {
    html.dataset.uxFrames = JSON.stringify(Object.keys(scene));
    return;
  }

  html.dataset.theme = params.get("theme") ?? "dark";
  applyAppearanceChrome(loadAppearanceChrome());

  const frame = scene[name];
  const root = document.getElementById("root")!;
  flushSync(() =>
    createRoot(root).render(
      <StrictMode>
        <LiveAnnouncerProvider>
          {/* The app shell never scrolls; its panes do. This stands in for one. */}
          <main id="ux-frame" style={{ height: "100%", overflow: "auto" }}>
            {frame.render()}
          </main>
        </LiveAnnouncerProvider>
      </StrictMode>,
    ),
  );
  await frame.act?.(root);
  await document.fonts.ready;
  // Two frames, so state set by effects or `act` has been painted.
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  html.dataset.uxReady = "";
}

show().catch((error: unknown) => {
  html.dataset.uxError = error instanceof Error ? error.message : String(error);
});
