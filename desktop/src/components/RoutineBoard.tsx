import { useRef, useState } from "react";
import type {
  ActivationDisposition,
  DurableActivation,
  DurableRoutine,
  RemoteRoutineSnapshot,
  RoutineLifecycle,
} from "../lib/protocol";
import { duration, sameRoutine, schedule, utc } from "../lib/routineView";
import "../styles/studio-tokens.css";
import "../styles/operator.css";
import "../styles/routines.css";

export type RoutineBoardProps = {
  items: DurableRoutine[];
  selectedRoutineId: string | null;
  snapshot: RemoteRoutineSnapshot | null;
  busy?: boolean;
  error?: string | null;
  mutationsEnabled?: boolean;
  defaultAgentId?: string;
  onRefresh: () => void;
  onSelect: (routineId: string) => void;
  onCreate?: (name: string, agentId: string, objective: string) => Promise<void>;
  onSetLifecycle?: (
    routineId: string,
    lifecycle: "enabled" | "paused" | "disabled",
    expectedRevision: number,
  ) => Promise<void>;
  onFire?: (routineId: string) => Promise<void>;
};

const missed = {
  skip: "Skip multiple missed slots. A single due slot remains eligible.",
  coalesce: "Coalesce missed slots into one activation.",
  catch_up: "Catch up on up to eight missed slots.",
};

const disposition: Record<ActivationDisposition, string> = {
  created_work: "Work created",
  deduplicated: "Duplicate · no new work",
  skipped_paused: "Skipped · paused",
  skipped_disabled: "Skipped · disabled",
  skipped_overlap: "Skipped · in-flight limit",
  skipped_missed: "Skipped · missed slot",
  skipped_expired: "Skipped · expired",
  rejected: "Rejected",
  backoff: "Waiting to retry",
  circuit_open: "Blocked · circuit open",
};

function Activation({ entry }: { entry: DurableActivation }) {
  return (
    <details className="rt-result">
      <summary>
        <strong>{disposition[entry.disposition] ?? "Unknown result"}</strong>
        <span>
          {utc(entry.firedAt)} · {entry.triggerKind}
        </span>
        {entry.workId && <code>Work {entry.workId}</code>}
      </summary>
      <dl className="op-properties">
        <dt>Activation</dt>
        <dd>{entry.activationId}</dd>
        <dt>Scheduled</dt>
        <dd>{utc(entry.scheduledAt)}</dd>
        <dt>Routine</dt>
        <dd>Revision {entry.routineRevision}</dd>
        {entry.capturedPolicy.agentSpecRevision != null && (
          <>
            <dt>Agent policy</dt>
            <dd>Revision {entry.capturedPolicy.agentSpecRevision}</dd>
          </>
        )}
        <dt>Initiator</dt>
        <dd>{entry.createdBy}</dd>
      </dl>
      {entry.error && <p className="op-caution">{entry.error}</p>}
    </details>
  );
}

function Definition({
  routine,
  timing,
}: {
  routine: DurableRoutine;
  timing: ReturnType<typeof schedule>;
}) {
  const { policy, objective } = routine.workTemplate;
  const repeats = ["interval", "calendar"].includes(routine.trigger.kind);
  return (
    <>
      <div className="rt-schedule">
        <div className="op-caption">
          {routine.trigger.kind.replaceAll("_", " ")} · revision {routine.revision}
        </div>
        <strong>{timing.title}</strong>
        {timing.expires && <p>Expires {utc(timing.expires)}</p>}
        {timing.expired && <p className="op-caution">Scheduled occurrence expired.</p>}
        {routine.nextFireAt && !timing.expired && (
          <p>
            {routine.lifecycle === "paused"
              ? "Held slot"
              : timing.due
                ? "Due by device clock"
                : "Next fire"}{" "}
            · {utc(routine.nextFireAt)}
          </p>
        )}
        {!routine.nextFireAt && routine.trigger.kind !== "manual" && <p>No next fire recorded.</p>}
        {routine.lastFireAt && <p>Last fire · {utc(routine.lastFireAt)}</p>}
        {timing.due && <p className="op-muted">Waiting for a runtime update.</p>}
      </div>
      <p>{objective}</p>
      <dl className="op-properties">
        <dt>Agent</dt>
        <dd>{routine.agentId}</dd>
        <dt>Lane</dt>
        <dd>{routine.sessionId}</dd>
        <dt>Workspace</dt>
        <dd>{routine.workspace}</dd>
      </dl>
      {repeats && <p className="rt-missed">{missed[routine.missedRunPolicy]}</p>}
      <p className="op-muted">
        Skip new activations while {routine.concurrency.maxInFlight}{" "}
        {routine.concurrency.maxInFlight === 1 ? "item is" : "items are"} in flight.
      </p>
      <details>
        <summary>Schedule &amp; work limits</summary>
        {timing.anchor && <p>UTC anchor · {utc(timing.anchor)}</p>}
        {timing.upcoming.length > 0 && (
          <>
            <p>Following slots · projected from the interval</p>
            <ol aria-label="Following interval slots">
              {timing.upcoming.map((t) => (
                <li key={t}>{utc(t)}</li>
              ))}
            </ol>
          </>
        )}
        {routine.trigger.kind === "calendar" && (
          <p>
            Local clock changes skip missing times and use the earlier occurrence of repeated times.
          </p>
        )}
        <dl className="op-properties">
          <dt>Routine ID</dt>
          <dd>{routine.routineId}</dd>
          <dt>Updated</dt>
          <dd>{utc(routine.updatedAt)}</dd>
          <dt>Failures</dt>
          <dd>
            {routine.consecutiveFailures} of {routine.retry.circuitFailures} before auto-pause
          </dd>
          <dt>Backoff</dt>
          <dd>
            {duration(routine.retry.backoffMs)} to {duration(routine.retry.maxBackoffMs)}
          </dd>
          <dt>Work approval</dt>
          <dd>{policy.requiresApproval ? "Required" : "No template requirement"}</dd>
          <dt>Work attempts</dt>
          <dd>Up to {policy.retry.maxAttempts}</dd>
          <dt>Work limits</dt>
          <dd>
            {policy.bounds.maxRounds} rounds · {duration(policy.bounds.maxDurationMs)}
          </dd>
          <dt>Token limit</dt>
          <dd>{policy.bounds.maxTotalTokens?.toLocaleString() ?? "No template limit"}</dd>
        </dl>
      </details>
    </>
  );
}

