import { ArrowDown, ArrowLeft, PanelLeftOpen, Plus } from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useAutoScroll } from "../hooks/useAutoScroll";
import { readError } from "../lib/errors";
import { activeBranch, branchLeaf } from "../lib/utils";
import { useAuthStore } from "../store/authStore";
import { useChatStore } from "../store/chatStore";
import { useModelStore } from "../store/modelStore";
import { useSettingsStore } from "../store/settingsStore";
import { Composer } from "./Composer";
import { EmptyState } from "./EmptyState";
import { Logo } from "./Logo";
import { MessageBubble, StreamingReply } from "./MessageBubble";
import { ModelSelector } from "./ModelSelector";
import { Sidebar } from "./Sidebar";
import { ThemeToggle } from "./ThemeToggle";
import "../styles/chat.css";

function SignInGate() {
  const { status, error, login, check } = useAuthStore();
  const busy = status === "checking" || status === "idle";

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void login({
      email: String(data.get("email")),
      password: String(data.get("password")),
    }).catch(() => {});
  }

  return (
    <div className="chat-gate">
      <header>
        <Link to="/" className="site-brand" aria-label="Zenith Chat home">
          <span className="brand-icon">
            <Logo size={25} />
          </span>
          Zenith AI
        </Link>
        <ThemeToggle />
      </header>
      <main id="main-content" tabIndex={-1} className="chat-gate-main">
        <form className="chat-gate-card" onSubmit={submit}>
          <span className="chat-welcome-mark">
            <Logo size={39} />
          </span>
          <h1>Sign in to chat</h1>
          <p>Use your Zenith AI account to open your conversations.</p>
          {error && (
            <div className="chat-alert" role="alert">
              {error}
            </div>
          )}
          <label>
            Email
            <input name="email" type="email" autoComplete="username" required />
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              required
            />
          </label>
          <button type="submit" className="chat-primary" disabled={busy}>
            {busy ? "Checking session…" : "Sign in"}
          </button>
          {status === "unavailable" && (
            <button
              type="button"
              className="small-button"
              onClick={() => void check()}
            >
              Check connection
            </button>
          )}
          <Link to="/" className="gate-back">
            <ArrowLeft size={16} aria-hidden="true" />
            Back to Zenith Chat
          </Link>
        </form>
      </main>
    </div>
  );
}

export function ChatWindow() {
  const user = useAuthStore((state) => state.user);
  return user ? <ChatWorkspace key={user.id} /> : <SignInGate />;
}

