import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type {
  PersistentAgent,
  PersistentAgentResumePlan,
  LaneSummary,
  RemoteSessionTarget,
  RemoteServiceStatus,
} from "../lib/protocol";
import { api } from "../lib/api";
import { StateCard } from "./StateCard";

import { AgentSignature } from "./AgentSignature";
import { usePanelReveal, type PanelReveal } from "./usePanelReveal";
import "../styles/studio-tokens.css";
import "../styles/operator.css";

export type PersistentAgentPanelProps = {
  reveal?: PanelReveal | null;
  agents: PersistentAgent[];
  lanes?: LaneSummary[];
  activeLaneId: string | null;
  busy?: boolean;
  error?: string | null;
  onRefresh: () => void;
  onOpenSession: (agent: PersistentAgent) => void;
  onInspect: (sessionId: string) => Promise<PersistentAgentResumePlan>;
  onResume: (agent: PersistentAgent, prompt: string) => Promise<string>;
  remoteStatus?: RemoteServiceStatus;
  onConnectRemote?: (baseUrl: string, token: string) => Promise<void>;
  onDisconnectRemote?: () => Promise<void>;
  remoteSessions?: RemoteSessionTarget[];
  selectedRemoteSessionId?: string | null;
  onSelectRemoteSession?: (sessionId: string) => void;
  onCreateRemoteSession?: (workspace: string, title?: string) => Promise<RemoteSessionTarget>;
};

function timeLabel(value: string): string {
  const time = new Date(value).getTime();
  if (!Number.isFinite(time)) return "Unknown time";
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(time);
}

function stateLabel(state: PersistentAgent["state"]): string {
  return state.replaceAll("_", " ");
}

function canResume(agent: PersistentAgent): boolean {
  return agent.state === "waiting" || agent.state === "interrupted" || agent.state === "failed";
}