type Action = RoutineLifecycle | "fire";
function RoutineActions({
  routine,
  blocked,
  onFire,
  onSetLifecycle,
  submit,
}: {
  routine: DurableRoutine;
  blocked: boolean;
  onFire?: RoutineBoardProps["onFire"];
  onSetLifecycle?: RoutineBoardProps["onSetLifecycle"];
  submit: (action: () => Promise<void>) => void;
}) {
  const [review, setReview] = useState<Action | null>(null);
  const paused = routine.lifecycle === "paused";
  const disabled = routine.lifecycle === "disabled";
  const fireAllowed = !disabled && !routine.circuitOpen;
  const resume = paused ? "Resume" : "Enable";
  function send(action: Action) {
    if (blocked) return;
    setReview(null);
    if (action === "fire") {
      if (fireAllowed && onFire) submit(() => onFire(routine.routineId));
    } else if (onSetLifecycle) {
      submit(() => onSetLifecycle(routine.routineId, action, routine.revision));
    }
  }
  return (
    <>
      {review ? (
        <div className="op-caution">
          <p>
            {review === "disabled"
              ? "Disable clears the next fire and blocks manual requests. Existing work continues."
              : review === "fire"
                ? "Create eligible work once while this routine stays paused?"
                : "Enabling resets failures and clears the circuit. Due work may become eligible immediately."}
          </p>
          <div className="op-actions">
            <button type="button" onClick={() => setReview(null)}>
              Cancel
            </button>
            <button type="button" disabled={blocked} onClick={() => send(review)}>
              Confirm{" "}
              {review === "disabled"
                ? "disable"
                : review === "fire"
                  ? "fire"
                  : resume.toLowerCase()}
            </button>
          </div>
        </div>
      ) : (
        <div className="op-actions">
          {onFire && fireAllowed && (
            <button
              type="button"
              className="op-primary"
              disabled={blocked}
              onClick={() => (paused ? setReview("fire") : send("fire"))}
            >
              Fire now
            </button>
          )}
          {onSetLifecycle && (
            <>
              {routine.lifecycle === "enabled" ? (
                <button type="button" disabled={blocked} onClick={() => send("paused")}>
                  Pause
                </button>
              ) : (
                <button
                  type="button"
                  className="op-primary"
                  disabled={blocked}
                  onClick={() => setReview("enabled")}
                >
                  {resume}
                </button>
              )}
              {!disabled && (
                <button type="button" disabled={blocked} onClick={() => setReview("disabled")}>
                  Disable
                </button>
              )}
            </>
          )}
        </div>
      )}
    </>
  );
}

