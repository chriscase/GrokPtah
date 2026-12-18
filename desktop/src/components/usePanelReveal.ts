import { useEffect, useRef } from "react";

export type PanelReveal = { id: string; request: number };

// Requests can land before the panel has loaded its records. Only focus after
// the exact visible record mounts. Background refreshes must not steal focus.
export function usePanelReveal(
  reveal: PanelReveal | null | undefined,
  visibleId: string | undefined,
  select: (id: string) => void,
) {
  const target = useRef<HTMLElement>(null);
  const last = useRef<PanelReveal | null>(null);
  const pending = useRef(false);
  useEffect(() => {
    if (!reveal) {
      last.current = null;
      pending.current = false;
      return;
    }
    if (last.current?.request !== reveal.request || last.current.id !== reveal.id) {
      last.current = reveal;
      pending.current = true;
      select(reveal.id);
    }
    if (pending.current && visibleId === reveal.id && target.current) {
      pending.current = false;
      target.current.focus({ preventScroll: true });
      target.current.scrollIntoView?.({ block: "nearest" });
    }
  });
  return target;
}
