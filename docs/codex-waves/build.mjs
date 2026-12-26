#!/usr/bin/env node
// Builds docs/codex-waves/index.html from docs/codex-waves/prompts.md.
// Usage: node docs/codex-waves/build.mjs [--check]
//   --check  exit 1 if index.html is not up to date (for review).
// No dependencies. Edit prompts.md (statuses, issues, prompts), then rebuild.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const SRC = join(here, "prompts.md");
const OUT = join(here, "index.html");

// ---------- parse ----------
function parseMeta(lines, i) {
  const meta = {};
  while (i < lines.length && lines[i].trim() === "") i++;
  if (lines[i]?.trim() !== "```meta") return [meta, i];
  i++;
  while (i < lines.length && lines[i].trim() !== "```") {
    const m = lines[i].match(/^([\w-]+):\s*(.*)$/);
    if (m) meta[m[1]] = m[2].trim();
    i++;
  }
  return [meta, i + 1];
}

function parse(text) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const doc = { sections: [] };
  let cur = null;
  let story = null;
  let fence = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^```/.test(line.trim()) && line.trim() !== "```meta") fence = !fence;
    const h1 = !fence && line.match(/^# (.+)$/);
    const h2 = !fence && line.match(/^## (\S+) — (.+)$/);
    if (h1) {
      const [meta, next] = parseMeta(lines, i + 1);
      cur = { title: h1[1].trim(), meta, body: [], stories: [] };
      doc.sections.push(cur);
      story = null;
      i = next - 1;
      continue;
    }
    if (h2 && cur) {
      const [meta, next] = parseMeta(lines, i + 1);
      story = { id: h2[1], title: h2[2].trim(), meta, body: [] };
      cur.stories.push(story);
      i = next - 1;
      continue;
    }
    (story ? story.body : cur?.body)?.push(line);
  }
  const clean = (arr) => arr.join("\n").trim();
  for (const s of doc.sections) {
    s.body = clean(s.body);
    for (const st of s.stories) st.body = clean(st.body);
  }
  return doc;
}

const doc = parse(readFileSync(SRC, "utf8"));
const sec = (t) => doc.sections.find((s) => s.title === t || s.title.startsWith(t));
const plan = sec("Plan");
const defaults = sec("Defaults");
const rules = sec("House rules");
const waves = doc.sections
  .filter((s) => /^Wave \d+/.test(s.title))
  .map((s) => ({ ...s, id: Number(s.meta.id), name: s.title.replace(/^Wave \d+ — /, "") }));
const claude = sec("Claude track").stories;
const cleanup = sec("Cleanup");
const REPO = plan.meta.repo;
const BASE = plan.meta.base;

const problems = [];
for (const w of waves) for (const st of w.stories) {
  st.wave = w.id;
  st.owner = "codex";
  if (!st.meta.issue) problems.push(`${st.id} has no issue`);
}
for (const st of claude) {
  st.wave = Number(st.meta.wave);
  st.owner = st.meta.owner === "codex" ? "codex" : "claude";
  if (st.owner === "codex" && !st.meta.issue) problems.push(`${st.id} has no issue`);
}
if (problems.length) {
  console.error("prompts.md problems:\n  " + problems.join("\n  "));
  process.exit(1);
}

// ---------- helpers ----------
const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const slug = (s) =>
  s.toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().split(/\s+/).slice(0, 5).join("-");
const issueUrl = (n) => `https://github.com/${REPO}/issues/${n}`;
const list = (v) => (v ? v.split(/,\s+/).map((x) => x.trim()).filter(Boolean) : []);

function inline(s) {
  return esc(s)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(?<!&)#(\d{2,4})\b/g, (m, n) => `<a href="${issueUrl(n)}">#${n}</a>`);
}

