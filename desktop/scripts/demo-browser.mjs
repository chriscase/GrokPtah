// npm run test:demo. Optional STUDIO_SCREENSHOT_DIR captures the sample screens.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";
import { startDemo } from "./demo.mjs";
import { writeStandalone } from "./demo-static.mjs";

const { server, url } = await startDemo(0);
const shots = process.env.STUDIO_SCREENSHOT_DIR;
const errors = [];
let browser;
try {
  assert.equal(server.address().address, "127.0.0.1");
  // Occupy a random loopback port so this check never depends on port 1432.
  const fallback = await startDemo(server.address().port);
  try {
    assert.notEqual(fallback.url, url);
    assert.equal(fallback.server.address().address, "127.0.0.1");
    assert.equal((await fetch(fallback.url)).status, 200);
  } finally {
    fallback.server.close();
  }
  assert.equal((await fetch(url + "src/main.tsx")).status, 404);
  assert.equal((await fetch(url + "package.json")).status, 404);
  assert.equal((await fetch(url, { method: "POST" })).status, 404);
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH ||
      (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
  });
  await exercise(url, false);
  await exercise((await writeStandalone()).href, true);
  console.log("Loopback and offline file demos passed · sample navigation, patch, draft and isolation");
} finally {
  await browser?.close();
  server.close();
}

async function exercise(url, offline, html) {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 }, reducedMotion: "reduce", locale: "en-US", timezoneId: "UTC", offline,
  });
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (entry) => { if (entry.type() === "error") errors.push(entry.text()); });
  page.on("download", () => errors.push("Unexpected download"));
  if (offline) page.on("request", (request) => {
    if (request.url() !== url) errors.push("External resource in standalone file " + request.url());
  });
  await page.route("**/*", (route) => {
    const req = route.request();
    const favicon = req.resourceType() === "other" && /\/assets\/command-mark-[\w-]+\.svg$/.test(req.url());
    if (req.url().startsWith(url) && req.method() === "GET" &&
        (favicon || ["document", "script", "stylesheet", "image"].includes(req.resourceType()))) {
      return route.continue();
    }
    errors.push("Unexpected request " + req.url());
    return route.abort();
  });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const click = (name) => button(name).click();
  const shot = async (name) => {
    assert.equal(await page.evaluate(() => document.body.scrollWidth > innerWidth), false);
    await page.mouse.move(2, 2);
    if (shots && !offline) await page.screenshot({ path: join(shots, "gp-demo-" + name + ".png") });
  };
  if (html) {
    await page.setContent(html);
  } else {
    try {
      await page.goto(url);
    } catch (error) {
      if (!offline || !error.message.includes("ERR_BLOCKED_BY_ADMINISTRATOR")) throw error;
      await page.close();
      console.warn("Managed browser blocks file://. Testing the HTML in a fresh offline page.");
      return exercise(url, true, await readFile(new URL(url), "utf8"));
    }
  }
  if (offline) {
    assert.equal(await page.locator('script[src], link[rel="stylesheet"], img:not([src^="data:"])').count(), 0);
    assert.equal(await page.locator("style").count(), 1);
    assert.deepEqual(errors, []);
  }
  const home = page.getByRole("dialog", { name: "Command Center" });
  await home.getByText("Atlas", { exact: true }).waitFor();
  await home.getByText("run-184", { exact: true }).waitFor();
  assert.equal(await home.getByLabel("Open on launch").count(), 0);
  await shot("home");
  await page.keyboard.press("Control+k");
  await page.keyboard.type("atlas");
  await page.keyboard.press("Enter");
  assert.match(await page.evaluate(() => document.activeElement.innerText), /Atlas/);
  await page.keyboard.press("Enter");
  const detail = page.locator("dialog.demo-sheet");
  await detail.getByRole("heading", { name: "Atlas" }).waitFor();
  await detail.getByRole("button", { name: /run-184/ }).click();
  await detail.getByText("Usage & cost").click();
  await detail.getByText("Recorded total").waitFor();
  await click("Back");
  await page.keyboard.press("Escape");
  await detail.waitFor({ state: "hidden" });
  await page.keyboard.press("Escape");
  await home.getByRole("button", { name: /Verify checkout pool regression/ }).click();
  await click("Expand");
  await click("Split");
  await page.getByRole("dialog", { name: "Expanded patch review" }).getByText("After").waitFor();
  await shot("patch");
  await page.getByRole("button", { name: /tests\/checkout.test/ }).click();
  await page.getByText(/bounds the wait for/).waitFor();
  await page.keyboard.press("Escape");
  await click("Close");
  await click("Build an agent");
  await click("Code review");
  await page.getByLabel("Instructions").fill("Compare checkout wait limits with the gateway deadline. Flag missing tests.");
  await page.getByLabel("Relative folder").fill("src");
  assert.equal(await page.locator('input[type="file"]').count(), 0);
  await shot("builder");
  await page.getByLabel("Sample action").selectOption("shell");
  await page.getByText(/Excluded by design/).waitFor();
  await page.getByRole("button", { name: /Review proposal/ }).click();
  const draft = JSON.parse(await page.getByLabel("Proposal JSON").inputValue());
  assert.equal(draft.enabled, false);
  assert.equal(draft.target.relativeFolder, "src");
  assert.equal(await button("Copy proposal").count() + await button("Save JSON").count(), 0);
  await click("Edit draft");
  await click("Reset demo");
  await click("Routines");
  await home.getByRole("button", { name: /Checkout checks/ }).click();
  await detail.getByText("Manual trigger").waitFor();
  await detail.getByRole("button", { name: /Assigned agent/ }).click();
  await detail.getByRole("heading", { name: "Atlas" }).waitFor();
  await click("Close");
  await click("Light mode");
  await page.setViewportSize({ width: 820, height: 690 });
  await click("Work queue");
  await shot("compact");
  await page.setViewportSize({ width: 390, height: 844 });
  await click("Command Center");
  await shot("phone");
  await click("Guide");
  await detail.getByText("Explore GrokPtah").waitFor();
  await click("Close");
  await click("Sample conversation");
  await detail.getByText("Operator", { exact: true }).waitFor();
  await click("Close");
  // setContent has an opaque origin and cannot read Web Storage.
  assert.equal(await page.evaluate(() => "__TAURI_INTERNALS__" in window), false);
  if (!html) assert.equal(await page.evaluate(() => localStorage.length + sessionStorage.length), 0);
  assert.deepEqual(errors, []);
  await page.close();
}
