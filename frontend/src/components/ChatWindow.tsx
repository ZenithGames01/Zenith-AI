import { ArrowDown, PanelLeftOpen, Plus, Settings, Share2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useAutoScroll } from "../hooks/useAutoScroll";
import { readError } from "../lib/errors";
import { activeBranch, branchLeaf } from "../lib/utils";
import { useChatStore } from "../store/chatStore";
import { useModelStore } from "../store/modelStore";
import { useSettingsStore } from "../store/settingsStore";
import { Composer } from "./Composer";
import { EmptyState } from "./EmptyState";
import { ErrorBanner } from "./ErrorBanner";
import { MessageBubble, StreamingReply } from "./MessageBubble";
import { ModelSelector } from "./ModelSelector";
import { Sidebar } from "./Sidebar";
import { ShareDialog } from "./ShareDialog";
import { SettingsModal } from "./SettingsModal";
import { ThemeToggle } from "./ThemeToggle";
import "../styles/chat.css";

export function ChatWindow() {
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
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [share, setShare] = useState<{ id: string; messageId: string }>();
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
  const newChat = useCallback(() => {
    drawer.current?.close();
    setDrafts((values) => ({ ...values, new: "" }));
    setNotice("");
    navigate("/chat");
  }, [navigate, setDrafts, setNotice]);
  useEffect(() => {
    const shortcuts = (event: KeyboardEvent) => {
      if (
        !event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.isComposing ||
        document.querySelector("dialog[open]")
      )
        return;
      if (event.code === "KeyN") {
        event.preventDefault();
        newChat();
      }
      if (event.code === "KeyM") {
        event.preventDefault();
        field.current?.focus();
      }
    };
    window.addEventListener("keydown", shortcuts);
    return () => window.removeEventListener("keydown", shortcuts);
  }, [newChat]);
  function appendDraft(text: string) {
    setDrafts((values) => ({
      ...values,
      [draftKey]: [values[draftKey]?.trimEnd(), text]
        .filter(Boolean)
        .join(" ")
        .slice(0, 30_000),
    }));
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
          <div className="chat-top-end">
            {conversationId && detail?.activeMessageId && (
              <button
                type="button"
                className="chat-icon-button"
                aria-label="Share conversation"
                title="Share conversation"
                disabled={Boolean(streaming)}
                onClick={() => {
                  if (detail.activeMessageId)
                    setShare({
                      id: conversationId,
                      messageId: detail.activeMessageId,
                    });
                }}
              >
                <Share2 size={19} />
              </button>
            )}
            <button
              type="button"
              className="chat-icon-button"
              aria-label="Settings"
              title="Settings"
              onClick={() => setSettingsOpen(true)}
            >
              <Settings size={19} />
            </button>
            <ThemeToggle />
          </div>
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
            <ErrorBanner
              quiet={!currentError}
              disabled={busy}
              retry={
                canRetry
                  ? () => {
                      jump();
                      void retry();
                    }
                  : undefined
              }
            >
              {currentError ?? "Reply stopped."}
            </ErrorBanner>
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
            appendDraft={appendDraft}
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
      {settingsOpen && (
        <SettingsModal
          close={() => setSettingsOpen(false)}
          deleted={() => {
            useChatStore.getState().reset();
            setDrafts({});
            newChat();
            void list({ archived: "all" });
          }}
        />
      )}
      {share && <ShareDialog {...share} close={() => setShare(undefined)} />}
    </div>
  );
}
