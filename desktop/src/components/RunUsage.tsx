import type { DurableRun } from "../lib/protocol";
import type { PublicRunV1 } from "../lib/publicRun";

// The local host and the public service have different contracts. Only project
// the counters explicitly reported by each. In particular, never consult the
// desktop's current model, price or policy to fill in a historical run.
export function localUsage(run: DurableRun) {
  const { usage, usageComplete, usagePendingRequests } = run.aggregates;
  return summarize({
    input: usage?.promptTokens,
    output: usage?.completionTokens,
    total: usage?.totalTokens,
    requests: usage?.requests,
    complete: usageComplete,
    pending: usagePendingRequests,
    ceiling: run.bounds.maxTotalTokens,
  });
}

export function publicUsage(run: PublicRunV1) {
  return summarize({
    input: run.usagePromptTokens,
    output: run.usageCompletionTokens,
    total: run.usageTotalTokens,
    requests: run.usageRequestCount,
    complete: run.usageComplete,
    pending: run.usagePendingRequestCount,
  });
}

type Counters = {
  input?: number;
  output?: number;
  total?: number;
  requests?: number;
  complete?: boolean;
  pending?: number;
  ceiling?: number | null;
};

function counter(value?: number | null) {
  return value != null && value >= 0 && Number.isSafeInteger(value) ? value : null;
}

function summarize(raw: Counters) {
  const ceiling = counter(raw.ceiling);
  const pending = counter(raw.pending);
  const total = counter(raw.total);
  const input = counter(raw.input);
  const output = counter(raw.output);
  const requests = counter(raw.requests);
  // Legacy zeroes can mean missing provider accounting. Even a nonzero
  // subtotal cannot establish the remaining allocation with requests in flight.
  const measured =
    raw.complete === true &&
    total != null &&
    requests != null &&
    input != null &&
    output != null &&
    (requests > 0 || total === 0) &&
    (raw.pending == null || pending === 0);
  const observed = measured || (total != null && total > 0);
  const state = pending ? "measuring" : measured ? "measured" : observed ? "partial" : "unknown";
  const count = total?.toLocaleString();
  const limit = ceiling == null ? "" : " / " + ceiling.toLocaleString();
  return {
    label: observed
      ? `${count}${limit} tokens · ${state}`
      : pending
        ? "Token usage pending"
        : "Token usage unknown",
    state,
    ceiling,
    pending,
    input: observed ? input : null,
    output: observed ? output : null,
    total: observed ? total : null,
    requests: !measured && requests === 0 ? null : requests,
    remaining: measured && ceiling != null ? Math.max(0, ceiling - total) : null,
  };
}

function format(value: number | null) {
  return value === null ? "Unknown" : value.toLocaleString();
}

export function RunUsage({ usage }: { usage: ReturnType<typeof summarize> }) {
  const { input, output, total, requests, ceiling, pending, remaining, state } = usage;
  const split =
    total != null && total > 0 && input != null && output != null && input + output === total;
  return (
    <details className="op-usage">
      <summary>Usage &amp; cost</summary>
      {state !== "measured" && (
        <p className="op-caution">
          {pending
            ? `${pending.toLocaleString()} provider ${pending === 1 ? "request is" : "requests are"} pending.`
            : state === "partial"
              ? "Some provider counts are missing."
              : "Usage was not reported."}{" "}
          The final total is unknown.
        </p>
      )}
      {split && (
        <div className="op-token-bar" aria-hidden="true">
          <span style={{ width: (input / total) * 100 + "%" }} />
        </div>
      )}
      <dl className="op-properties">
        <dt className="op-input">Input tokens</dt>
        <dd>{format(input)}</dd>
        <dt className="op-output">Output tokens</dt>
        <dd>{format(output)}</dd>
        <dt>Recorded total</dt>
        <dd>{format(total)}</dd>
        <dt>Requests</dt>
        <dd>{format(requests)}</dd>
        <dt>Run ceiling</dt>
        <dd>{format(ceiling)}</dd>
        {ceiling != null && (
          <>
            <dt>Remaining</dt>
            <dd>{format(remaining)}</dd>
          </>
        )}
        <dt>Cost</dt>
        <dd>Unknown</dd>
      </dl>
      {ceiling != null && remaining != null && total != null && total > ceiling && (
        <p className="op-caution">
          {(total - ceiling).toLocaleString()} {total - ceiling === 1 ? "token" : "tokens"} over the
          run ceiling.
        </p>
      )}
      <p className="op-muted">This record includes no provider rates or billed amount.</p>
    </details>
  );
}
