import { useCallback, useState } from "react";

export type Destination = "work" | "lanes" | "agents" | "runtime";

/** localStorage key that turns the destination switch on. */
export const DESTINATIONS_FLAG = "grokptah.ux.destinations";

export function destinationsEnabled(): boolean {
  try {
    return localStorage.getItem(DESTINATIONS_FLAG) === "1";
  } catch {
    return false;
  }
}

/** What the stage shows. Always "work" while the flag is off. */
export function useDestination(): [Destination, (d: Destination) => void] {
  // Read once, so the shell cannot change shape in the middle of a session.
  const [enabled] = useState(destinationsEnabled);
  const [destination, setDestination] = useState<Destination>("work");
  const go = useCallback(
    (next: Destination) => {
      if (enabled) setDestination(next);
    },
    [enabled],
  );
  return [destination, go];
}