function md(text) {
  const out = [];
  const lines = text.split("\n");
  let para = [];
  let listType = null;
  const flush = () => {
    if (para.length) out.push(`<p>${inline(para.join(" "))}</p>`);
    para = [];
  };
  const closeList = () => {
    if (listType) out.push(`</${listType}>`);
    listType = null;
  };
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (l.trim().startsWith("```")) {
      flush(); closeList();
      const code = [];
      for (i++; i < lines.length && !lines[i].trim().startsWith("```"); i++) code.push(lines[i]);
      out.push(`<pre><code>${esc(code.join("\n"))}</code></pre>`);
      continue;
    }
    const li = l.match(/^\s*(-|\d+\.)\s+(.*)$/);
    if (li) {
      flush();
      const t = li[1] === "-" ? "ul" : "ol";
      if (listType !== t) { closeList(); out.push(`<${t}>`); listType = t; }
      out.push(`<li>${inline(li[2])}</li>`);
      continue;
    }
    if (l.trim() === "") { flush(); closeList(); continue; }
    if (listType && /^\s{2,}\S/.test(l)) { out[out.length - 1] = out[out.length - 1].replace(/<\/li>$/, " " + inline(l.trim()) + "</li>"); continue; }
    closeList();
    para.push(l.trim());
  }
  flush(); closeList();
  return out.join("\n");
}

function promptText(st) {
  const branch = `codex/${st.meta.issue}-${slug(st.title)}`;
  const houseRules = rules.body
    .replaceAll("`codex/<issue>-<slug>`", `\`${branch}\``)
    .replaceAll("<story id>: <story title> (#<issue>)", `${st.id}: ${st.title} (#${st.meta.issue})`)
    .replaceAll("Closes #<issue>", `Closes #${st.meta.issue}`)
    .replaceAll("<issue>", st.meta.issue);
  return [
    `# Codex task ${st.id} — ${st.title}`,
    `Repository: ${REPO} · Base branch: ${BASE} · Branch: ${branch} · Issue: #${st.meta.issue} (${issueUrl(st.meta.issue)})`,
    "## House rules",
    houseRules,
    `## Story ${st.id} — ${st.title}`,
    st.body.replaceAll("{issue}", st.meta.issue),
  ].join("\n\n");
}

// ---------- transit map ----------
const TRACKS = [
  ["Claude", "currentColor"],
  ["Model", "#0b7a75"],
  ["Components", "#e4002b"],
  ["Work surface", "#1d4ed8"],
  ["Screens", "#b45309"],
  ["Panels", "#7c3aed"],
  ["Drawers", "#0e7490"],
  ["Agents", "#be185d"],
  ["Supervision", "#4d7c0f"],
];
const colorOf = Object.fromEntries(TRACKS);

