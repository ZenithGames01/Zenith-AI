import { ArrowUp, Mic, MicOff, Paperclip, Square, X } from "lucide-react";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { useVoiceInput } from "../hooks/useVoiceInput";
import type { Model } from "../lib/contracts";

const limit = 30_000;
const fileLimit = 24_000;

type Props = {
  draft: string;
  setDraft: (text: string) => void;
  appendDraft: (text: string) => void;
  registerField: (node: HTMLTextAreaElement | null) => void;
  model?: Model;
  busy: boolean;
  streaming: boolean;
  stopping?: boolean;
  send: (text: string) => Promise<boolean>;
  stop: () => void;
};

export function Composer({
  draft,
  setDraft,
  appendDraft,
  registerField,
  model,
  busy,
  streaming,
  stopping,
  send,
  stop,
}: Props) {
  const [attachment, setAttachment] = useState<{
    name: string;
    text: string;
  }>();
  const [notice, setNotice] = useState("");
  const field = useRef<HTMLTextAreaElement | null>(null);
  const attachField = useCallback(
    (node: HTMLTextAreaElement | null) => {
      field.current = node;
      registerField(node);
    },
    [registerField],
  );
  const picker = useRef<HTMLInputElement>(null);
  const reading = useRef(0);
  const voice = useVoiceInput();
  const file = model?.capabilities.fileUpload ? attachment : undefined;
  const message = file
    ? `${draft.trim()}\n\nAttachment: ${file.name}\n${file.text}`.trim()
    : draft;
  const allowed = Boolean(
    model && message.trim() && message.length <= limit && !busy,
  );

  useLayoutEffect(() => {
    const input = field.current;
    if (!input) return;
    input.style.height = "auto";
    input.style.height = `${Math.min(input.scrollHeight, 184)}px`;
  }, [draft]);

  async function attach(selected: File | undefined) {
    if (!selected) return;
    const revision = ++reading.current;
    setNotice("");
    if (selected.size > fileLimit) {
      setNotice("Choose a text file under 24 KB.");
      return;
    }
    try {
      const text = new TextDecoder("utf-8", { fatal: true }).decode(
        await selected.arrayBuffer(),
      );
      if (reading.current !== revision) return;
      if (!text.trim() || /\0/u.test(text)) {
        setNotice("Choose a readable text file.");
        return;
      }
      setAttachment({ name: selected.name.replace(/[\r\n]/gu, " "), text });
    } catch {
      if (reading.current === revision)
        setNotice("This file couldn’t be opened as text.");
    }
  }

  async function submit() {
    if (!allowed) return;
    const current = reading.current;
    const accepted = await send(message);
    if (accepted && current === reading.current) setAttachment(undefined);
  }

  return (
    <div className="composer-wrap">
      <form
        className="composer"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        {file && (
          <div className="composer-file">
            <Paperclip size={15} aria-hidden="true" />
            <span>{file.name}</span>
            <button
              type="button"
              className="chat-icon-button"
              aria-label="Remove attachment"
              onClick={() => {
                reading.current++;
                setAttachment(undefined);
              }}
            >
              <X size={15} />
            </button>
          </div>
        )}
        <textarea
          ref={attachField}
          rows={1}
          maxLength={limit}
          aria-label="Message"
          placeholder="Message Zenith Chat…"
          value={draft}
          onChange={({ currentTarget }) => setDraft(currentTarget.value)}
          onKeyDown={(event) => {
            if (
              event.key !== "Enter" ||
              event.shiftKey ||
              event.altKey ||
              event.ctrlKey ||
              event.metaKey ||
              event.nativeEvent.isComposing ||
              event.keyCode === 229
            )
              return;
            event.preventDefault();
            void submit();
          }}
        />
        <div className="composer-tools">
          {voice.supported && (
            <button
              type="button"
              className="chat-icon-button"
              aria-label={
                voice.listening ? "Stop voice input" : "Start voice input"
              }
              aria-pressed={voice.listening}
              title={
                voice.listening
                  ? "Stop voice input"
                  : "Dictate with your browser"
              }
              disabled={busy && !voice.listening}
              onClick={() => voice.toggle(appendDraft)}
            >
              {voice.listening ? <MicOff size={19} /> : <Mic size={19} />}
            </button>
          )}
          {voice.listening && (
            <span className="voice-status" role="status">
              Listening…
            </span>
          )}
          {voice.error && (
            <span className="composer-notice" role="alert">
              {voice.error}
            </span>
          )}
          {model?.capabilities.fileUpload && (
            <>
              <input
                ref={picker}
                type="file"
                hidden
                accept="text/*,.md,.json,.csv,.js,.ts,.py,.sql"
                onChange={({ currentTarget }) => {
                  void attach(currentTarget.files?.[0]);
                  currentTarget.value = "";
                }}
              />
              <button
                type="button"
                className="chat-icon-button"
                aria-label="Attach a text file"
                title="Attach a text file"
                disabled={busy}
                onClick={() => picker.current?.click()}
              >
                <Paperclip size={19} />
              </button>
            </>
          )}
          {notice && (
            <span className="composer-notice" role="status">
              {notice}
            </span>
          )}
          <span
            className="composer-count"
            aria-label={`${message.length} of ${limit} characters`}
          >
            {message.length.toLocaleString()} / {limit.toLocaleString()}
          </span>
          {streaming ? (
            <button
              type="button"
              className="composer-send composer-stop"
              aria-label="Stop reply"
              title="Stop reply"
              onClick={stop}
              disabled={stopping}
            >
              <Square size={15} fill="currentColor" />
            </button>
          ) : (
            <button
              type="submit"
              className="composer-send"
              aria-label="Send message"
              title="Send message"
              disabled={!allowed}
            >
              <ArrowUp size={21} strokeWidth={2.4} />
            </button>
          )}
        </div>
      </form>
      {model && (
        <p className="composer-disclaimer">
          {model.name} can make mistakes. Check important information.
        </p>
      )}
    </div>
  );
}
