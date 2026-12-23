import { useLayoutEffect, useRef, useState } from "react";
import type { DurableRoutine, RemoteServiceStatus, SessionTab } from "../lib/protocol";
import { queueEntriesFor, type PromptQueueState } from "../lib/promptQueue";
import { displaySessionTitle } from "../lib/sessionTitle";
import { workBoardScopeKey, type WorkBoardScope, type WorkBoardView } from "../lib/workBoardController";
import { commandLaunchEnabled, saveCommandLaunch } from "../lib/commandLaunch";
import { useCommandSnapshot } from "../lib/useCommandSnapshot";
import { AgentBuilder } from "./AgentBuilder";
import { proposalTargets } from "../lib/agentProposal";
import { AgentSignature } from "./AgentSignature";
import { CommandOrbit } from "./CommandOrbit";
import { dateLabel, needsAttention } from "./WorkBoard";
import mark from "../assets/command-mark.svg";
import "../styles/studio-tokens.css";
import "../styles/command-home.css";

export interface CommandHomeProps {
  tabs: SessionTab[];
  activeId: string | null;
  archived: ReadonlySet<string>;
  blockedId?: string;
  queues: PromptQueueState;
  work: WorkBoardView;
  scope: WorkBoardScope;
  laneTitle?: string | null;
  runtime: string;
  service?: RemoteServiceStatus;
  routines?: { items: DurableRoutine[]; busy: boolean; error: string | null };
  onClose: () => void;
  onOpenLane: (tab: SessionTab) => void;
  onStartChat: () => void;
  onOpenPanel: (panel: "agents" | "work" | "tasks" | "routines", id?: string) => void;
  onUtility?: (destination: "browse" | "help" | "settings") => void;
  onRefresh?: () => void;
  /** Browser previews supply their own controls instead of desktop preferences. */
  previewControls?: React.ReactNode;
}

const icons = {
  builder: "M4 12h16M12 4v16",
  home: "M3 3h7v8H3zM14 3h7v4h-7zM14 11h7v10h-7zM3 15h7v6H3z",
  agents: "M12 3l9 5v9l-9 5-9-5V8zM3 8l9 5 9-5M12 13v9M8 5.2l9 5",
  lanes: "M4 4h16v13H9l-5 4zM8 9h8m-8 4h5",
  work: "M9 6h12M9 12h12M9 18h12M3 6l1 1 2-2m-3 7 1 1 2-2m-3 7 1 1 2-2",
  routines: "M4 6h16v15H4zM8 3v6m8-6v6M4 11h16m-12 5h4",
  runs: "M2 12h5l3-9 4 18 3-9h5",
  browse: "M3 6h7l2 3h9v11H3zM3 12h18",
  help: "M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20M9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2m0 3v.1",
  settings: "M3 7h5m4 0h9M3 17h10m4 0h4M8 4h4v6H8zm5 10h4v6h-4z",
  refresh: "M20 4v6h-6M4 20v-6h6M20 10a8 8 0 0 0-15-2m-1 6a8 8 0 0 0 15 2",
  search: "M10 3a7 7 0 1 1 0 14 7 7 0 1 1 0-14m5 12 6 6",
  arrow: "M4 12h16m-6-6 6 6-6 6",
  review: "M12 2 3 6v5q0 7 9 11 9-4 9-11V6zM8 12l3 3 5-6",
};
function Icon({ name }: { name: keyof typeof icons }) {
  return <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none"
    stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <path d={icons[name]} />
  </svg>;
}
const pages = {
  builder: "Build an agent", home: "Command Center", agents: "Agents", lanes: "Desktop Lanes",
  work: "Work queue", routines: "Routines", runs: "Run history",
};
type Page = keyof typeof pages;

