import type { PanelBaseProps } from "./types";

export interface FilesPanelProps extends PanelBaseProps {
  files: string[];
  query: string;
  /** Matches for `query`. Empty means show every file. */
  hits: string[];
  onQueryChange: (query: string) => void;
  /** Asks the focused Lane to read the file. */
  onOpenFile: (path: string) => void;
}

export function FilesPanel({ files, query, hits, onQueryChange, onOpenFile }: FilesPanelProps) {
  return (
    <>
      <input
        placeholder="Fuzzy open…"
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
        style={{
          width: "100%",
          marginBottom: 8,
          background: "var(--bg)",
          border: "1px solid var(--border)",
          borderRadius: 8,
          padding: "0.4rem",
        }}
      />
      {(hits.length ? hits : files).map((f) => (
        <button
          key={f}
          type="button"
          className="file-item"
          onClick={() => onOpenFile(f)}
        >
          {f}
        </button>
      ))}
    </>
  );
}
