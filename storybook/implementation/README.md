# Command Center in the desktop app

First delivery for [E4-01](../plan/04-grokptah.md#e4-01-open-directly-into-work-that-needs-attention) in [#633](https://github.com/chriscase/GrokPtah/issues/633). Compare the [design target](../specs/grokptah.md#command) with the current component below. These Chromium captures show the desktop [CommandHome component](../../desktop/src/components/CommandHome.tsx) with synthetic data. They do not establish live service behavior.

## Try it

1. Launch the desktop app and let it restore your existing sessions. In **Lanes**, choose **Command Center**. Check the runtime and Lane above the requests. With no Work, the local chat action remains available.
2. Select a request. Work should open that exact ID. Try a different filter first and verify the request remains visible. A stale or disconnected runtime must never become a reason to execute a request.
3. Choose an interrupted Lane. Inspect its existing transcript. Selection alone must never start a retry. Open **Run Inspector** or **Agents & service** for more detail.
4. Try **New local chat** to explicitly open a local conversation. Use **Esc** or the close button to return without choosing an action. The overview never replaces consent dialogs. Closing it leaves the original startup and workbench experience intact.

## Current scope

The view combines open desktop Lanes with requests from the selected Work scope. It reuses the existing [Work controller](../../desktop/src/lib/workBoardController.ts) and [Work board](../../desktop/src/components/WorkBoard.tsx). The decorative orbit is an inline SVG. The counts, status text and selected runtime convey activity independently of color.

Cross-runtime Run history, durable event replay, checkpoint lineage and the full launch experience remain open. The overview does not grant access, submit a task, approve an action or retry work. A local chat still requires an explicit send.

From `desktop/`, after `npm ci`, run `npm test` and `npm run build`. Start with the [Command Center tests](../../desktop/src/components/CommandHome.test.tsx). For native verification, repeat the scope and selection checks with two disposable Lanes. Interrupt the network and check the same request after reconnecting.

## Captures

**Dark · 1440 × 900** · Pending request, interrupted chat, blocked workspace and running build.

![Command Center with the scoped request and three desktop Lanes](command-dark.png)

**Light · 820 × 690** · Same fixture with focus on Close.

![Narrow Command Center with keyboard focus and a visible request ID](command-light.png)
