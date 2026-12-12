# Mobile companion screen specifications

One proposed phone app can connect to ContextDesk, GrokPtah or both. Use each heading as a Storybook hash, such as `#mobile`. These are browser simulations. [The mobile implementation plan](../plan/05-mobile.md) maps E5 story numbers to native client work, host prerequisites and rollout checks. [The browser scenarios](https://github.com/chriscase/ContextDesk/blob/3ccc729b1955c9cf074a3f487a7474b373009f8a/storybook/tests/mobile.mjs) cover pairing, private use and delegation. [GrokPtah desktop](grokptah.md) shows the receiving queue and approval record.

**Review frame.** [Mobile.tsx](https://github.com/chriscase/ContextDesk/blob/3ccc729b1955c9cf074a3f487a7474b373009f8a/storybook/src/Mobile.tsx) renders a reviewer list up to 336 px wide beside a 414 × 866 px handset. Above 840 px scale the handset from 65% to 100% to fit the available height with 48 px of clearance. At 840 px and below hide the reviewer list, bezel and imitation system bar. Use full available height and width up to 520 px. The Stories exit and desktop links are review controls.

**Handset layout.** Follow [mobile.css](https://github.com/chriscase/ContextDesk/blob/3ccc729b1955c9cf074a3f487a7474b373009f8a/storybook/src/styles/mobile.css) and [theme tokens](https://github.com/chriscase/ContextDesk/blob/3ccc729b1955c9cf074a3f487a7474b373009f8a/storybook/src/styles/tokens.css). Keep a 56 px minimum header and 72 px minimum bottom navigation outside the scrolling content. Respect safe areas. Use 21 px side padding, 27 px screen titles, 15 px body and 48 px primary actions. At 359 px and below reduce side padding to 14 px and tighten tab and segment labels. The five destinations are Home, Ask, Agents, Inbox and Spaces. Use full-width bottom sheets with 24 px top corners, a 44 px close target, independent scrolling and an inert background. Dismiss with close, backdrop or Escape. In React Native, support system Back, restore accessibility focus and keep the focused field and action reachable above the keyboard. Check 320, 390 and 430 px widths with enlarged text.

**Scope contract.** [MobileTools.tsx](https://github.com/chriscase/ContextDesk/blob/3ccc729b1955c9cf074a3f487a7474b373009f8a/storybook/src/MobileTools.tsx) holds selected space, device, mode and records in memory until reload. Device status toggles a cached-only example and blocks submissions while offline. Resolve the active space and grants before rendering any native route, including a notification or restored navigation stack. An unavailable destination must show “Outside this scope” with actions to switch or pair. Keep grants separate per product, host and workspace. The model keys, connectors and running processes stay on their respective hosts.

## mobile

**Companion** · [Mobile.tsx · PhoneHome](https://github.com/chriscase/ContextDesk/blob/3ccc729b1955c9cf074a3f487a7474b373009f8a/storybook/src/Mobile.tsx) · [MobileTools.tsx · MorningBrief](https://github.com/chriscase/ContextDesk/blob/3ccc729b1955c9cf074a3f487a7474b373009f8a/storybook/src/MobileTools.tsx) · [mobile.css](https://github.com/chriscase/ContextDesk/blob/3ccc729b1955c9cf074a3f487a7474b373009f8a/storybook/src/styles/mobile.css) · E5-01 · E5-07

[![Home with a morning brief, question field, pending Atlas decision and recent work](../references/dark/mobile.webp)](../references/dark/mobile.webp)

- **Layout** Place the space switcher and 32 px greeting beside a decorative 134 px orbit. At handset heights of 710 px or less shrink the orbit to 110 px. Follow with the question field, shortcuts, an eligible decision card and Jump back in. For GrokPtah alone, lead with delegation. For ContextDesk alone, offer questions and capture. Keep the same five tabs in every mode.
- **Interaction** Open the morning sheet for the current space. Engineering links to the incident, a reviewable Atlas run and recent records when available. Personal offers the trip summary and Piper. A pending decision uses amber and changes to Latest decision after review. Submit an empty question to see examples.
- **Production** The brief is assembled from sample strings. Build it from authorized host summaries with separate freshness indicators. If one product is slow or disconnected, leave the other usable. Never show a previous space’s greeting details or pending count during restore.

## answer

**Cited answer** · [Mobile.tsx · Answer](https://github.com/chriscase/ContextDesk/blob/3ccc729b1955c9cf074a3f487a7474b373009f8a/storybook/src/Mobile.tsx) · [mobile.css](https://github.com/chriscase/ContextDesk/blob/3ccc729b1955c9cf074a3f487a7474b373009f8a/storybook/src/styles/mobile.css) · E5-05

[![GitHub Copilot access instructions with two numbered Confluence sources](../references/dark/answer.webp)](../references/dark/answer.webp)

- **Layout** Right-align the question in a bubble capped at 87% width. Label the model and host route above the answer. Place 26 px citation badges next to the supported claim and repeat the sources as 52 px minimum rows before the follow-up field. On native devices give the badges larger, nonoverlapping touch areas. At high text scale let long claims wrap while preserving the citation association.
- **Interaction** Tap either citation entry to open its excerpt. Software access supports the manager approval step and Developer onboarding supports SSO. Checkout questions switch to the two log entries. Personal shows 7:55 departure, 8:20 arrival and the 8:40 train. Unknown phrases reopen scoped examples.
- **Production** The Qwen 3 and Ollama label is illustrative. The mock uses keyword matching. Send real questions in an authenticated request body with the selected workspace and session. Handle degraded or unavailable models, missing evidence and revoked citations explicitly. Drop late answers after a space switch.

## alert

**Incident brief** · [Mobile.tsx · Brief](https://github.com/chriscase/ContextDesk/blob/3ccc729b1955c9cf074a3f487a7474b373009f8a/storybook/src/Mobile.tsx) · [mobile.css](https://github.com/chriscase/ContextDesk/blob/3ccc729b1955c9cf074a3f487a7474b373009f8a/storybook/src/styles/mobile.css) · E5-08

[![Frozen incident brief with a full payments pool and two timestamped trace events](../references/dark/alert.webp)](../references/dark/alert.webp)

- **Layout** Mark Inbox active. Show INC-248, Checkout latency, frozen snapshot #04 and UTC before the graphic. Inside a card with 17 px padding, scale the 300 × 82 plot to the available width. Retain the textual 40 / 40 peak and three time labels. Put the interpretation and two trace rows underneath so the chart is optional for comprehension.
- **Interaction** Open Payments service to inspect 14:32:02.104 UTC and API gateway for the 504 at 14:32:02.481. Both carry trace `8fa21d`. The 377 ms ordering leaves the cause open. Ask about this trace routes to [answer](#answer). Personal and agent-only sessions have no access.
- **Production** The plotted series and evidence are synthetic. Production must verify independent War Room authorization, snapshot identity, fingerprint and excerpt visibility. Pass the frozen snapshot reference into the question. A newer snapshot needs an explicit switch. If access expires, remove cached detail and disable follow-up.

## watch

**Remote progress** · [Mobile.tsx · Agent](https://github.com/chriscase/ContextDesk/blob/3ccc729b1955c9cf074a3f487a7474b373009f8a/storybook/src/Mobile.tsx) · [MobileTools.tsx · AgentHome](https://github.com/chriscase/ContextDesk/blob/3ccc729b1955c9cf074a3f487a7474b373009f8a/storybook/src/MobileTools.tsx) · [mobile.css](https://github.com/chriscase/ContextDesk/blob/3ccc729b1955c9cf074a3f487a7474b373009f8a/storybook/src/styles/mobile.css) · E5-06 · E5-11

[![Atlas activity with two completed steps, proposed regression test and review action](../references/dark/watch.webp)](../references/dark/watch.webp)

- **Layout** Keep Agents active. Show the agent and service name above a 17 px padded task card with a four-part progress meter and the text “2 of 4 steps complete”. Stack events vertically. Prepared a regression test opens a sheet with the seven-line diff and expected 503. Keep code scrolling within the sheet on narrow screens.
- **Interaction** On the Engineering review connection, open Atlas #184. Show Waiting for you, Testing or Paused according to the shared request state. Review request becomes View receipt after either decision. Other connections show Piper or Iris with read-only task counts, submitted instructions and delegation.
- **Production** The progress feed is static. Subscribe to public Run events by host, Run ID and sequence. On reconnect, fetch missing pages and flag gaps before claiming current status. Public events omit commands and patches. Fetch authorized review detail separately, hiding the diff link when the host cannot provide it.

## approval

**One-time approval** · [Mobile.tsx · Approval](https://github.com/chriscase/ContextDesk/blob/3ccc729b1955c9cf074a3f487a7474b373009f8a/storybook/src/Mobile.tsx) · [mobile.css](https://github.com/chriscase/ContextDesk/blob/3ccc729b1955c9cf074a3f487a7474b373009f8a/storybook/src/styles/mobile.css) · E5-11 · E5-12

[![Exact checkout test command with isolated worktree, restrictions and decision actions](../references/dark/approval.webp)](../references/dark/approval.webp)

- **Layout** Keep Agents active. Identify Atlas, run #184 and studio-01 above the exact command `npm test -- checkout`. Group the isolated checkout-api worktree, two-minute limit, no network and no push together. Explain repository code execution and possible writes. Open Review changes before deciding. Use two 48 px minimum buttons in a 1 to 1.5 split with a 10 px gap. Stack them if enlarged text would clip.
- **Interaction** Deny resolves immediately in the example. Allow once opens a **simulated** biometric check. Confirm approval records the receipt across this tab and [desktop](grokptah.md#approvals). Cancel or failed verification keeps the request pending. A stale request blocks both decisions until refreshed. Offline decisions are never queued.
- **Production** Native confirmation must bind fresh device proof to the actor, request digest, Run, grant generation and expiry. Revalidate atomically at the host. On an uncertain response, reconcile by decision ID and show the winning receipt. Never offer persistent permission or promotion here.

## inbox

**Inbox** · [MobileTools.tsx · PhoneInbox](https://github.com/chriscase/ContextDesk/blob/3ccc729b1955c9cf074a3f487a7474b373009f8a/storybook/src/MobileTools.tsx) · [Mobile.tsx](https://github.com/chriscase/ContextDesk/blob/3ccc729b1955c9cf074a3f487a7474b373009f8a/storybook/src/Mobile.tsx) · [mobile.css](https://github.com/chriscase/ContextDesk/blob/3ccc729b1955c9cf074a3f487a7474b373009f8a/storybook/src/styles/mobile.css) · E5-07

[![Engineering inbox with filters, the checkout test request and incident handoff](../references/dark/inbox.webp)](../references/dark/inbox.webp)

- **Layout** Label the current space and device before the Inbox heading. Fit All, Agents and Notes into a single segmented row with 40 px minimum controls. Show a reviewable request or receipt first, then new records in reverse insertion order. Expand 52 px summary rows in place and wrap long note text and URLs. Use a device-specific empty state.
- **Interaction** All includes the incident or itinerary when ContextDesk is available. Agents keeps decisions and tasks. Notes keeps captures. Open the request, read a saved note or inspect an Atlas assignment in the [desktop queue](grokptah.md#queue). Limit creation shortcuts to the selected filter and available product.
- **Production** Only local fixture records appear here. Native push payloads should contain opaque references and generic copy. Resolve the selected host and current grant after unlock before fetching detail. Deduplicate notifications against the event feed and prevent a stale badge or deep link from disclosing another workspace.

## pocket

**Mobile spaces** · [MobileTools.tsx · Spaces and DeviceSelector](https://github.com/chriscase/ContextDesk/blob/3ccc729b1955c9cf074a3f487a7474b373009f8a/storybook/src/MobileTools.tsx) · [Mobile.tsx](https://github.com/chriscase/ContextDesk/blob/3ccc729b1955c9cf074a3f487a7474b373009f8a/storybook/src/Mobile.tsx) · [mobile.css](https://github.com/chriscase/ContextDesk/blob/3ccc729b1955c9cf074a3f487a7474b373009f8a/storybook/src/styles/mobile.css) · E5-04

[![Spaces with Engineering and Personal choices, paired hosts and available capabilities](../references/dark/pocket.webp)](../references/dark/pocket.webp)

- **Layout** Place the two 40 px space choices above the privacy description. Each device row is at least 68 px high and shows its available products and selected checkmark. Follow with a capability list, Open space and Pair a device. At narrow widths retain full host names and wrap secondary descriptions.
- **Interaction** Switching spaces remembers a separate selected device. Engineering offers work-01 and work-laptop. With both products on work-01, ContextDesk supplies the evidence and GrokPtah on studio-01 runs Atlas. Personal offers studio-01 and travel-laptop with private trip material and Piper where enabled. Selecting a device immediately recomputes available actions.
- **Production** The mock uses unique device labels. In production key caches, drafts, events and navigation by principal, product, stable host ID and workspace. Cancel outstanding requests on switch. A hosted Personal workspace requires deliberate setup. ContextDesk’s existing local-only personal memory stays on its original device.

## pair

**Pair a device** · [MobileTools.tsx · Pair](https://github.com/chriscase/ContextDesk/blob/3ccc729b1955c9cf074a3f487a7474b373009f8a/storybook/src/MobileTools.tsx) · [Mobile.tsx](https://github.com/chriscase/ContextDesk/blob/3ccc729b1955c9cf074a3f487a7474b373009f8a/storybook/src/Mobile.tsx) · [mobile.css](https://github.com/chriscase/ContextDesk/blob/3ccc729b1955c9cf074a3f487a7474b373009f8a/storybook/src/styles/mobile.css) · E5-02 · E5-03

[![Sample invitation with a host picker, product choices and QR or manual entry](../references/dark/pair.webp)](../references/dark/pair.webp)

- **Layout** Keep Spaces active. Follow the illustrated scan card with the current space’s device list, three product segments and the primary scan action. Manual entry uses a full-width 16 px monospace field with a numeric keyboard. Keep verification and its error message visible above the keyboard.
- **Interaction** Choose ContextDesk, GrokPtah or Both. Scan sample QR bypasses the camera. Manual mode accepts six digits and recognizes only `842613`. Show the host, workspace, demo fingerprint and individual grants. Require the match checkbox before confirmation. Cancel, invalid input, expiry and offline status leave existing grants unchanged. The success view links to [spaces](#pocket).
- **Production** Pairing changes only the phone fixture. A real invitation requires authenticated encrypted transport, a single-use challenge, expiration and independent grant issuance for each service. Store device credentials in native secure storage. The existing external chat pairing endpoint and operator-level GrokPtah credentials are unsuitable for this flow.

## capture

**Capture** · [MobileTools.tsx · Capture](https://github.com/chriscase/ContextDesk/blob/3ccc729b1955c9cf074a3f487a7474b373009f8a/storybook/src/MobileTools.tsx) · [Mobile.tsx](https://github.com/chriscase/ContextDesk/blob/3ccc729b1955c9cf074a3f487a7474b373009f8a/storybook/src/Mobile.tsx) · [mobile.css](https://github.com/chriscase/ContextDesk/blob/3ccc729b1955c9cf074a3f487a7474b373009f8a/storybook/src/styles/mobile.css) · E5-09

[![Quick capture with voice, photo and link choices and a sample voice waveform](../references/dark/capture.webp)](../references/dark/capture.webp)

- **Layout** Keep Home active. Present Voice, Photo and Link above one preview. Render the eight-second voice sample as a 292 × 100 waveform, the photo as a ruled note and the link as wrapping text. Review draft replaces the preview with a four-row, 16 px editable field capped at 500 characters. Keep the destination and audience immediately before confirmation.
- **Interaction** Engineering saves to shared team notes. Personal saves to the selected private workspace. Disable saving for blank text or offline status. Discard clears the draft. Confirm save creates one text record and links to [inbox](#inbox). The sample reads no microphone, camera or website and sends no attachment to an agent.
- **Production** Request native permissions only when the chosen source requires them. Keep draft extraction local or get explicit consent for remote processing. Recheck the destination at commit, use a scoped note operation with a mutation ID and reconcile uncertain writes before offering retry.

## assign

**Assign a task** · [MobileTools.tsx · Assign](https://github.com/chriscase/ContextDesk/blob/3ccc729b1955c9cf074a3f487a7474b373009f8a/storybook/src/MobileTools.tsx) · [Operations.tsx · useEnqueue](https://github.com/chriscase/ContextDesk/blob/3ccc729b1955c9cf074a3f487a7474b373009f8a/storybook/src/Operations.tsx) · [mobile.css](https://github.com/chriscase/ContextDesk/blob/3ccc729b1955c9cf074a3f487a7474b373009f8a/storybook/src/styles/mobile.css) · E5-10

[![Delegation draft showing the agent, optional excerpt and read-only run limits](../references/dark/assign.webp)](../references/dark/assign.webp)

- **Layout** Keep Agents active. Put the receiving agent, service and purpose above a three-row instruction field limited to 140 characters. When both services are available, show the exact optional excerpt beside an unchecked box. Wrap long instructions in review. Keep read-only authority, one run, five minutes and 4,000 tokens visible in both steps.
- **Interaction** Review task requires nonblank instructions and connectivity. Edit task preserves the draft. Confirm delegation creates a scoped inbox receipt. The Engineering Atlas example also adds a [queue item](grokptah.md#queue) with the phone source. Private tasks remain in the selected device’s example records. No execution starts.
- **Production** Production must authorize the excerpt export and receiving agent separately, then submit one bounded Work request with an idempotency key. Validate scope, limits and owner on the service. If the sender loses access before confirmation, discard the attachment and reopen review. Track the returned Work ID independently from any subsequent Run ID.
