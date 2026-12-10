import { Check, ChevronDown } from "lucide-react";
import { useDisclosure } from "../hooks/useDisclosure";
import { useModelStore } from "../store/modelStore";

export function ModelSelector() {
  const { ref, close } = useDisclosure();
  const { models, selectedModelId, status, error, load, select } =
    useModelStore();
  const current = models.find(({ id }) => id === selectedModelId);
  return (
    <details ref={ref} className="chat-disclosure model-picker">
      <summary aria-label="Choose a model" className="model-picker-trigger">
        <span>
          {current?.name ??
            (status === "loading" || status === "idle"
              ? "Loading models…"
              : "Choose a model")}
        </span>
        {current?.badge && <span className="model-badge">{current.badge}</span>}
        <ChevronDown size={16} aria-hidden="true" />
      </summary>
      <div className="chat-popover model-options" aria-label="Available models">
        {status === "error" && (
          <div className="model-picker-error">
            <p>{error}</p>
            <button
              type="button"
              className="small-button"
              onClick={() => void load()}
            >
              Try again
            </button>
          </div>
        )}
        {status === "ready" && !models.length && (
          <p className="model-picker-error">
            No models are available for this account.
          </p>
        )}
        {(status === "loading" || status === "idle") && (
          <p className="model-picker-error" role="status">
            Loading models…
          </p>
        )}
        {models.map((model) => (
          <button
            key={model.id}
            type="button"
            className="model-option"
            aria-pressed={model.id === selectedModelId}
            onClick={() => {
              select(model.id);
              close(true);
            }}
          >
            <span>
              <strong>{model.name}</strong>{" "}
              {model.badge && (
                <span className="model-badge">{model.badge}</span>
              )}
              <small>{model.description}</small>
            </span>
            {model.id === selectedModelId && (
              <Check size={17} aria-hidden="true" />
            )}
          </button>
        ))}
      </div>
    </details>
  );
}
