import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { archiveLaneCopy, retireAgentCopy } from "../lib/consequenceCopy";
import { ConsequenceDialog } from "./ConsequenceDialog";

// jsdom has a dialog element but no modal methods or native focus handling.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});
afterAll(() => {
  Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
  Reflect.deleteProperty(HTMLDialogElement.prototype, "close");
});
afterEach(cleanup);

function props() {
  return {
    ...archiveLaneCopy({ laneTitles: ["Draft plan"] }),
    open: true,
    onCancel: vi.fn(),
    onConfirm: vi.fn(),
  };
}

describe("ConsequenceDialog", () => {
  it("opens with Cancel focused and returns focus on close and unmount", () => {
    const actions = props();
    function view(open: boolean | null) {
      return (
        <>
          <button>Open</button>
          {open !== null && <ConsequenceDialog {...actions} open={open} />}
        </>
      );
    }
    const { rerender } = render(view(false));
    const opener = screen.getByRole("button", { name: "Open" });
    opener.focus();
    expect(screen.queryByRole("dialog")).toBeNull();

    rerender(view(true));
    const dialog = screen.getByRole("dialog", { name: actions.title });
    expect(dialog).toHaveAttribute("open");
    expect(dialog).toHaveAccessibleDescription(actions.consequences.join(" "));
    expect(screen.getByRole("heading", { name: "What happens" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "What is kept" })).toBeVisible();
    for (const item of actions.preserved) expect(screen.getByText(item)).toBeVisible();
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();

    rerender(view(false));
    expect(dialog).not.toHaveAttribute("open");
    expect(opener).toHaveFocus();
    rerender(view(true));
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
    rerender(view(null));
    expect(opener).toHaveFocus();
  });

  it("routes the native Escape cancel event to the caller and waits for open to change", () => {
    const actions = props();
    render(<ConsequenceDialog {...actions} />);
    const dialog = screen.getByRole("dialog");
    const escape = new Event("cancel", { cancelable: true });
    fireEvent(dialog, escape);
    expect(escape.defaultPrevented).toBe(true);
    expect(actions.onCancel).toHaveBeenCalledOnce();
    expect(actions.onConfirm).not.toHaveBeenCalled();
    expect(dialog).toHaveAttribute("open");
  });

  it("ignores Escape while busy, matching the disabled Cancel button", () => {
    const actions = props();
    render(<ConsequenceDialog {...actions} busy />);
    const dialog = screen.getByRole("dialog");
    const escape = new Event("cancel", { cancelable: true });
    fireEvent(dialog, escape);
    expect(escape.defaultPrevented).toBe(true);
    expect(actions.onCancel).not.toHaveBeenCalled();
    expect(dialog).toHaveAttribute("open");
  });

  it.each([
    [false, 1],
    [true, 0],
  ])("stays open if the browser closes it natively (busy: %s)", (busy, cancels) => {
    const actions = props();
    render(<ConsequenceDialog {...actions} busy={busy} />);
    const dialog = screen.getByRole<HTMLDialogElement>("dialog");
    dialog.close();
    fireEvent(dialog, new Event("close"));
    expect(dialog).toHaveAttribute("open");
    expect(actions.onCancel).toHaveBeenCalledTimes(cancels);
  });

  it("shows the proposed contract and blocks only confirmation until the reason clears", async () => {
    const user = userEvent.setup();
    const actions = props();
    const copy = retireAgentCopy({ agentName: "Ada", activeRunCount: 2, liveApprovalCount: 1 });
    const { rerender } = render(<ConsequenceDialog {...actions} {...copy} />);
    expect(screen.getByText("Proposed lifecycle contract")).toBeVisible();
    expect(screen.getByText(copy.proposedNotice!)).toBeVisible();
    expect(screen.getByRole("alert")).toHaveTextContent(copy.blockedReason!);
    const confirm = screen.getByRole("button", { name: "Retire Agent" });
    expect(confirm).toBeDisabled();
    await user.click(confirm);
    expect(actions.onConfirm).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(actions.onCancel).toHaveBeenCalledOnce();

    rerender(<ConsequenceDialog {...actions} {...copy} blockedReason={null} />);
    expect(screen.queryByRole("alert")).toBeNull();
    await user.click(confirm);
    expect(actions.onConfirm).toHaveBeenCalledOnce();
  });

  it("disables both buttons and shows progress while busy", async () => {
    const user = userEvent.setup();
    const actions = props();
    const { rerender } = render(<ConsequenceDialog {...actions} />);
    await user.click(screen.getByRole("button", { name: "Archive Lane" }));
    rerender(<ConsequenceDialog {...actions} busy />);
    expect(screen.getByRole("dialog")).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("button", { name: "Working…" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    for (const button of screen.getAllByRole("button")) await user.click(button);
    expect(actions.onCancel).not.toHaveBeenCalled();
    expect(actions.onConfirm).toHaveBeenCalledOnce();
  });
});