function ServiceControls({
  agents,
  onConnectRemote,
  onDisconnectRemote,
  remoteStatus = { connected: false },
  onRefresh,
  remoteSessions = [],
  selectedRemoteSessionId,
  onSelectRemoteSession,
  onCreateRemoteSession,
}: PersistentAgentPanelProps) {
  const [remoteUrl, setRemoteUrl] = useState("http://127.0.0.1:39200");
  const [remoteToken, setRemoteToken] = useState("");
  const [remoteBusy, setRemoteBusy] = useState(false);
  const [remoteError, setRemoteError] = useState<string | null>(null);
  const [remoteWorkspace, setRemoteWorkspace] = useState("");
  const [remoteTitle, setRemoteTitle] = useState("");
  const [remoteSessionBusy, setRemoteSessionBusy] = useState(false);

  async function connectRemote() {
    if (!onConnectRemote || !remoteUrl.trim() || !remoteToken.trim()) return;
    setRemoteBusy(true);
    setRemoteError(null);
    try {
      await onConnectRemote(remoteUrl.trim(), remoteToken);
      setRemoteToken("");
      onRefresh();
    } catch {
      setRemoteError("Check the URL, token and service status.");
    } finally {
      setRemoteBusy(false);
    }
  }

  async function disconnectRemote() {
    if (!onDisconnectRemote) return;
    setRemoteBusy(true);
    setRemoteError(null);
    try {
      await onDisconnectRemote();
      onRefresh();
    } catch (disconnectError) {
      setRemoteError(String(disconnectError));
    } finally {
      setRemoteBusy(false);
    }
  }

  return (
    <details className="op-card" open={agents.length === 0}>
      <summary>{remoteStatus.connected ? "Connected service" : "Connect a service"}</summary>
      {onConnectRemote && (
        <div className="op-service">
          <div className="op-muted">
            {remoteStatus.connected
              ? `${remoteStatus.runtimeTarget === "local_service" ? "Local" : "Hosted"} service connected${remoteStatus.baseUrl ? ` · ${remoteStatus.baseUrl}` : ""}`
              : remoteStatus.connectionState === "error"
                ? "Remote service unavailable · cached Lanes are marked unavailable"
                : "No remote service connected"}
          </div>
          {remoteStatus.connected ? (
            <button type="button" onClick={() => void disconnectRemote()} disabled={remoteBusy}>
              {remoteBusy ? "Disconnecting…" : "Disconnect remote service"}
            </button>
          ) : (
            <>
              <input
                aria-label="Remote service URL"
                value={remoteUrl}
                onChange={(event) => setRemoteUrl(event.target.value)}
                placeholder="https://service.example/mcp"
              />
              <input
                aria-label="Remote service token"
                type="password"
                autoComplete="off"
                value={remoteToken}
                onChange={(event) => setRemoteToken(event.target.value)}
                placeholder="Bearer token (memory only)"
              />
              <button
                type="button"
                onClick={() => void connectRemote()}
                disabled={remoteBusy || !remoteUrl.trim() || !remoteToken.trim()}
              >
                {remoteBusy ? "Connecting…" : "Connect remote service"}
              </button>
              <div className="op-muted">
                The token is held in backend memory and is never displayed or persisted by GrokPtah.
              </div>
            </>
          )}
          {remoteError && <div role="alert">Remote connection failed: {remoteError}</div>}
          {remoteStatus.connected && onSelectRemoteSession && onCreateRemoteSession && (
            <div className="op-service">
              <strong>Remote execution target</strong>
              <select
                aria-label="Remote execution session"
                value={selectedRemoteSessionId ?? ""}
                onChange={(event) => onSelectRemoteSession(event.target.value)}
                disabled={remoteSessionBusy}
              >
                <option value="" disabled>
                  {remoteSessions.length === 0
                    ? "Create a service session"
                    : "Choose a service session"}
                </option>
                {remoteSessions.map((session) => (
                  <option key={session.sessionId} value={session.sessionId}>
                    {session.title || session.workspace} {session.busy ? "· busy" : ""}
                  </option>
                ))}
              </select>
              <input
                aria-label="Remote session workspace"
                value={remoteWorkspace}
                onChange={(event) => setRemoteWorkspace(event.target.value)}
                placeholder="Allowlisted workspace path"
                disabled={remoteSessionBusy}
              />
              <input
                aria-label="Remote session title"
                value={remoteTitle}
                onChange={(event) => setRemoteTitle(event.target.value)}
                placeholder="Session title (optional)"
                disabled={remoteSessionBusy}
              />
              <button
                type="button"
                disabled={remoteSessionBusy || !remoteWorkspace.trim()}
                onClick={() => {
                  setRemoteSessionBusy(true);
                  setRemoteError(null);
                  void onCreateRemoteSession(
                    remoteWorkspace.trim(),
                    remoteTitle.trim() || undefined,
                  )
                    .then((session) => {
                      onSelectRemoteSession(session.sessionId);
                      setRemoteWorkspace("");
                      setRemoteTitle("");
                    })
                    .catch((createError) =>
                      setRemoteError(`Remote session failed: ${String(createError)}`),
                    )
                    .finally(() => setRemoteSessionBusy(false));
                }}
              >
                {remoteSessionBusy ? "Creating…" : "Create remote session"}
              </button>
              <div className="op-muted">
                The workspace must already be allowlisted by the service.
              </div>
            </div>
          )}
        </div>
      )}
    </details>
  );
}

function nameOf(agent: PersistentAgent, remote: boolean) {
  return agent.displayName || (!remote && agent.spec?.displayName) || agent.agentId;
}

function revision(agent: PersistentAgent) {
  return agent.agentSpecRevision ?? agent.spec?.revision;
}

function isCoordinator(agent: PersistentAgent) {
  return agent.schemaVersion === "grokptah.coordinator.agent.v1";
}

function matchesPlan(agent: PersistentAgent, plan: PersistentAgentResumePlan) {
  const { checkpoint, parentRunId } = plan;
  // The coordinator redacts historical Lane associations and verifies those
  // itself. Locally, checkpoints may refer to an agent's detached Lane.
  const laneMatches =
    isCoordinator(agent) ||
    (agent.laneAssociations?.length
      ? agent.laneAssociations.some((link) => link.laneId === checkpoint.sessionId)
      : agent.sessionId === checkpoint.sessionId || agent.laneIds?.includes(checkpoint.sessionId));
  return (
    !!laneMatches &&
    agent.agentId === plan.agent.agentId &&
    agent.agentId === checkpoint.agentId &&
    agent.sessionId === plan.agent.sessionId &&
    agent.latestCheckpointId === checkpoint.checkpointId &&
    plan.agent.latestCheckpointId === checkpoint.checkpointId &&
    checkpoint.runId === parentRunId &&
    revision(agent) === revision(plan.agent)
  );
}

