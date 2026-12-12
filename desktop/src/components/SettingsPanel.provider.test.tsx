import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

import { SettingsPanel } from "./SettingsPanel";
import { api } from "../lib/api";

vi.mock("../lib/api", () => ({
  api: {
    settingsSnapshot: vi.fn(),
    authState: vi.fn(),
    setModel: vi.fn(),
    upsertProviderProfile: vi.fn(),
    discoverProviderModels: vi.fn(),
    qualifyProviderModel: vi.fn(),
    deleteProviderProfile: vi.fn(),
  },
}));

const profile = {
  id: "company-gateway",
  label: "Company gateway",
  baseUrl: "https://gateway.example/v1",
  deadlineClass: "standard" as const,
  credentialSet: true,
  managedByEnv: false,
  models: [
    {
      id: "Team/Code:Cheap",
      displayName: "Team/Code:Cheap",
      supportsTools: false,
      supportsStream: false,
      supportsImageInput: false,
      computerUseTier: "none" as const,
      computerCapabilitySource: "unknown" as const,
      effortOptions: ["low"],
      capabilitySource: "unknown" as const,
    },
  ],
};

describe("provider profile settings (#278)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.settingsSnapshot).mockResolvedValue({
      model: "grok-4.5",
      effort: "none",
      gatewayProviderId: profile.id,
      gatewayProfiles: [profile],
    });
    vi.mocked(api.upsertProviderProfile).mockResolvedValue(undefined);
    vi.mocked(api.discoverProviderModels).mockResolvedValue([]);
    vi.mocked(api.qualifyProviderModel).mockResolvedValue({
      providerId: profile.id,
      modelId: profile.models[0].id,
      basicGeneration: { status: "pass", detail: "Basic generation passed" },
      nativeToolCall: { status: "fail", detail: "No native tool call" },
      toolResultContinuation: { status: "fail", detail: "Not attempted" },
      streaming: { status: "degraded", detail: "JSON response" },
      codingReady: false,
      semanticObservation: { status: "fail", detail: "Not attempted" },
      staleObservationRecovery: { status: "fail", detail: "Not attempted" },
      computerUseTier: "none",
    });
  });

  afterEach(cleanup);

  it("shows no secret and preserves an opaque manual model id through qualification", async () => {
    render(
      <SettingsPanel
        open
        onClose={() => {}}
        models={[]}
        auth={{ signed_in: false }}
        onAuthChange={() => {}}
        onChromeChange={() => {}}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Auth" }));
    await screen.findByTestId("settings-gateway");
    const key = screen.getByTestId("gateway-api-key") as HTMLInputElement;
    expect(key.type).toBe("password");
    expect(key.value).toBe("");
    expect(key.placeholder).toContain("Saved");

    const model = screen.getByTestId("gateway-model-id") as HTMLInputElement;
    fireEvent.change(model, { target: { value: " Team/Code:Cheap " } });
    fireEvent.click(screen.getByTestId("gateway-qualify"));

    await waitFor(() =>
      expect(api.upsertProviderProfile).toHaveBeenCalledWith(
        profile.id,
        profile.label,
        profile.baseUrl,
        " Team/Code:Cheap ",
        "standard",
        [],
        null,
      ),
    );
    expect(api.qualifyProviderModel).toHaveBeenCalledWith(
      profile.id,
      " Team/Code:Cheap ",
    );
    expect(await screen.findByText(/Discussion only/)).toHaveTextContent(
      /native tools: No native tool call/,
    );
  });

  it("reports semantic Computer eligibility only after stale-frame recovery", async () => {
    vi.mocked(api.qualifyProviderModel).mockResolvedValue({
      providerId: profile.id,
      modelId: profile.models[0].id,
      basicGeneration: { status: "pass", detail: "Basic generation passed" },
      nativeToolCall: { status: "pass", detail: "Native tool call passed" },
      toolResultContinuation: { status: "pass", detail: "Continuation passed" },
      streaming: { status: "pass", detail: "Streaming passed" },
      codingReady: true,
      semanticObservation: { status: "pass", detail: "Exact element selected" },
      staleObservationRecovery: { status: "pass", detail: "Replacement frame used" },
      computerUseTier: "semantic_act",
    });
    render(
      <SettingsPanel
        open
        onClose={() => {}}
        models={[]}
        auth={{ signed_in: false }}
        onAuthChange={() => {}}
        onChromeChange={() => {}}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Auth" }));
    await screen.findByTestId("settings-gateway");
    fireEvent.click(screen.getByTestId("gateway-qualify"));

    expect(
      await screen.findByText("Qualified for coding tools and semantic Computer Use"),
    ).toBeTruthy();
  });
});