function transitMap() {
  const W = 1200, left = 150, right = 24, top = 56, rowH = 50;
  const H = top + TRACKS.length * rowH + 12;
  const cw = (W - left - right) / waves.length;
  const colX = (w) => left + (w - 1) * cw;
  const rowY = (t) => top + TRACKS.findIndex(([n]) => n === t) * rowH + rowH / 2;
  const all = [...waves.flatMap((w) => w.stories), ...claude];
  const cells = {};
  for (const st of all) (cells[`${st.meta.track}|${st.wave}`] ??= []).push(st);
  const pos = {};
  for (const [key, sts] of Object.entries(cells)) {
    const w = Number(key.split("|")[1]);
    sts.forEach((st, i) => {
      pos[st.id] = { x: colX(w) + (cw * (i + 1)) / (sts.length + 1), y: rowY(st.meta.track) };
    });
  }
  const parts = [];
  // wave columns + gates
  waves.forEach((w) => {
    const x = colX(w.id);
    parts.push(`<text x="${x + cw / 2}" y="20" text-anchor="middle" font-size="14" font-weight="700" fill="currentColor">Wave ${w.id}</text>`);
    parts.push(`<line x1="${x}" y1="30" x2="${x}" y2="${H - 6}" stroke="currentColor" stroke-opacity=".45" stroke-width="1.5" stroke-dasharray="4 5"/>`);
    parts.push(`<rect x="${x - 21}" y="30" width="42" height="18" rx="9" fill="var(--bg)" stroke="currentColor" stroke-width="1.2"/>`);
    parts.push(`<text x="${x}" y="43" text-anchor="middle" font-size="11" font-weight="700" fill="currentColor">Gate ${w.id}</text>`);
  });
  // track labels and lines
  TRACKS.forEach(([name, color]) => {
    const y = rowY(name);
    parts.push(`<text x="12" y="${y + 4}" font-size="13" font-weight="${name === "Claude" ? 800 : 600}" fill="currentColor">${esc(name === "Claude" ? "Claude track" : name)}</text>`);
    const pts = all.filter((s) => s.meta.track === name).map((s) => pos[s.id]).sort((a, b) => a.x - b.x);
    if (!pts.length) return;
    const d = [`M${pts[0].x - 18} ${y}`, ...pts.map((p) => `L${p.x} ${p.y}`), `L${pts[pts.length - 1].x + 18} ${y}`].join(" ");
    const dash = name === "Claude" ? ' stroke-dasharray="10 6"' : "";
    parts.push(`<path d="${d}" fill="none" stroke="${color}" stroke-width="${name === "Claude" ? 4 : 7}" stroke-linecap="round"${dash}/>`);
  });
  // Claude gate markers
  for (const st of claude) {
    const g = Number(st.meta.gates);
    if (!g) continue;
    const p = pos[st.id];
    const gx = colX(g);
    parts.push(`<path d="M${p.x} ${p.y + 10} C ${p.x} ${p.y + 26}, ${gx} ${p.y + 6}, ${gx} ${p.y + 20}" fill="none" stroke="currentColor" stroke-width="1.3" stroke-opacity=".7"/>`);
    parts.push(`<polygon points="${gx},${p.y + 14} ${gx + 5},${p.y + 20} ${gx},${p.y + 26} ${gx - 5},${p.y + 20}" fill="currentColor"/>`);
  }
  // stations
  for (const st of all) {
    const p = pos[st.id];
    const color = colorOf[st.meta.track];
    const s = st.meta.status;
    const fill = s === "merged" ? color : "var(--bg)";
    const dash = s === "mapped" || s === "planned" || s === "held" ? ' stroke-dasharray="3 3"' : "";
    const r = s === "ready" || s === "in-progress" || s === "in-review" ? 9 : 7;
    parts.push(`<a href="#${st.id}"><circle cx="${p.x}" cy="${p.y}" r="${r}" fill="${fill}" stroke="${color}" stroke-width="3"${dash}><title>${esc(`${st.id} · ${st.title} · ${s}`)}</title></circle>`);
    parts.push(`<text x="${p.x}" y="${p.y - 13}" text-anchor="middle" font-size="11" font-weight="600" fill="currentColor">${esc(st.id)}</text></a>`);
  }
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Transit map: Codex stories run on coloured lanes across waves 1 to 5; each wave starts at a gate; the dashed Claude track runs alongside and its diamonds mark which gate each Claude story unlocks.">${parts.join("")}</svg>`;
}

// ---------- page pieces ----------
const STATUS = {
  ready: "Ready",
  "in-progress": "In progress",
  "in-review": "In review",
  merged: "Merged",
  held: "Held, don't paste yet",
  blocked: "Blocked",
  planned: "Planned",
  mapped: "Mapped",
};
const badge = (s) => `<span class="badge b-${esc(s)}">${esc(STATUS[s] ?? s)}</span>`;

function storyCard(st) {
  const hasPrompt = st.owner === "codex" && !["mapped", "planned"].includes(st.meta.status);
  const owns = list(st.meta.owns).map((o) => `<code>${esc(o)}</code>`).join(" ");
  const track = `<span class="track" style="--c:${colorOf[st.meta.track] === "currentColor" ? "var(--ink)" : colorOf[st.meta.track]}">${esc(st.meta.track)}</span>`;
  const issue = st.meta.issue ? `<a href="${issueUrl(st.meta.issue)}">#${esc(st.meta.issue)}</a>` : "";
  const copy = hasPrompt && st.meta.status === "merged"
    ? `<span class="nocopy">Merged. The prompt below is kept for reference.</span>`
    : hasPrompt && st.meta.status === "held"
    ? `<span class="nocopy">Held until Gate ${st.wave} is met. Don't paste this prompt yet.</span>`
    : hasPrompt
    ? `<button type="button" class="copy" data-id="${esc(st.id)}" aria-describedby="t-${esc(st.id)}">Copy prompt</button>`
    : `<span class="nocopy">${st.owner === "claude" ? "Claude does this" : st.meta.track === "Claude" ? "Codex does this, Claude reviews. Prompt written when its gate is met." : `Prompt after Wave ${st.wave - 1} lands`}</span>`;
  const body = hasPrompt
    ? `<details><summary>Read the prompt</summary><div class="prompt">${md(st.body.replaceAll("{issue}", st.meta.issue))}</div></details>`
    : st.body ? `<div class="outline">${md(st.body)}</div>` : "";
  return `<article class="story" id="${esc(st.id)}">
<header><span class="sid">${esc(st.id)}</span> ${badge(st.meta.status)} ${track} ${issue}</header>
<h4 id="t-${esc(st.id)}">${esc(st.title)}</h4>
<p class="sum">${inline(st.meta.summary ?? "")}</p>
${owns ? `<p class="owns"><span>Owns</span> ${owns}</p>` : ""}
<div class="act">${copy}</div>
${body}
</article>`;
}

