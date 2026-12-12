import { useEffect, useRef, useState } from "react";
import {
  initialDraft,
  jobTemplates,
  readOptions,
  reviewProposal,
  type Job,
  type ProposalDraft,
  type ProposalTarget,
} from "../lib/agentProposal";
import { pathBasename } from "../lib/sessionTitle";
import { AgentSignature } from "./AgentSignature";
import "../styles/agent-builder.css";

type BuilderProps = {
  targets: ProposalTarget[];
  currentId?: string | null;
  onBrowse?: () => void;
};

// This editor has no bridge client. A proposal is descriptive, never an AgentSpec.
export function AgentBuilder({ targets, currentId, onBrowse }: BuilderProps) {
  const [draft, setDraft] = useState(() => initialDraft("brief",
    targets.find((item) => item.lane === currentId)?.key ?? ""));
  const [reviewed, setReviewed] = useState<string | null>(null);
  const [copyStatus, setCopyStatus] = useState("");
  const output = useRef<HTMLTextAreaElement>(null);
  const target = targets.find((item) => item.key === draft.target);
  const result = reviewProposal(draft, targets);
  const approved = !!result.json && result.json === reviewed;
  const heading = useRef<HTMLHeadingElement>(null);
  const wasReview = useRef(false);
  useEffect(() => {
    if (wasReview.current === approved) return;
    wasReview.current = approved;
    heading.current?.focus({ preventScroll: true });
    heading.current?.closest(".command-scroll")?.scrollTo?.(0, 0);
  }, [approved]);

  const change = (patch: Partial<ProposalDraft>) => {
    setDraft((current) => ({ ...current, ...patch }));
    setReviewed(null);
    setCopyStatus("");
  };

  async function copy(json: string) {
    try {
      await navigator.clipboard.writeText(json);
      setCopyStatus("Proposal copied. No Agent or schedule was created.");
    } catch {
      output.current?.focus();
      output.current?.select();
      setCopyStatus("Clipboard unavailable. Copy the selected JSON manually.");
    }
  }

  function download(json: string) {
    const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "grokptah-agent-proposal.json";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  return (
    <div className="agent-builder">
      <p className="command-eyebrow">Local draft · No execution</p>
      <h1 ref={heading} tabIndex={-1}>{approved ? "Review agent proposal" : "Build an agent"}</h1>
      <p>Plan a job for one workspace. This desktop can export a proposal for review.
        It cannot create or activate an Agent from this form.</p>
      <div className="builder-layout">
        {approved && result.json ? (
          <section aria-label="Review proposal">
            <h2>Disabled proposal <small>JSON · v1</small></h2>
            <p>Check the instructions for sensitive information before sharing. The export identifies the Lane and relative folder.</p>
            <textarea readOnly ref={output} aria-label="Proposal JSON" value={result.json} rows={18} />
            <div className="builder-actions">
              <button onClick={() => { setReviewed(null); setCopyStatus(""); }}>Edit draft</button>
              <button onClick={() => download(result.json)}>Save JSON</button>
              <button className="builder-primary" onClick={() => void copy(result.json)}>Copy proposal</button>
            </div>
            <p role="status">{copyStatus}</p>
          </section>
        ) : (
          <section aria-label="Agent draft">
            <h2>1 · Describe the job</h2>
            <div className="builder-templates" role="group" aria-label="Templates">
              {(Object.keys(jobTemplates) as Job[]).map((id) => (
                <button key={id} aria-pressed={draft.job === id}
                  onClick={() => { if (draft.job !== id) change(initialDraft(id, draft.target)); }}>
                  <AgentSignature id={id} size={24} />{jobTemplates[id].title}
                </button>
              ))}
            </div>
            <label>Agent name
              <input value={draft.name} maxLength={64} autoComplete="off"
                onChange={(event) => change({ name: event.target.value })} />
            </label>
            <label>Instructions
              <textarea rows={4} maxLength={2000} value={draft.objective} spellCheck={false}
                placeholder="Describe the sources, questions and desired output…"
                onChange={(event) => change({ objective: event.target.value })} />
            </label>
            <p>Leave out credentials. Choosing another template resets the draft.</p>
            <h2>2 · Scope and timing</h2>
            <div className="builder-fields">
              <label>Build Lane
                <select value={target ? draft.target : ""} onChange={(event) => change({ target: event.target.value })}>
                  <option value="">Select a Lane</option>
                  {targets.map((option) => <option key={option.key} value={option.key}>
                    {option.title} · {pathBasename(option.workspace)} · {option.lane.slice(-8)}
                  </option>)}
                </select>
              </label>
              <label>Relative folder
                <input value={draft.folder} maxLength={180} placeholder=". or docs/research"
                  onChange={(event) => change({ folder: event.target.value })} />
              </label>
              <label>Proposed schedule
                <select value={draft.schedule} onChange={(event) => change({ schedule: event.target.value })}>
                  <option value="manual">On demand</option>
                  <option value="daily">Daily</option>
                  <option value="weekdays">Weekdays</option>
                </select>
              </label>
              <label>Time on this device
                <input type="time" value={draft.time} disabled={draft.schedule === "manual"}
                  onChange={(event) => change({ time: event.target.value })} />
              </label>
              <label>Minutes per Run
                <input type="number" min="1" max="60" value={draft.minutes}
                  onChange={(event) => change({ minutes: event.target.value })} />
              </label>
              <label>Tokens per Run
                <input type="number" min="1" max="100000" value={draft.tokens}
                  onChange={(event) => change({ tokens: event.target.value })} />
              </label>
            </div>
            <h2>3 · Requested reads</h2>
            <div className="builder-fields">
              {(Object.keys(readOptions) as Array<keyof typeof readOptions>).map((read) => (
                <label className="builder-check" key={read}>
                  <input type="checkbox" checked={draft.reads.includes(read)}
                    onChange={(event) => change({ reads: event.target.checked
                      ? [...draft.reads, read] : draft.reads.filter((id) => id !== read) })} />
                  {readOptions[read]}
                </label>
              ))}
            </div>
            <p>Drafts stay in this view only. Export before leaving.</p>
          </section>
        )}
        <section aria-label="Capability preview">
          <header>
            <AgentSignature id={draft.name || draft.job} size={42} />
            <div><h2>{draft.name.trim() || "Unnamed agent"}</h2><p>Read-only proposal</p></div>
          </header>
          <dl>
            <dt>Operator target</dt>
            <dd>{target ? `${target.runtime === "desktop" ? "Local desktop" : "Connected service"} · ${target.title}` : "No Lane selected"}</dd>
            <dt>Folder</dt>
            <dd>{target ? [pathBasename(target.workspace), draft.folder === "." ? "" : draft.folder].filter(Boolean).join("/") : "Choose a workspace first"}</dd>
            <dt>Proposed access</dt>
            <dd>{draft.reads.length ? draft.reads.map((read) => <span key={read}>{readOptions[read]}</span>) : "None"}</dd>
            <dt>Always excluded</dt>
            <dd>Changes, shell, merges, deployment, external messages and durable memory</dd>
            <dt>Limits per Run</dt>
            <dd>{draft.minutes || "—"} min · {draft.tokens || "—"} tokens</dd>
            <dt>Delivery</dt><dd>Private operator review</dd>
          </dl>
          <p>Instructions cannot grant access. Model selection, policy validation and scheduling require separate host support.</p>
          {!approved && <>
            {result.error && <p className="builder-warning" role="status">{result.error}</p>}
            {!targets.length && <p>Open a Build with a workspace first, then return to the builder.</p>}
            {!targets.length && onBrowse && <button onClick={onBrowse}>Browse Lanes</button>}
            <button className="builder-primary" disabled={!result.json}
              onClick={() => { if (result.json) setReviewed(result.json); }}>Review proposal →</button>
          </>}
        </section>
      </div>
    </div>
  );
}
