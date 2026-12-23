export type WorkspaceKind = "none" | "project" | "scratch" | "worktree";

export interface WorkspaceDisplay {
  kind: WorkspaceKind;
  label: string;
  detail: string | null;
  technicalPath: string | null;
}

const genericFolders = new Set(["src", "app", "repo", "workspace", "code"]);

export function describeWorkspace(path: string | null | undefined): WorkspaceDisplay {
  if (!path?.trim()) {
    return { kind: "none", label: "No workspace selected", detail: null, technicalPath: null };
  }

  // The Lane may be on a different OS. Normalize only for display decisions.
  const normalized = path.replace(/[/\\]+/g, "/");
  if (
    /^\/(?:private\/)?(?:tmp|var\/folders)(?:\/|$)/.test(normalized) ||
    /(?:^|\/)AppData\/Local\/Temp(?:\/|$)/i.test(normalized) ||
    /(?:^|\/)(?:\.tmp|tmp\.)/.test(normalized)
  ) {
    return { kind: "scratch", label: "Scratch workspace", detail: null, technicalPath: path };
  }

  // Exclude drive and home prefixes from both the project name and its parent.
  const folders = normalized
    .replace(/^[a-z]:\//i, "/")
    .replace(/^(?:~|\/(?:Users|home)\/[^/]+)(?:\/|$)/i, "")
    .split("/")
    .filter(Boolean);
  const worktree = folders.findIndex(
    (folder, i) =>
      folder === ".grokptah" && folders[i + 1] === "worktrees" && i + 2 < folders.length,
  );
  if (worktree >= 0) {
    return {
      kind: "worktree",
      label: folders[worktree - 1] ?? "Workspace",
      detail: "Isolated worktree",
      technicalPath: path,
    };
  }

  const label = folders[folders.length - 1] ?? "Workspace";
  const parent = folders[folders.length - 2];
  return {
    kind: "project",
    label,
    detail: parent && genericFolders.has(label.toLowerCase()) ? parent : null,
    technicalPath: path,
  };
}

export function workspaceDisplayName(path?: string | null): string {
  return describeWorkspace(path).label;
}
