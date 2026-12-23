/** The harness's own scene: merged Wave 1 components on the shared fixtures. */
import { useState } from "react";
import { within } from "@testing-library/dom";
import userEvent from "@testing-library/user-event";
import { ConsequenceDialog } from "../../../src/components/ConsequenceDialog";
import { LaneContextHeader } from "../../../src/components/LaneContextHeader";
import { RuntimeChip } from "../../../src/components/RuntimeChip";
import { StateChip } from "../../../src/components/StateChip";
import { archiveLaneCopy } from "../../../src/lib/consequenceCopy";
import {
  compareLanesByAttention,
  deriveLaneUiState,
  laneStateCopy,
} from "../../../src/lib/laneState";
import { LANES_BY_STATE, makeLaneWorkspace } from "../../../src/test/fixtures/lanes";
import { defineScene } from "../scene";

const pad = { padding: 24 };

function LaneStates() {
  const { lanes, signalsFor } = makeLaneWorkspace();
  const inputs = lanes
    .map((lane) => ({ lane, ...signalsFor(lane.id) }))
    .sort(compareLanesByAttention);
  return (
    <div style={pad}>
      <h1>Lane states</h1>
      <ul style={{ display: "grid", gap: 16, padding: 0, listStyle: "none" }}>
        {inputs.map((input) => {
          const state = deriveLaneUiState(input);
          const copy = laneStateCopy(state, input);
          return (
            <li key={input.lane.id}>
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                <strong>{input.lane.title}</strong>
                <StateChip tone={copy.tone} label={copy.label} pulse={state === "running"} />
                <RuntimeChip
                  target={input.lane.runtime_target}
                  connection={input.lane.runtime_connection}
                />
              </div>
              {copy.message}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function ArchiveLane() {
  const { lane } = LANES_BY_STATE.ready;
  const [open, setOpen] = useState(false);
  return (
    <div style={pad}>
      <button type="button" onClick={() => setOpen(true)}>
        Archive Lane
      </button>
      <ConsequenceDialog
        {...archiveLaneCopy({ laneTitles: [lane.title] })}
        open={open}
        onConfirm={() => setOpen(false)}
        onCancel={() => setOpen(false)}
      />
    </div>
  );
}

export default defineScene({
  "lane-states": { render: () => <LaneStates /> },
  "archived-header": {
    render: () => (
      <LaneContextHeader
        lane={LANES_BY_STATE.archived.lane}
        fallbackTitle=""
        agentId="Vega"
        runLabel="No active Run"
        runLive={false}
        onRestore={() => {}}
      />
    ),
  },
  "archive-dialog": {
    render: () => <ArchiveLane />,
    act: async (root) => {
      await userEvent.click(within(root).getByRole("button", { name: "Archive Lane" }));
    },
  },
});
