import { useEffect, useRef, useState } from "react";
import { api } from "../lib/api";
import { StyledSelect } from "./StyledSelect";
import type {
  AuthState, ModelInfo, ProviderProfileSummary, ProviderQualificationReport,
} from "../lib/protocol";
import "../styles/studio-tokens.css";
import "../styles/provider-routes.css";

type Props = {
  models: ModelInfo[];
  auth: AuthState;
  profiles: ProviderProfileSummary[];
  defaultId?: string;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  onRefresh: () => void;
  onManage: () => void;
};

function endpoint(profile?: ProviderProfileSummary) {
  if (!profile) return;
  try {
    const url = new URL(profile.baseUrl);
    if (url.username || url.password || url.search || url.hash) return;
    const loopback = /^(localhost|127(?:\.\d+){3}|\[::1\])$/.test(url.hostname);
    if (url.protocol !== "https:" && !(loopback && url.protocol === "http:")) return;
    return { origin: url.origin, loopback };
  } catch {
    return;
  }
}

function xaiCredential(auth: AuthState) {
  if (!auth.signed_in || auth.method === "local") return;
  if (auth.method === "api_key" || auth.method === "grok_build:api_key") return "xAI API key";
  if (auth.method?.startsWith("grok_build:")) return "Grok Build account";
  if (auth.method === "token_command") return "Token command";
  return;
}

function evidence(model: ModelInfo) {
  switch (model.capability_source) {
    case "measured": return "Saved measurement";
    case "declared": return "Declared · unverified";
    default: return "Catalog only · unverified";
  }
}

// The bridge intentionally omits billing, quota and a persisted text result.
// Never infer these from the presence of a model, a key, or a tool flag.
const checks = [
  ["Text generation", "basicGeneration"],
  ["Native tool call", "nativeToolCall"],
  ["Tool continuation", "toolResultContinuation"],
  ["Streaming", "streaming"],
  ["Computer observation", "semanticObservation"],
  ["Stale frame recovery", "staleObservationRecovery"],
] as const;

function remedy(message: string) {
  if (/\b(401|403)\b|unauthorized|forbidden/i.test(message)) {
    return "Access denied. Check the credential and model permissions in Auth.";
  }
  if (/\b429\b|quota|rate.limit/i.test(message)) {
    return "Rate or quota limit. Check provider limits before trying again.";
  }
  return "";
}

function outcome(report: ProviderQualificationReport) {
  const issue = remedy(checks.map(([, key]) => report[key].detail).join(" "));
  if (issue) return issue;
  if (report.basicGeneration.status !== "pass") return "Text failed. Check model availability and access.";
  if (!report.codingReady) return "Discussion only. Coding requires native tools and tool continuation.";
  return "Coding checks passed. Computer actions still require separate authorization.";
}

// Compare visible route metadata before issuing a probe. The native host owns
// final endpoint resolution and credential identity, neither is a browser claim.
function binding(model: ModelInfo, auth: AuthState, profiles: Props["profiles"]) {
  const profile = profiles.find((item) => item.id === model.provider_id);
  return JSON.stringify([
    model.id, model.provider_id, model.wire_model_id,
    model.provider_id === "xai"
      ? [auth.signed_in, auth.method, auth.display_name]
      : [profile?.baseUrl, profile?.managedByEnv, profile?.credentialSet,
        profile?.models.some((item) => item.id === model.wire_model_id)],
  ]);
}

export function ProviderRoutes(props: Props) {
  const { models, defaultId, profiles, auth, busy, onManage } = props;
  const [preview, setPreview] = useState<string>();
  const model = models.find((item) => item.id === (preview ?? defaultId));
  return (
    <section className="settings-section studio-ptah provider-routes" aria-label="Models and usage">
      <h2>Models &amp; usage</h2>
      <p>Inspect saved desktop routes. Browsing sends no probes and keeps your default model.</p>
      <label>
        Model to inspect
        <StyledSelect
          aria-label="Model to inspect"
          disabled={busy || models.length === 0}
          value={model?.id ?? ""}
          onChange={setPreview}
          options={[
            ...(!model ? [{ value: "", label: models.length ? "Choose a listed model" : "No models listed", disabled: true }] : []),
            ...models.map((item) => ({
              value: item.id,
              label: `${item.display_name} · ${item.provider_id ?? "Unknown"}${item.id === defaultId ? " (default)" : ""}`,
            })),
          ]}
        />
      </label>
      {!model && <p role="status">The selected model is missing from the desktop catalog. Check Auth and Defaults.</p>}
      {model && <RouteDetails key={binding(model, auth, profiles)} {...props} model={model} />}
      <button type="button" disabled={busy} onClick={onManage}>Manage credentials &amp; profiles →</button>
    </section>
  );
}

