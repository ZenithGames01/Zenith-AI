import { lazy, Suspense, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ErrorBanner } from "../components/ErrorBanner";
import { Logo } from "../components/Logo";
import { ThemeToggle } from "../components/ThemeToggle";
import { api } from "../lib/api";
import { ApiError, readError } from "../lib/errors";

const Markdown = lazy(() => import("../components/MessageMarkdown"));
type Result =
  | { chat: Awaited<ReturnType<typeof api.shared>> }
  | { error: string; unavailable: boolean };

function Snapshot({ token }: { token: string }) {
  const [result, setResult] = useState<Result>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    void api
      .shared(token, controller.signal)
      .then((chat) => {
        if (!controller.signal.aborted) setResult({ chat });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted)
          setResult({
            error: readError(error),
            unavailable: error instanceof ApiError && error.status === 404,
          });
      });
    return () => controller.abort();
  }, [attempt, token]);
  if (!result)
    return (
      <p className="thread-loading" role="status">
        Opening shared conversation…
      </p>
    );
  if ("error" in result)
    return (
      <>
        <h1>Shared conversation unavailable</h1>
        <ErrorBanner
          retry={
            result.unavailable
              ? undefined
              : () => {
                  setResult(undefined);
                  setAttempt((value) => value + 1);
                }
          }
        >
          {result.error}
        </ErrorBanner>
      </>
    );
  return (
    <>
      <div className="shared-title">
        <h1>{result.chat.conversation.title}</h1>
        <p>Read-only snapshot</p>
      </div>
      {result.chat.messages.map((message) =>
        message.role === "user" ? (
          <article
            key={message.id}
            className="chat-message user-message"
            aria-label="User message"
          >
            <p className="message-plain user-bubble">{message.content}</p>
          </article>
        ) : (
          <article
            key={message.id}
            className="chat-message assistant-message"
            aria-label="Assistant reply"
          >
            <div className="assistant-label">
              <span className="assistant-avatar">
                <Logo size={20} />
              </span>
              <strong>
                {message.modelName ?? message.modelId ?? "Zenith AI"}
              </strong>
              {message.modelBadge && (
                <span className="model-badge">{message.modelBadge}</span>
              )}
            </div>
            <Suspense
              fallback={<p className="message-plain">{message.content}</p>}
            >
              <Markdown text={message.content} />
            </Suspense>
          </article>
        ),
      )}
    </>
  );
}

export function SharedChat() {
  const { token = "" } = useParams();
  return (
    <div className="chat-gate shared-page">
      <header>
        <Link to="/" className="site-brand" aria-label="Zenith Chat home">
          <span className="brand-icon">
            <Logo size={25} />
          </span>
          Zenith AI
        </Link>
        <ThemeToggle />
      </header>
      <main
        id="main-content"
        tabIndex={-1}
        className="message-thread shared-thread"
      >
        <Snapshot key={token} token={token} />
      </main>
    </div>
  );
}
