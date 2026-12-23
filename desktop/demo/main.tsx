import { useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { CommandHome } from "../src/components/CommandHome";
import { AgentSignature } from "../src/components/AgentSignature";
import { ChangeDiff } from "../src/components/ChangeDiff";
import { localUsage, RunUsage } from "../src/components/RunUsage";
import { agents, dashboard, items, routine, runs, tabs } from "./sample";
import patch from "./checkout.patch.txt?raw";
import "../src/styles/operator.css";
import "./sample.css";

type Page = "guide" | "agents" | "work" | "tasks" | "routines" | "lane";
type Detail = { page: Page; id?: string };

const findings = [
  "The payment pool reached 40 of 40 connections. The gateway timed out 377 ms later on the same trace. Atlas proposed a shorter wait and a regression test.",
  "Trace 8fa21d connects the payment service and the gateway. The clocks may differ, so the two events alone do not establish a cause.",
  "Vega is checking whether the proposed timeout fits the gateway deadline. The release decision is still open.",
  "Quill is waiting for release review before writing a changelog summary.",
];

function Details({ trail, navigate, back, close }: {
  trail: Detail[]; navigate: (page: Page, id?: string) => void; back: () => void; close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const { page, id } = trail[trail.length - 1];
  useLayoutEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  useLayoutEffect(() => {
    heading.current?.focus({ preventScroll: true });
    if (dialog.current) dialog.current.scrollTop = 0;
  }, [trail]);

  const work = items.find((item) => item.workId === id);
  const agent = agents.find((item) => item.agentId === id);
  const run = runs.find((item) => item.runId === id);
  const lane = tabs.find((item) => item.id === id);
  const review = work === items[0];
  const titles = {
    guide: "Explore GrokPtah", work: work?.objective || "Work queue",
    agents: agent?.displayName || "Agents & service", tasks: run?.runId || "Run Inspector",
    lane: lane?.title, routines: routine.name,
  };
  const related = (target: Page, key: string, title: string, detail: string) => (
    <button className="demo-link" key={key} type="button" onClick={() => navigate(target, key)}>
      <span>{title}<small>{detail.replaceAll("_", " ")}</small></span><span aria-hidden>→</span>
    </button>
  );
  const workLinks = (owner?: string) => items.filter((item) => !owner || item.assignedAgentId === owner)
    .map((item) => related("work", item.workId, item.objective, item.state));
  const runLinks = (owner?: string) => runs.filter((item) => !owner || item.agentId === owner)
    .map((item) => related("tasks", item.runId, item.runId, item.state));

  return (
    <dialog ref={dialog} className="demo-sheet studio-ptah gp-operator" aria-labelledby="detail-heading"
      onCancel={(event) => {
        if (event.target === event.currentTarget) {
          event.preventDefault();
          close();
        }
      }}>
      <div className="demo-sheet-bar">
        <strong>Browser demo · Sample data</strong>
        {trail.length > 1 && <button onClick={back}>Back</button>}
        <button onClick={close}>Close</button>
      </div>
      <div className="demo-detail" key={trail.length}>
        <h1 id="detail-heading" tabIndex={-1} ref={heading}>
          {agent && <AgentSignature id={agent.agentId} size={42} />}{titles[page]}
        </h1>
        {page === "guide" && <>
          <p>Follow a checkout incident across a sample workspace. All data is fictional and stays in this tab. Reload or reset to clear edits.</p>
          {related("work", items[0].workId, "Review the proposed fix", "Compare two files in the split patch viewer")}
          {related("tasks", runs[0].runId, "Inspect a completed Run", "Check token usage and limits")}
          {related("lane", tabs[1].id, "Read the handoff", "Explore what still needs verification")}
          <h2>Draft your own agent</h2>
          <p>Close this guide, choose Build an agent and select Code review. Edit the request, test a sample action and review the disabled proposal.</p>
          <p>Use Ctrl K or ⌘ K to search the dashboard. Press Enter to focus a result or Esc to clear search and close detail views.</p>
          <p className="demo-note">This preview has no host connection, real files, provider requests or billing. Live chats, approvals and execution require the desktop app.</p>
        </>}
        {page === "work" && (work ? <>
          <p>{findings[items.indexOf(work)]}</p>
          <div className="demo-facts">
            <span>{work.workId}</span><span>{work.state.replaceAll("_", " ")}</span>
            {review && <span>2 sample files</span>}
          </div>
          {review && <>
            <ChangeDiff text={patch} digest="Browser demo · Sample patch · Read only" />
            <p className="demo-note">Review the trade-off between shorter waits and more retries. Approval and application are unavailable in this demo.</p>
          </>}
          <h2>Related activity</h2>
          {related("agents", work.assignedAgentId!, work.assignedAgentId!, "View assigned agent")}
          {runLinks(work.assignedAgentId!)}
        </> : workLinks())}
        {page === "agents" && (agent ? <>
          <p>{agent.role} · {agent.state}</p>
          <p>{findings[items.findIndex((item) => item.assignedAgentId === agent.agentId)]}</p>
          <h2>Assigned work</h2>
          {workLinks(agent.agentId)}
          {runLinks(agent.agentId)}
          <p className="demo-note">This profile is a sample. No agent process is connected.</p>
        </> : <>
          <p>Four sample agents on one desktop. No service is connected.</p>
          {agents.map((person) => related("agents", person.agentId, person.displayName!, person.role!))}
        </>)}
        {page === "tasks" && (run ? <>
          <p>{run.promptPreview}</p>
          <div className="demo-facts"><span>{run.state}</span><span>{run.agentId}</span><span>{run.bounds.maxRounds} rounds max</span></div>
          <RunUsage usage={localUsage(run)} />
          <h2>Related work</h2>
          {workLinks(run.agentId!)}
        </> : runLinks())}
        {page === "routines" && <>
          <p>{routine.workTemplate.objective}</p>
          <div className="demo-facts"><span>Manual trigger</span><span>One at a time</span><span>Skip overlaps</span></div>
          {related("agents", routine.agentId, "Atlas", "Assigned agent")}
          <p className="demo-note">This sample does not schedule or dispatch work.</p>
        </>}
        {page === "lane" && (lane?.kind === "chat" ? <>
          <p className="demo-note">Sample conversation · Interrupted turn</p>
          <h2>Operator</h2>
          <p>Can we tie the checkout timeouts to a specific change?</p>
          <h2>Atlas</h2>
          <p>{findings[1]} Compare the pool configuration before and after the release. A bounded wait can limit delays while we investigate.</p>
          {related("work", items[0].workId, items[0].objective, "Open proposed patch")}
          <p>Resuming a conversation requires a connected desktop workspace.</p>
        </> : lane === tabs[0] ? workLinks() : <>
          <p>The API migration is a separate sample project. Its working directory is available as a second target in Build an agent.</p>
          <p className="demo-note">There are no recorded Runs or Work items in this Lane.</p>
        </>)}
      </div>
    </dialog>
  );
}

function Demo() {
  const [trail, setTrail] = useState<Detail[]>([]);
  const [light, setLight] = useState(false);
  const [generation, reset] = useState(0);
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = light ? "light" : "dark";
  }, [light]);
  const navigate = (page: Page, id?: string) => setTrail((previous) => [...previous, { page, id }]);
  const close = () => setTrail([]);
  return <>
    <CommandHome key={generation} {...dashboard} onClose={close}
      onOpenPanel={navigate} onOpenLane={(lane) => navigate("lane", lane.id)}
      onStartChat={() => navigate("lane", tabs[1].id)}
      previewControls={<div className="demo-tools">
        <strong>Browser demo <span>· Sample data</span></strong>
        <button onClick={() => navigate("guide")}>Guide</button>
        <button onClick={() => setLight(!light)}>{light ? "Dark" : "Light"} mode</button>
        <button onClick={() => { reset((n) => n + 1); setLight(false); }}>Reset demo</button>
      </div>}
    />
    {trail.length > 0 && <Details trail={trail} navigate={navigate} back={() => setTrail(trail.slice(0, -1))} close={close} />}
  </>;
}
createRoot(document.getElementById("demo")!).render(<Demo />);
