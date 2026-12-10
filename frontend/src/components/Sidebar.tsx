import {
  Archive,
  ArchiveRestore,
  Ellipsis,
  PanelLeftClose,
  PencilLine,
  Pin,
  PinOff,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useDisclosure } from "../hooks/useDisclosure";
import type { Conversation } from "../lib/contracts";
import { readError } from "../lib/errors";
import { useAuthStore } from "../store/authStore";
import { useChatStore } from "../store/chatStore";
import { Logo } from "./Logo";

const groups = ["Today", "Yesterday", "Previous 7 days", "Older"] as const;
function groupFor(value: string) {
  const current = new Date();
  const updated = new Date(value);
  const date = (day: Date) =>
    Date.UTC(day.getFullYear(), day.getMonth(), day.getDate());
  const days = (date(current) - date(updated)) / 86_400_000;
  return days <= 0
    ? groups[0]
    : days === 1
      ? groups[1]
      : days <= 7
        ? groups[2]
        : groups[3];
}

function Item({
  item,
  active,
  open,
  removed,
  report,
}: {
  item: Conversation;
  active: boolean;
  open: () => void;
  removed: () => void;
  report: (message: string) => void;
}) {
  const update = useChatStore((state) => state.update);
  const remove = useChatStore((state) => state.remove);
  const { ref, close } = useDisclosure();
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(item.title);
  const [busy, setBusy] = useState(false);

  async function change(action: () => Promise<unknown>) {
    setBusy(true);
    report("");
    try {
      await action();
    } catch (error) {
      report(readError(error));
    } finally {
      setBusy(false);
    }
  }
  function rename(event: FormEvent) {
    event.preventDefault();
    if (title.trim())
      void change(async () => {
        await update(item.id, { title: title.trim() });
        setEditing(false);
      });
  }

  return (
    <li className={`history-item${active ? " history-active" : ""}`}>
      {editing ? (
        <form className="rename-form" onSubmit={rename}>
          <input
            aria-label="Conversation name"
            maxLength={100}
            value={title}
            autoFocus
            onChange={(event) => setTitle(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") setEditing(false);
            }}
          />
          <button type="submit" disabled={busy || !title.trim()}>
            Save
          </button>
          <button
            type="button"
            className="chat-icon-button"
            aria-label="Cancel rename"
            onClick={() => setEditing(false)}
          >
            <X size={15} />
          </button>
        </form>
      ) : (
        <>
          <Link
            to={`/chat/${item.id}`}
            onClick={open}
            aria-current={active ? "page" : undefined}
            title={item.title}
          >
            {item.pinned && <Pin size={13} aria-label="Pinned" />}
            <span>{item.title}</span>
          </Link>
          <details ref={ref} className="chat-disclosure history-menu">
            <summary
              className="chat-icon-button"
              aria-label={`Options for ${item.title}`}
            >
              <Ellipsis size={17} />
            </summary>
            <div className="chat-popover history-actions">
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  close();
                  setTitle(item.title);
                  setEditing(true);
                }}
              >
                <PencilLine size={15} />
                Rename
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  close(true);
                  void change(() => update(item.id, { pinned: !item.pinned }));
                }}
              >
                {item.pinned ? <PinOff size={15} /> : <Pin size={15} />}
                {item.pinned ? "Unpin" : "Pin"}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  close(true);
                  void change(() =>
                    update(item.id, { archived: !item.archived }),
                  );
                }}
              >
                {item.archived ? (
                  <ArchiveRestore size={15} />
                ) : (
                  <Archive size={15} />
                )}
                {item.archived ? "Restore" : "Archive"}
              </button>
              <button
                type="button"
                className="danger-action"
                disabled={busy}
                onClick={() => {
                  close(true);
                  if (window.confirm(`Delete “${item.title}”?`))
                    void change(async () => {
                      await remove(item.id);
                      removed();
                    });
                }}
              >
                <Trash2 size={15} />
                Delete
              </button>
            </div>
          </details>
        </>
      )}
    </li>
  );
}

