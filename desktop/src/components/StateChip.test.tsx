import { readFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { DEFAULT_CHIP_MARKS, StateChip, type ChipTone } from "./StateChip";

afterEach(cleanup);

const root = dirname(fileURLToPath(import.meta.url));
const css = readFileSync(join(root, "../styles/components/StateChip.css"), "utf8");

const TONES: ChipTone[] = ["neutral", "info", "attention", "danger", "success"];

describe("StateChip", () => {
  it.each(TONES)("renders a hidden mark and a visible label for the %s tone", (tone) => {
    const { container } = render(<StateChip tone={tone} label={`Label ${tone}`} />);
    const chip = container.querySelector(".state-chip");
    expect(chip).toHaveAttribute("data-tone", tone);
    expect(chip).toHaveClass(`state-chip--tone-${tone}`, "state-chip--sm");
    expect(screen.getByText(`Label ${tone}`)).toBeVisible();
    const mark = container.querySelector(".state-chip-mark");
    expect(mark).toHaveAttribute("aria-hidden", "true");
    expect(mark).toHaveTextContent(DEFAULT_CHIP_MARKS[tone]);
  });

  it("gives every tone a distinct default mark so state never relies on color", () => {
    expect(new Set(Object.values(DEFAULT_CHIP_MARKS)).size).toBe(TONES.length);
  });

  it("uses a custom mark, size and title when given", () => {
    const { container } = render(
      <StateChip tone="attention" label="Awaiting approval" mark="?" size="md" title="1 approval waiting" />,
    );
    const chip = container.querySelector(".state-chip");
    expect(chip).toHaveClass("state-chip--md");
    expect(chip).toHaveAttribute("title", "1 approval waiting");
    expect(container.querySelector(".state-chip-mark")).toHaveTextContent("?");
  });

  it("adds the pulse class only when asked", () => {
    const { container, rerender } = render(<StateChip tone="info" label="Running" />);
    expect(container.querySelector(".state-chip")).not.toHaveClass("state-chip--pulse");
    rerender(<StateChip tone="info" label="Running" pulse />);
    expect(container.querySelector(".state-chip")).toHaveClass("state-chip--pulse");
  });

  it("disables the pulse animation under prefers-reduced-motion", () => {
    const reduced = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));
    expect(reduced).toMatch(/\.state-chip--pulse[^{]*\{[^}]*animation:\s*none/);
  });

  it("colors only the border and mark, never the label text, and uses existing tokens", () => {
    expect(css.replace(/\/\*[\s\S]*?\*\//g, "")).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(css).toMatch(/\.state-chip \{[^}]*color: var\(--text\)/);
    for (const token of ["--state-neutral", "--state-info", "--state-attention", "--state-danger", "--ok"]) {
      expect(css).toContain(`var(${token})`);
    }
  });
});
