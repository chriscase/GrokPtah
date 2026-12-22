import type { RuntimeConnectionState, RuntimeTarget } from "../lib/protocol";
import { runtimeConnectionLabel, runtimeTargetLabel } from "./LaneContextHeader";
import { DEFAULT_CHIP_MARKS, type ChipTone } from "./StateChip";
import "../styles/components/StateChip.css";

export type RuntimeChipConnection = RuntimeConnectionState | "stale";

export interface RuntimeChipProps {
  /** Where work executes. Missing means "Local desktop". */
  target: RuntimeTarget | null | undefined;
  /** Connection state. Missing means "Connected". */
  connection: RuntimeChipConnection | null | undefined;
  /** Hides the connection sub-label visually but keeps it for assistive tech. */
  compact?: boolean;
}

export function runtimeChipConnectionLabel(connection: RuntimeChipConnection | null | undefined): string {
  if (connection === "stale") return "Last known state";
  return runtimeConnectionLabel(connection ?? undefined);
}

export function runtimeChipTone(connection: RuntimeChipConnection | null | undefined): ChipTone {
  switch (connection) {
    case "reconnecting":
    case "stale":
      return "attention";
    case "disconnected":
    case "error":
      return "danger";
    default:
      return "success";
  }
}

/** Shows where work executes and whether that Runtime is reachable. */
export function RuntimeChip({ target, connection, compact = false }: RuntimeChipProps) {
  const resolvedConnection: RuntimeChipConnection = connection ?? "connected";
  const targetLabel = runtimeTargetLabel(target ?? undefined);
  const connectionLabel = runtimeChipConnectionLabel(resolvedConnection);
  const tone = runtimeChipTone(resolvedConnection);
  return (
    <span
      className={`state-chip state-chip--sm state-chip--tone-${tone} runtime-chip${compact ? " runtime-chip--compact" : ""}`}
      data-tone={tone}
      data-connection={resolvedConnection}
      data-target={target ?? "local_desktop"}
      title={`Runtime: ${targetLabel}, ${connectionLabel}`}
    >
      <span className="state-chip-mark" aria-hidden="true">
        {DEFAULT_CHIP_MARKS[tone]}
      </span>
      <span className="state-chip-label">
        <span className="sr-only">Runtime: </span>
        {targetLabel}
      </span>
      <span className={compact ? "sr-only" : "runtime-chip-connection"}>
        <span className="sr-only">, </span>
        <span className="runtime-chip-separator" aria-hidden="true">
          ·
        </span>
        {connectionLabel}
      </span>
    </span>
  );
}
