/** Tabs of the right panel, in display order. */
export const RIGHT_TABS = [
  "files",
  "git",
  "mcp",
  "plugins",
  "skills",
  "agents",
  "work",
  "tasks",
  "rules",
] as const;

export type RightTab = (typeof RIGHT_TABS)[number];

/** How the latest load of a panel went. */
export interface PanelLoad {
  loading: boolean;
  /** Raw error text. Show it only under Technical details. */
  error: string | null;
}

export interface PanelBaseProps {
  load: PanelLoad;
  onReload: () => void;
}