function waveSection(w) {
  const along = claude.filter((c) => c.wave === w.id).map((c) => `<a href="#${c.id}">${esc(c.id)}</a>`).join(", ");
  const unlocks = claude.filter((c) => Number(c.meta.gates) === w.id).map((c) => `<a href="#${c.id}">${esc(c.id)}</a>`).join(", ");
  return `<section class="band wave" id="wave-${w.id}">
<div class="wrap">
<h2>Wave ${w.id} · ${esc(w.name)}</h2>
<div class="gate"><strong>Gate ${w.id}.</strong> ${inline(w.meta.gate ?? "")}${unlocks ? ` <span class="muted">Claude stories in this gate: ${unlocks}.</span>` : ""}</div>
${w.meta.note ? `<p class="note">${inline(w.meta.note)}${along ? ` Claude alongside: ${along}.` : ""}</p>` : ""}
<div class="grid">${w.stories.map(storyCard).join("\n")}</div>
</div></section>`;
}

function ownershipTable() {
  const rows = {};
  for (const st of [...waves.flatMap((w) => w.stories), ...claude]) {
    for (const o of list(st.meta.owns)) (rows[o] ??= []).push(st);
  }
  const tr = Object.keys(rows).sort().map((path) => {
    const owners = rows[path].sort((a, b) => a.wave - b.wave)
      .map((s) => `<a href="#${s.id}">${esc(s.id)}</a> <span class="muted">(wave ${s.wave})</span>`).join(" → ");
    return `<tr><td><code>${esc(path)}</code></td><td>${owners}</td></tr>`;
  });
  return `<div class="scroll"><table class="stack"><thead><tr><th>File or module</th><th>Owning story, in order</th></tr></thead><tbody>${tr.join("")}</tbody></table></div>`;
}

const codexStories = waves.flatMap((w) => w.stories);
const counts = Object.entries(
  codexStories.reduce((a, s) => ((a[s.meta.status] = (a[s.meta.status] ?? 0) + 1), a), {}),
);
const readyNow = codexStories.filter((s) => s.meta.status === "ready" && s.wave === Math.min(...codexStories.filter((x) => x.meta.status === "ready").map((x) => x.wave)));
const prompts = Object.fromEntries([...codexStories, ...claude.filter((s) => s.owner === "codex")]
  .filter((s) => !["mapped", "planned"].includes(s.meta.status)).map((s) => [s.id, promptText(s)]));
const json = JSON.stringify(prompts).replace(/</g, "\\u003c");

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Codex handoff waves</title>
<meta name="claude:search" content="A page of copy-paste prompts that hand a desktop UX redesign to Codex in dependency-ordered waves. Each story has a Copy button that copies the house rules plus the story prompt, a status badge and its GitHub issue. A transit-map diagram shows story lanes across waves with gates, and a dashed track for the work Claude keeps.">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@100..125,400..800&display=swap" rel="stylesheet">
<style>
/* VOICE work: an engineering hand-off sheet, dense and exact
   IDEA a metro map poster: each work track is a coloured line, each wave a fare zone, gates are the barriers between
   PICTURE the full-width transit map of stories by track and wave, Claude's dashed line alongside
   COLOUR white ground, near-black ink, one line colour per track, signal red for what is ready now
   TYPE Archivo wide 800 for titles and ids, Archivo for text
   LAYOUT title and finding across the top, map full width beneath, then section links, rules, waves, ownership, defaults; phone stacks and the map scrolls sideways */