function RouteDetails({
  model, profiles, auth, busy, setBusy, onRefresh, defaultId,
}: Props & { model: ModelInfo }) {
  const [confirm, setConfirm] = useState(false);
  const [report, setReport] = useState<ProviderQualificationReport>();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const xai = model.provider_id === "xai";
  const profile = profiles.find((item) => item.id === model.provider_id);
  const url = endpoint(profile);
  const route = xai ? "Built-in xAI" : !url ? "Unknown route"
    : url.loopback ? "Loopback gateway" : "HTTPS gateway";
  const authLabel = xai ? xaiCredential(auth) ?? "No verified credential type"
    : !profile ? "Unknown" : !profile.credentialSet ? "No key reported"
    : profile.managedByEnv ? "Environment key" : "Profile key configured";
  // Native xAI qualification takes the catalog id. Compatible profiles use the
  // exact opaque model id, not the encoded desktop selection key.
  const provider = model.provider_id;
  const id = xai ? model.id : model.wire_model_id;
  const blocked = xai ? (!xaiCredential(auth) ? "Check xAI credentials in Auth first." : "")
    : profile?.managedByEnv ? "Environment profiles cannot save qualification results."
    : !url || !profile?.models.some((entry) => entry.id === id)
      ? "Save this exact profile and model in Auth first." : "";
  const saved = model.capability_source === "measured" && (xai || (!!url && !blocked));
  const stored = (value?: boolean) => saved && value != null ? (value ? "Passed" : "Not qualified") : "Unverified";

  async function qualify() {
    if (busy || blocked || !confirm || !provider || !id) return;
    setBusy(true);
    setPending(true);
    setConfirm(false);
    setReport(undefined);
    setError("");
    try {
      const before = binding(model, auth, profiles);
      const current = xai ? binding(model, await api.authState(), profiles)
        : binding(model, auth, (await api.settingsSnapshot()).gatewayProfiles as Props["profiles"] ?? []);
      if (!mounted.current) return;
      if (before !== current) {
        setError("Route changed. No probe was sent. Review the refreshed settings.");
        onRefresh();
        return;
      }
      const result = await api.qualifyProviderModel(provider, id);
      if (result.providerId === provider && result.modelId === id) {
        setReport(result);
      } else {
        setError("The host returned a different route. No result is shown.");
      }
      onRefresh();
    } catch (cause) {
      setError(remedy(String(cause)) || "No qualification result. Check the host, endpoint and credentials.");
    } finally {
      setPending(false);
      setBusy(false);
    }
  }

  return (
    <>
      <div className="route-card">
        <header>{route}<small>{model.id === defaultId ? "Default" : "Preview"}</small></header>
        <strong>{model.display_name}</strong>
        <dl>
          <dt>Profile</dt><dd>{provider ?? "Unknown"}</dd>
          <dt>Destination</dt><dd>{xai ? "Host resolved · overrides possible" : url?.origin ?? "Unavailable"}</dd>
          <dt>Wire ID</dt><dd><code>{model.wire_model_id ?? "Unknown"}</code></dd>
          <dt>Credential</dt><dd>{authLabel}</dd>
          <dt>Availability</dt><dd>{!report ? "Unverified"
            : report.basicGeneration.status === "pass" ? "Text probe passed" : "Text probe failed"}</dd>
        </dl>
      </div>
      <div className="route-card">
        <h3>Usage &amp; billing</h3>
        <p>{xai
          ? "API billing and Grok Build allowances are separate. X subscriptions and Grok Bot quota are not verified here."
          : url?.loopback
            ? "A loopback endpoint can forward requests off this device. Check its upstream and costs."
            : "The gateway controls routing and charges. API compatibility does not establish a chat subscription."}</p>
        <dl>
          <dt>Quota &amp; price</dt><dd>Unknown</dd>
          <dt>Accounting</dt><dd>Per Run when reported</dd>
        </dl>
        <p>See Run history for recorded token counts. Check your provider for actual charges.</p>
      </div>
      <div className="route-card" aria-live="polite">
        <h3>Capabilities</h3>
        <p>{report ? "Latest probe · this view" : blocked ? "Route unavailable for testing" : evidence(model)}</p>
        {report ? (
          <>
            <dl>
              {checks.map(([label, key]) => (
                <div className="route-check" key={key}>
                  <dt>{label}</dt>
                  {/prerequisite did not pass|not attempted/i.test(report[key].detail)
                    ? <dd>Skipped</dd>
                    : <dd data-status={report[key].status}>{report[key].status}</dd>}
                </div>
              ))}
            </dl>
            <p>{outcome(report)}</p>
          </>
        ) : (
          <dl>
            <dt>Text</dt><dd>Unknown</dd>
            <dt>Coding tools</dt><dd>{stored(model.supports_tools)}</dd>
            <dt>Streaming</dt><dd>{stored(model.supports_stream)}</dd>
            <dt>Computer</dt><dd>{(xai || !blocked) && model.computer_capability_source === "measured"
              ? model.computer_use_tier?.replaceAll("_", " ") ?? "Unknown" : "Unverified"}</dd>
          </dl>
        )}
        {error && <p role="alert">{error}</p>}
        {blocked ? <p>{blocked}</p> : confirm ? (
          <div className="route-consent">
            <p>Send synthetic prompts to {provider} for <code>{id}</code>? The host saves results, which can change tool availability. Requests may incur charges. No workspace data is sent.</p>
            <button type="button" disabled={busy} onClick={() => void qualify()}>Send probe</button>
            <button type="button" onClick={() => setConfirm(false)}>Cancel</button>
          </div>
        ) : (
          <button type="button" disabled={busy} onClick={() => setConfirm(true)}>
            {pending ? "Testing model…" : "Review qualification"}
          </button>
        )}
      </div>
    </>
  );
}