function ChatWorkspace() {
  const { conversationId } = useParams();
  const navigate = useNavigate();
  const detail = useChatStore((state) =>
    conversationId ? state.details[conversationId] : undefined,
  );
  const model = useModelStore((state) =>
    state.models.find(({ id }) => id === state.selectedModelId),
  );
  const parameters = useSettingsStore((state) =>
    model ? state.modelParams[model.id] : undefined,
  );
  const generation = useChatStore((state) => state.generation);
  const streaming =
    generation?.conversationId === conversationId ? generation : null;
  const error = useChatStore((state) => state.error);
  const retryId = useChatStore((state) => state.retryConversationId);
  const canRetry =
    useChatStore((state) => state.canRetry) && retryId === conversationId;
  const {
    list,
    open,
    create,
    send,
    stop,
    retry,
    regenerate,
    selectBranch,
    feedback,
  } = useChatStore.getState();
  const [desktopOpen, setDesktopOpen] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState("");
  const [creating, setCreating] = useState(false);
  const creatingRequest = useRef(false);
  const drawer = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLTextAreaElement | null>(null);
  const registerField = useCallback((node: HTMLTextAreaElement | null) => {
    field.current = node;
  }, []);
  const draftKey = conversationId ?? "new";
  const draft = drafts[draftKey] ?? "";
  const entries = useMemo(
    () =>
      detail
        ? activeBranch(detail).filter(({ role }) => role !== "system")
        : [],
    [detail],
  );
  const stamp = `${entries.at(-1)?.id ?? ""}:${streaming?.text.length ?? 0}`;
  const {
    ref: threadRef,
    showJump,
    jump,
  } = useAutoScroll(conversationId ?? "new", stamp);
  const busy = Boolean(generation || creating);

  useEffect(() => {
    void list({ archived: "all" });
  }, [list]);
  useEffect(() => {
    void open(conversationId ?? null);
  }, [conversationId, open]);
  useEffect(() => {
    if (drawerOpen && drawer.current && !drawer.current.open)
      drawer.current.showModal();
  }, [drawerOpen]);
  useEffect(() => {
    const desktop = matchMedia("(min-width: 801px)");
    const close = () => {
      if (desktop.matches) drawer.current?.close();
    };
    desktop.addEventListener("change", close);
    return () => desktop.removeEventListener("change", close);
  }, []);

  function dismiss() {
    drawer.current?.close();
  }
  function newChat() {
    dismiss();
    setDrafts((values) => ({ ...values, new: "" }));
    setNotice("");
    navigate("/chat");
  }
  function setDraft(text: string) {
    setDrafts((values) => ({ ...values, [draftKey]: text }));
  }
  function choose(text: string) {
    setDraft(text);
    field.current?.focus();
  }
  function showSidebar() {
    if (matchMedia("(min-width: 801px)").matches) setDesktopOpen(!desktopOpen);
    else setDrawerOpen(true);
  }

  async function submit(content: string) {
    if (!model || useChatStore.getState().generation || creatingRequest.current)
      return false;
    setNotice("");
    creatingRequest.current = true;
    setCreating(true);
    try {
      const id = conversationId ?? (await create()).id;
      setDraft("");
      if (!conversationId) navigate(`/chat/${id}`);
      void send({
        conversationId: id,
        modelId: model.id,
        content,
        params: parameters,
      }).catch((error: unknown) => setNotice(readError(error)));
      jump();
      return true;
    } catch (error) {
      setNotice(readError(error));
      return false;
    } finally {
      creatingRequest.current = false;
      setCreating(false);
    }
  }

  const sidebarProps = {
    activeId: conversationId,
    restart: newChat,
    onOpen: () => {
      dismiss();
      setNotice("");
    },
  };
  const currentError =
    notice || (retryId === conversationId || !retryId ? error : null);

  return (
    <div className="chat-layout">
      {desktopOpen && (
        <div className="sidebar-desktop">
          <Sidebar {...sidebarProps} dismiss={() => setDesktopOpen(false)} />
        </div>
      )}
      <dialog
        ref={drawer}
        className="sidebar-drawer"
        onClose={() => setDrawerOpen(false)}
        aria-label="Conversation drawer"
        onClick={(event) => {
          if (event.target === event.currentTarget) dismiss();
        }}
      >
        {drawerOpen && <Sidebar {...sidebarProps} dismiss={dismiss} />}
      </dialog>
      <main id="main-content" tabIndex={-1} className="chat-main">
        <header className="chat-topbar">
          <div className="chat-top-start">
            <button
              type="button"
              aria-label="Open sidebar"
              title="Open sidebar"
              className={`chat-icon-button sidebar-reveal${desktopOpen ? " sidebar-reveal-mobile" : ""}`}
              onClick={showSidebar}
            >
              <PanelLeftOpen size={21} />
            </button>
            {!desktopOpen && (
              <button
                type="button"
                aria-label="New chat"
                title="New chat"
                className="chat-icon-button collapsed-new"
                onClick={newChat}
              >
                <Plus size={20} />
              </button>
            )}
            <ModelSelector />
          </div>
          <ThemeToggle />
        </header>
        <div className="chat-scroll-wrap">
          <div
            className="chat-scroll"
            ref={threadRef}
            tabIndex={0}
            aria-label="Conversation messages"
          >
            {!entries.length && !streaming ? (
              conversationId && !detail ? (
                <div
                  className="thread-loading"
                  role={currentError ? "alert" : "status"}
                >
                  {currentError ?? "Loading conversation…"}
                </div>
              ) : (
                <EmptyState choose={choose} />
              )
            ) : (
              <div className="message-thread">
                <h1 className="sr-only">
                  {detail?.conversation.title ?? "Zenith Chat conversation"}
                </h1>
                {detail &&
                  entries.map((message) => (
                    <MessageBubble
                      key={message.id}
                      message={message}
                      busy={busy}
                      modelAvailable={Boolean(model)}
                      siblings={detail.messages.filter(
                        (entry) =>
                          entry.parentId === message.parentId &&
                          entry.role === message.role,
                      )}
                      select={(id) => {
                        selectBranch(
                          detail.conversation.id,
                          branchLeaf(detail.messages, id),
                        );
                        jump();
                      }}
                      edit={(content) => {
                        if (!model || busy) return false;
                        void send({
                          conversationId: detail.conversation.id,
                          modelId: model.id,
                          content,
                          parentId: message.parentId,
                          params: parameters,
                        }).catch((error: unknown) =>
                          setNotice(readError(error)),
                        );
                        jump();
                        return true;
                      }}
                      regenerate={() => {
                        if (!model || busy) return;
                        void regenerate({
                          conversationId: detail.conversation.id,
                          modelId: model.id,
                          messageId: message.id,
                          params: parameters,
                        }).catch((error: unknown) =>
                          setNotice(readError(error)),
                        );
                        jump();
                      }}
                      feedback={(value) =>
                        feedback(detail.conversation.id, message.id, value)
                      }
                    />
                  ))}
                {streaming && (
                  <StreamingReply
                    text={streaming.text}
                    model={streaming.model ?? model}
                    stopping={streaming.stopping}
                  />
                )}
              </div>
            )}
          </div>
          {showJump && entries.length > 0 && (
            <button
              type="button"
              className="jump-button"
              onClick={() => jump(true)}
            >
              <ArrowDown size={16} aria-hidden="true" />
              Jump to latest
            </button>
          )}
        </div>
        <div className="chat-bottom">
          {(currentError || canRetry) && (detail || !conversationId) && (
            <div
              className="chat-alert"
              role={currentError ? "alert" : "status"}
            >
              <span>{currentError ?? "Reply stopped."}</span>
              {canRetry && (
                <button
                  type="button"
                  className="small-button"
                  disabled={busy}
                  onClick={() => {
                    jump();
                    void retry();
                  }}
                >
                  Try again
                </button>
              )}
            </div>
          )}
          {generation && !streaming && (
            <div className="chat-alert">
              <span>A reply is running in another chat.</span>
              <button
                type="button"
                className="small-button"
                onClick={() => void stop()}
              >
                Stop reply
              </button>
            </div>
          )}
          <Composer
            key={`${draftKey}/${model?.id ?? "none"}`}
            draft={draft}
            setDraft={setDraft}
            registerField={registerField}
            model={model}
            busy={busy || Boolean(conversationId && !detail)}
            streaming={Boolean(streaming)}
            stopping={streaming?.stopping}
            send={submit}
            stop={() => void stop()}
          />
        </div>
      </main>
    </div>
  );
}