:root{color-scheme:light dark;--bg:light-dark(#ffffff,#0e0e0e);--ink:light-dark(#111111,#ededed);--sub:light-dark(#555,#a8a8a8);--line:light-dark(#d9d9d9,#2c2c2c);--card:light-dark(#f6f6f4,#171717);--red:light-dark(#d1001f,#ff4d64)}
:root[data-theme=light]{color-scheme:light}:root[data-theme=dark]{color-scheme:dark}
*{box-sizing:border-box;min-width:0}
html{scroll-padding-top:64px}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 Archivo,system-ui,sans-serif;overflow-x:clip}
a{color:inherit;text-underline-offset:2px}
code{font:13.5px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace;overflow-wrap:anywhere}
pre{overflow-x:auto;background:var(--card);border:1px solid var(--line);padding:12px;border-radius:6px}
pre code{overflow-wrap:normal;white-space:pre}
.band{padding:clamp(24px,4vw,56px) max(5vw,16px)}
.wrap{max-width:1240px;margin:0 auto}
.top{border-top:10px solid var(--ink);padding-bottom:12px}
h1{font-size:clamp(34px,5vw,52px);line-height:1.05;letter-spacing:-.02em;font-stretch:112%;font-weight:800;margin:0 0 10px;text-wrap:balance}
h2{font-size:28px;line-height:1.1;font-stretch:110%;font-weight:800;margin:0 0 14px}
h3{font-size:20px;margin:28px 0 8px}
h4{font-size:18px;line-height:1.25;margin:6px 0}
.lede{font-size:18px;max-width:70ch;margin:0}
.lede strong{color:var(--red)}
.figs{display:grid;grid-template-columns:repeat(auto-fit,minmax(9em,1fr));gap:4px 24px;margin-top:20px}
.figs div{border-top:2px solid var(--ink);padding-top:6px}
.figs b{display:block;font-size:clamp(28px,4vw,40px);line-height:1;font-stretch:112%;font-variant-numeric:tabular-nums}
.figs span{color:var(--sub);font-size:14px}
.map{padding-top:0}
.map .scroll{border-top:1px solid var(--line);border-bottom:1px solid var(--line)}
.map svg{display:block;width:100%;min-width:900px;height:auto;color:var(--ink);font-family:Archivo,system-ui,sans-serif}
.map svg text{paint-order:stroke;stroke:var(--bg);stroke-width:4px}
.map figcaption{color:var(--sub);font-size:14px;margin-top:8px;max-width:90ch}
nav.links{position:sticky;top:0;z-index:2;background:var(--bg);border-bottom:1px solid var(--line);display:flex;gap:4px 18px;flex-wrap:wrap;padding:10px max(5vw,16px)}
nav.links a{font-weight:600;font-size:15px;text-decoration:none;padding:4px 0}
nav.links a:hover{text-decoration:underline}
.rules{background:var(--card)}
.rules .prompt{max-width:80ch}
.gate{border-left:6px solid var(--ink);padding:8px 12px;background:var(--card);margin-bottom:10px}
.note{color:var(--sub);margin:0 0 16px}
.muted{color:var(--sub)}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,360px),1fr));gap:16px}
.story{border:1px solid var(--line);border-top:4px solid var(--ink);padding:14px 16px;background:var(--bg);display:flex;flex-direction:column}
.story header{display:flex;flex-wrap:wrap;gap:6px 8px;align-items:center;font-size:13px}
.sid{font-weight:800;font-stretch:115%;font-size:15px}
.badge{font-size:12.5px;font-weight:700;padding:2px 8px;border-radius:99px;border:1.5px solid currentColor;white-space:nowrap}
.b-ready{color:var(--red)}.b-merged{background:var(--ink);color:var(--bg);border-color:var(--ink)}
.b-in-progress,.b-in-review{color:#1d4ed8}.b-blocked{color:#b45309}
.b-held{color:#b45309;border-style:dashed}
.gate.next{margin-top:16px;border-color:var(--red)}
.b-planned,.b-mapped{color:var(--sub);border-style:dashed}
.track{font-size:13px;display:inline-flex;align-items:center;gap:5px;color:var(--sub)}
.track::before{content:"";width:18px;height:6px;border-radius:3px;background:var(--c)}
.sum{margin:0 0 8px}
.owns{font-size:13.5px;color:var(--sub);margin:0 0 10px}
.owns span{font-weight:700;color:var(--ink);margin-right:4px}
.act{margin-top:auto;display:flex;gap:10px;align-items:center;padding-top:6px}
.copy{font:700 15px Archivo,system-ui,sans-serif;min-height:44px;padding:0 18px;border:2px solid var(--ink);background:var(--ink);color:var(--bg);border-radius:6px;cursor:pointer}
.copy:hover{background:var(--red);border-color:var(--red)}
.copy.done{background:var(--bg);color:var(--ink)}
.copy:focus-visible,summary:focus-visible,a:focus-visible{outline:3px solid var(--red);outline-offset:2px}
.nocopy{font-size:14px;color:var(--sub);font-style:italic}
details{margin-top:10px}
summary{cursor:pointer;font-weight:600;font-size:14.5px;min-height:32px}
.prompt,.outline{font-size:15px}
.prompt p,.outline p{margin:8px 0}
.prompt ul,.prompt ol{padding-left:20px}
.outline{color:var(--sub);font-size:14.5px}
.claude .story{border-top-style:dashed}
table{border-collapse:collapse;width:100%;font-size:14.5px}
th,td{text-align:left;padding:7px 10px;border-bottom:1px solid var(--line);vertical-align:top}
th{border-bottom:2px solid var(--ink)}
.scroll{overflow-x:auto}
.defaults li{margin:6px 0;max-width:90ch}
#toast{position:fixed;left:50%;bottom:20px;transform:translateX(-50%);background:var(--ink);color:var(--bg);padding:10px 16px;border-radius:6px;font-weight:600;opacity:0;pointer-events:none;transition:opacity .2s}
#toast.on{opacity:1}
#fallback{position:fixed;inset:10vh 5vw;background:var(--bg);border:2px solid var(--ink);padding:16px;display:none;flex-direction:column;gap:8px;z-index:5}
#fallback.on{display:flex}
#fallback textarea{flex:1;width:100%;font:13px ui-monospace,monospace;background:var(--card);color:var(--ink);border:1px solid var(--line);padding:8px}
#fallback button{align-self:flex-end}
footer{color:var(--sub);font-size:14px}
@media(prefers-reduced-motion:reduce){#toast{transition:none}}
@media(max-width:600px){.lede{font-size:16.5px}table{font-size:13px}.stack thead{display:none}.stack tr{display:grid;padding-block:8px;border-bottom:1px solid var(--line)}.stack td{border:0;padding:2px 0}}
</style>
</head>
<body>
<header class="band top"><div class="wrap">
<h1>Codex handoff waves</h1>
<p class="lede">${inline(plan.meta.title)}. ${plan.meta.lede ? `<strong>${inline(plan.meta.lede)}</strong>` : `<strong>Wave ${readyNow[0]?.wave ?? "–"} is ready: ${readyNow.length} Codex stories run in parallel.</strong>`} Later waves are mapped, and their prompts are written after the earlier waves land.</p>
${plan.meta.next ? `<div class="gate next"><strong>Your next step (as of ${esc(plan.meta.updated)}).</strong> ${inline(plan.meta.next)}</div>` : ""}
<div class="figs">
<div><b>${codexStories.length}</b><span>Codex stories in ${waves.length} waves</span></div>
${counts.map(([s, n]) => `<div><b>${n}</b><span>${esc(STATUS[s] ?? s)}</span></div>`).join("")}
<div><b>${claude.length}</b><span>Claude stories</span></div>
</div>
</div></header>
<section class="band map"><div class="wrap"><figure style="margin:0">
<div class="scroll">${transitMap()}</div>
<figcaption>Each coloured line is a track of related stories; each column is a wave, entered through its gate. Solid rings are ready prompts, dashed rings are held, mapped or planned, filled dots are merged. The dashed Claude line runs alongside; a diamond on a gate marks the Claude story that must merge before that wave starts. Select a station to jump to its story.</figcaption>
</figure></div></section>
<nav class="links" aria-label="Sections"><a href="#rules">House rules</a><a href="#cleanup">Wave 0</a>${waves.map((w) => `<a href="#wave-${w.id}">Wave ${w.id}</a>`).join("")}<a href="#claude">Claude track</a><a href="#ownership">Ownership</a><a href="#defaults">Defaults</a></nav>
<section class="band rules" id="rules"><div class="wrap">
<h2>House rules, included in every Copy</h2>
<p class="muted">Copy puts these rules first, with the story's branch, issue and PR title filled in, then the story prompt. Codex needs nothing else.</p>
<details><summary>Read the house rules</summary><div class="prompt">${md(rules.body)}</div></details>
<h3>Sources</h3><div class="prompt">${md(plan.body)}</div>
</div></section>
<section class="band" id="cleanup"><div class="wrap">
<h2>Wave 0 · Clean up stale PRs and branches</h2>
<div class="gate"><strong>Before Gate 1.</strong> ${inline(cleanup.meta.gate ?? "")}</div>
<div class="prompt">${md(cleanup.body)}</div>
<p><a href="https://github.com/${REPO}/blob/main/docs/codex-waves/cleanup-inventory.md">Open the full inventory (every PR and branch)</a></p>
</div></section>
${waves.map(waveSection).join("\n")}
<section class="band claude" id="claude"><div class="wrap">
<h2>Claude track, now built by Codex</h2>
<p class="note">Since Dec 26 Codex builds these foundation stories too, and Claude reviews each PR adversarially: it reads the diff against the contract, tries to break it, flags shared-file overlaps, and posts findings or a scoped clearance on the exact head, saying which tests it ran. Codex makes the corrections. A PR merges after green CI and your OK. A story's prompt appears here when its gate is met. Claude still writes the per-wave UX review (C7).</p>
<div class="grid">${claude.map(storyCard).join("\n")}</div>
</div></section>
<section class="band" id="ownership"><div class="wrap">
<h2>Who owns each shared file</h2>
<p class="note">One story owns a file at a time. Arrows show ownership passing to a later wave. Anything not listed is either new to one story or reserved to Claude by the house rules.</p>
${ownershipTable()}
</div></section>
<section class="band defaults" id="defaults"><div class="wrap">
<h2>Defaults taken</h2>
<div class="prompt">${md(defaults.body)}</div>
</div></section>
<footer class="band"><div class="wrap">Generated from <code>docs/codex-waves/prompts.md</code> by <code>node docs/codex-waves/build.mjs</code> · plan updated ${esc(plan.meta.updated)}. Change a status or write the next wave's prompts in prompts.md, then rebuild.</div></footer>
<div id="toast" role="status" aria-live="polite"></div>
<div id="fallback" role="dialog" aria-modal="true" aria-labelledby="fb-t"><strong id="fb-t">Copy did not work here. Select all and copy:</strong><textarea id="fb-text" readonly></textarea><button type="button" class="copy" id="fb-close">Close</button></div>
<script type="application/json" id="prompts">${json}</script>
<script>
{
  const prompts = JSON.parse(document.getElementById("prompts").textContent);
  const toast = document.getElementById("toast");
  const fb = document.getElementById("fallback");
  const fbText = document.getElementById("fb-text");
  let toastTimer = null;
  const say = (msg) => { toast.textContent = msg; toast.classList.add("on"); clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove("on"), 2200); };
  const showFallback = (text) => { fbText.value = text; fb.classList.add("on"); fbText.focus(); fbText.select(); };
  document.getElementById("fb-close").addEventListener("click", () => fb.classList.remove("on"));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") fb.classList.remove("on"); });
  for (const btn of document.querySelectorAll("button.copy[data-id]")) {
    btn.addEventListener("click", async () => {
      const text = prompts[btn.dataset.id];
      try {
        await navigator.clipboard.writeText(text);
        btn.textContent = "Copied";
        btn.classList.add("done");
        say(btn.dataset.id + " prompt copied (" + text.length.toLocaleString() + " characters)");
        setTimeout(() => { btn.textContent = "Copy prompt"; btn.classList.remove("done"); }, 2500);
      } catch (err) {
        showFallback(text);
      }
    });
  }
}
</script>
</body>
</html>
`;

if (process.argv.includes("--check")) {
  const current = existsSync(OUT) ? readFileSync(OUT, "utf8") : "";
  if (current !== html) {
    console.error("index.html is out of date; run node docs/codex-waves/build.mjs");
    process.exit(1);
  }
  console.log("index.html is up to date");
} else {
  writeFileSync(OUT, html);
  console.log(`wrote ${OUT} (${codexStories.length} Codex stories, ${Object.keys(prompts).length} prompts)`);
}
