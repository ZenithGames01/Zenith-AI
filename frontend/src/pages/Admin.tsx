import {
  Activity,
  ArrowLeft,
  Beaker,
  ChevronLeft,
  Database,
  MessageSquare,
  Pencil,
  Plus,
  Trash2,
  Users,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { AdminModelForm } from "../components/AdminModelForm";
import { AdminModelTest } from "../components/AdminModelTest";
import { Dialog } from "../components/Dialog";
import { ErrorBanner } from "../components/ErrorBanner";
import { Logo } from "../components/Logo";
import { ThemeToggle } from "../components/ThemeToggle";
import {
  providerNames,
  type AdminModel,
  type AdminStats,
} from "../lib/adminContracts";
import { api } from "../lib/api";
import { readError } from "../lib/errors";
import { useAuthStore } from "../store/authStore";
import { useModelStore } from "../store/modelStore";
import "../styles/admin.css";

type Action =
  { kind: "add" } | { kind: "edit" | "test" | "delete"; model: AdminModel };
const counts = new Intl.NumberFormat();
const dates = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

function DeleteModel({
  model,
  close,
  removed,
}: {
  model: AdminModel;
  close: () => void;
  removed: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function remove() {
    setBusy(true);
    setError("");
    try {
      await api.admin.remove(model.id);
      removed();
    } catch (failure) {
      setError(readError(failure));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog title={`Delete ${model.name}?`} close={close}>
      <div className="dialog-body admin-form">
        <p>
          This removes the model from the workspace. Saved conversations keep
          their past replies.
        </p>
        {error && <ErrorBanner>{error}</ErrorBanner>}
        <div className="settings-actions">
          <button
            type="button"
            className="small-button danger-action"
            disabled={busy}
            onClick={() => void remove()}
          >
            {busy ? "Deleting…" : "Delete model"}
          </button>
          <button
            type="button"
            className="small-button"
            disabled={busy}
            onClick={close}
          >
            Cancel
          </button>
        </div>
      </div>
    </Dialog>
  );
}

function AdminDashboard() {
  const [models, setModels] = useState<AdminModel[]>();
  const [stats, setStats] = useState<AdminStats>();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [revision, setRevision] = useState(0);
  const [pending, setPending] = useState<string>();
  const [action, setAction] = useState<Action>();
  const reloadModels = useModelStore((state) => state.load);
  useEffect(() => {
    const controller = new AbortController();
    void Promise.all([
      api.admin.list(controller.signal),
      api.admin.stats(controller.signal),
    ])
      .then(([entries, totals]) => {
        if (!controller.signal.aborted) {
          setModels(entries);
          setStats(totals);
          setError("");
        }
      })
      .catch((failure: unknown) => {
        if (!controller.signal.aborted) setError(readError(failure));
      });
    return () => controller.abort();
  }, [revision]);

  function refresh() {
    setError("");
    setRevision((value) => value + 1);
  }
  function afterChange(message: string) {
    setAction(undefined);
    setNotice(message);
    refresh();
    void reloadModels();
  }
  async function toggle(model: AdminModel) {
    if (pending) return;
    setPending(model.id);
    setError("");
    setNotice("");
    try {
      const updated = await api.admin.update(model.id, {
        enabled: !model.enabled,
      });
      setModels((current) =>
        current?.map((entry) => (entry.id === model.id ? updated : entry)),
      );
      afterChange(
        `${updated.name} ${updated.enabled ? "enabled" : "disabled"}.`,
      );
    } catch (failure) {
      setError(readError(failure));
    } finally {
      setPending(undefined);
    }
  }

  return (
    <div className="admin-page chat-gate">
      <header>
        <Link to="/" className="site-brand">
          <span className="brand-icon">
            <Logo size={25} />
          </span>
          Zenith AI
        </Link>
        <ThemeToggle />
      </header>
      <main id="main-content" tabIndex={-1} className="admin-main">
        <Link to="/chat" className="admin-back">
          <ChevronLeft size={16} aria-hidden="true" />
          Back to chat
        </Link>
        <div className="admin-heading">
          <div>
            <h1>Admin dashboard</h1>
            <p>Manage model availability and review workspace usage.</p>
          </div>
          <button
            type="button"
            className="chat-primary dialog-action"
            onClick={() => setAction({ kind: "add" })}
          >
            <Plus size={17} />
            Add model
          </button>
        </div>
        {error && <ErrorBanner retry={refresh}>{error}</ErrorBanner>}
        {notice && (
          <p className="admin-notice" role="status">
            {notice}
          </p>
        )}
        {!models && !error && (
          <p className="thread-loading" role="status">
            Loading the admin dashboard…
          </p>
        )}
        {stats && (
          <div className="admin-stats" aria-label="Workspace totals">
            {[
              { title: "Users", value: stats.users, icon: Users },
              {
                title: "Conversations",
                value: stats.conversations,
                icon: MessageSquare,
              },
              { title: "Messages", value: stats.messages, icon: Activity },
            ].map(({ title, value, icon: Icon }) => (
              <div className="admin-card" key={title}>
                <span>
                  <Icon size={17} aria-hidden="true" />
                  {title}
                </span>
                <strong>{counts.format(value)}</strong>
              </div>
            ))}
          </div>
        )}
        {models && (
          <section className="admin-panel" aria-labelledby="admin-models-title">
            <div className="admin-panel-heading">
              <h2 id="admin-models-title">Models</h2>
              <span>
                {models.filter((model) => model.enabled).length} enabled
              </span>
            </div>
            <div
              className="admin-table-wrap"
              tabIndex={0}
              role="region"
              aria-label="Model controls"
            >
              <table className="admin-table">
                <thead>
                  <tr>
                    <th scope="col">Model</th>
                    <th scope="col">Provider</th>
                    <th scope="col">Access</th>
                    <th scope="col">Available</th>
                    <th scope="col">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {models.map((model) => (
                    <tr key={model.id}>
                      <th scope="row">
                        <div className="admin-model-name">
                          {model.name}
                          {model.badge && (
                            <span className="model-badge">{model.badge}</span>
                          )}
                        </div>
                        <code>{model.id}</code>
                      </th>
                      <td>{providerNames[model.provider]}</td>
                      <td className="admin-tier">{model.accessTier}</td>
                      <td>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={model.enabled}
                          aria-label={`Availability of ${model.name}`}
                          disabled={Boolean(pending)}
                          className="admin-switch"
                          onClick={() => void toggle(model)}
                        >
                          <span className="switch-track" aria-hidden="true" />
                          {model.enabled ? "Enabled" : "Disabled"}
                        </button>
                      </td>
                      <td>
                        <div className="admin-row-actions">
                          <button
                            type="button"
                            className="chat-icon-button"
                            aria-label={`Test ${model.name}`}
                            title="Test model"
                            onClick={() => setAction({ kind: "test", model })}
                          >
                            <Beaker size={17} />
                          </button>
                          <button
                            type="button"
                            className="chat-icon-button"
                            aria-label={`Edit ${model.name}`}
                            title="Edit model"
                            onClick={() => setAction({ kind: "edit", model })}
                          >
                            <Pencil size={17} />
                          </button>
                          <button
                            type="button"
                            className="chat-icon-button danger-action"
                            aria-label={`Delete ${model.name}`}
                            title="Delete model"
                            onClick={() => setAction({ kind: "delete", model })}
                          >
                            <Trash2 size={17} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!models.length && (
              <p className="admin-notice">No models have been added yet.</p>
            )}
          </section>
        )}
        {stats && (
          <section className="admin-panel" aria-labelledby="admin-usage-title">
            <div className="admin-panel-heading">
              <h2 id="admin-usage-title">Usage by model</h2>
              <span>Estimated tokens</span>
            </div>
            {stats.usageByModel.length ? (
              <div
                className="admin-table-wrap"
                tabIndex={0}
                role="region"
                aria-label="Usage by model"
              >
                <table className="admin-table usage-table">
                  <thead>
                    <tr>
                      <th scope="col">Model</th>
                      <th scope="col">Replies</th>
                      <th scope="col">Input tokens</th>
                      <th scope="col">Output tokens</th>
                      <th scope="col">Last used</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.usageByModel.map((usage) => (
                      <tr key={usage.modelId}>
                        <th scope="row">{usage.name}</th>
                        <td>{counts.format(usage.messageCount)}</td>
                        <td>{counts.format(usage.inputTokens)}</td>
                        <td>{counts.format(usage.outputTokens)}</td>
                        <td>
                          {usage.lastUsedAt ? (
                            <time dateTime={usage.lastUsedAt}>
                              {dates.format(new Date(usage.lastUsedAt))}
                            </time>
                          ) : (
                            "Never"
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="admin-notice">
                <Database size={17} aria-hidden="true" />
                No model usage yet.
              </p>
            )}
          </section>
        )}
      </main>
      {action?.kind === "add" && (
        <AdminModelForm
          close={() => setAction(undefined)}
          saved={(model) => afterChange(`${model.name} added.`)}
        />
      )}
      {action?.kind === "edit" && (
        <AdminModelForm
          initial={action.model}
          close={() => setAction(undefined)}
          saved={(model) => afterChange(`${model.name} saved.`)}
        />
      )}
      {action?.kind === "test" && (
        <AdminModelTest
          model={action.model}
          close={() => setAction(undefined)}
        />
      )}
      {action?.kind === "delete" && (
        <DeleteModel
          model={action.model}
          close={() => setAction(undefined)}
          removed={() => afterChange(`${action.model.name} deleted.`)}
        />
      )}
    </div>
  );
}

export function Admin() {
  const { status, user } = useAuthStore();
  if (!user && (status === "checking" || status === "idle"))
    return (
      <main id="main-content" className="thread-loading" role="status">
        Opening admin dashboard…
      </main>
    );
  if (!user) return <Navigate to="/login" replace state={{ from: "/admin" }} />;
  if (user.role !== "admin")
    return (
      <main id="main-content" className="workspace admin-main missing">
        <h1>Administrator access required</h1>
        <Link to="/chat" className="admin-back">
          <ArrowLeft size={16} />
          Back to chat
        </Link>
      </main>
    );
  return <AdminDashboard key={user.id} />;
}
