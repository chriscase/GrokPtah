import { api } from "../../lib/api";
import { PersistentAgentPanel } from "../../components/PersistentAgentPanel";
import type { ShellController } from "../useShellController";

export function AgentsPanel({ shell }: { shell: ShellController }) {
  const {
    activeLaneId,
    reveal,
    persistentAgentsBusy,
    persistentAgentsError,
    remoteServiceStatus,
    persistentAgents,
    remoteSessions,
    remoteTargetSessionId,
    setRemoteTargetSessionId,
    setExecutionTarget,
    refreshPersistentAgents,
    connectRemoteService,
    disconnectRemoteService,
    createRemoteSession,
    visibleLanes,
    handoffScope,
    openPersistentAgentSession,
    resumePersistentAgent,
  } = shell;

  return (
    <PersistentAgentPanel
      reveal={reveal?.panel === "agents" && reveal.scope === handoffScope ? reveal : null}
      agents={persistentAgents}
      lanes={visibleLanes}
      activeLaneId={activeLaneId}
      busy={persistentAgentsBusy}
      error={persistentAgentsError}
      remoteStatus={remoteServiceStatus}
      onRefresh={() => void refreshPersistentAgents()}
      onOpenSession={(agent) => void openPersistentAgentSession(agent)}
      onInspect={(sessionId) => api.persistentAgentResumePlan(sessionId)}
      onResume={(agent, prompt) => resumePersistentAgent(agent, prompt)}
      onConnectRemote={connectRemoteService}
      onDisconnectRemote={disconnectRemoteService}
      remoteSessions={remoteSessions}
      selectedRemoteSessionId={remoteTargetSessionId}
      onSelectRemoteSession={(sessionId) => {
        setRemoteTargetSessionId(sessionId);
        setExecutionTarget("remote");
      }}
      onCreateRemoteSession={createRemoteSession}
    />
  );
}
