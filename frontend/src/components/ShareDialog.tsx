import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { api } from "../lib/api";
import { readError } from "../lib/errors";
import { copyText } from "../lib/utils";
import { Dialog } from "./Dialog";
import { ErrorBanner } from "./ErrorBanner";

export function ShareDialog({
  id,
  messageId,
  close,
}: {
  id: string;
  messageId: string;
  close: () => void;
}) {
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  async function create() {
    setBusy(true);
    setError("");
    try {
      const { token } = await api.conversations.share(id, messageId);
      setLink(
        new URL(`/shared/${encodeURIComponent(token)}`, window.location.origin)
          .href,
      );
    } catch (failure) {
      setError(readError(failure));
    } finally {
      setBusy(false);
    }
  }
  async function copy() {
    try {
      await copyText(link);
      setCopied(true);
      setError("");
    } catch {
      setError("Couldn’t copy the link. Select it and copy it manually.");
    }
  }
  return (
    <Dialog title="Share conversation" close={close}>
      <div className="dialog-body share-dialog">
        <p>
          Anyone with the link can read this snapshot of the current branch.
          Later messages stay private.
        </p>
        {error && <ErrorBanner>{error}</ErrorBanner>}
        {link ? (
          <>
            <label className="settings-field">
              Share link
              <input
                readOnly
                value={link}
                onFocus={(event) => event.currentTarget.select()}
              />
            </label>
            <button
              type="button"
              className="chat-primary dialog-action"
              onClick={() => void copy()}
            >
              {copied ? <Check size={16} /> : <Copy size={16} />}
              {copied ? "Copied" : "Copy link"}
            </button>
          </>
        ) : (
          <button
            type="button"
            className="chat-primary dialog-action"
            disabled={busy}
            onClick={() => void create()}
          >
            {busy ? "Creating…" : "Create link"}
          </button>
        )}
      </div>
    </Dialog>
  );
}
