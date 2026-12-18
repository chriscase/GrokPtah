# GrokPtah

**Run agents on your own computer or private server. See what they're working on and decide what to let through.**

[Try the demo](#quick-start) · [Run the desktop app](#run-the-desktop-app) · [Host a service](#keep-work-running) · [Tour the interface](storybook/implementation/README.md)

![GrokPtah Command Center in dark mode showing a checkout regression awaiting review, four agents and three open workspaces](storybook/implementation/command-dark.png)

Give one agent a code review, ask another to gather material for a daily brief, then pick up an interrupted investigation. GrokPtah brings their conversations, pending requests and run history into one desktop app.

This guide covers the [Studio preview branch](https://github.com/chriscase/GrokPtah/pull/634). The screenshots use synthetic records in working interfaces. For design studies and upcoming changes, see the [Storybook handoff](storybook/README.md) and [delivery epic](https://github.com/chriscase/GrokPtah/issues/633).

## Quick start

**Explore a checkout incident in your browser.** All you need is Git and [Node.js 24 LTS](https://nodejs.org/) with npm. The demo runs on your computer without a model account, Rust build or access to your projects.

```sh
git clone --branch integrate/design-studio https://github.com/chriscase/GrokPtah.git
cd GrokPtah/desktop
npm ci
npm run demo
```

Open the local URL printed in the terminal. To take the demo with you, run `npm run demo:static` instead and open `desktop/.demo/GrokPtah.html` in a browser. The single file includes the sample data and artwork.

A sample agent has proposed a way to keep checkout from waiting indefinitely for a database connection.

1. Select **Verify checkout pool regression**. Choose **Expand → Split** and compare the implementation with the test in the second file.
2. Close the review and the request panel. Open **Atlas**, select **run-184** and expand **Usage & cost** to see what the run recorded.
3. Return to **Command Center** and choose **Build an agent → Code review**. Set **Relative folder** to `src`, check the requested access, then select **Review proposal** to see what the agent would be allowed to read.

| Inspect a change | Define a job |
| --- | --- |
| ![Split patch review with a proposed timeout and a separate test file](storybook/implementation/demo-patch.png) | ![Code review proposal with a folder, time and token limits, and requested reads](storybook/implementation/demo-builder.png) |

The demo uses in-memory sample data. You can inspect work and edit a draft. Execution, approvals, file import and export are unavailable here. Use **Reset demo** to start over or Ctrl+C in the terminal to quit.

## Run the desktop app

Use the [checkout above](#quick-start). Install [Rust via rustup](https://rustup.rs/) for the [pinned toolchain](rust-toolchain.toml), the [Tauri 2 prerequisites](https://v2.tauri.app/start/prerequisites/) and the Protocol Buffers compiler (`protoc`). On macOS, install the Xcode Command Line Tools and run `brew install protobuf`. See [developer setup](docs/DEV_SETUP.md) for build details.

From the repository root, run the following. Skip `npm ci` if you already installed the demo dependencies.

```sh
cd desktop
npm ci
npm run tauri:dev
```

1. Open a folder you trust. Select **Lanes → Command Center**. Enable **Open on launch** to return there after session restoration.
2. For real runs, configure the built-in xAI connection with your API key or a supported Grok Build login. To use a compatible endpoint, go to **Settings → Auth → Model providers** and [add a profile](docs/PROVIDER_PROFILES.md).
3. Start with a narrow task such as *“Read the checkout tests. Which one covers a full connection pool? Cite the file and leave it unchanged.”* Review permission requests and inspect the run before broadening access.

Provider calls, including live capability checks, may incur charges. [Access depends on the provider and product](docs/PROVIDER_PRODUCT_BOUNDARIES.md). A consumer subscription alone doesn't establish API access.

## Features (desktop)

| When you want to… | Use |
| --- | --- |
| Find a conversation | **Command Center** groups open workspaces, called Lanes, alongside agents and requests. Press Ctrl+K or ⌘K to filter the current view. |
| Understand an interruption | Open the **Run** to inspect its recorded events, permissions and usage. Missing prices or incomplete measurements remain visible. [Run records](docs/DURABLE_RUNS.md) |
| Review proposed code | Open **Work** to inspect the candidate patch. For supported isolated changes, Apply and Discard recheck the reviewed content and Work revision. [Subagent working folders](docs/SUBAGENT_ISOLATION.md) |
| Repeat a task | Inspect **Routines** and their activation history. The runtime can schedule work. Creating scheduled triggers in the desktop UI is still planned. [Routines and activations](docs/DURABLE_ROUTINES.md) |
| Describe a new agent | **Build an agent** creates a disabled proposal you can review and export. Saving a proposal grants no access and starts no run. [Builder walkthrough](storybook/implementation/README.md) |

## Bring an investigation into GrokPtah

A team investigating checkout timeouts in [ContextDesk War Room](https://github.com/chriscase/ContextDesk/blob/integrate/design-studio/README.md#from-two-log-lines-to-a-team-decision) can export a question like *“What test would catch a slow connection pool before release?”* GrokPtah works independently of ContextDesk.

![Agent builder showing a reviewed case summary, remaining uncertainty and the proposed follow-up check](storybook/implementation/evidence.png)

Try the [sample summary](desktop/scripts/fixtures/reviewed-evidence.json) in the **desktop app**. Choose **Build an agent → Import JSON**, review the observation and uncertainty, then choose **Use as draft**. Select a Lane and decide which reads to request. The summary stays separate from the agent's instructions.

This is a manual, unsigned file exchange. It provides no case access, automatic execution or return channel. [Read the handoff rules](storybook/implementation/README.md#import-a-reviewed-summary).

## Keep work running

The desktop can own the runtime locally. To keep it available after closing your laptop, run [grokptah-service](docs/HEADLESS_SERVICE.md) on an always-on machine and connect a client to that service.

- Use a separate `GROKPTAH_HOME` for the service. Only one runtime should own a home at a time.
- Start with the authenticated loopback listener on `127.0.0.1:39200`. For remote clients, follow the service guide and protect the connection with a trusted tunnel or TLS.
- Keep credentials and project contents out of public issues. Review tools, hooks and permissions before allowing unattended work.

## Development

The desktop uses React and Tauri with a Rust runtime. For the upstream-style terminal interface, run `cargo run -p xai-grok-pager-bin` from the repository root. To verify the browser tour, run `npm run test:demo` from `desktop` with Playwright Chromium installed.

[Architecture](docs/ARCHITECTURE.md) · [Verification](docs/VERIFICATION.md) · [Evaluation harness](docs/PARITY_EVALS.md) · [Design references](storybook/references/README.md)

## License and credits

GrokPtah is an independent fork of [xAI's Grok Build](https://github.com/xai-org/grok-build), licensed under [Apache 2.0](LICENSE). The inherited [contribution](CONTRIBUTING.md) and [security](SECURITY.md) files describe upstream policies. Report fork-specific vulnerabilities privately to the fork maintainers.

[Third-party notices](THIRD-PARTY-NOTICES) · [Additional credits](third_party/NOTICE)
