import { useEffect, useRef, useState } from "react";
import {
  checkRequest,
  excludedActions,
  initialDraft,
  maxDraftBytes,
  parseDraftFile,
  type Evidence,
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
  previewOnly?: boolean;
  onBrowse?: () => void;
};

// This editor has no bridge client. A proposal is descriptive, never an AgentSpec.
export function AgentBuilder({ targets, currentId, onBrowse, previewOnly = false }: BuilderProps) {
  const [draft, setDraft] = useState(() => initialDraft("brief",
    targets.find((item) => item.lane === currentId)?.key ?? ""));
  const [reviewed, setReviewed] = useState<string | null>(null);
  const [copyStatus, setCopyStatus] = useState("");
  const output = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [candidate, setCandidate] = useState<ProposalDraft>();
  const [reading, setReading] = useState(false);
  const [fileError, setFileError] = useState("");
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

  function readFile(file: File) {
    setCandidate(undefined);
    setFileError("");
    if (!file.size || file.size > maxDraftBytes) {
      setFileError("Choose a nonempty JSON file of at most 16 KiB.");
      return;
    }
    const reader = new FileReader();
    setReading(true);
    reader.onloadend = () => {
      setReading(false);
      try {
        if (reader.result instanceof ArrayBuffer) {
          const text = new TextDecoder("utf-8", { fatal: true }).decode(reader.result);
          const incoming = parseDraftFile(text);
          if (incoming) {
            setCandidate(incoming);
            return;
          }
        }
      } catch {
        // File and decoder errors may include paths or pasted secrets.
      }
      setFileError("Import refused. Check the JSON format, limits and possible credentials. The draft is unchanged.");
    };
    reader.readAsArrayBuffer(file);
  }

  useEffect(() => {
    if (draft.target && !target) {
      setDraft((current) => ({ ...current, target: "" }));
      setReviewed(null);
    }
  }, [draft.target, target]);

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
      <div className="builder-title">
        <h1 ref={heading} tabIndex={-1}>{approved ? "Review agent proposal" : "Build an agent"}</h1>
        {!approved && !previewOnly && <>
          <input ref={picker} hidden type="file" aria-label="Choose draft or evidence JSON"
            accept=".json,application/json" onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) readFile(file);
            }} />
          <button type="button" disabled={reading} onClick={() => picker.current?.click()}>
            {reading ? "Reading…" : "Import JSON"}
          </button>
        </>}
      </div>
      {previewOnly ? (
        <p>Try a read-only proposal in a sample workspace. Use fictional text only. Leaving this view clears the draft.</p>
      ) : (
        <p>Plan a job for one workspace. This desktop can export a proposal for review.
          It cannot create or activate an Agent from this form.</p>
      )}
      {!approved && !previewOnly && <p className="builder-file-help">Import a disabled proposal or ContextDesk evidence file · UTF-8 · 16 KiB max</p>}
      {fileError && <p role="alert" className="builder-file-error">{fileError}</p>}
      {candidate && <div className="builder-import" role="region" aria-label="Confirm import">
        <strong>{candidate.evidence ? "Evidence · " + candidate.evidence.caseRef : "Proposal · " + candidate.name}</strong>
        <p>Replace this draft? Review the imported text and select a new Build Lane.
          {candidate.evidence && " Choose read requests independently. Evidence grants no access."}</p>
        <div className="builder-actions">
          <button className="builder-primary" onClick={() => {
            setDraft(candidate);
            setCandidate(undefined);
            setCopyStatus("");
            setReviewed(null);
            heading.current?.focus();
          }}>Use as draft</button>
          <button onClick={() => setCandidate(undefined)}>Cancel import</button>
        </div>
      </div>}
      <div className="builder-layout">
        {approved && result.json ? (
          <section aria-label="Review proposal">
            <h2>Disabled proposal <small>JSON · v{result.proposal?.version}</small></h2>
            {draft.evidence && <EvidenceCard evidence={draft.evidence} />}
            {previewOnly
              ? <p>Browser preview only. No agent will run. File and clipboard actions are unavailable here.</p>
              : <p>Check the instructions for sensitive information before sharing. The export identifies the Lane and relative folder.</p>}
            <textarea readOnly ref={output} aria-label="Proposal JSON" value={result.json} rows={18} />
            <div className="builder-actions">
              <button onClick={() => { setReviewed(null); setCopyStatus(""); }}>Edit draft</button>
              {!previewOnly && <>
                <button onClick={() => download(result.json)}>Save JSON</button>
                <button className="builder-primary" onClick={() => void copy(result.json)}>Copy proposal</button>
              </>}
            </div>
            <p role="status">{copyStatus}</p>
          </section>
        ) : (
          <section aria-label="Agent draft">
            <h2>1 · Describe the job</h2>
            {draft.evidence ? <EvidenceCard evidence={draft.evidence}
              onRemove={() => change({ evidence: undefined })} /> : (
            <div className="builder-templates" role="group" aria-label="Templates">
              {(Object.keys(jobTemplates) as Job[]).map((id) => (
                <button key={id} aria-pressed={draft.job === id}
                  onClick={() => { if (draft.job !== id) change(initialDraft(id, draft.target)); }}>
                  <AgentSignature id={id} size={24} />{jobTemplates[id].title}
                </button>
              ))}
            </div>)}
            <label>Agent name
              <input value={draft.name} maxLength={64} autoComplete="off"
                onChange={(event) => change({ name: event.target.value })} />
            </label>
            <label>Instructions
              <textarea rows={4} maxLength={2000} value={draft.objective} spellCheck={false}
                placeholder="Describe the sources, questions and desired output…"
                onChange={(event) => change({ objective: event.target.value })} />
            </label>
            <p>Leave out credentials. {draft.evidence ? "Describe the job in your own words." : "Choosing another template resets the draft."}</p>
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
              <label>Time · {draft.timeZone}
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
            <RequestCheck draft={draft} targets={targets} />
            {!previewOnly && <p>Drafts stay in this view only. Export before leaving.</p>}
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
            <dt>Timing</dt>
            <dd>{draft.schedule === "manual" ? "On demand" :
              [draft.schedule === "daily" ? "Daily" : "Weekdays", draft.time, draft.timeZone].join(" · ")}</dd>
            <dt>Delivery</dt><dd>Private operator review</dd>
          </dl>
          <p>Instructions cannot grant access. Model selection, policy validation and scheduling require separate host support.</p>
          {!approved && <>
            {result.error && <p className="builder-warning" role="status">{result.error}</p>}
            {!targets.length && <p>Open a Build with a workspace first, then return to the builder.</p>}
            {!targets.length && onBrowse && <button onClick={onBrowse}>Browse Lanes</button>}
            <button className="builder-primary" disabled={!result.json || reading || !!candidate}
              onClick={() => { if (result.json) setReviewed(result.json); }}>Review proposal →</button>
          </>}
        </section>
      </div>
    </div>
  );
}

