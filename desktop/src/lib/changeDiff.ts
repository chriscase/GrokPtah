// Display-only. Path labels parsed from a patch never authorize a host command.
export type PatchLine = {
  text: string;
  kind: "add" | "remove" | "context" | "header";
  before?: number;
  after?: number;
};

export type PatchFile = {
  path: string;
  lines: PatchLine[];
  additions: number;
  removals: number;
};

function displayPath(header: string) {
  const path = header.slice(4).split("\t", 1)[0];
  return path === "/dev/null" ? "" : path.replace(/^[ab]\//, "");
}

/** Preserve the entire returned text, including headers, binary notices and
 * unfamiliar host formats. Only hunk headers establish source coordinates. */
export function parsePatch(text: string): PatchFile[] {
  const files: PatchFile[] = [];
  const rows = text.split(/\r?\n/);
  if (rows.at(-1) === "") rows.pop();
  let file: PatchFile | undefined;
  let before = 0,
    after = 0,
    oldLeft = 0,
    newLeft = 0;
  let git = false;
  for (const [index, line] of rows.entries()) {
    const gitHeader = line.startsWith("diff --git ");
    const dualHeader =
      line.startsWith("--- ") &&
      rows[index + 1]?.startsWith("+++ ") &&
      oldLeft <= 0 &&
      newLeft <= 0;
    if (!file || gitHeader || (dualHeader && !git)) {
      file = {
        path: gitHeader ? line.slice(11).split(" b/").at(-1)! : "",
        lines: [],
        additions: 0,
        removals: 0,
      };
      files.push(file);
      git = gitHeader;
      oldLeft = newLeft = 0;
    }
    if (dualHeader) {
      file.path = displayPath(rows[index + 1]) || displayPath(line);
      git = false;
    } else if (line.startsWith("rename to ")) {
      file.path = line.slice(10);
    }
    const row: PatchLine = { text: line, kind: "header" };
    const hunk = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(line);
    if (hunk) {
      before = Number(hunk[1]);
      oldLeft = Number(hunk[2] ?? 1);
      after = Number(hunk[3]);
      newLeft = Number(hunk[4] ?? 1);
    } else if (line.startsWith("-") && oldLeft > 0) {
      row.kind = "remove";
      row.before = before++;
      oldLeft--;
      file.removals++;
    } else if (line.startsWith("+") && newLeft > 0) {
      row.kind = "add";
      row.after = after++;
      newLeft--;
      file.additions++;
    } else if (line.startsWith(" ") && oldLeft > 0 && newLeft > 0) {
      row.kind = "context";
      row.before = before++;
      row.after = after++;
      oldLeft--;
      newLeft--;
    }
    file.lines.push(row);
  }
  return files;
}

export type PatchPair = { left?: PatchLine; right?: PatchLine; header?: PatchLine };

/** Pair adjacent deletions and additions, padding unequal blocks with blanks. */
export function splitPatch(lines: PatchLine[]): PatchPair[] {
  const pairs: PatchPair[] = [];
  let cursor = 0;
  while (cursor < lines.length) {
    const row = lines[cursor];
    if (row.kind === "header" || row.kind === "context") {
      pairs.push(row.kind === "header" ? { header: row } : { left: row, right: row });
      cursor++;
      continue;
    }
    const left: PatchLine[] = [];
    const right: PatchLine[] = [];
    while (lines[cursor]?.kind === "remove") left.push(lines[cursor++]);
    while (lines[cursor]?.kind === "add") right.push(lines[cursor++]);
    for (let i = 0; i < Math.max(left.length, right.length); i++)
      pairs.push({ left: left[i], right: right[i] });
  }
  return pairs;
}
