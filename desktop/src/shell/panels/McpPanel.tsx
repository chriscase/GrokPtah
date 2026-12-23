import { api } from "../../lib/api";
import type { PanelBaseProps } from "./types";

type McpTrust = Awaited<ReturnType<typeof api.mcpProjectTrust>>;

export interface McpPanelProps extends PanelBaseProps {
  servers: any[];
  setServers: (servers: any[]) => void;
  doctor: string[];
  setDoctor: (lines: string[]) => void;
  /** Opens the trust dialog for a project the user has not decided on. */
  onAskTrust: (trust: McpTrust) => void;
}

export function McpPanel({ servers, setServers, doctor, setDoctor, onAskTrust }: McpPanelProps) {
  return (
    <>
      <div className="panel-block">
        <strong>Project MCP trust</strong>
        <p style={{ fontSize: 12, color: "var(--muted)", margin: "0.35rem 0" }}>
          Repo-local <code>.mcp.json</code> only runs after you trust this
          project. User-global servers under <code>~/.grokptah</code> are
          unaffected.
        </p>
        <button
          type="button"
          onClick={async () => {
            const t = await api.mcpProjectTrust();
            if (t.has_local_mcp && !t.trusted) {
              await api.mcpSetProjectTrust(true);
            } else if (t.trusted) {
              await api.mcpSetProjectTrust(false);
            } else {
              onAskTrust(t);
            }
            setDoctor(await api.mcpDoctor());
          }}
        >
          Toggle project trust
        </button>
      </div>
      {servers.map((s) => (
        <div key={s.name} className="panel-block">
          <strong>{s.name}</strong> [{s.transport}] {s.status}
          <div>
            <button
              type="button"
              onClick={async () => {
                await api.mcpSetEnabled(s.name, !s.enabled);
                setServers(await api.mcpList());
              }}
            >
              {s.enabled ? "Disable" : "Enable"}
            </button>
          </div>
        </div>
      ))}
      <div className="panel-block">
        <strong>Doctor</strong>
        <pre>{doctor.join("\n")}</pre>
      </div>
    </>
  );
}