describe("desktop model routes", () => {
  const gateway = {
    id: "opaque-selector", display_name: "Gateway model",
    provider_id: profile.id, wire_model_id: profile.models[0].id,
    supports_effort: false, supports_tools: true, capability_source: "declared",
  };
  const builtin = {
    id: "grok-build", display_name: "Grok Build", provider_id: "xai",
    wire_model_id: "different-wire-id", supports_effort: true,
    supports_tools: true, capability_source: "measured",
  };
  const login = { signed_in: true, method: "grok_build:oidc" };
  const pass = { status: "pass" as const, detail: "Passed" };
  const fail = { status: "fail" as const, detail: "Unavailable" };
  const report = {
    providerId: profile.id, modelId: profile.models[0].id, basicGeneration: pass,
    nativeToolCall: fail, toolResultContinuation: { ...fail, detail: "Native tool prerequisite did not pass" }, streaming: pass, codingReady: false,
    semanticObservation: fail, staleObservationRecovery: fail, computerUseTier: "none" as const,
  };
  const snapshot = (overrides = {}) => ({
    model: gateway.id, gatewayProfiles: [{ ...profile, ...overrides }],
  });
  async function open(auth = login) {
    render(
      <SettingsPanel open models={[gateway, builtin]} auth={auth}
        onClose={() => {}} onAuthChange={() => {}} onChromeChange={() => {}} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Models & usage" }));
    await screen.findByText(profile.id);
  }
  function probe() {
    fireEvent.click(screen.getByRole("button", { name: "Review qualification" }));
    fireEvent.click(screen.getByRole("button", { name: "Send probe" }));
  }
  function previewBuiltin() {
    fireEvent.click(screen.getByRole("button", { name: "Model to inspect" }));
    fireEvent.click(screen.getByRole("option", { name: /Grok Build/ }));
  }
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.settingsSnapshot).mockResolvedValue(snapshot());
    vi.mocked(api.authState).mockResolvedValue(login);
    vi.mocked(api.qualifyProviderModel).mockResolvedValue(report);
  });
  afterEach(() => {
    cleanup();
    expect(api.setModel).not.toHaveBeenCalled();
    expect(api.upsertProviderProfile).not.toHaveBeenCalled();
    expect(api.discoverProviderModels).not.toHaveBeenCalled();
  });

  it("separates loopback transport from downstream billing and requires explicit consent", async () => {
    vi.mocked(api.settingsSnapshot).mockResolvedValue(snapshot({ baseUrl: "http://[::1]:8000/v1" }));
    await open();
    expect(screen.getByText("Loopback gateway")).toBeTruthy();
    expect(screen.getByText("Declared · unverified")).toBeTruthy();
    expect(screen.getByText(/forward requests/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Review qualification" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    previewBuiltin();
    expect(screen.getByText("Grok Build account")).toBeTruthy();
    expect(screen.getByText("Saved measurement")).toBeTruthy();
    expect(api.qualifyProviderModel).not.toHaveBeenCalled();
    expect(api.authState).not.toHaveBeenCalled();
  });

  it("qualifies the exact compatible model and discards its text-only result on route change", async () => {
    await open();
    probe();
    expect(await screen.findByText(/Discussion only/)).toBeTruthy();
    expect(screen.getByText("Skipped")).toBeTruthy();
    expect(api.qualifyProviderModel).toHaveBeenCalledWith(profile.id, profile.models[0].id);
    previewBuiltin();
    expect(screen.queryByText(/Discussion only/)).toBeNull();
  });

  it("uses the built-in catalog ID and does not expose raw failures", async () => {
    vi.mocked(api.qualifyProviderModel).mockRejectedValue(new Error("HTTP 429 secret-response"));
    await open();
    previewBuiltin();
    probe();
    expect(await screen.findByRole("alert")).toHaveTextContent("Rate or quota limit");
    expect(screen.queryByText(/secret-response/)).toBeNull();
    expect(api.qualifyProviderModel).toHaveBeenCalledWith("xai", builtin.id);
  });

  it("withdraws consent when the saved endpoint changes before submission", async () => {
    await open();
    vi.mocked(api.settingsSnapshot).mockResolvedValue(snapshot({ baseUrl: "https://replacement.example" }));
    probe();
    expect(await screen.findByText(/Route changed/)).toBeTruthy();
    expect(api.qualifyProviderModel).not.toHaveBeenCalled();
  });

  it("blocks environment profiles and display-only xAI sessions", async () => {
    vi.mocked(api.settingsSnapshot).mockResolvedValue(snapshot({ managedByEnv: true }));
    await open({ signed_in: true, method: "local" });
    expect(screen.getByText(/Environment profiles/)).toBeTruthy();
    previewBuiltin();
    expect(screen.getByText(/Check xAI credentials/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Review qualification" })).toBeNull();
  });

  it("never describes failed text generation as discussion ready", async () => {
    vi.mocked(api.qualifyProviderModel).mockResolvedValue({
      ...report, basicGeneration: { ...fail, detail: "provider request failed (HTTP 401)" },
    });
    await open();
    probe();
    expect(await screen.findByText(/Access denied/)).toBeTruthy();
    expect(screen.queryByText(/Discussion only/)).toBeNull();
  });
});

it("requires renewed consent to send a saved gateway key to a different endpoint", async () => {
  vi.mocked(api.settingsSnapshot).mockResolvedValue({
    gatewayProfiles: [profile], gatewayProviderId: profile.id,
  });
  render(
    <SettingsPanel open models={[]} auth={{ signed_in: false }} onClose={() => {}}
      onAuthChange={() => {}} onChromeChange={() => {}} />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Auth" }));
  const base = await screen.findByDisplayValue(profile.baseUrl);
  fireEvent.change(base, { target: { value: "https://changed.example/v1" } });
  for (const action of ["gateway-save", "gateway-discover", "gateway-qualify"]) {
    expect(screen.getByTestId(action)).toBeDisabled();
  }
  fireEvent.click(screen.getByRole("checkbox", { name: /Use the saved key/ }));
  expect(screen.getByTestId("gateway-save")).toBeEnabled();
  fireEvent.change(base, { target: { value: "https://another.example/v1" } });
  expect(screen.getByTestId("gateway-save")).toBeDisabled();
  fireEvent.change(screen.getByTestId("gateway-api-key"), { target: { value: "replacement" } });
  expect(screen.getByTestId("gateway-save")).toBeEnabled();
  cleanup();
});