export function Sidebar({
  activeId,
  dismiss,
  restart,
  onOpen,
}: {
  activeId?: string;
  dismiss: () => void;
  restart: () => void;
  onOpen: () => void;
}) {
  const [query, setQuery] = useState("");
  const [archived, setArchived] = useState(false);
  const [notice, setNotice] = useState("");
  const items = useChatStore((state) => state.conversations);
  const status = useChatStore((state) => state.listStatus);
  const refresh = useChatStore((state) => state.list);
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const visible = items.filter(
    (item) =>
      item.archived === archived &&
      item.title.toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <aside className="chat-sidebar" aria-label="Conversations">
      <div className="sidebar-heading">
        <Link to="/" className="site-brand" onClick={onOpen}>
          <span className="brand-icon">
            <Logo size={25} />
          </span>
          <span>
            Zenith<span className="brand-ai"> AI</span>
          </span>
        </Link>
        <button
          type="button"
          className="chat-icon-button"
          aria-label="Close sidebar"
          onClick={dismiss}
        >
          <PanelLeftClose size={19} />
        </button>
      </div>
      <button type="button" className="sidebar-new" onClick={restart}>
        <Plus size={19} aria-hidden="true" />
        New chat
      </button>
      <label className="history-search">
        <Search size={17} aria-hidden="true" />
        <input
          type="search"
          placeholder="Search chats"
          aria-label="Search chats"
          value={query}
          onChange={(event) => setQuery(event.currentTarget.value)}
        />
      </label>
      <div className="history-header">
        <span>Chat history</span>
        <button
          type="button"
          aria-pressed={archived}
          aria-label={archived ? "Show active chats" : "Show archived chats"}
          title={archived ? "Show active chats" : "Show archived chats"}
          className="chat-icon-button"
          onClick={() => setArchived(!archived)}
        >
          {archived ? <ArchiveRestore size={16} /> : <Archive size={16} />}
        </button>
      </div>
      {notice && (
        <p className="sidebar-note" role="alert">
          {notice}
        </p>
      )}
      <nav
        className="history-list"
        aria-label={archived ? "Archived chats" : "Chat history"}
      >
        {groups.map((group) => {
          const entries = visible.filter(
            (item) => groupFor(item.updatedAt) === group,
          );
          return entries.length ? (
            <section className="history-group" key={group}>
              <h2>{group}</h2>
              <ul>
                {entries.map((item) => (
                  <Item
                    key={item.id}
                    item={item}
                    active={item.id === activeId}
                    open={onOpen}
                    removed={() => {
                      if (item.id === activeId) restart();
                    }}
                    report={setNotice}
                  />
                ))}
              </ul>
            </section>
          ) : null;
        })}
        {status === "loading" && !visible.length && (
          <p className="sidebar-note" role="status">
            Loading chats…
          </p>
        )}
        {status === "error" && (
          <button
            type="button"
            className="small-button"
            onClick={() => void refresh({ archived: "all" })}
          >
            Reload history
          </button>
        )}
        {status === "ready" && !visible.length && (
          <p className="sidebar-note">
            {query.trim()
              ? "No matching chats."
              : archived
                ? "No archived chats yet."
                : "Your conversations will appear here."}
          </p>
        )}
      </nav>
      {user && (
        <div className="sidebar-account">
          <span className="account-avatar" aria-hidden="true">
            {Array.from(user.name)[0]?.toUpperCase()}
          </span>
          <strong title={user.name}>{user.name}</strong>
          {user.role === "admin" && (
            <Link to="/admin" onClick={onOpen}>
              Admin
            </Link>
          )}
          <button
            type="button"
            onClick={() =>
              void logout().catch((error: unknown) =>
                setNotice(readError(error)),
              )
            }
          >
            Sign out
          </button>
        </div>
      )}
    </aside>
  );
}
