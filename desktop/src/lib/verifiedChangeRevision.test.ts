import { describe, expect, it, vi } from "vitest";
import { api } from "./api";
import { applicationBlock, mayDiscard } from "./verifiedChange";

const invoke = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", () => ({ invoke }));

describe("reviewed Work revision", () => {
  it.each([undefined, null, -1, 0.5, Number.MAX_SAFE_INTEGER + 1])(
    "withholds both actions without a usable revision (%s)",
    (workRevision) => {
      const view = { workId: "work", candidateDigest: "hash", workRevision };
      expect(mayDiscard(view)).toBe(false);
      expect(applicationBlock(view)).toMatch(/revision/);
    },
  );

  it("passes the reviewed digest and revision to both native commands", async () => {
    const args = { sessionId: "lane", workId: "work", candidateDigest: "hash", expectedRevision: 7 };
    await api.verifiedChangeApply("lane", "work", "hash", 7);
    await api.verifiedChangeDiscard("lane", "work", "hash", 7);
    expect(invoke.mock.calls).toEqual([
      ["verified_change_apply", args],
      ["verified_change_discard", args],
    ]);
  });
});
