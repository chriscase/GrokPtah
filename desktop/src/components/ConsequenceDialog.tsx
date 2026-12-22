import { useId, useLayoutEffect, useRef } from "react";
import type { ConsequenceCopy } from "../lib/consequenceCopy";
import { StateCard } from "./StateCard";
import "../styles/components/ConsequenceDialog.css";

export type { ConsequenceCopy } from "../lib/consequenceCopy";

export interface ConsequenceDialogProps extends ConsequenceCopy {
  open: boolean;
  blockedReason?: string | null;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConsequenceDialog({
  open,
  title,
  consequences,
  preserved,
  confirmLabel,
  tone,
  proposedNotice,
  blockedReason,
  busy = false,
  onConfirm,
  onCancel,
}: ConsequenceDialogProps): JSX.Element | null {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const consequencesId = useId();

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return;

    const opener = document.activeElement;
    dialog.showModal();
    cancelRef.current?.focus();
    return () => {
      dialog.close();
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, [open]);

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      className="consequence-dialog"
      aria-labelledby={titleId}
      aria-describedby={consequencesId}
      aria-busy={busy}
      onCancel={(event) => {
        event.preventDefault();
        // Escape follows the Cancel button, which is disabled while busy. A
        // cancel event that can't be prevented is reported by onClose instead.
        if (!busy && event.cancelable) onCancel();
      }}
      onClose={(event) => {
        // Chromium lets a repeated Escape close the dialog even though cancel
        // was prevented. `open` still owns visibility, so show it again.
        const dialog = event.currentTarget;
        if (dialog.open || !dialog.isConnected) return;
        dialog.showModal();
        cancelRef.current?.focus();
        if (!busy) onCancel();
      }}
    >
      <h2 id={titleId}>{title}</h2>
      {proposedNotice && (
        <StateCard
          variant="proposed"
          title="Proposed lifecycle contract"
          description={proposedNotice}
        />
      )}
      <h3>What happens</h3>
      <ul id={consequencesId}>
        {consequences.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <h3>What is kept</h3>
      <ul>
        {preserved.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      {blockedReason && (
        <StateCard variant="blocked" title="Action blocked" description={blockedReason} />
      )}
      <div className="consequence-dialog-actions">
        <button ref={cancelRef} type="button" disabled={busy} onClick={onCancel}>
          Cancel
        </button>
        <button
          type="button"
          data-tone={tone}
          disabled={busy || !!blockedReason}
          onClick={onConfirm}
        >
          {busy && <span aria-hidden>◷ </span>}
          {busy ? "Working…" : confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