function laneStatus(tab: SessionTab, archived: boolean, blocked: boolean) {
  if (archived) return "Archived";
  if (tab.needsPermission) return "Needs input";
  if (blocked) return "Scope unavailable";
  if (tab.workspaceStatus && tab.workspaceStatus !== "ready") return "Check workspace";
  if (tab.activity.phase === "error") return tab.activity.interrupted ? "Interrupted turn" : "Review error";
  if (tab.busy) return "Running";
  return tab.unseen ? "Unread" : "Idle";
}

function State({ value }: { value: string }) {
  const tone = ["active", "running", "enabled"].includes(value.toLowerCase()) ? "active"
    : ["succeeded", "completed"].includes(value.toLowerCase()) ? "success"
    : ["failed", "interrupted", "limit_reached"].includes(value.toLowerCase()) ? "failed"
    : ["awaiting_input", "awaiting_approval", "blocked", "review", "waiting"].includes(value.toLowerCase()) ? "waiting" : "";
  return <span className="command-state" data-tone={tone}>{value.replaceAll("_", " ")}</span>;
}

/** Read-only overview. All approvals and recovery remain with the owning panels. */
export function CommandHome(props: CommandHomeProps) {
  const { tabs, activeId, archived, blockedId, queues, onClose, onStartChat, onOpenLane, onOpenPanel,
    onUtility, work, scope, laneTitle, runtime, service, routines, previewControls } = props;
  const [page, setPage] = useState<Page>("home");
  const builder = page === "builder";
  const [search, setSearch] = useState("");
  const [launch, setLaunch] = useState(() => !previewControls && commandLaunchEnabled());
  const [saveError, setSaveError] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const snapshot = useCommandSnapshot(scope, service);
  useLayoutEffect(() => {
    const node = dialog.current!;
    if (typeof node.showModal === "function") {
      node.showModal();
      return () => node.close();
    }
    const previous = document.activeElement;
    node.setAttribute("open", "");
    node.querySelector("button")?.focus();
    return () => { if (previous instanceof HTMLElement) previous.focus(); };
  }, []);

  const go = (next: Page) => {
    setPage(next);
    setSearch("");
    if (content.current) content.current.scrollTop = 0;
    content.current?.focus();
  };
  const query = search.trim().toLowerCase();
  const match = (...values: (string | undefined | null)[]) =>
    !query || values.some((value) => value?.toLowerCase().includes(query));
  const overview = page === "home" && !query;
  const show = (p: Page) => page === "home" || page === p;
  const running = tabs.filter((tab) => tab.busy && !tab.needsPermission).length;
  const queued = tabs.reduce((count, tab) => count + queueEntriesFor(queues, tab.id).length, 0);
  const lanes = tabs.map((tab) => {
    const status = laneStatus(tab, archived.has(tab.id), blockedId === tab.id);
    const attention = !["Archived", "Running", "Idle", "Unread"].includes(status);
    return { tab, status, attention };
  }).filter(({ tab, status }) => match(tab.title, status, tab.kind, tab.id))
    .sort((a, b) => Number(b.attention) - Number(a.attention));

  // Fence a previous runtime or workspace, including between poll effects.
  const current = work.scopeKey === workBoardScopeKey(scope);
  const disconnected = scope.remote && !scope.remoteConnected;
  const missing = !scope.sessionId || !scope.workspace || (scope.remote && !scope.remoteLanePresent);
  const stale = disconnected || Boolean(work.error) || work.traversal === "expired" || work.traversal === "error";
  const items = current && !missing ? work.items.filter((item) =>
    match(item.objective, item.assignedAgentId, item.workId, item.state.replaceAll("_", " "))) : [];
  const pending = items.filter((item) => needsAttention(item.state));
  const recent = overview ? items.filter((item) => !needsAttention(item.state)).slice(0, 5) : items;
  const workStatus = disconnected ? "Service disconnected. Reconnect in Agents to refresh Work."
    : missing ? "Choose a Lane with a workspace to review Work."
    : !current ? "Loading Work…"
    : stale ? "Work is out of date. Open Work to refresh."
    : work.freshness === "held" || work.traversal === "partial" ? "Showing loaded pages only. Open Work for the full list."
    : null;
  const agents = snapshot.agents.rows.filter((a) => match(a.agentId, a.displayName, a.role, a.state));
  const runs = snapshot.runs.rows.filter((r) => match(r.runId, r.state));
  const schedules = (routines?.items ?? []).filter((r) => match(r.name, r.routineId, r.agentId, r.lifecycle));
  const scopeLabel = !missing ? `${runtime} · ${laneTitle || scope.sessionId}` : runtime;
  const agentHost = service?.connected ? "Connected service" : "Local desktop";
  const noMatch = "No matches in this view.";
  const heading = (target: Page, title: string, count: number, caption?: string) => (
    <header>
      <div><h2>{title} <small>{count}</small></h2>{caption && <p>{caption}</p>}</div>
      {overview && count > 0 && <button onClick={() => go(target)}>View all <Icon name="arrow" /></button>}
    </header>
  );

  return (
    <dialog ref={dialog} role="dialog" aria-modal="true" aria-label="Command Center"
      className="studio-ptah command-home" onCancel={previewControls ? (event) => event.preventDefault() : onClose}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing) return;
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
          event.preventDefault();
          input.current?.focus();
          input.current?.select();
          return;
        }
        if (event.key === "Escape" && search) {
          event.preventDefault();
          setSearch("");
          return;
        }
        const node = event.currentTarget;
        if (typeof node.showModal === "function") return;
        if (event.key === "Escape") onClose();
        if (event.key !== "Tab") return;
        const controls = node.querySelectorAll<HTMLElement>("button:enabled,input:enabled,textarea:enabled,select:enabled");
        const first = controls[0];
        const last = controls[controls.length - 1];
        if (event.target === (event.shiftKey ? first : last)) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        }
      }}>
      <div className="command-bar">
        <span><b>GrokPtah</b> <i>/</i> {pages[page]}</span>
        {previewControls || <>
        <button className="command-back" aria-label="Close Command Center" title="Back to workspace (Esc)" onClick={onClose}>
          Back to workspace <kbd>Esc</kbd>
        </button>
        <button className="command-refresh" aria-label="Refresh dashboard" title="Refresh dashboard" onClick={() => {
          snapshot.refresh();
          props.onRefresh?.();
        }}><Icon name="refresh" /></button>
        <label title="Show Command Center after restoring the workspace">
          <input type="checkbox" checked={launch} onChange={() => {
            const saved = saveCommandLaunch(!launch);
            if (saved) setLaunch(!launch);
            setSaveError(!saved);
          }} /> Open on launch
        </label>
        </>}
      </div>
      <aside className="command-side">
        <div className="command-brand"><img alt="" width="33" height="33" src={mark} /><span>GrokPtah</span></div>
        <button className="builder-primary" aria-label="Build an agent" title="Build an agent"
          aria-current={builder ? "page" : undefined} onClick={() => go("builder")}>
          <Icon name="builder" /><span>Build an agent</span>
        </button>
        <nav aria-label="Dashboard">
          <p>Workspace</p>
          {(Object.keys(pages) as Page[]).filter((id) => id !== "builder").map((id) => (
            <button key={id} aria-current={page === id ? "page" : undefined}
              aria-label={pages[id]} title={pages[id]} onClick={() => go(id)}>
              <Icon name={id} /><span>{pages[id]}</span>
            </button>
          ))}
        </nav>
        {onUtility && <nav aria-label="Desktop tools">
          <p>Resources</p>
          {(["browse", "settings", "help"] as const).map((id) => {
            const name = { browse: "Browse all Lanes", settings: "Settings", help: "Help center" }[id];
            return <button key={id} aria-label={name} title={name} onClick={() => onUtility(id)}>
              <Icon name={id} /><span>{name}</span>
            </button>;
          })}
        </nav>}
        <div className="command-host"><Icon name="agents" /><span>{agentHost}<small>Agent runtime</small></span></div>
      </aside>
      <div className="command-scroll" ref={content} role="region" aria-label={pages[page]} tabIndex={-1}>
        <div className="command-content">
          {saveError && <p role="alert">Launch preference could not be saved on this device.</p>}
          {builder ? (
            <AgentBuilder
              previewOnly={Boolean(previewControls)}
              targets={proposalTargets(scope, tabs, archived, blockedId, laneTitle)}
              currentId={scope.sessionId}
              onBrowse={onUtility ? () => onUtility("browse") : undefined}
            />
          ) : <>
          <div className="command-hero">
            <CommandOrbit />
            <p className="command-eyebrow">{scopeLabel}</p>
            <h1>{pages[page]}</h1>
            {page === "work" ? (
              <p>{!current || missing || stale ? "Work totals unavailable" : (
                <>
                  {items.length} {query ? "matching" : "loaded"} {items.length === 1 ? "item" : "items"}
                  {" · "}{items.filter((item) => item.state === "running").length} running
                  {" · "}{items.filter((item) => item.state === "queued").length} queued
                  {" · "}{pending.length} needing attention
                </>
              )}</p>
            ) : (
              <p>{tabs.length} open {tabs.length === 1 ? "Lane" : "Lanes"} · {running} running · {queued} queued {queued === 1 ? "prompt" : "prompts"}</p>
            )}
            <div className="command-search">
              <Icon name="search" />
              <input ref={input} aria-label="Search dashboard" value={search} type="search"
                placeholder={page === "home" ? "Find agents, work, Lanes or Runs…" : `Search ${pages[page].toLowerCase()}…`}
                onChange={(event) => setSearch(event.target.value)}
                onKeyDown={(event) => {
                  if (event.nativeEvent.isComposing || event.key !== "Enter") return;
                  event.preventDefault();
                  content.current?.querySelector<HTMLButtonElement>("[data-result]:enabled")?.focus();
                }} />
              <kbd>{query ? "Enter ↵" : "Ctrl K"}</kbd>
            </div>
            <div className="command-actions">
              <button onClick={onStartChat}><Icon name="lanes" />{previewControls ? "Sample conversation" : "New local chat"}</button>
              <button onClick={() => onOpenPanel("agents")}><Icon name="agents" />Agents &amp; service</button>
              <button onClick={() => onOpenPanel("tasks")}><Icon name="runs" />Run Inspector</button>
            </div>
          </div>

          {overview && (workStatus || pending.length > 0) && <section aria-label="Needs attention">
            {workStatus && <p className="command-notice">{workStatus}</p>}
            {pending.slice(0, 3).map((item) => (
              <button key={item.workId} className="command-item" disabled={stale}
                onClick={() => onOpenPanel("work", item.workId)}>
                <Icon name="review" />
                <span><strong>{item.objective || item.workId}</strong>
                  <small>{item.assignedAgentId || "Unassigned"} · {item.workId} · Updated {dateLabel(item.updatedAt)}</small></span>
                <State value={item.state} /><Icon name="arrow" />
              </button>
            ))}
            {pending.length > 3 && <button onClick={() => go("work")}>Show all {pending.length} requests</button>}
          </section>}

          {show("agents") && <section aria-label="Agent roster">
            {heading("agents", "Agents", agents.length, agentHost)}
            {agents.length === 0 && <p className="command-notice">{snapshot.agents.message || (query ? noMatch : "Complete a Build turn to create your first persistent Agent.")}</p>}
            <div className="command-grid">
              {agents.slice(0, overview ? 4 : undefined).map((agent) => (
                <button key={agent.agentId} data-result className="command-agent" onClick={() => onOpenPanel("agents", agent.agentId)}>
                  <span><AgentSignature id={agent.agentId} /><strong>{agent.displayName || agent.agentId}</strong></span>
                  <p>{agent.role || agent.agentId}</p>
                  <span><State value={agent.state} /><small>{dateLabel(agent.updatedAt)}</small></span>
                </button>
              ))}
            </div>
          </section>}

          {show("lanes") && <section aria-label="Open desktop Lanes">
            {heading("lanes", "Desktop Lanes", lanes.length)}
            {!lanes.length && <p className="command-notice">{query ? noMatch : "Start a local chat or open a Build from the Lanes sidebar."}</p>}
            <div className="command-grid">
              {lanes.slice(0, overview ? 4 : undefined).map(({ tab, status, attention }) => {
                const count = queueEntriesFor(queues, tab.id).length;
                return <button key={tab.id} data-result className="command-lane"
                  aria-current={tab.id === activeId ? "true" : undefined}
                  data-attention={attention} onClick={() => onOpenLane(tab)}>
                  <State value={status} />
                  <strong>{displaySessionTitle(tab, tabs, 58)}</strong>
                  <small>{tab.kind === "chat" ? "Chat" : "Build"} · {tab.id.slice(-8)}
                    {count > 0 && ` · ${count} queued`}{tab.id === activeId && " · Current"}</small>
                </button>;
              })}
            </div>
          </section>}

          {show("work") && <section aria-label="Durable Work">
            <header><div><h2>{overview ? "Recent work" : "Work Items"}</h2><p>{scopeLabel}</p></div>
              <button onClick={() => onOpenPanel("work")}>Open Work <Icon name="arrow" /></button></header>
            {!overview && workStatus && <p className="command-notice">{workStatus}</p>}
            {!recent.length && !workStatus && <p className="command-notice">{query ? noMatch : pending.length ? "All loaded items need attention." : "No Work Items in this Lane."}</p>}
            {recent.map((item) => <button key={item.workId} className="command-row" data-result
              disabled={stale} onClick={() => onOpenPanel("work", item.workId)}>
              <strong>{item.objective || item.workId}</strong>
              <span>{item.assignedAgentId || "Unassigned"}</span>
              <small>{dateLabel(item.updatedAt)}</small><State value={item.state} /><Icon name="arrow" />
            </button>)}
          </section>}

          <div className={overview ? "command-columns" : ""}>
            {show("routines") && <section aria-label="Lane routines">
              {heading("routines", "Routines", schedules.length, scopeLabel)}
              {!schedules.length && <p className="command-notice">{routines?.error ? "Routines unavailable." :
                routines?.busy ? "Loading routines…" : query ? noMatch : "No routines in this Lane."}</p>}
              {schedules.slice(0, overview ? 4 : undefined).map((routine) =>
                <button key={routine.routineId} className="command-row" data-result disabled={!!routines?.error || disconnected}
                  onClick={() => onOpenPanel("routines", routine.routineId)}>
                  <span><strong>{routine.name}</strong><small>{routine.agentId} · {routine.nextFireAt ? dateLabel(routine.nextFireAt) : routine.trigger.kind}</small></span>
                  <State value={routine.lifecycle} /><Icon name="arrow" />
                </button>)}
            </section>}
            {show("runs") && <section aria-label="Scoped Runs">
              {heading("runs", "Run history", runs.length, scopeLabel)}
              {!runs.length && <p className="command-notice">{snapshot.runs.message || (query ? noMatch : "No recorded Runs in this Lane.")}</p>}
              {runs.slice(0, overview ? 4 : undefined).map((run) =>
                <button key={run.runId} className="command-row" data-result onClick={() => onOpenPanel("tasks", run.runId)}>
                  <span><strong>{run.runId}</strong><small>{dateLabel(run.updatedAt)}</small></span>
                  <State value={run.state} /><Icon name="arrow" />
                </button>)}
            </section>}
          </div>
          </>}
        </div>
      </div>
    </dialog>
  );
}
