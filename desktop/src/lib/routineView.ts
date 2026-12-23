import type { DurableRoutine, RemoteRoutineSnapshot } from "./protocol";

/** A schedule tick can change the due time without incrementing the policy revision. */
export function sameRoutine(item: DurableRoutine, snapshot: RemoteRoutineSnapshot | null) {
  const detail = snapshot?.routine;
  return (
    !!detail &&
    item.schemaVersion === 1 &&
    detail.schemaVersion === 1 &&
    item.routineId === detail.routineId &&
    item.sessionId === detail.sessionId &&
    item.workspace === detail.workspace &&
    item.agentId === detail.agentId &&
    item.revision === detail.revision &&
    Number.isSafeInteger(item.revision) &&
    item.revision > 0 &&
    item.lifecycle === detail.lifecycle &&
    item.circuitOpen === detail.circuitOpen &&
    item.updatedAt === detail.updatedAt &&
    item.nextFireAt === detail.nextFireAt &&
    item.trigger.kind === detail.trigger.kind &&
    Array.isArray(snapshot.activations) &&
    snapshot.activations.every(
      (entry) =>
        entry.routineId === item.routineId &&
        entry.schemaVersion === 1 &&
        entry.routineRevision <= item.revision &&
        entry.capturedPolicy?.routineRevision === entry.routineRevision,
    )
  );
}

export function utc(value?: string | null) {
  if (!value || !Number.isFinite(Date.parse(value))) return "Unavailable";
  return new Date(value)
    .toISOString()
    .replace("T", " ")
    .replace(/\.\d+Z$/, " UTC");
}

export function duration(ms: number) {
  for (const [step, unit] of [
    [86400000, "day"],
    [3600000, "hour"],
    [60000, "minute"],
    [1000, "second"],
    [1, "millisecond"],
  ] as const) {
    if (Number.isSafeInteger(ms) && ms > 0 && ms % step === 0) {
      return ms === step ? "1 " + unit : (ms / step).toLocaleString() + " " + unit + "s";
    }
  }
  return ms === 0 ? "0 seconds" : "Unavailable";
}

const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

// RoutineTrigger is a snake_case tagged Rust enum nested in a camelCase record.
// Only interval triggers have a fixed UTC step. Never extrapolate a calendar
// through a DST gap or infer a next fire for a paused or disabled routine.
export function schedule(item: DurableRoutine, now: number) {
  const trigger = item.trigger;
  const zone = typeof trigger.timezone === "string" ? trigger.timezone : "";
  const anchor = typeof trigger.anchor === "string" ? trigger.anchor : "";
  const step = trigger.every_ms ?? trigger.everyMs;
  const expiry = trigger.expires_at ?? trigger.expiresAt;
  const expires = typeof expiry === "string" ? expiry : null;
  const next = Date.parse(item.nextFireAt ?? "");
  const running = item.lifecycle === "enabled" && !item.circuitOpen;
  const expired = trigger.kind === "one_shot" && !!expires && Date.parse(expires) < now;
  const upcoming: string[] = [];
  let title = "Unsupported trigger";
  let supported = true;
  switch (trigger.kind) {
    case "manual":
      title = "Manual only";
      break;
    case "one_shot":
      title = "Once · " + utc(typeof trigger.at === "string" ? trigger.at : null);
      break;
    case "calendar": {
      const { hour, minute, weekday } = trigger;
      const day =
        weekday == null ? "Daily" : typeof weekday === "number" ? weekdays[weekday] : undefined;
      if (
        !day ||
        !zone ||
        typeof hour !== "number" ||
        !Number.isInteger(hour) ||
        hour < 0 ||
        hour > 23 ||
        typeof minute !== "number" ||
        !Number.isInteger(minute) ||
        minute < 0 ||
        minute > 59
      ) {
        title = "Calendar time unavailable";
        break;
      }
      title =
        day +
        " · " +
        String(hour).padStart(2, "0") +
        ":" +
        String(minute).padStart(2, "0") +
        " " +
        zone;
      break;
    }
    case "interval":
      if (
        typeof step !== "number" ||
        !Number.isSafeInteger(step) ||
        step < 1000 ||
        step > 2592000000
      ) {
        title = "Interval unavailable";
        break;
      }
      title = "Every " + duration(step).replace(/^1 /, "") + (zone ? " · " + zone : "");
      if (
        running &&
        next > now &&
        !item.consecutiveFailures &&
        next >= Date.parse(anchor) &&
        (next - Date.parse(anchor)) % step === 0 &&
        next + step * 2 <= 8640000000000000
      ) {
        for (let index = 1; index <= 2; index++)
          upcoming.push(new Date(next + index * step).toISOString());
      }
      break;
    default:
      supported = false;
  }
  return {
    title,
    anchor,
    expires,
    expired,
    upcoming,
    supported,
    due: running && supported && trigger.kind !== "manual" && !expired && next <= now,
  };
}
