import type { ReactNode } from "react";

export interface UxFrame {
  render: () => ReactNode;
  /**
   * Runs once after the first render, for a state that only a user can reach,
   * such as another tab or an open dialog. Drive it with Testing Library.
   */
  act?: (root: HTMLElement) => void | Promise<void>;
}

/** Frame name (lowercase words joined by hyphens) to what it shows. */
export type UxScene = Record<string, UxFrame>;

export function defineScene(scene: UxScene): UxScene {
  return scene;
}