export function RoutineBoard({
  items,
  selectedRoutineId,
  snapshot,
  busy = false,
  error,
  mutationsEnabled = false,
  defaultAgentId = "",
  onRefresh,
  onSelect,
  onCreate,
  onSetLifecycle,
  onFire,
}: RoutineBoardProps) {
  const [name, setName] = useState("");
  const [agentId, setAgentId] = useState<string | null>(null);
  const [objective, setObjective] = useState("");
  const [failed, setFailed] = useState(false);
  const [pending, setPending] = useState(false);
  const lock = useRef(false);
  const selected = items.find((item) => item.routineId === selectedRoutineId);
  const current = selected && sameRoutine(selected, snapshot);
  const history =
    current && snapshot
      ? [...snapshot.activations].sort((a, b) => Date.parse(b.firedAt) - Date.parse(a.firedAt))
      : [];
  const now = Date.now();
  const timing = selected && schedule(selected, now);
  const blocked = !mutationsEnabled || busy || pending || !!error || failed;
  const owner = (agentId ?? defaultAgentId).trim();
  const valid = !!(name.trim() && objective.trim() && owner);

  async function submit(action: () => Promise<void>) {
    if (blocked || lock.current) return;
    lock.current = true;
    setPending(true);
    try {
      await action();
    } catch {
      // The response might have been lost after a successful activation.
      // A new manual request would carry a different idempotency key.
      setFailed(true);
    } finally {
      setPending(false);
      lock.current = false;
    }
  }

  return (
    <section
      className="routine-board studio-ptah gp-operator gp-routines"
      aria-label="Durable routines"
    >
      <header className="op-line">
        <h2>
          Routines <span>{items.length}</span>
        </h2>
        <button
          type="button"
          disabled={busy || pending}
          onClick={() => {
            setFailed(false);
            onRefresh();
          }}
        >
          Refresh
        </button>
      </header>
      <p className="op-muted">
        The runtime-home owner fires schedules. A manual fire requests eligible work.
      </p>
      {error && <p role="alert">{error}</p>}
      {failed && (
        <p role="alert">Request unconfirmed. Refresh and check activity before retrying.</p>
      )}
      {!mutationsEnabled && <p className="op-caution">Read-only in this Lane.</p>}
      {mutationsEnabled && onCreate && (
        <details className="rt-card">
          <summary>New manual routine</summary>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (valid)
                void submit(async () => {
                  await onCreate(name.trim(), owner, objective.trim());
                  setName("");
                  setObjective("");
                });
            }}
          >
            <label>
              Routine name
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={pending}
              />
            </label>
            <label>
              Owning agent id
              <input
                required
                value={agentId ?? defaultAgentId}
                onChange={(e) => setAgentId(e.target.value)}
                disabled={pending}
              />
            </label>
            <label>
              Work objective
              <textarea
                required
                rows={3}
                value={objective}
                onChange={(e) => setObjective(e.target.value)}
                disabled={pending}
              />
            </label>
            <button type="submit" disabled={blocked || !valid}>
              Create manual routine
            </button>
          </form>
        </details>
      )}
      {!items.length && !error && (
        <p role="status">{busy ? "Reading routines…" : "No routines in this Lane."}</p>
      )}
      {items.length > 0 && (
        <div className="rt-list" role="group" aria-label="Routine list">
          {items.map((item) => (
            <button
              type="button"
              key={item.routineId}
              disabled={pending}
              aria-pressed={item.routineId === selectedRoutineId}
              onClick={() => onSelect(item.routineId)}
            >
              <strong>{item.name}</strong>
              <span
                className="op-badge"
                data-state={item.lifecycle === "enabled" ? "active" : item.lifecycle}
              >
                {item.lifecycle}
              </span>
              <small>{schedule(item, now).title}</small>
            </button>
          ))}
        </div>
      )}
      {selected && timing && (
        <article aria-label="Routine details" className="rt-card">
          <div className="op-line">
            <strong>{selected.name}</strong>
            <span className="op-muted">{selected.lifecycle}</span>
          </div>
          <Definition routine={selected} timing={timing} />
          {selected.circuitOpen ? (
            <p className="op-caution">
              Circuit open. Fire is blocked after repeated failures. Check the latest activation
              before enabling.
            </p>
          ) : selected.lifecycle === "disabled" ? (
            <p className="op-caution">Disabled. Scheduled and manual requests are blocked.</p>
          ) : (
            selected.lifecycle === "paused" && (
              <p className="op-caution">
                Paused. Scheduled slots are skipped. Manual fire remains available.
              </p>
            )
          )}
          {!timing.supported ? (
            <p className="op-caution">This trigger has no supported desktop action.</p>
          ) : (
            mutationsEnabled &&
            !error &&
            (current ? (
              <RoutineActions
                key={JSON.stringify([
                  selected.routineId,
                  selected.revision,
                  selected.updatedAt,
                  selected.lifecycle,
                ])}
                routine={selected}
                blocked={blocked}
                onFire={onFire}
                onSetLifecycle={onSetLifecycle}
                submit={submit}
              />
            ) : (
              <p role="status">Checking routine details…</p>
            ))
          )}
          {current && (
            <>
              <h3>Latest activation</h3>
              {history.length ? (
                <Activation key={history[0].activationId} entry={history[0]} />
              ) : (
                <p className="op-muted">No recorded activations.</p>
              )}
              {history.length > 1 && (
                <details>
                  <summary>Earlier activations · {history.length - 1}</summary>
                  {history.slice(1).map((entry) => (
                    <Activation key={entry.activationId} entry={entry} />
                  ))}
                </details>
              )}
            </>
          )}
        </article>
      )}
    </section>
  );
}
