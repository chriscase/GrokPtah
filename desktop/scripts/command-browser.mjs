// Exercise the production bundle with an isolated, synthetic Tauri bridge.
// From desktop/ run node scripts/command-browser.mjs. Nothing is written unless
// STUDIO_SCREENSHOT_DIR is set. The browser's temporary download is discarded.
import { join } from "node:path";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { strict as assert } from "node:assert";
import { chromium } from "playwright";
import { build } from "vite";
const shots = process.env.STUDIO_SCREENSHOT_DIR;
const errors = [];
const evidence = await readFile(
  new URL("./fixtures/reviewed-evidence.json", import.meta.url),
);

const icon = await readFile(
  new URL("../public/grokptah-mark.svg", import.meta.url),
);
const { output } = await build({ build: { write: false } });
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH ||
    (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
});
try {
  for (const [width, height] of [
    [1440, 900],
    [820, 690],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      locale: "en-US",
      timezoneId: "UTC",
      reducedMotion: "reduce",
    });
    page.setDefaultTimeout(30000);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (msg) => {
      if (["warning", "error"].includes(msg.type()))
        console.log(msg.text().slice(0, 180));
    });
    await page.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== "https://desktop.test") {
        errors.push("Unexpected origin " + url.origin);
        return route.abort();
      }
      const path = url.pathname === "/" ? "index.html" : url.pathname.slice(1),
        source = output.find((file) => file.fileName === path);
      if (path === "grokptah-mark.svg")
        return route.fulfill({ body: icon, contentType: "image/svg+xml" });
      if (!source) {
        errors.push("Missing built asset " + path);
        return route.fulfill({ status: 404 });
      }
      return route.fulfill({
        body: source.type === "asset" ? source.source : source.code,
        contentType: path.endsWith(".js")
          ? "application/javascript"
          : path.endsWith(".css")
            ? "text/css"
            : path.endsWith(".svg")
              ? "image/svg+xml"
              : path.endsWith(".woff2")
                ? "font/woff2"
                : "text/html",
      });
    });
    await page.addInitScript((width) => {
      window.calls = [];
      const now = "2026-11-12T12:00:00Z";
      const lane = (id, title, kind = "build") => ({
        id,
        session_id: id,
        kind,
        title,
        created_at: now,
        updated_at: now,
        message_count: 2,
        cwd: "/home/operator/service",
        workspace_status: "ready",
        runtime_target: "local_desktop",
        runtime_connection: "connected",
      });
      const lanes = [
        lane("lane-f821cc52", "Checkout latency"),
        lane("lane-d23c0f6f", "Review release notes", "chat"),
        {
          ...lane("lane-a2bc2190", "API migration"),
          workspace_status: "missing",
        },
      ];
      const work = (id, title, state) => ({
        schemaVersion: 1,
        workId: id,
        kind: "implementation",
        objective: title,
        state,
        assignedAgentId: "atlas",
        priority: 1,
        revision: 4,
        attemptCount: 1,
        createdAt: now,
        updatedAt: now,
        sessionId: lanes[0].id,
        workspace: lanes[0].cwd,
        createdBy: "operator",
        dependencies: [],
        policy: {
          bounds: { maxPromptBytes: 1, maxRounds: 1, maxDurationMs: 100 },
          retry: { maxAttempts: 2 },
          requiresApproval: true,
          maxConcurrentAttempts: 1,
        },
      });
      const items = [
        work("work-72", "Review logs", "succeeded"),
        work("work-73", "Verify checkout pool regression", "awaiting_approval"),
      ];
      const roster = ["Atlas", "Vega", "Iris", "Quill"].map((name, i) => ({
        agentId: "agent-" + name.toLowerCase(),
        sessionId: lanes[i % 3].id,
        updatedAt: now,
        createdAt: now,
        state: ["active", "waiting", "completed", "active"][i],
        displayName: name,
        role: [
          "Incident response",
          "Release engineering",
          "Documentation",
          "Developer tooling",
        ][i],
        continuationOrdinal: i,
      }));
      items.push(
        work("work-74", "Check release readiness", "running"),
        work("work-75", "Regenerate the changelog", "queued"),
      );
      const routine = {
        routineId: "shared-id",
        name: "Checkout checks",
        sessionId: lanes[0].id,
        workspace: lanes[0].cwd,
        lifecycle: "enabled",
        trigger: { kind: "manual" },
        revision: 1,
        agentId: roster[0].agentId,
      };
      const cb = [];
      const events = {};
      window.sendEvent = (payload) =>
        cb[events["session://update"]]({ event: "session://update", payload });
      window.__TAURI_INTERNALS__ = {
        transformCallback(fn) {
          return cb.push(fn) - 1;
        },
        async invoke(cmd, a = {}) {
          window.calls.push([cmd, a]);
          switch (cmd) {
            case "plugin:event|listen":
              events[a.event] = a.handler;
              return 1;
            case "agent_status":
              return {
                model: "local",
                effort: "high",
                running: true,
                sandbox_profile: "read-only",
                appearance: width === 820 ? "light" : "dark",
              };
            case "auth_state":
              return { signed_in: false };
            case "remote_service_status":
              return { connected: false, connectionState: "disconnected" };
            case "product_info":
              return {
                name: "GrokPtah",
                bridgeVersion: "fixture",
                autoUpdateEnabled: false,
              };
            case "workspace_state":
              return {
                sessions: lanes,
                lanes,
                open_tab_ids: lanes.map((l) => l.id),
                active_lane_id: lanes[0].id,
              };
            case "session_list":
            case "session_list_all":
            case "lane_list":
              return lanes;
            case "session_list_by_kind":
              return lanes.filter((l) => l.kind === a.kind);
            case "session_load":
            case "session_inspect":
              return lanes.find((l) => l.id === a.id);
            case "session_new_kind": {
              const l = lane("lane-new", "A new local chat", a.kind);
              lanes.push(l);
              return l;
            }
            case "session_transcript":
              return a.sessionId === lanes[1].id
                ? [{ role: "user", text: "Find the release summary" }]
                : [];
            case "session_queue_list":
              return { revision: 1, entries: [] };
            case "routine_list":
              return [routine];
            case "routine_get":
              return { routine, activations: [] };
            case "persistent_agent_list":
              return roster;
            case "run_list":
              return [
                {
                  sessionId: a.sessionId,
                  workspace: lanes[0].cwd,
                  runId: "run-184",
                  state: "interrupted",
                  createdAt: now,
                  updatedAt: now,
                  promptPreview: "PRIVATE_PREVIEW",
                  bounds: {
                    maxRounds: 8,
                    maxDurationMs: 20000,
                    maxPromptBytes: 9999,
                  },
                  aggregates: {
                    changes: [],
                    tests: [],
                    permissionsRequested: 0,
                    permissionsGranted: 0,
                    permissionsDenied: 0,
                    usage: { totalTokens: 7 },
                  },
                },
              ];
            case "run_events":
              return { entries: [], cursorExpired: false };
            case "work_list":
              return {
                items: a.sessionId === lanes[0].id ? items : [],
                complete: true,
              };
            case "work_get":
              return {
                work: items.find((i) => i.workId === a.workId),
                attempts: [],
              };
            default:
              return [];
          }
        },
      };
    }, width);
    await page.goto("https://desktop.test/");
    const trigger = page
      .locator('button[aria-haspopup="dialog"]')
      .filter({ hasText: "Command Center" });
    const command = page.getByRole("dialog", { name: "Command Center" });
    const open = async () => {
      if (!(await trigger.isVisible()))
        await page
          .getByRole("button", { name: "Show Lanes sidebar", exact: true })
          .first()
          .click();
      await trigger.click();
      await command.waitFor();
    };
    await page.locator(".app-shell").waitFor();
    await open();
    const capture = async (name) => {
      if (shots) await page.screenshot({ path: join(shots, name + ".png") });
    };
    await command.getByText("Verify checkout pool regression").waitFor();
    await command.getByText(/Interrupted turn/i).waitFor();
    await command.getByText("Atlas", { exact: true }).waitFor();
    await command.getByText("run-184", { exact: true }).waitFor();
    if ((await command.innerText()).includes("PRIVATE_PREVIEW"))
      throw new Error("secret in overview");
    await command
      .getByRole("button", { name: "Build an agent", exact: true })
      .waitFor();
    await page.mouse.move(20, 12);
    await page.evaluate(() => document.fonts.ready);
    await capture(width === 1440 ? "command-dark" : "command-light");
    await command
      .getByRole("button", { name: "Work queue", exact: true })
      .click();
    await command.getByRole("button", { name: /Verify checkout/ }).waitFor();
    await command
      .getByRole("button", { name: "Build an agent", exact: true })
      .waitFor();
    await page.mouse.move(20, 12);
    await command.getByText(/4 loaded items · 1 running · 1 queued/).waitFor();
    await capture(width === 1440 ? "work-queue" : "work-compact");
    await command
      .getByRole("button", { name: "Build an agent", exact: true })
      .click();
    await command.getByLabel("Relative folder").fill("notes");
    await command.getByRole("heading", { name: /Describe the job/ }).waitFor();
    await capture(width === 1440 ? "agent-builder" : "builder-compact");
    await command
      .getByRole("button", { name: "Code review", exact: true })
      .click();
    await command.getByLabel("Relative folder").fill("src/components");
    await command.getByRole("button", { name: /Review proposal/ }).click();
    const value = await command.getByLabel("Proposal JSON").inputValue();
    assert.equal(JSON.parse(value).enabled, false);
    assert.ok(!value.includes("/home/operator"));
    await capture(width === 1440 ? "proposal" : "review-compact");
    const pending = page.waitForEvent("download");
    await command.getByRole("button", { name: "Save JSON" }).click();
    const download = await pending;
    assert.equal(await readFile(await download.path(), "utf8"), value);
    await download.delete();
    // Cross-product round trip with the exact unsigned War Room fixture.
    // A previous proposal must never supply authority for imported text.
    const importJson = async (buffer) => {
      const chooser = page.waitForEvent("filechooser");
      await command.getByRole("button", { name: "Import JSON" }).click();
      await (
        await chooser
      ).setFiles({
        name: "summary.json",
        mimeType: "application/json",
        buffer,
      });
      await command.getByRole("button", { name: "Use as draft" }).click();
      assert.equal(await command.getByLabel("Build Lane").inputValue(), "");
      assert.equal(
        await command
          .getByRole("checkbox", { name: "Read saved test results" })
          .isChecked(),
        false,
      );
      assert.equal(
        await command
          .getByRole("button", { name: /Review proposal/ })
          .isDisabled(),
        true,
      );
    };
    await command.getByRole("button", { name: "Edit draft" }).click();
    await importJson(evidence);
    await command.getByText(/INC-248 · Unverified/).waitFor();
    assert.equal(await command.getByLabel("Instructions").inputValue(), "");
    await page.mouse.move(10, 10);
    await capture(width === 1440 ? "evidence" : "evidence-compact");
    await command.getByLabel("Agent name").fill("Scout");
    await command
      .getByLabel("Instructions")
      .fill(
        "Propose a regression test for checkout wait time. Cite the existing checks.",
      );
    await command.getByLabel("Build Lane").selectOption({ index: 1 });
    await command
      .getByRole("checkbox", { name: "Read saved test results" })
      .check();
    await command.getByLabel("Sample action").selectOption("shell");
    await command.getByText(/Excluded by design/).waitFor();
    await command.getByLabel("Sample action").selectOption("checks");
    await command.getByLabel("Sample tokens").fill("8100");
    await command.getByText(/Exceeds the proposed token/).waitFor();
    await command.getByLabel("Sample tokens").scrollIntoViewIfNeeded();
    await capture(width === 1440 ? "limits" : "limits-compact");
    await command.getByRole("button", { name: /Review proposal/ }).click();
    const proposal = await command.getByLabel("Proposal JSON").inputValue();
    const parsed = JSON.parse(proposal);
    assert.equal(parsed.enabled, false);
    assert.equal(parsed.version, 2);
    assert.deepEqual(parsed.evidence, JSON.parse(evidence));
    assert.equal(parsed.requestedReads.length, 1);
    assert.ok(!proposal.includes("/home/operator"));
    const saving = page.waitForEvent("download");
    await command.getByRole("button", { name: "Save JSON" }).click();
    const saved = await saving;
    const bytes = await readFile(await saved.path());
    assert.equal(bytes.toString(), proposal);
    await saved.delete();
    await command.getByRole("button", { name: "Edit draft" }).click();
    await importJson(bytes);
    const writes = await page.evaluate(() =>
      window.calls.filter(([cmd]) =>
        /session_prompt|work_approve|task_submit|run_retry|permission_respond|agent_set|agent_resume/.test(
          cmd,
        ),
      ),
    );
    if (writes.length) throw new Error("unexpected explicit action");
    await page.close();
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
console.log(
  "Command Center, Work, inactive export and evidence round trip passed at 1440 and 820 px.",
);
