import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  PencilLine,
  RotateCcw,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react";
import { lazy, Suspense, useDeferredValue, useState } from "react";
import type { Message, Model } from "../lib/contracts";
import { readError } from "../lib/errors";
import { copyText } from "../lib/utils";
import { Logo } from "./Logo";
import { TypingIndicator } from "./TypingIndicator";

const Markdown = lazy(() => import("./MessageMarkdown"));
const time = new Intl.DateTimeFormat(undefined, {
  hour: "numeric",
  minute: "2-digit",
});

function AssistantContent({ text }: { text: string }) {
  const deferred = useDeferredValue(text);
  return (
    <Suspense fallback={<p className="message-plain">{text}</p>}>
      <Markdown text={deferred} />
    </Suspense>
  );
}

function AssistantLabel({
  name,
  badge,
}: {
  name: string;
  badge?: string | null;
}) {
  return (
    <div className="assistant-label">
      <span className="assistant-avatar">
        <Logo size={20} />
      </span>
      <strong>{name}</strong>
      {badge && <span className="model-badge">{badge}</span>}
    </div>
  );
}

export function StreamingReply({
  text,
  model,
  stopping,
}: {
  text: string;
  model?: Model;
  stopping: boolean;
}) {
  return (
    <article
      className="chat-message assistant-message"
      aria-label="Reply in progress"
    >
      <AssistantLabel name={model?.name ?? "Zenith AI"} badge={model?.badge} />
      {text ? (
        <>
          <AssistantContent text={text} />
          <span className="sr-only" role="status">
            {stopping ? "Stopping reply" : "Receiving reply"}
          </span>
        </>
      ) : (
        <TypingIndicator stopping={stopping} />
      )}
    </article>
  );
}

type Actions = {
  message: Message;
  busy: boolean;
  siblings: Message[];
  select: (id: string) => void;
  edit: (content: string) => boolean;
  regenerate: () => void;
  feedback: (value: Message["feedback"]) => Promise<void>;
  modelAvailable: boolean;
};

export function MessageBubble({
  message,
  busy,
  siblings,
  select,
  edit,
  regenerate,
  feedback,
  modelAvailable,
}: Actions) {
  const user = message.role === "user";
  const stamp = new Date(message.createdAt);
  const index = siblings.findIndex(({ id }) => id === message.id);
  const [edited, setEdited] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [voting, setVoting] = useState(false);
  const [notice, setNotice] = useState("");

  async function copy() {
    try {
      await copyText(message.content);
      setCopied(true);
      setNotice("");
    } catch {
      setNotice("Could not copy this message.");
    }
  }
  async function vote(value: "up" | "down") {
    setVoting(true);
    try {
      await feedback(value === message.feedback ? null : value);
      setNotice("");
    } catch (error) {
      setNotice(readError(error));
    } finally {
      setVoting(false);
    }
  }
  return (
    <article
      className={`chat-message ${user ? "user-message" : "assistant-message"}`}
      aria-label={user ? "Your message" : "Assistant reply"}
    >
      {!user && (
        <AssistantLabel
          name={message.modelName ?? message.modelId ?? "Zenith AI"}
          badge={message.modelBadge}
        />
      )}
      {edited !== null ? (
        <form
          className="edit-message"
          onSubmit={(event) => {
            event.preventDefault();
            if (edited.trim() && edit(edited)) setEdited(null);
          }}
        >
          <textarea
            aria-label="Edit message"
            autoFocus
            rows={3}
            maxLength={30_000}
            value={edited}
            onChange={(event) => setEdited(event.currentTarget.value)}
          />
          <div>
            <button
              type="button"
              className="small-button"
              onClick={() => setEdited(null)}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="small-button"
              disabled={busy || !edited.trim() || edited === message.content}
            >
              Send edited message
            </button>
          </div>
        </form>
      ) : user ? (
        <p className="message-plain user-bubble">{message.content}</p>
      ) : (
        <AssistantContent text={message.content} />
      )}
      {edited === null && (
        <div className="message-actions">
          {siblings.length > 1 && index >= 0 && (
            <div className="branch-switch" aria-label="Reply branches">
              <button
                type="button"
                className="chat-icon-button"
                aria-label="Previous branch"
                disabled={busy || index === 0}
                onClick={() => {
                  const previous = siblings[index - 1];
                  if (previous) select(previous.id);
                }}
              >
                <ChevronLeft size={15} />
              </button>
              <span aria-live="polite">
                {index + 1}/{siblings.length}
              </span>
              <button
                type="button"
                className="chat-icon-button"
                aria-label="Next branch"
                disabled={busy || index + 1 === siblings.length}
                onClick={() => {
                  const next = siblings[index + 1];
                  if (next) select(next.id);
                }}
              >
                <ChevronRight size={15} />
              </button>
            </div>
          )}
          <button
            type="button"
            className="chat-icon-button"
            aria-label={copied ? "Message copied" : "Copy message"}
            title={copied ? "Copied" : "Copy message"}
            onClick={() => void copy()}
          >
            {copied ? <Check size={15} /> : <Copy size={15} />}
          </button>
          {user ? (
            <button
              type="button"
              className="chat-icon-button"
              aria-label="Edit message"
              title="Edit message"
              disabled={busy || !modelAvailable}
              onClick={() => setEdited(message.content)}
            >
              <PencilLine size={15} />
            </button>
          ) : (
            <>
              <button
                type="button"
                className="chat-icon-button"
                aria-label="Regenerate reply"
                title="Regenerate reply"
                disabled={busy || !modelAvailable}
                onClick={regenerate}
              >
                <RotateCcw size={15} />
              </button>
              <button
                type="button"
                className="chat-icon-button"
                aria-label="Thumbs up"
                title="Helpful"
                aria-pressed={message.feedback === "up"}
                disabled={voting}
                onClick={() => void vote("up")}
              >
                <ThumbsUp size={15} />
              </button>
              <button
                type="button"
                className="chat-icon-button"
                aria-label="Thumbs down"
                title="Unhelpful"
                aria-pressed={message.feedback === "down"}
                disabled={voting}
                onClick={() => void vote("down")}
              >
                <ThumbsDown size={15} />
              </button>
            </>
          )}
          {!Number.isNaN(stamp.valueOf()) && (
            <time
              className="message-time"
              dateTime={message.createdAt}
              title={stamp.toLocaleString()}
            >
              {time.format(stamp)}
            </time>
          )}
        </div>
      )}
      {notice && (
        <p className="message-notice" role="status">
          {notice}
        </p>
      )}
    </article>
  );
}
