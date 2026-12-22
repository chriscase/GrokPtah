export type Politeness = "polite" | "assertive";

export interface Announcement {
  message: string;
  politeness?: Politeness;
  key?: string;
}

type Regions = Record<Politeness, string>;
type Listener = (state: Regions) => void;

export interface Announcer {
  announce(a: Announcement): void;
  subscribe(listener: Listener): () => void;
  dispose(): void;
}

interface AnnouncerOptions {
  minIntervalMs?: number;
  dedupeWindowMs?: number;
  now?: () => number;
  schedule?: (fn: () => void, ms: number) => unknown;
  cancel?: (handle: unknown) => void;
}

function truncate(message: string): string {
  if (message.length <= 240) return message;
  const characters = Array.from(message);
  return characters.length > 240 ? characters.slice(0, 239).join("") + "…" : message;
}

export function createAnnouncer({
  minIntervalMs = 1500,
  dedupeWindowMs = 5000,
  now = Date.now,
  schedule = (fn, ms) => setTimeout(fn, ms),
  cancel = (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
}: AnnouncerOptions = {}): Announcer {
  const listeners = new Set<Listener>();
  const recent = new Map<string, number>();
  const queue = new Map<string | symbol, string>();
  const unkeyed: symbol[] = [];
  /** Last message delivered for each caller key, at either priority. */
  const heard = new Map<string, string>();
  const timers = new Map<Politeness | "queue", unknown>();
  let state: Regions = { polite: "", assertive: "" };
  let nextPoliteAt = -Infinity;
  let disposed = false;

  function publish(region: Politeness, text: string) {
    state = { ...state, [region]: text };
    for (const listener of listeners) listener(state);
  }

  function deliver(region: Politeness, message: string) {
    // A newer message supersedes a repeat still waiting for its second tick.
    if (timers.has(region)) {
      cancel(timers.get(region));
      timers.delete(region);
    }
    const text = truncate(message);
    if (state[region] !== text) {
      publish(region, text);
      return;
    }

    timers.set(region, schedule(() => {
      timers.delete(region);
      if (!disposed) publish(region, text);
    }, 0));
    publish(region, "");
  }

  function drain() {
    if (disposed || !queue.size || timers.has("queue")) return;
    const time = now();
    if (time < nextPoliteAt) {
      timers.set("queue", schedule(() => {
        timers.delete("queue");
        drain();
      }, nextPoliteAt - time));
      return;
    }

    const [key, message] = queue.entries().next().value!;
    queue.delete(key);
    if (typeof key === "symbol") unkeyed.shift();
    else heard.set(key, message);
    nextPoliteAt = time + minIntervalMs;
    deliver("polite", message);
    if (queue.size) drain();
  }

  function dedupeId(key: string | undefined, message: string) {
    return JSON.stringify([key, message]);
  }

  /** Replace or drop a key's queued text. Unheard text must not count as said. */
  function supersede(key: string, message: string | null) {
    const queued = queue.get(key);
    if (queued === message) return;
    if (queued !== undefined) recent.delete(dedupeId(key, queued));
    if (message === null) queue.delete(key);
    else queue.set(key, message);
  }

  return {
    announce({ message, politeness = "polite", key }) {
      if (disposed) return;
      const time = now();
      // Entries are in arrival order. Expire only the oldest prefix.
      for (const [id, timestamp] of recent) {
        if (time - timestamp < dedupeWindowMs) break;
        recent.delete(id);
      }
      const id = dedupeId(key, message);
      if (recent.has(id)) {
        // The duplicate is still the key's latest state, so an older update
        // waiting in the queue must not be spoken after it.
        if (key !== undefined && queue.has(key)) {
          supersede(key, heard.get(key) === message ? null : message);
        }
        return;
      }
      recent.set(id, time);

      if (politeness === "assertive") {
        if (key !== undefined) {
          supersede(key, null);
          heard.set(key, message);
        }
        deliver("assertive", message);
        return;
      }

      // Map updates retain a key's original place. Each unkeyed item gets
      // a unique slot that cannot collide with caller-supplied strings.
      if (key !== undefined) {
        supersede(key, message);
      } else {
        const slot = Symbol();
        unkeyed.push(slot);
        if (unkeyed.length > 3) queue.delete(unkeyed.shift()!);
        queue.set(slot, message);
      }
      drain();
    },

    subscribe(listener) {
      if (!disposed) listeners.add(listener);
      return () => listeners.delete(listener);
    },

    dispose() {
      disposed = true;
      for (const handle of timers.values()) cancel(handle);
      timers.clear();
      listeners.clear();
      recent.clear();
      queue.clear();
      heard.clear();
      unkeyed.length = 0;
    },
  };
}
