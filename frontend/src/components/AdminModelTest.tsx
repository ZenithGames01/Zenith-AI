import { useEffect, useRef, useState } from "react";
import type { AdminModel, ModelTest } from "../lib/adminContracts";
import { api } from "../lib/api";
import { readError } from "../lib/errors";
import { Dialog } from "./Dialog";
import { ErrorBanner } from "./ErrorBanner";

export function AdminModelTest({
  model,
  close,
}: {
  model: AdminModel;
  close: () => void;
}) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ModelTest>();
  const [error, setError] = useState("");
  const current = useRef<AbortController>();
  useEffect(() => () => current.current?.abort(), []);
  async function run() {
    if (current.current) return;
    const request = new AbortController();
    current.current = request;
    setBusy(true);
    setResult(undefined);
    setError("");
    try {
      const report = await api.admin.test(
        model.id,
        message.trim() || undefined,
        request.signal,
      );
      if (!request.signal.aborted) setResult(report);
    } catch (failure) {
      if (!request.signal.aborted) setError(readError(failure));
    } finally {
      current.current = undefined;
      if (!request.signal.aborted) setBusy(false);
    }
  }
  return (
    <Dialog title={`Test ${model.name}`} close={close}>
      <form
        className="dialog-body admin-form"
        onSubmit={(event) => {
          event.preventDefault();
          void run();
        }}
      >
        <label className="settings-field">
          Test message
          <textarea
            rows={3}
            maxLength={2000}
            value={message}
            onChange={(event) => setMessage(event.currentTarget.value)}
            placeholder="Say hello in one short sentence."
          />
        </label>
        {error && <ErrorBanner>{error}</ErrorBanner>}
        {result && (
          <div className="test-result" role="status">
            <strong>
              {result.healthy ? "Model responded" : "Model test failed"}
            </strong>
            <p>Response time: {result.latencyMs.toLocaleString()} ms</p>
            <p>
              {result.probeOk
                ? "Health endpoint responded."
                : "Health endpoint unavailable."}
            </p>
            {result.error && <p>{result.error.message}</p>}
          </div>
        )}
        <button type="submit" className="chat-primary" disabled={busy}>
          {busy ? "Testing…" : "Send test message"}
        </button>
      </form>
    </Dialog>
  );
}
