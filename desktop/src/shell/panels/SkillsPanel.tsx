import { api } from "../../lib/api";
import type { PanelBaseProps } from "./types";

export interface SkillsPanelProps extends PanelBaseProps {
  skills: any[];
  /** Null until the user loads the hooks config. */
  hooksPreview: string | null;
  setHooksPreview: (preview: string) => void;
}

export function SkillsPanel({ skills, hooksPreview, setHooksPreview }: SkillsPanelProps) {
  return (
    <>
      {skills.map((s) => (
        <div key={s.id} className="panel-block">
          <strong>{s.name}</strong>
          <div style={{ color: "var(--muted)" }}>{s.description}</div>
        </div>
      ))}
      <div className="panel-block">
        <strong>Hooks config</strong>
        <pre>{hooksPreview ?? "Click Load hooks"}</pre>
        <button
          type="button"
          onClick={async () => {
            setHooksPreview(await api.hooksConfig());
          }}
        >
          Load hooks
        </button>
      </div>
    </>
  );
}
