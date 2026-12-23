import { api } from "../../lib/api";
import type { PanelBaseProps } from "./types";

export interface PluginsPanelProps extends PanelBaseProps {
  plugins: any[];
  setPlugins: (plugins: any[]) => void;
}

export function PluginsPanel({ plugins, setPlugins }: PluginsPanelProps) {
  return (
    <>
      {plugins.map((p) => (
        <div key={p.id} className="panel-block">
          {p.name} {p.installed ? "✓" : ""}
          {!p.installed && (
            <button
              type="button"
              onClick={async () => {
                await api.pluginInstall(p.id);
                setPlugins(await api.pluginsList());
              }}
            >
              Install
            </button>
          )}
        </div>
      ))}
    </>
  );
}
