import { createContext, useCallback, useContext, useLayoutEffect, useRef } from "react";
import { createAnnouncer, type Announcement, type Announcer } from "../lib/announcer";

const AnnounceContext = createContext<(a: Announcement) => void>(() => {});

export function useAnnounce(): (a: Announcement) => void {
  return useContext(AnnounceContext);
}

export function LiveAnnouncerProvider({
  announcer,
  children,
}: {
  announcer?: Announcer;
  children: React.ReactNode;
}): JSX.Element {
  const active = useRef<Announcer | null>(null);
  const announce = useCallback((a: Announcement) => active.current?.announce(a), []);

  return (
    <AnnounceContext.Provider value={announce}>
      {/* Subscribe before children can announce in their own layout effects. */}
      <LiveRegions active={active} announcer={announcer} />
      {children}
    </AnnounceContext.Provider>
  );
}

function LiveRegions({
  active,
  announcer,
}: {
  active: React.MutableRefObject<Announcer | null>;
  announcer?: Announcer;
}) {
  const polite = useRef<HTMLDivElement>(null);
  const assertive = useRef<HTMLDivElement>(null);
  const previous = useRef<Announcer | null>(null);

  useLayoutEffect(() => {
    const source = announcer ?? createAnnouncer();
    active.current = source;
    const status = polite.current!;
    const alert = assertive.current!;
    // Strict Mode can resubscribe to the same injected source, which will
    // deduplicate any repeated mount announcement.
    if (previous.current !== source) {
      status.textContent = "";
      alert.textContent = "";
      previous.current = source;
    }
    // Mutate only the changed region so React batching cannot hide a clear
    // followed by identical text, or cause the other region to speak again.
    const unsubscribe = source.subscribe((state) => {
      if (status.textContent !== state.polite) status.textContent = state.polite;
      if (alert.textContent !== state.assertive) alert.textContent = state.assertive;
    });
    return () => {
      unsubscribe();
      active.current = null;
      if (!announcer) source.dispose();
    };
  }, [active, announcer]);

  return (
    <>
      <div ref={polite} className="sr-only" role="status" aria-live="polite" aria-atomic="true" />
      <div ref={assertive} className="sr-only" role="alert" aria-live="assertive" aria-atomic="true" />
    </>
  );
}
