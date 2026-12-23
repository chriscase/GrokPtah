/**
 * Screenshot UX scenes in headless Chromium. See README.md beside this file.
 *
 *   npm run ux:capture -- --scene <id> [--scene <id>] [--out <dir>]
 *
 * Without --scene, every scene is captured. Nothing here reaches the network
 * or the Tauri bridge: a frame that tries to is reported as a failure.
 */
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { chromium } from "playwright";
import { build, preview } from "vite";

const here = fileURLToPath(new URL(".", import.meta.url));
const desktop = resolve(here, "../..");
const configFile = join(here, "vite.config.ts");

const VIEWPORTS = [
  { width: 1440, height: 900 },
  { width: 760, height: 1000 },
];
const THEMES = ["dark", "light"];
// Matches FIXTURE_NOW in src/test/fixtures/lanes.ts.
const NOW = "2026-01-15T12:00:00.000Z";
const TIMEOUT_MS = 15_000;

function fail(message) {
  console.error(message);
  process.exit(1);
}

const available = readdirSync(join(here, "scenes"))
  .filter((name) => name.endsWith(".tsx"))
  .map((name) => name.slice(0, -".tsx".length))
  .sort();

let options;
try {
  options = parseArgs({
    options: { scene: { type: "string", multiple: true }, out: { type: "string" } },
  }).values;
} catch (error) {
  fail(error.message);
}
const selected = options.scene ?? available;
const unknown = selected.filter((id) => !available.includes(id));
if (unknown.length > 0) {
  fail(`No scene named ${unknown.join(", ")}. Available scenes: ${available.join(", ")}`);
}
const outDir = options.out ? resolve(options.out) : join(desktop, "evidence-out/ux");

/** A preinstalled Chromium wins over the exact build Playwright would download. */
function chromiumPath() {
  if (process.env.UX_CAPTURE_CHROMIUM) return process.env.UX_CAPTURE_CHROMIUM;
  const shared = process.env.PLAYWRIGHT_BROWSERS_PATH;
  const preinstalled = shared && join(shared, "chromium");
  return preinstalled && existsSync(preinstalled) ? preinstalled : undefined;
}

const problems = [];
const bundle = mkdtempSync(join(tmpdir(), "ux-capture-"));
let server;
let browser;

/** Opens a harness URL and waits for the attribute that says it has finished. */
async function open(context, origin, query, done, label) {
  const page = await context.newPage();
  const report = (message) => problems.push(`${label}: ${message}`);
  page.on("pageerror", (error) => report(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") report(message.text());
  });
  await page.route("**/*", (route) => {
    const url = route.request().url();
    if (new URL(url).origin === origin) return route.continue();
    report(`requested ${url}`);
    return route.abort();
  });
  await page.clock.setFixedTime(NOW);
  await page.goto(`${origin}/?${new URLSearchParams(query)}`);
  const html = page.locator("html");
  await page
    .locator(`html[${done}], html[data-ux-error]`)
    .waitFor({ state: "attached", timeout: TIMEOUT_MS })
    .catch(() => report(`did not finish rendering within ${TIMEOUT_MS / 1000} seconds`));
  const error = await html.getAttribute("data-ux-error");
  if (error !== null) report(error);
  return { page, value: await html.getAttribute(done) };
}

async function captureScene(scene, origin) {
  const probe = await browser.newContext();
  const { value } = await open(probe, origin, { scene }, "data-ux-frames", scene);
  await probe.close();
  if (value === null) return;

  const sceneDir = join(outDir, scene);
  mkdirSync(sceneDir, { recursive: true });
  // A renamed frame must not leave its old screenshots behind.
  for (const name of readdirSync(sceneDir)) {
    if (name.endsWith(".png")) rmSync(join(sceneDir, name));
  }

  for (const viewport of VIEWPORTS) {
    for (const theme of THEMES) {
      const context = await browser.newContext({
        viewport,
        colorScheme: theme,
        deviceScaleFactor: 1,
        locale: "en-US",
        timezoneId: "UTC",
        reducedMotion: "reduce",
      });
      for (const frame of JSON.parse(value)) {
        const name = `${frame}-${viewport.width}x${viewport.height}-${theme}`;
        const label = `${scene}/${name}`;
        const { page, value: ready } = await open(
          context,
          origin,
          { scene, frame, theme },
          "data-ux-ready",
          label,
        );
        if (ready !== null) {
          const cut = await page
            .locator("#ux-frame")
            .evaluate((el) => el.scrollHeight > el.clientHeight || el.scrollWidth > el.clientWidth);
          if (cut) console.warn(`Warning: ${label} is larger than the window, so part of it is not shown.`);
          const path = join(sceneDir, `${name}.png`);
          await page.screenshot({ path });
          console.log(relative(process.cwd(), path));
        }
        await page.close();
      }
      await context.close();
    }
  }
}

try {
  await build({ configFile, logLevel: "warn", build: { outDir: bundle, emptyOutDir: true } });
  server = await preview({
    configFile,
    logLevel: "warn",
    build: { outDir: bundle },
    preview: { host: "127.0.0.1", port: 0 },
  });
  const origin = `http://127.0.0.1:${server.httpServer.address().port}`;
  browser = await chromium.launch({ executablePath: chromiumPath() });
  for (const scene of selected) await captureScene(scene, origin);
} finally {
  await browser?.close();
  await server?.close();
  rmSync(bundle, { recursive: true, force: true });
}

if (problems.length > 0) {
  fail(`\n${problems.length} problem(s):\n${problems.map((line) => `- ${line}`).join("\n")}`);
}