function EvidenceCard({ evidence, onRemove }: { evidence: Evidence; onRemove?: () => void }) {
  return (
    <div className="builder-evidence" role="region" aria-label="Imported evidence">
      <strong>{evidence.caseRef} · Unverified context</strong>
      <p>Review this summary before export. It stays separate from instructions and cannot grant access.</p>
      <dl>
        <dt>Question</dt><dd>{evidence.question}</dd>
        <dt>Observation</dt><dd>{evidence.observation}</dd>
        <dt>Uncertainty</dt><dd>{evidence.uncertainty}</dd>
        <dt>Expected check</dt><dd>{evidence.expectedCheck}</dd>
        <dt>Request ID</dt><dd>{evidence.requestId}</dd>
      </dl>
      {onRemove && <button onClick={onRemove}>Remove evidence</button>}
    </div>
  );
}

function RequestCheck({ draft, targets }: { draft: ProposalDraft; targets: ProposalTarget[] }) {
  const [action, setAction] = useState<string>(draft.reads[0] ?? "notes");
  const [minutes, setMinutes] = useState("5");
  const [tokens, setTokens] = useState("2000");
  const excluded = excludedActions.includes(action);
  return (
    <div className="builder-checker" role="region" aria-label="Check sample request">
      <h2>4 · Check a sample request</h2>
      <p>Local comparison only. No files, tools or models are accessed.</p>
      <label>Sample action
        <select value={action} onChange={(event) => setAction(event.target.value)}>
          <optgroup label="Read requests">
            {Object.entries(readOptions).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
          </optgroup>
          <optgroup label="Always excluded">
            {excludedActions.map((item) => <option key={item} value={item}>{item}</option>)}
          </optgroup>
        </select>
      </label>
      <div className="builder-fields">
        <label>Sample minutes
          <input type="number" value={minutes} disabled={excluded} min="1"
            onChange={(event) => setMinutes(event.target.value)} />
        </label>
        <label>Sample tokens
          <input type="number" value={tokens} disabled={excluded} min="1"
            onChange={(event) => setTokens(event.target.value)} />
        </label>
      </div>
      <output>{checkRequest(draft, targets, action, Number(minutes), Number(tokens))}</output>
    </div>
  );
}
