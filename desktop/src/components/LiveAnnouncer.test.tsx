import { StrictMode, useLayoutEffect } from "react";
import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAnnouncer } from "../lib/announcer";
import { LiveAnnouncerProvider, useAnnounce } from "./LiveAnnouncer";

function RunControls() {
  const announce = useAnnounce();
  return (
    <>
      <button onClick={() => announce({ message: "Run finished" })}>Finish</button>
      <button onClick={() => announce({ message: "Run started" })}>Start</button>
      <button onClick={() => announce({ message: "Approval needed", politeness: "assertive" })}>
        Request approval
      </button>
    </>
  );
}

describe("LiveAnnouncerProvider", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("provides a safe no-op outside the provider", () => {
    const { result } = renderHook(() => useAnnounce());
    expect(result.current({ message: "Run finished" })).toBeUndefined();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("mounts two empty, visually hidden atomic live regions", () => {
    render(<LiveAnnouncerProvider>{null}</LiveAnnouncerProvider>);
    for (const [role, priority] of [["status", "polite"], ["alert", "assertive"]]) {
      const region = screen.getByRole(role);
      expect(region).toHaveClass("sr-only");
      expect(region).toHaveAttribute("aria-live", priority);
      expect(region).toHaveAttribute("aria-atomic", "true");
      expect(region).toBeEmptyDOMElement();
    }
  });

  it("accepts an announcement during a child's first layout effect", () => {
    function Connection() {
      const announce = useAnnounce();
      useLayoutEffect(() => {
        announce({ message: "Connection lost", politeness: "assertive" });
      }, [announce]);
      return null;
    }

    const source = createAnnouncer();
    render(
      <StrictMode>
        <LiveAnnouncerProvider announcer={source}><Connection /></LiveAnnouncerProvider>
      </StrictMode>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Connection lost");
    source.dispose();
  });

  it("routes events in Strict Mode, repeats on the next tick and cancels pending work on unmount", () => {
    const { unmount } = render(
      <StrictMode>
        <LiveAnnouncerProvider><RunControls /></LiveAnnouncerProvider>
      </StrictMode>,
    );
    const status = screen.getByRole("status");
    const alert = screen.getByRole("alert");
    const finish = screen.getByRole("button", { name: "Finish" });
    fireEvent.click(finish);
    fireEvent.click(screen.getByRole("button", { name: "Request approval" }));
    expect(status).toHaveTextContent("Run finished");
    expect(alert).toHaveTextContent("Approval needed");

    act(() => vi.advanceTimersByTime(5000));
    fireEvent.click(finish);
    expect(status).toBeEmptyDOMElement();
    expect(alert).toHaveTextContent("Approval needed");
    act(() => vi.advanceTimersByTime(0));
    expect(status).toHaveTextContent("Run finished");

    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("unsubscribes from a caller-owned announcer without disposing it", () => {
    const source = createAnnouncer({ minIntervalMs: 50 });
    const listener = vi.fn();
    source.subscribe(listener);
    const { rerender } = render(
      <LiveAnnouncerProvider announcer={source}><RunControls /></LiveAnnouncerProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    fireEvent.click(screen.getByRole("button", { name: "Finish" }));
    expect(screen.getByRole("status")).toHaveTextContent("Run started");
    rerender(<LiveAnnouncerProvider><RunControls /></LiveAnnouncerProvider>);
    act(() => vi.advanceTimersByTime(50));
    expect(listener).toHaveBeenLastCalledWith({ polite: "Run finished", assertive: "" });
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    source.dispose();
  });
});