function AgentDetail({ agent, host }: { agent: PersistentAgent; host: PersistentAgentPanelProps }) {
  const {
    lanes = [],
    activeLaneId,
    onResume,
    onInspect,
    onOpenSession,
    onRefresh,
    remoteStatus,
    busy,
  } = host;
  const remote = !!remoteStatus?.connected || isCoordinator(agent);
  const spec = remote ? undefined : agent.spec;
  const managed = spec?.managedExecution;
  const enabled = !!managed?.enabled;
  const [plan, setPlan] = useState<PersistentAgentResumePlan>();
  const [prompt, setPrompt] = useState("");
  const [pending, setPending] = useState<"inspect" | "resume" | "policy" | null>(null);
  const [error, setError] = useState("");
  const [result, setResult] = useState("");
  const [reviewPolicy, setReviewPolicy] = useState(false);
  const blocked =
    !!pending ||
    busy ||
    (remote &&
      (!remoteStatus?.connected ||
        (!!remoteStatus.connectionState && remoteStatus.connectionState !== "connected")));
  const owned = lanes.filter((l) => l.agent_id === agent.agentId);
  const name = nameOf(agent, remote);
  const bounds = spec?.defaultRunBounds;
  // This component is keyed by runtime, identity, session, checkpoint and
  // revision. A preflight for an earlier selection must never start a write.
  const current = useRef(false);
  useLayoutEffect(() => {
    current.current = true;
    return () => {
      current.current = false;
    };
  }, []);

  async function inspect() {
    setPending("inspect");
    setError("");
    setResult("");
    setPlan(undefined);
    try {
      const next = await onInspect(agent.sessionId);
      if (!matchesPlan(agent, next)) {
        setError("The checkpoint or policy has changed. Refresh the roster and inspect again.");
        return;
      }
      setPlan(next);
    } catch (e) {
      setError(String(e));
    } finally {
      setPending(null);
    }
  }

  const resumeAllowed =
    plan && matchesPlan(agent, plan) && canResume(agent) && canResume(plan.agent);
  async function resume() {
    if (!resumeAllowed || !prompt.trim() || blocked) return;
    if (
      !window.confirm(
        `Resume ${name} (${agent.agentId}) on ${remote ? remoteStatus?.baseUrl || "the connected service" : "this desktop"} from checkpoint ${plan.checkpoint.checkpointId}?`,
      )
    )
      return;
    setPending("resume");
    setError("");
    try {
      setResult(await onResume(agent, prompt.trim()));
      setPrompt("");
      onRefresh();
    } catch (e) {
      setError("Resume failed: " + String(e));
    } finally {
      setPlan(undefined);
      setPending(null);
    }
  }

  async function changePolicy() {
    if (remote || blocked || !reviewPolicy) return;
    setPending("policy");
    setError("");
    try {
      const latest = await api.persistentAgentGet(agent.agentId);
      if (!current.current) return;
      if (
        !latest ||
        isCoordinator(latest) ||
        latest.agentId !== agent.agentId ||
        latest.sessionId !== agent.sessionId ||
        revision(latest) !== revision(agent) ||
        !!latest.spec?.managedExecution?.enabled !== enabled
      ) {
        throw Error("The target or policy changed. Refresh and review again.");
      }
      const updated = await api.persistentAgentSetManagedExecution(agent.agentId, !enabled);
      if (!current.current) return;
      if (
        !updated ||
        updated.agentId !== agent.agentId ||
        updated.sessionId !== agent.sessionId ||
        updated.spec?.managedExecution?.enabled !== !enabled
      ) {
        throw Error("Could not verify this policy change. Refresh the roster.");
      }
      setPlan(undefined);
      setReviewPolicy(false);
      onRefresh();
    } catch (e) {
      setError(String(e));
    } finally {
      setPending(null);
    }
  }

  return (
    <>
      <div className="op-line">
        <strong>{name}</strong>
        <span className="op-badge" data-state={agent.state}>
          {stateLabel(agent.state)}
        </span>
      </div>
      <dl className="op-properties">
        <dt>Identity</dt>
        <dd>{agent.agentId}</dd>
        <dt>Runtime</dt>
        <dd>{remote ? remoteStatus?.baseUrl || "Service" : "Local desktop"}</dd>
        {!remote && (
          <>
            <dt>Workspace</dt>
            <dd>{agent.workspace || "Unavailable"}</dd>
            <dt>Model</dt>
            <dd>{spec?.model.modelId || agent.model || "Unavailable"}</dd>
          </>
        )}
        <dt>{agent.currentRunId ? "Current run" : "Last run"}</dt>
        <dd>{agent.currentRunId || agent.lastRunId || "No run recorded"}</dd>
        <dt>Updated</dt>
        <dd>{timeLabel(agent.updatedAt)}</dd>
        <dt>Checkpoint</dt>
        <dd>{agent.latestCheckpointId || "None yet"}</dd>
      </dl>
      {remote && (
        <p className="op-muted">
          Coordinator view · Workspace and model details stay on the service.
        </p>
      )}
      {!remote && owned.length > 0 && (
        <details>
          <summary>Owned Lanes · {owned.length}</summary>
          {owned.map((lane) => (
            <p key={lane.id}>
              {lane.title} ·{" "}
              {lane.archived ? "Archived" : lane.id === activeLaneId ? "Current" : "Active"}
            </p>
          ))}
        </details>
      )}
      {spec && bounds && (
        <details>
          <summary>Policy & limits · revision {spec.revision}</summary>
          <dl className="op-properties">
            <dt>Sandbox</dt>
            <dd>{spec.authority.sandboxProfile}</dd>
            <dt>Prompts</dt>
            <dd>{bounds.maxPromptBytes.toLocaleString()} bytes</dd>
            <dt>Approval</dt>
            <dd>{spec.authority.bypassPermissions ? "Bypassed" : "Tool rules apply"}</dd>
            <dt>Computer use</dt>
            <dd>{spec.authority.computerUseAllowed ? "Allowed" : "Disabled"}</dd>
            <dt>Rounds</dt>
            <dd>{bounds.maxRounds}</dd>
            <dt>Duration</dt>
            <dd>{bounds.maxDurationMs / 1000} seconds</dd>
            <dt>Tokens</dt>
            <dd>{bounds.maxTotalTokens?.toLocaleString() ?? "No agent limit"}</dd>
            <dt>Tools</dt>
            <dd>{spec.authority.allowedTools.join(", ") || "None listed"}</dd>
            <dt>MCP</dt>
            <dd>{spec.authority.allowedMcpServers.join(", ") || "None listed"}</dd>
            <dt>Auto-allowed</dt>
            <dd>{spec.authority.autoAllowedTools.join(", ") || "None listed"}</dd>
            <dt>Allow rules</dt>
            <dd>{spec.authority.allowRules.join(", ") || "None listed"}</dd>
            <dt>Denied</dt>
            <dd>{spec.authority.denyRules.join(", ") || "No agent rules"}</dd>
          </dl>
        </details>
      )}
      {!remote && (
        <div className="op-policy">
          <div className="op-line">
            <span>Managed execution · {enabled ? "On" : "Off"}</span>
            <button
              type="button"
              disabled={blocked}
              aria-expanded={reviewPolicy}
              onClick={() => setReviewPolicy(!reviewPolicy)}
            >
              {reviewPolicy ? "Cancel" : enabled ? "Disable" : "Enable"}
            </button>
          </div>
          {reviewPolicy && (
            <div className="op-caution">
              <p>
                {enabled
                  ? "Stop automatic admission of new work. Existing attempts continue."
                  : "The runtime may start eligible work while you are away."}
              </p>
              {!enabled && (
                <p>
                  Work kinds: {managed?.allowedWorkKinds?.join(", ") || "All"}. Routines:{" "}
                  {managed?.allowedSourceRoutineIds?.join(", ") || "All"}.{" "}
                  {managed?.requiresApprovalBeforeExecution
                    ? "Starts require approval."
                    : "Starts can proceed without approval."}
                </p>
              )}
              {!enabled && spec?.authority.bypassPermissions && (
                <p>Enabling managed execution turns off permission bypass.</p>
              )}
              {!enabled && spec?.authority.computerUseAllowed && (
                <p>Turn off computer use before enabling managed execution.</p>
              )}
              <button
                type="button"
                disabled={blocked || (!enabled && spec?.authority.computerUseAllowed)}
                onClick={() => void changePolicy()}
              >
                Confirm {enabled ? "disable" : "enable"}
              </button>
            </div>
          )}
        </div>
      )}
      <div className="op-actions">
        {!remote && agent.sessionId !== activeLaneId && (
          <button type="button" disabled={blocked} onClick={() => onOpenSession(agent)}>
            Open session
          </button>
        )}
        <button
          type="button"
          className="op-primary"
          disabled={blocked || !agent.latestCheckpointId}
          onClick={() => void inspect()}
        >
          {pending === "inspect" ? "Inspecting…" : "Inspect checkpoint"}
        </button>
      </div>
      {plan && (
        <section className="agent-checkpoint">
          <p>
            Checkpoint {plan.checkpoint.ordinal} · {plan.checkpoint.reason.replaceAll("_", " ")} ·
            parent run {plan.parentRunId}
          </p>
          <pre>{plan.checkpoint.contextSummary}</pre>
          <textarea
            aria-label={`Resume prompt for ${agent.agentId}`}
            placeholder="Instructions for the next run…"
            rows={3}
            value={prompt}
            disabled={blocked}
            onChange={(event) => setPrompt(event.target.value)}
          />
          <button
            type="button"
            disabled={blocked || !resumeAllowed || !prompt.trim()}
            onClick={() => void resume()}
          >
            {pending === "resume" ? "Resuming…" : "Resume agent"}
          </button>
        </section>
      )}
      {result && <pre role="status">{result}</pre>}
      {error && <p role="alert">{error}</p>}
    </>
  );
}

