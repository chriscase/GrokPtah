import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { RuntimeTarget } from "../lib/protocol";
import { RuntimeChip, type RuntimeChipConnection } from "./RuntimeChip";

afterEach(cleanup);

/** Text an assistive tech user hears: everything except aria-hidden nodes. */
function accessibleText(element: HTMLElement): string {
  const clone = element.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('[aria-hidden="true"]').forEach((node) => node.remove());
  return (clone.textContent ?? "").replace(/\s+/g, " ").trim();
}

function chip(container: HTMLElement) {
  const element = container.querySelector(".runtime-chip");
  if (!element) throw new Error("runtime chip not rendered");
  return element as HTMLElement;
}

describe("RuntimeChip", () => {
  it.each<[RuntimeTarget | null | undefined, string]>([
    ["local_desktop", "Local desktop"],
    ["local_service", "Local service / VM"],
    ["hosted_service", "Hosted service"],
    [null, "Local desktop"],
    [undefined, "Local desktop"],
  ])("labels target %s as %s", (target, label) => {
    const { container } = render(<RuntimeChip target={target} connection="connected" />);
    expect(screen.getByText(label)).toBeVisible();
    expect(chip(container)).toHaveAttribute("data-target", target ?? "local_desktop");
  });

  it.each<[RuntimeChipConnection | null | undefined, string, string]>([
    ["connected", "Connected", "success"],
    [null, "Connected", "success"],
    ["reconnecting", "Reconnecting", "attention"],
    ["stale", "Last known state", "attention"],
    ["disconnected", "Disconnected", "danger"],
    ["error", "Unavailable", "danger"],
  ])("renders connection %s as %s with %s tone", (connection, label, tone) => {
    const { container } = render(<RuntimeChip target="hosted_service" connection={connection} />);
    const element = chip(container);
    expect(element).toHaveAttribute("data-connection", connection ?? "connected");
    expect(element).toHaveAttribute("data-tone", tone);
    expect(element).toHaveTextContent(label);
    expect(element.querySelector(".runtime-chip-connection")).toBeVisible();
    expect(element.querySelector(".state-chip-mark")).toHaveAttribute("aria-hidden", "true");
  });

  it("reads as one sentence for assistive tech", () => {
    const { container } = render(<RuntimeChip target="local_service" connection="reconnecting" />);
    expect(accessibleText(chip(container))).toBe(
      "Runtime: Local service / VM, Reconnecting",
    );
    expect(chip(container)).toHaveAttribute("title", "Runtime: Local service / VM, Reconnecting");
  });

  it("keeps the connection label for assistive tech when compact", () => {
    const { container } = render(<RuntimeChip target="hosted_service" connection="disconnected" compact />);
    const element = chip(container);
    expect(element).toHaveClass("runtime-chip--compact");
    expect(element.querySelector(".runtime-chip-connection")).toBeNull();
    expect(accessibleText(element)).toBe("Runtime: Hosted service, Disconnected");
  });
});
