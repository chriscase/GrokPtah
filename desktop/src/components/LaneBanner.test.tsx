import { readFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BANNER_MARKS, LaneBanner, type BannerTone } from "./LaneBanner";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const root = dirname(fileURLToPath(import.meta.url));
const css = readFileSync(join(root, "../styles/components/LaneBanner.css"), "utf8");
const TONES: BannerTone[] = ["info", "attention", "danger", "review", "muted"];

describe("LaneBanner", () => {
  it("names the region after the Lane", () => {
    render(<LaneBanner tone="info" title="Workspace folder is missing" laneTitle="Release notes" />);
    expect(screen.getByRole("region", { name: "Lane status: Release notes" })).toBeInTheDocument();
  });

  it("falls back to a generic region name", () => {
    render(<LaneBanner tone="info" title="Workspace folder is missing" />);
    expect(screen.getByRole("region", { name: "Lane status" })).toBeInTheDocument();
  });

  it("announces danger as an alert", () => {
    render(<LaneBanner tone="danger" title="Run failed" />);
    expect(screen.getByRole("alert")).toHaveTextContent("Run failed");
    expect(screen.queryByRole("status")).toBeNull();
  });

  it.each(TONES.filter((tone) => tone !== "danger"))("announces %s politely as a status", (tone) => {
    render(<LaneBanner tone={tone} title="Something changed" />);
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("Something changed");
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it.each(TONES)("gives the %s tone a hidden glyph as well as the title text", (tone) => {
    const { container } = render(<LaneBanner tone={tone} title="Title" />);
    const mark = container.querySelector(".lane-banner-mark");
    expect(mark).toHaveAttribute("aria-hidden", "true");
    expect(mark).toHaveTextContent(BANNER_MARKS[tone]);
    expect(container.querySelector("section")).toHaveAttribute("data-tone", tone);
  });

  it("gives every tone a distinct glyph", () => {
    expect(new Set(Object.values(BANNER_MARKS)).size).toBe(TONES.length);
  });

  it("renders the preserved line only when given", () => {
    const { rerender } = render(<LaneBanner tone="attention" title="Work stopped" />);
    expect(screen.queryByText(/preserved/)).toBeNull();
    rerender(
      <LaneBanner tone="attention" title="Work stopped" preserved="Transcript, Runs and checkpoints are preserved." />,
    );
    expect(screen.getByText("Transcript, Runs and checkpoints are preserved.")).toBeVisible();
  });

  it("keeps technical details collapsed by default and out of the primary message", () => {
    const { container } = render(
      <LaneBanner tone="danger" title="Workspace folder is missing" technicalDetail="ENOENT: /Users/me/repo (os error 2)" />,
    );
    const details = container.querySelector("details");
    expect(details).not.toBeNull();
    expect(details).not.toHaveAttribute("open");
    expect(screen.getByRole("alert")).not.toHaveTextContent("os error 2");
    expect(within(details as HTMLElement).getByText("Technical details").tagName).toBe("SUMMARY");

    fireEvent.click(screen.getByText("Technical details"));
    expect(details).toHaveAttribute("open");
    expect(screen.getByText("ENOENT: /Users/me/repo (os error 2)")).toBeInTheDocument();
  });

  it("omits the disclosure when there is no technical detail", () => {
    const { container } = render(<LaneBanner tone="info" title="Reconnecting" technicalDetail={null} />);
    expect(container.querySelector("details")).toBeNull();
  });

  it("runs the primary and secondary actions from real buttons", () => {
    const restore = vi.fn();
    const inspect = vi.fn();
    render(
      <LaneBanner
        tone="muted"
        title="Lane is archived; history is preserved"
        primaryAction={{ label: "Restore", onClick: restore }}
        secondaryActions={[{ label: "Inspect", onClick: inspect }]}
      />,
    );
    const primary = screen.getByRole("button", { name: "Restore" });
    expect(primary).toHaveAttribute("type", "button");
    expect(primary).toHaveClass("primary");
    fireEvent.click(primary);
    expect(restore).toHaveBeenCalledOnce();

    const secondary = screen.getByRole("button", { name: "Inspect" });
    expect(secondary).toHaveClass("lane-banner-quiet");
    fireEvent.click(secondary);
    expect(inspect).toHaveBeenCalledOnce();
  });

  it("exposes a disabled action's reason as visible, linked text", () => {
    const resume = vi.fn();
    render(
      <LaneBanner
        tone="attention"
        title="Work stopped"
        primaryAction={{
          label: "Resume from checkpoint",
          onClick: resume,
          disabled: true,
          disabledReason: "Reconnect the Runtime first.",
        }}
      />,
    );
    const button = screen.getByRole("button", { name: "Resume from checkpoint" });
    expect(button).toBeDisabled();
    expect(button).toHaveAccessibleDescription("Reconnect the Runtime first.");
    expect(screen.getByText("Reconnect the Runtime first.")).toBeVisible();
    fireEvent.click(button);
    expect(resume).not.toHaveBeenCalled();
  });

  it("does not describe an enabled action with its disabled reason", () => {
    render(
      <LaneBanner
        tone="attention"
        title="Work stopped"
        primaryAction={{ label: "Retry Run", onClick: () => {}, disabledReason: "Not used while enabled" }}
      />,
    );
    expect(screen.getByRole("button", { name: "Retry Run" })).not.toHaveAttribute("aria-describedby");
    expect(screen.queryByText("Not used while enabled")).toBeNull();
  });

  it("renders at most two secondary actions and reports the excess", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <LaneBanner
        tone="info"
        title="Runtime is reconnecting"
        secondaryActions={[
          { label: "One", onClick: () => {} },
          { label: "Two", onClick: () => {} },
          { label: "Three", onClick: () => {} },
        ]}
      />,
    );
    expect(screen.getAllByRole("button").map((button) => button.textContent)).toEqual(["One", "Two"]);
    expect(error).toHaveBeenCalledWith(expect.stringContaining("at most 2 secondary actions"));
  });

  it("does not report two secondary actions as an error", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <LaneBanner
        tone="info"
        title="Runtime is reconnecting"
        secondaryActions={[
          { label: "One", onClick: () => {} },
          { label: "Two", onClick: () => {} },
        ]}
      />,
    );
    expect(error).not.toHaveBeenCalled();
  });

  it("renders no action group when there are no actions", () => {
    const { container } = render(<LaneBanner tone="info" title="Reconnecting" />);
    expect(container.querySelector(".lane-banner-actions")).toBeNull();
  });

  it("wraps actions below the text at narrow widths and uses existing tokens only", () => {
    const narrow = css.slice(css.indexOf("@media (max-width: 880px)"));
    expect(narrow).toMatch(/\.lane-banner-actions \{[^}]*flex: 1 1 100%/);
    expect(css).toMatch(/\.lane-banner \{[^}]*flex-wrap: wrap/);
    expect(css.replace(/\/\*[\s\S]*?\*\//g, "")).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });
});
