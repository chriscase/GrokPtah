import "../styles/components/StateChip.css";

export type ChipTone = "neutral" | "info" | "attention" | "danger" | "success";

export interface StateChipProps {
  tone: ChipTone;
  /** Always rendered as visible text, so state never depends on color alone. */
  label: string;
  /** Glyph shown before the label. Hidden from assistive tech; defaults per tone. */
  mark?: string;
  /** Running indicator. Disabled under `prefers-reduced-motion: reduce`. */
  pulse?: boolean;
  size?: "sm" | "md";
  title?: string;
}

export const DEFAULT_CHIP_MARKS: Record<ChipTone, string> = {
  neutral: "○",
  info: "●",
  attention: "!",
  danger: "✕",
  success: "✓",
};

/** Icon + text chip for any user-facing state. Presentational only. */
export function StateChip({ tone, label, mark, pulse = false, size = "sm", title }: StateChipProps) {
  const className = [
    "state-chip",
    `state-chip--${size}`,
    `state-chip--tone-${tone}`,
    pulse ? "state-chip--pulse" : null,
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <span className={className} data-tone={tone} title={title}>
      <span className="state-chip-mark" aria-hidden="true">
        {mark ?? DEFAULT_CHIP_MARKS[tone]}
      </span>
      <span className="state-chip-label">{label}</span>
    </span>
  );
}
