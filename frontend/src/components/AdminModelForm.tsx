import { useState, type FormEvent } from "react";
import {
  badges,
  providerNames,
  providers,
  tiers,
  type AdminModel,
  type AdminModelInput,
} from "../lib/adminContracts";
import { api } from "../lib/api";
import { readError } from "../lib/errors";
import { Dialog } from "./Dialog";
import { ErrorBanner } from "./ErrorBanner";

export function AdminModelForm({
  initial,
  close,
  saved,
}: {
  initial?: AdminModel;
  close: () => void;
  saved: (model: AdminModel) => void;
}) {
  const [provider, setProvider] = useState<AdminModel["provider"]>(
    initial?.provider ?? "mock",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const remote = provider !== "mock";

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const text = (field: string) => String(data.get(field) ?? "").trim();
    const id = initial?.id ?? text("id");
    const description = text("description");
    const selectedBadge = badges.find((badge) => badge === text("badge"));
    const contextWindow = Number(text("contextWindow"));
    const maxTokens = Number(text("maxTokens"));
    if (maxTokens > contextWindow) {
      setError("Maximum response tokens must fit within the context window.");
      return;
    }
    const format = text("format");
    const customHttp: AdminModelInput["providerConfig"]["customHttp"] =
      provider === "custom-http"
        ? {
            ...initial?.providerConfig.customHttp,
            format:
              format === "sse" || format === "ndjson"
                ? format
                : ("json" as const),
            textPath: text("textPath") || undefined,
          }
        : undefined;
    const body: Omit<AdminModelInput, "id"> = {
      name: text("name"),
      version: text("version"),
      description: description || undefined,
      badge: selectedBadge,
      provider,
      accessTier: tiers.find((tier) => tier === text("tier")) ?? "free",
      enabled: data.has("enabled"),
      systemPrompt: text("systemPrompt"),
      contextWindow,
      sortOrder: Number(text("sortOrder")),
      defaultParams: {
        ...initial?.defaultParams,
        temperature: Number(text("temperature")),
        topP: Number(text("topP")),
        maxTokens,
      },
      providerConfig: {
        baseUrl: remote ? text("baseUrl") : "",
        upstreamModel: remote
          ? text("upstreamModel")
          : initial?.provider === "mock"
            ? initial.providerConfig.upstreamModel
            : id,
        customHttp,
      },
    };
    setBusy(true);
    setError("");
    try {
      const model = initial
        ? await api.admin.update(id, {
            ...body,
            badge: selectedBadge ?? null,
            providerConfig: {
              ...body.providerConfig,
              customHttp:
                customHttp ??
                (initial.providerConfig.customHttp ? null : undefined),
            },
          })
        : await api.admin.create({ id, ...body });
      saved(model);
    } catch (failure) {
      setError(readError(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      title={initial ? `Edit ${initial.name}` : "Add model"}
      close={close}
      wide
    >
      <form
        className="dialog-body admin-form"
        onSubmit={(event) => void save(event)}
      >
        {error && <ErrorBanner>{error}</ErrorBanner>}
        <div className="settings-pair">
          <label className="settings-field">
            Model ID
            <input
              name="id"
              defaultValue={initial?.id}
              disabled={Boolean(initial)}
              required
              maxLength={80}
              pattern="[a-z0-9]+(?:[.\-][a-z0-9]+)*"
              placeholder="example-model"
            />
          </label>
          <label className="settings-field">
            Name
            <input
              name="name"
              defaultValue={initial?.name}
              maxLength={100}
              required
            />
          </label>
          <label className="settings-field">
            Provider
            <select
              name="provider"
              aria-label="Provider"
              value={provider}
              onChange={(event) => {
                const value = providers.find(
                  (option) => option === event.currentTarget.value,
                );
                if (value) setProvider(value);
              }}
            >
              {providers.map((option) => (
                <option key={option} value={option}>
                  {providerNames[option]}
                </option>
              ))}
            </select>
          </label>
          <label className="settings-field">
            Access tier
            <select
              name="tier"
              aria-label="Access tier"
              defaultValue={initial?.accessTier ?? "free"}
            >
              {tiers.map((tier) => (
                <option key={tier}>{tier}</option>
              ))}
            </select>
          </label>
          <label className="settings-field">
            Version
            <input
              name="version"
              defaultValue={initial?.version ?? "1.0"}
              maxLength={32}
              required
            />
          </label>
          <label className="settings-field">
            Badge
            <select
              name="badge"
              aria-label="Badge"
              defaultValue={initial?.badge ?? ""}
            >
              <option value="">None</option>
              {badges.map((badge) => (
                <option key={badge}>{badge}</option>
              ))}
            </select>
          </label>
        </div>
        {remote && (
          <div className="settings-pair">
            <label className="settings-field">
              Base URL
              <input
                name="baseUrl"
                type="url"
                defaultValue={initial?.providerConfig.baseUrl}
                placeholder="https://example.test/v1"
                maxLength={2048}
                required
              />
            </label>
            <label className="settings-field">
              Upstream model name
              <input
                name="upstreamModel"
                defaultValue={initial?.providerConfig.upstreamModel}
                maxLength={256}
                required
              />
            </label>
          </div>
        )}
        {remote && (
          <p>
            Use an approved provider origin. Configure credentials on the
            server.
          </p>
        )}
        {provider === "custom-http" && (
          <div className="settings-pair">
            <label className="settings-field">
              Response format
              <select
                name="format"
                aria-label="Response format"
                defaultValue={
                  initial?.providerConfig.customHttp?.format ?? "json"
                }
              >
                <option value="json">JSON</option>
                <option value="sse">Server-sent events</option>
                <option value="ndjson">NDJSON</option>
              </select>
            </label>
            <label className="settings-field">
              Response text path
              <input
                name="textPath"
                defaultValue={initial?.providerConfig.customHttp?.textPath}
                placeholder="text"
                maxLength={160}
              />
            </label>
          </div>
        )}
        <label className="settings-field">
          Description
          <input
            name="description"
            defaultValue={initial?.description}
            maxLength={500}
            required={Boolean(initial)}
          />
        </label>
        <label className="settings-field">
          System prompt
          <textarea
            name="systemPrompt"
            rows={4}
            maxLength={20_000}
            defaultValue={initial?.systemPrompt}
            required
          />
        </label>
        <div className="settings-pair">
          <label className="settings-field">
            Temperature
            <input
              name="temperature"
              type="number"
              min={0}
              max={2}
              step="any"
              defaultValue={initial?.defaultParams.temperature ?? 0.7}
              required
            />
          </label>
          <label className="settings-field">
            Top P
            <input
              name="topP"
              type="number"
              min="0.0000001"
              max={1}
              step="any"
              defaultValue={initial?.defaultParams.topP ?? 0.95}
              required
            />
          </label>
          <label className="settings-field">
            Maximum response tokens
            <input
              name="maxTokens"
              type="number"
              min={1}
              max={131_072}
              defaultValue={initial?.defaultParams.maxTokens ?? 512}
              required
            />
          </label>
          <label className="settings-field">
            Context window
            <input
              name="contextWindow"
              type="number"
              min={1}
              max={2_000_000}
              defaultValue={initial?.contextWindow ?? 4096}
              required
            />
          </label>
          <label className="settings-field">
            Sort order
            <input
              name="sortOrder"
              type="number"
              min={0}
              max={100_000}
              defaultValue={initial?.sortOrder ?? 100}
              required
            />
          </label>
          <label className="admin-checkbox">
            <input
              name="enabled"
              type="checkbox"
              defaultChecked={initial?.enabled}
            />
            Enabled
          </label>
        </div>
        <div className="settings-actions">
          <button type="submit" className="chat-primary" disabled={busy}>
            {busy ? "Saving…" : "Save model"}
          </button>
          <button
            type="button"
            className="small-button"
            disabled={busy}
            onClick={close}
          >
            Cancel
          </button>
        </div>
      </form>
    </Dialog>
  );
}