export function PersistentAgentPanel(props: PersistentAgentPanelProps) {
  const { agents, error, busy, onRefresh, remoteStatus, reveal } = props;
  const remote = !!remoteStatus?.connected;
  const source = remote ? (remoteStatus?.baseUrl ?? "remote") : "desktop";
  const [query, setQuery] = useState("");
  const [choice, setChoice] = useState<string | null>(null);
  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    return agents
      .filter((agent) =>
        [
          nameOf(agent, remote),
          agent.agentId,
          agent.role,
          remote ? "" : agent.spec?.role,
          agent.state,
        ]
          .join(" ")
          .toLowerCase()
          .includes(term),
      )
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  }, [agents, query, remote]);
  const current = choice === null ? visible[0] : visible.find((agent) => agent.agentId === choice);
  const target = usePanelReveal(reveal, error ? undefined : current?.agentId, (id) => {
    setQuery("");
    setChoice(id);
  });
  return (
    <section
      className="studio-ptah gp-operator persistent-agent-panel"
      role="region"
      aria-label="Persistent agents"
    >
      <div className="op-line">
        <h2>
          Agents <span>{agents.length}</span>
        </h2>
        <button type="button" disabled={busy} onClick={onRefresh}>
          {busy ? "Refreshing…" : "Refresh"}
        </button>
      </div>
      <p className="op-caption">{remote ? "Service" : "Local desktop"} · Persistent agents</p>
      {error ? (
        <StateCard
          variant="error"
          title="Persistent Agents could not be refreshed"
          description="Refresh before inspecting checkpoints or changing policies."
          actionLabel="Refresh"
          onAction={onRefresh}
          technicalDetail={error}
        />
      ) : !agents.length ? (
        <StateCard
          variant={busy ? "loading" : "empty"}
          title={busy ? "Loading agents" : "No durable Agents yet"}
          description={
            busy ? "Reading identities…" : "Complete a Build turn to create an identity."
          }
        />
      ) : (
        <>
          <input
            type="search"
            aria-label="Find agents"
            value={query}
            placeholder="Find by name, role or state…"
            onChange={(event) => {
              setQuery(event.target.value);
              setChoice(null);
            }}
          />
          <div className="op-roster" role="group" aria-label="Agent roster">
            {visible.map((agent) => {
              const count = agent.laneIds?.length ?? (agent.sessionId ? 1 : 0);
              return (
                <button
                  type="button"
                  key={agent.agentId}
                  aria-pressed={current?.agentId === agent.agentId}
                  onClick={() => setChoice(agent.agentId)}
                >
                  <AgentSignature id={agent.agentId} />
                  <span>
                    <strong>{nameOf(agent, remote)}</strong>
                    <small>
                      {agent.role || (!remote && agent.spec?.role) || "Build agent"} ·{" "}
                      <span style={{ whiteSpace: "nowrap" }}>
                        {count} {count === 1 ? "Lane" : "Lanes"}
                      </span>
                    </small>
                  </span>
                  <span className="op-badge" data-state={agent.state}>
                    {stateLabel(agent.state)}
                  </span>
                </button>
              );
            })}
          </div>
          {current ? (
            <article
              ref={target}
              tabIndex={-1}
              data-agent-id={current.agentId}
              aria-label="Agent details"
              className="op-card persistent-agent-card is-selected"
            >
              <AgentDetail
                agent={current}
                host={props}
                key={JSON.stringify([
                  source,
                  current.agentId,
                  current.sessionId,
                  current.latestCheckpointId,
                  revision(current),
                ])}
              />
            </article>
          ) : (
            <p role="status">
              {visible.length
                ? "The selected agent is unavailable. Choose another agent."
                : "No matching agents."}
            </p>
          )}
        </>
      )}
      {props.onConnectRemote && <ServiceControls {...props} key={source} />}
    </section>
  );
}
