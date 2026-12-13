import { Download, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../lib/api";
import type { Model } from "../lib/contracts";
import { readError } from "../lib/errors";
import { useModelStore } from "../store/modelStore";
import { useSettingsStore } from "../store/settingsStore";
import { Dialog } from "./Dialog";
import { ErrorBanner } from "./ErrorBanner";

const accents = [
  { id: "zenith", label: "Zenith gradient" },
  { id: "blue", label: "Blue" },
  { id: "violet", label: "Violet" },
  { id: "teal", label: "Teal" },
] as const;
const themes = ["system", "light", "dark"] as const;
const sizes = ["small", "medium", "large"] as const;

function ModelParameters({ model }: { model: Model }) {
  const saved = useSettingsStore((state) => state.modelParams[model.id]);
  const set = useSettingsStore((state) => state.setModelParams);
  const [temperature, setTemperature] = useState(
    String(saved?.temperature ?? model.defaultParams.temperature),
  );
  const [maxTokens, setMaxTokens] = useState(
    String(saved?.maxTokens ?? model.defaultParams.maxTokens),
  );
  const [status, setStatus] = useState("");
  const max = Math.min(model.contextWindow, 131_072);
  return (
    <form
      className="model-settings"
      onSubmit={(event) => {
        event.preventDefault();
        set(model, {
          ...saved,
          temperature: Number(temperature),
          maxTokens: Number(maxTokens),
        });
        setStatus("Generation settings saved.");
      }}
    >
      <div className="settings-pair">
        <label className="settings-field">
          Temperature
          <input
            type="number"
            step="0.01"
            required
            min={0}
            max={2}
            value={temperature}
            onChange={(event) => {
              setTemperature(event.currentTarget.value);
              setStatus("");
            }}
          />
        </label>
        <label className="settings-field">
          Maximum response tokens
          <input
            type="number"
            required
            min={1}
            max={max}
            value={maxTokens}
            onChange={(event) => {
              setMaxTokens(event.currentTarget.value);
              setStatus("");
            }}
          />
        </label>
      </div>
      <div className="settings-actions">
        <button className="small-button" type="submit">
          Save model settings
        </button>
        <button
          className="small-button"
          type="button"
          onClick={() => {
            set(model, {});
            setTemperature(String(model.defaultParams.temperature));
            setMaxTokens(String(model.defaultParams.maxTokens));
            setStatus("Model defaults restored.");
          }}
        >
          Reset defaults
        </button>
      </div>
      {status && <p role="status">{status}</p>}
    </form>
  );
}

export function SettingsModal({
  close,
  deleted,
}: {
  close: () => void;
  deleted: () => void;
}) {
  const prefs = useSettingsStore();
  const models = useModelStore((state) => state.models);
  const selectedModelId = useModelStore((state) => state.selectedModelId);
  const [editModel, setEditModel] = useState(selectedModelId);
  const active = models.find(({ id }) => id === editModel) ?? models[0];
  const [instructions, setInstructions] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const [instructionError, setInstructionError] = useState("");
  const [saved, setSaved] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"instructions" | "export" | "delete" | null>(
    null,
  );
  const [confirm, setConfirm] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void api.settings
      .get(controller.signal)
      .then(({ customInstructions }) => {
        if (!controller.signal.aborted) setInstructions(customInstructions);
      })
      .catch((failure: unknown) => {
        if (!controller.signal.aborted) setInstructionError(readError(failure));
      });
    return () => controller.abort();
  }, [attempt]);

  async function saveInstructions() {
    if (instructions === undefined) return;
    setBusy("instructions");
    setInstructionError("");
    try {
      const result = await api.settings.save(instructions);
      setInstructions(result.customInstructions);
      setSaved("Instructions saved.");
    } catch (failure) {
      setInstructionError(readError(failure));
    } finally {
      setBusy(null);
    }
  }
  async function exportData() {
    setBusy("export");
    setStatus("");
    setError("");
    try {
      const exported = await api.settings.export();
      const data = {
        ...exported,
        browserPreferences: {
          theme: prefs.theme,
          accent: prefs.accent,
          fontSize: prefs.fontSize,
          modelParams: prefs.modelParams,
        },
      };
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = "zenith-chat-export.json";
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatus("Export prepared.");
    } catch (failure) {
      setError(readError(failure));
    } finally {
      setBusy(null);
    }
  }
  async function deleteAll() {
    setBusy("delete");
    setError("");
    setStatus("");
    try {
      const { deleted: count } = await api.conversations.removeAll();
      setConfirm(false);
      setStatus(
        count
          ? "Conversations and share links deleted."
          : "There are no conversations to delete.",
      );
      deleted();
    } catch (failure) {
      setError(readError(failure));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Dialog title="Settings" close={close} wide>
      <div className="dialog-body settings-body">
        <section aria-labelledby="appearance-settings">
          <h3 id="appearance-settings">Appearance</h3>
          <div className="settings-pair">
            <label className="settings-field">
              Theme
              <select
                aria-label="Theme"
                value={prefs.theme}
                onChange={(event) => {
                  const value = themes.find(
                    (theme) => theme === event.currentTarget.value,
                  );
                  if (value) prefs.setTheme(value);
                }}
              >
                <option value="system">System</option>
                <option value="light">Light</option>
                <option value="dark">Dark</option>
              </select>
            </label>
            <label className="settings-field">
              Font size
              <select
                aria-label="Font size"
                value={prefs.fontSize}
                onChange={(event) => {
                  const value = sizes.find(
                    (size) => size === event.currentTarget.value,
                  );
                  if (value) prefs.setFontSize(value);
                }}
              >
                <option value="small">Small</option>
                <option value="medium">Medium</option>
                <option value="large">Large</option>
              </select>
            </label>
          </div>
          <fieldset className="accent-options">
            <legend>Accent color</legend>
            {accents.map(({ id, label }) => (
              <button
                type="button"
                key={id}
                aria-label={label}
                title={label}
                aria-pressed={prefs.accent === id}
                className={`accent-sample accent-${id}`}
                onClick={() => prefs.setAccent(id)}
              />
            ))}
          </fieldset>
        </section>
        {active && (
          <section aria-labelledby="model-settings">
            <h3 id="model-settings">Model parameters</h3>
            <label className="settings-field">
              Model
              <select
                value={active.id}
                onChange={(event) => setEditModel(event.currentTarget.value)}
              >
                {models.map((model) => (
                  <option key={model.id} value={model.id}>
                    {model.name}
                  </option>
                ))}
              </select>
            </label>
            <ModelParameters key={active.id} model={active} />
          </section>
        )}
        <section aria-labelledby="instruction-settings">
          <h3 id="instruction-settings">Custom instructions</h3>
          {instructionError && (
            <ErrorBanner
              retry={
                instructions === undefined
                  ? () => {
                      setInstructionError("");
                      setAttempt((value) => value + 1);
                    }
                  : undefined
              }
            >
              {instructionError}
            </ErrorBanner>
          )}
          {instructions === undefined && !instructionError && (
            <p role="status">Loading instructions…</p>
          )}
          {instructions !== undefined && (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void saveInstructions();
              }}
            >
              <label className="settings-field">
                What should Zenith know about you?
                <textarea
                  rows={4}
                  maxLength={2000}
                  disabled={busy === "instructions"}
                  value={instructions}
                  onChange={(event) => {
                    setInstructions(event.currentTarget.value);
                    setSaved("");
                  }}
                  placeholder="For example: Use short examples when explaining code."
                />
              </label>
              <button
                type="submit"
                className="small-button"
                disabled={busy !== null}
              >
                Save instructions
              </button>{" "}
              {saved && <p role="status">{saved}</p>}
            </form>
          )}
        </section>
        <section aria-labelledby="data-settings">
          <h3 id="data-settings">Your data</h3>
          {error && <ErrorBanner>{error}</ErrorBanner>}
          {status && <p role="status">{status}</p>}
          <div className="settings-actions">
            <button
              type="button"
              className="small-button dialog-action"
              disabled={busy !== null}
              onClick={() => void exportData()}
            >
              <Download size={16} />
              Export all data
            </button>
            <button
              type="button"
              className="small-button dialog-action danger-action"
              disabled={busy !== null}
              onClick={() => setConfirm(true)}
            >
              <Trash2 size={16} />
              Delete all conversations
            </button>
          </div>
          {confirm && (
            <div className="settings-confirm">
              <p>
                This permanently removes your conversations and their share
                links.
              </p>
              <div className="settings-actions">
                <button
                  type="button"
                  className="small-button"
                  disabled={busy !== null}
                  onClick={() => setConfirm(false)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="small-button danger-action"
                  disabled={busy !== null}
                  onClick={() => void deleteAll()}
                >
                  Confirm delete all
                </button>
              </div>
            </div>
          )}
        </section>
        <section aria-labelledby="shortcut-settings">
          <h3 id="shortcut-settings">Keyboard shortcuts</h3>
          <dl className="shortcuts">
            <div>
              <dt>Send message</dt>
              <dd>
                <kbd>Enter</kbd>
              </dd>
            </div>
            <div>
              <dt>New line</dt>
              <dd>
                <kbd>Shift</kbd> + <kbd>Enter</kbd>
              </dd>
            </div>
            <div>
              <dt>Start a new chat</dt>
              <dd>
                <kbd>Alt</kbd> + <kbd>N</kbd>
              </dd>
            </div>
            <div>
              <dt>Focus the composer</dt>
              <dd>
                <kbd>Alt</kbd> + <kbd>M</kbd>
              </dd>
            </div>
            <div>
              <dt>Close a dialog</dt>
              <dd>
                <kbd>Esc</kbd>
              </dd>
            </div>
          </dl>
        </section>
      </div>
    </Dialog>
  );
}
