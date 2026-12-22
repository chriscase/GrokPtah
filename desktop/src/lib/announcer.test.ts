import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAnnouncer, type Announcer } from "./announcer";

describe("createAnnouncer", () => {
  let announcer: Announcer;
  let updates: { polite: string; assertive: string }[];

  beforeEach(() => {
    vi.useFakeTimers({ now: 0 });
    announcer = createAnnouncer();
    updates = [];
    announcer.subscribe((state) => updates.push(state));
  });

  afterEach(() => {
    announcer.dispose();
    vi.useRealTimers();
  });

  it("speaks immediately, then coalesces each key without postponing delivery", () => {
    announcer.announce({ message: "Run started" });
    announcer.announce({ message: "Connecting", key: "connection" });
    announcer.announce({ message: "Run finished", key: "run" });
    vi.advanceTimersByTime(1499);
    announcer.announce({ message: "Connected", key: "connection" });
    expect(updates.map((s) => s.polite)).toEqual(["Run started"]);
    vi.advanceTimersByTime(1);
    expect(updates.map((s) => s.polite)).toEqual(["Run started", "Connected"]);
    vi.advanceTimersByTime(1500);
    expect(updates.map((s) => s.polite)).toEqual(["Run started", "Connected", "Run finished"]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("drops only the oldest unkeyed item and keeps the remaining three in order", () => {
    announcer.announce({ message: "First" });
    announcer.announce({ key: "lane", message: "Lane archived" });
    for (const message of ["Second", "Third", "Fourth", "Fifth"]) {
      announcer.announce({ message });
    }
    vi.runAllTimers();
    expect(updates.map((s) => s.polite)).toEqual([
      "First", "Lane archived", "Third", "Fourth", "Fifth",
    ]);
  });

  it("lets alerts bypass the polite queue without resetting the interval", () => {
    announcer.announce({ message: "Run started" });
    announcer.announce({ message: "Run finished" });
    vi.advanceTimersByTime(1000);
    announcer.announce({ message: "Approval needed", politeness: "assertive" });
    announcer.announce({ message: "Approval needed", politeness: "assertive" });
    announcer.announce({ message: "Connection lost", politeness: "assertive" });
    expect(updates.map((s) => s.assertive)).toEqual(["", "Approval needed", "Connection lost"]);
    vi.advanceTimersByTime(500);
    expect(updates.at(-1)).toEqual({ polite: "Run finished", assertive: "Connection lost" });
  });

  it("deduplicates by message and key across priorities, including queued requests", () => {
    announcer.announce({ message: "Ready", key: "a" });
    announcer.announce({ message: "Ready", key: "a", politeness: "assertive" });
    announcer.announce({ message: "Ready", key: "b", politeness: "assertive" });
    announcer.announce({ message: "Run finished" });
    announcer.announce({ message: "Run finished" });
    vi.runAllTimers();
    expect(updates).toEqual([
      { polite: "Ready", assertive: "" },
      { polite: "Ready", assertive: "Ready" },
      { polite: "Run finished", assertive: "Ready" },
    ]);
  });

  it("drops a queued update when its key returns to the message last heard", () => {
    announcer.announce({ message: "Running", key: "lane" });
    announcer.announce({ message: "Disconnected", key: "lane" });
    announcer.announce({ message: "Running", key: "lane" });
    vi.runAllTimers();
    expect(updates.map((s) => s.polite)).toEqual(["Running"]);
  });

  it("restores a queued message that its key returns to before it is heard", () => {
    announcer.announce({ message: "First" });
    announcer.announce({ message: "Running", key: "lane" });
    announcer.announce({ message: "Disconnected", key: "lane" });
    announcer.announce({ message: "Running", key: "lane" });
    vi.runAllTimers();
    expect(updates.map((s) => s.polite)).toEqual(["First", "Running"]);
  });

  it("lets an alert replace older queued text for the same key only", () => {
    announcer.announce({ message: "First" });
    announcer.announce({ message: "Running", key: "lane" });
    announcer.announce({ message: "Queued", key: "other" });
    announcer.announce({ message: "Approval needed", key: "lane", politeness: "assertive" });
    vi.runAllTimers();
    expect(updates.at(-1)).toEqual({ polite: "Queued", assertive: "Approval needed" });
    expect(updates.map((s) => s.polite)).not.toContain("Running");
  });

  it.each(["polite", "assertive"] as const)(
    "still speaks a message that an update (%s) replaced before it was heard",
    (politeness) => {
      announcer.announce({ message: "First" });
      announcer.announce({ message: "Running", key: "lane" });
      announcer.announce({ message: "Approval needed", key: "lane", politeness });
      vi.advanceTimersByTime(1500);
      announcer.announce({ message: "Running", key: "lane" });
      vi.runAllTimers();
      expect(updates.at(-1)?.polite).toBe("Running");
    },
  );

  it("does not extend the five-second window when dropping duplicates", () => {
    const event = { message: "Run finished" };
    announcer.announce(event);
    vi.advanceTimersByTime(4999);
    announcer.announce(event);
    expect(updates).toHaveLength(1);
    vi.advanceTimersByTime(1);
    announcer.announce(event);
    expect(updates.at(-1)?.polite).toBe("");
    vi.advanceTimersByTime(0);
    expect(updates.map((s) => s.polite)).toEqual(["Run finished", "", "Run finished"]);
  });

  it("never restores stale text over a newer alert", () => {
    const alert = { message: "Connection lost", politeness: "assertive" } as const;
    announcer.announce(alert);
    vi.advanceTimersByTime(5000);
    announcer.announce(alert);
    announcer.announce({ ...alert, message: "Reconnected" });
    vi.runAllTimers();
    expect(updates.map((s) => s.assertive)).toEqual(["Connection lost", "", "Reconnected"]);
  });

  it("includes the ellipsis in the 240-character limit without splitting a surrogate pair", () => {
    const prefix = "x".repeat(238) + "🟢";
    announcer.announce({ message: prefix + "a" });
    announcer.announce({ message: prefix + "ab", politeness: "assertive" });
    expect(updates.at(-1)).toEqual({ polite: prefix + "a", assertive: prefix + "…" });
  });

  it("unsubscribes individual listeners and cancels both delivery and repeat on disposal", () => {
    const cancel = vi.fn((handle: unknown) => clearTimeout(handle as number));
    const source = createAnnouncer({
      minIntervalMs: 30,
      dedupeWindowMs: 10,
      now: () => Date.now(),
      schedule: (fn, ms) => setTimeout(fn, ms),
      cancel,
    });
    const listener = vi.fn();
    const unsubscribe = source.subscribe(listener);
    source.announce({ message: "First" });
    unsubscribe();
    source.announce({ message: "Second" });
    const alert = { message: "Approval needed", politeness: "assertive" } as const;
    source.announce(alert);
    vi.advanceTimersByTime(10);
    source.announce(alert);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(2);
    source.subscribe(listener);
    source.dispose();
    source.dispose();
    expect(cancel).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(0);
    source.announce(alert);
    vi.runAllTimers();
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
