import type { PanelBaseProps } from "./types";

export interface RulesPanelProps extends PanelBaseProps {
  rules: string[];
}

export function RulesPanel({ rules }: RulesPanelProps) {
  return (
    <div className="panel-block">
      <strong>Project rules</strong>
      <ul>
        {rules.map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ul>
      {rules.length === 0 && <span style={{ color: "var(--muted)" }}>(none found)</span>}
    </div>
  );
}
