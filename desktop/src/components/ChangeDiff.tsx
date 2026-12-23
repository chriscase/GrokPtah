import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { parsePatch, splitPatch, type PatchLine } from "../lib/changeDiff";
import "../styles/change-review.css";

const PAGE_SIZE = 250;

function Cell({ line, side }: { line?: PatchLine; side?: "before" | "after" }) {
  return (
    <span
      className={
        "cr-row cr-" + (line?.kind ?? "blank") + (line?.text.startsWith("@@ ") ? " cr-hunk" : "")
      }
    >
      {side !== "after" && (
        <span aria-hidden="true" className="cr-num">
          {line?.before}
        </span>
      )}
      {side !== "before" && (
        <span aria-hidden="true" className="cr-num">
          {line?.after}
        </span>
      )}
      <code dir="ltr">{line?.text}</code>
    </span>
  );
}

function FullReview({ children, close }: { children: React.ReactNode; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const node = dialog.current!;
    if (node.showModal) node.showModal();
    else node.open = true;
    return () => node.close?.();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="gp-operator studio-ptah cr-full"
      aria-label="Expanded patch review"
      onKeyDown={(e) => e.stopPropagation()}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      {children}
    </dialog>
  );
}

export function ChangeDiff({
  text,
  files = [],
  truncated = false,
  digest,
}: {
  text: string;
  files?: string[];
  truncated?: boolean;
  digest?: string | null;
}) {
  const parsed = useMemo(() => parsePatch(text), [text]);
  const [index, setIndex] = useState(0);
  const [split, setSplit] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const restore = useRef(false);
  useLayoutEffect(() => {
    if (!expanded && restore.current) trigger.current?.focus({ preventScroll: true });
    restore.current = expanded;
  }, [expanded]);
  const [page, setPage] = useState(0);
  const current = Math.min(index, Math.max(0, parsed.length - 1));
  const file = parsed[current];
  const pairs = useMemo(() => (split && file ? splitPatch(file.lines) : []), [split, file]);
  const count = (split ? pairs : (file?.lines ?? [])).length;
  const pages = Math.ceil(count / PAGE_SIZE);
  const first = Math.max(0, Math.min(page, pages - 1)) * PAGE_SIZE;
  const more = first + PAGE_SIZE;
  const navigate = (next: number) => {
    setPage(0);
    setIndex(next);
  };
  const mode = (next: boolean) => {
    setPage(0);
    setSplit(next);
  };
  const close = () => setExpanded(false);
  if (!file) return <p className="op-muted">No patch text returned.</p>;
  const name = (path: string, i: number) =>
    path || (parsed.length === 1 && files.length === 1 ? files[0] : "Patch " + (i + 1));
  const body = (
    <div className="cr-diff">
      <div className="op-line">
        <strong>Patch review</strong>
        <button
          ref={expanded ? undefined : trigger}
          type="button"
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? "Close review" : "Expand"}
        </button>
      </div>
      {digest && <code className="cr-digest">{digest}</code>}
      {truncated && (
        <p className="op-caution">Partial patch. Some lines or files may be missing.</p>
      )}
      {parsed.length > 1 && (
        <div className="cr-nav">
          <button
            type="button"
            aria-label="Previous file"
            disabled={!current}
            onClick={() => navigate(current - 1)}
          >
            ←
          </button>
          <select
            aria-label="Patch file"
            value={current}
            onChange={(e) => navigate(Number(e.target.value))}
          >
            {parsed.map((part, i) => (
              <option key={i} value={i}>
                {i + 1}. {name(part.path, i)}
              </option>
            ))}
          </select>
          <button
            type="button"
            aria-label="Next file"
            disabled={current === parsed.length - 1}
            onClick={() => navigate(current + 1)}
          >
            →
          </button>
        </div>
      )}
      <div className="op-line">
        <code>{name(file.path, current)}</code>
        <span className="cr-count">
          <span aria-label={file.additions + " additions"}>+{file.additions}</span>
          <span aria-label={file.removals + " removals"}>−{file.removals}</span>
        </span>
      </div>
      <div className="op-line">
        <div className="cr-switch" role="group" aria-label="Diff layout">
          <button type="button" aria-pressed={!split} onClick={() => mode(false)}>
            Unified
          </button>
          <button type="button" aria-pressed={split} onClick={() => mode(true)}>
            Split
          </button>
        </div>
        <small>
          {current + 1} / {parsed.length} sections
        </small>
      </div>
      <div
        className="cr-lines"
        tabIndex={0}
        role="region"
        aria-label="Patch contents"
        key={current + ":" + first + ":" + split}
      >
        {split ? (
          <>
            <div className="cr-pair cr-head">
              <span>Before</span>
              <span>After</span>
            </div>
            {pairs.slice(first, more).map((pair, i) =>
              pair.header ? (
                <Cell key={i} line={pair.header} />
              ) : (
                <div className="cr-pair" key={i}>
                  <Cell line={pair.left} side="before" />
                  <Cell line={pair.right} side="after" />
                </div>
              ),
            )}
          </>
        ) : (
          file.lines.slice(first, more).map((line, i) => <Cell key={i} line={line} />)
        )}
      </div>
      {pages > 1 && (
        <div className="op-line">
          <button type="button" disabled={!first} onClick={() => setPage(first / PAGE_SIZE - 1)}>
            Previous rows
          </button>
          <span>
            {first + 1}–{Math.min(more, count)} / {count}
          </span>
          <button
            type="button"
            disabled={more >= count}
            onClick={() => setPage(first / PAGE_SIZE + 1)}
          >
            Next rows
          </button>
        </div>
      )}
    </div>
  );
  if (!expanded) return body;
  return (
    <FullReview close={close}>
      <div className="cr-layout">
        <aside className="cr-files" aria-label="Patch sections">
          <span className="op-caption">Files in patch · {parsed.length}</span>
          {parsed.map((part, i) => (
            <button type="button" key={i} aria-pressed={current === i} onClick={() => navigate(i)}>
              <code>{name(part.path, i)}</code>
              <span className="cr-count">
                <span>+{part.additions}</span>
                <span>−{part.removals}</span>
              </span>
            </button>
          ))}
        </aside>
        {body}
      </div>
    </FullReview>
  );
}
