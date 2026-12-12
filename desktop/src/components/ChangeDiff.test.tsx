import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { parsePatch, splitPatch } from "../lib/changeDiff";
import { ChangeDiff } from "./ChangeDiff";

afterEach(cleanup);

const patch = [
  "diff --git a/src/work flow.ts b/src/work flow.ts",
  "--- a/src/work flow.ts",
  "+++ b/src/work flow.ts",
  "@@ -44,3 +50,4 @@",
  " unchanged",
  "-old",
  "+new",
  "+extra",
  " end",
  "@@ -115 +118 @@",
  "--- old heading",
  "+++ new heading",
  "diff --git a/gone.txt b/gone.txt",
  "--- a/gone.txt",
  "+++ /dev/null",
  "@@ -1 +0,0 @@",
  "-deleted",
  "\\ No newline at end of file",
].join("\n");

describe("ChangeDiff", () => {
  it("preserves patch headers and anchors old/new lines across hunks and deletions", () => {
    const files = parsePatch(patch);
    expect(files.map((file) => file.path)).toEqual(["src/work flow.ts", "gone.txt"]);
    expect(files[0]).toMatchObject({ additions: 3, removals: 2 });
    const pairs = splitPatch(files[0].lines);
    expect(pairs[5]).toMatchObject({
      left: { text: "-old", before: 45 },
      right: { text: "+new", after: 51 },
    });
    expect(pairs[6].left).toBeUndefined();
    expect(pairs[6].right?.after).toBe(52);
    expect(pairs.at(-1)).toMatchObject({ left: { before: 115 }, right: { after: 118 } });
    expect(files[1].removals).toBe(1);
    expect(files.flatMap((file) => file.lines.map((row) => row.text)).join("\n")).toBe(patch);
  });

  it("keeps the selected file and layout when expanding and returning", () => {
    render(<ChangeDiff text={patch} truncated />);
    expect(screen.getByText(/Partial patch/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Next file" }));
    expect(screen.getByText("-deleted")).toBeTruthy();
    expect(screen.queryByText("-old")).toBeNull();
    fireEvent.click(screen.getByText("Split"));
    fireEvent.click(screen.getByText("Expand"));
    expect(screen.getByRole("dialog", { name: "Expanded patch review" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /src\/work flow.ts/ }));
    expect(screen.getByText("+extra")).toBeTruthy();
    fireEvent.click(screen.getByText("Close review"));
    expect(screen.getByText("Expand")).toHaveFocus();
    expect(screen.getByText("Split")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("combobox", { name: "Patch file" })).toHaveValue("0");
    expect(screen.getByText("-old")).toBeTruthy();
  });

  it("preserves unparsed, binary and large output without creating executable markup", () => {
    const raw = [
      "<strong>literal</strong>",
      "Binary files differ",
      ...Array.from({ length: 300 }, (_, i) => "line " + i),
    ].join("\n");
    render(<ChangeDiff text={raw} />);
    expect(screen.getByText("<strong>literal</strong>")).toBeTruthy();
    expect(screen.getByText("Binary files differ")).toBeTruthy();
    expect(screen.queryByText("line 299")).toBeNull();
    fireEvent.click(screen.getByText("Next rows"));
    expect(screen.getByText("line 299")).toBeTruthy();
  });
});
