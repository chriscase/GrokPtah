import { createElement } from "react";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { LaneContextHeader, workspaceDisplayName } from "../components/LaneContextHeader";
import { LaneScopeLine } from "../components/LaneScopeLine";
import { describeWorkspace } from "./workspaceDisplay";

afterEach(cleanup);

describe("describeWorkspace", () => {
  it.each([undefined, null, "", "  "])("handles an empty selection (%s)", (path) => {
    expect(describeWorkspace(path)).toEqual({
      kind: "none",
      label: "No workspace selected",
      detail: null,
      technicalPath: null,
    });
    expect(workspaceDisplayName(path)).toBe("No workspace selected");
  });

  it.each([
    "/tmp/build",
    "/private/tmp/demo/",
    "/var/folders/xy/example/T/demo",
    "/private/var/folders/xy/example/T/demo/",
    "/Users/alex/Projects/.tmp28GFtd",
    "/home/alex/.tmpXYZ/nested/src",
    "tmp.42/demo",
    "C:\\work\\tmp.123\\nested\\",
    "D:\\work\\.tmp42\\project",
    "C:\\Users\\alex\\AppData\\Local\\Temp\\demo\\",
    "C:/Users/alex/appdata/local/TEMP/build",
    "/tmp/demo/.grokptah/worktrees/id",
  ])("hides scratch folder names in %s", (path) => {
    expect(describeWorkspace(path)).toEqual({
      kind: "scratch",
      label: "Scratch workspace",
      detail: null,
      technicalPath: path,
    });
    expect(workspaceDisplayName(path)).toBe("Scratch workspace");
  });

  it.each([
    "/work/grokptah/.grokptah/worktrees/run-123",
    "/work/grokptah/.grokptah/worktrees/run-123/src/",
    "C:\\Users\\alex\\grokptah\\.grokptah\\worktrees\\run-123\\",
  ])("names the owning project for %s", (path) => {
    expect(describeWorkspace(path)).toEqual({
      kind: "worktree",
      label: "grokptah",
      detail: "Isolated worktree",
      technicalPath: path,
    });
    expect(workspaceDisplayName(path)).toBe("grokptah");
  });

  it.each([
    ["/work/grokptah/crates/codegen", "codegen", null],
    ["~/Projects/My Project///", "My Project", null],
    ["C:\\Users\\alex\\Projects\\GrokPtah\\", "GrokPtah", null],
    ["/Users/alex/grokptah/app", "app", "grokptah"],
    ["D:\\work\\grokptah\\src\\", "src", "grokptah"],
    ["grokptah/repo", "repo", "grokptah"],
    ["/work/grokptah/workspace/", "workspace", "grokptah"],
    ["C:\\work/grokptah\\code", "code", "grokptah"],
    ["src", "src", null],
    ["/home/alex/app", "app", null],
    ["C:\\Users\\alex\\", "Workspace", null],
    ["~/src", "src", null],
    ["/work/tmp/project", "project", null],
    ["/tmpfiles/demo.tmp", "demo.tmp", null],
    ["/work/.grokptah/worktrees/", "worktrees", null],
    ["/work/.grokptah/worktrees-backup/id", "id", null],
  ] as const)("keeps project labels short for %s", (path, label, detail) => {
    expect(describeWorkspace(path)).toEqual({ kind: "project", label, detail, technicalPath: path });
    expect(workspaceDisplayName(path)).toBe(label);
  });
});

describe("Lane workspace labels", () => {
  it.each([
    ["/private/var/folders/xy/.tmp28GFtd", "Scratch workspace"],
    ["C:\\work\\demo\\.grokptah\\worktrees\\run-123", "demo"],
  ])("shows the same label in the header and scope line for %s", (cwd, label) => {
    const lane = {
      id: "lane-7",
      session_id: "lane-7",
      title: "List files",
      cwd,
      created_at: "2026-08-12T11:05:00Z",
      updated_at: "2026-08-12T11:05:00Z",
      message_count: 0,
      archived: true,
    };
    render(
      createElement(LaneContextHeader, {
        lane,
        fallbackTitle: "Current Lane",
        runLabel: "No active Run",
        runLive: false,
      }),
    );
    render(createElement(LaneScopeLine, { scope: { laneId: lane.id, workspacePath: cwd } }));

    const header = screen.getByRole("region", { name: lane.title });
    const scope = screen.getByRole("group", { name: "Lane scope" });
    for (const surface of [header, scope]) {
      expect(within(surface).getByText(label)).toBeVisible();
      expect(surface).not.toHaveTextContent(cwd);
    }
  });
});
