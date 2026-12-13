import { ArrowDown, Component, Waves } from "lucide-react";
import { useEffect, useLayoutEffect } from "react";
import { Link, Route, Routes } from "react-router-dom";
import { Chat } from "./pages/Chat";
import { Admin } from "./pages/Admin";
import { Login } from "./pages/Login";
import { Register } from "./pages/Register";
import { SharedChat } from "./pages/SharedChat";
import "./styles/account.css";
import { ThemeToggle } from "./components/ThemeToggle";
import { Logo } from "./components/Logo";
import { useAuthStore } from "./store/authStore";
import { useChatStore } from "./store/chatStore";
import { useModelStore } from "./store/modelStore";
import { useSettingsStore } from "./store/settingsStore";

function WorkspaceState() {
  const check = useAuthStore((state) => state.check);
  const status = useAuthStore((state) => state.status);
  const accountId = useAuthStore((state) => state.user?.id);
  const load = useModelStore((state) => state.load);
  const reset = useChatStore((state) => state.reset);
  const theme = useSettingsStore((state) => state.theme);
  const accent = useSettingsStore((state) => state.accent);
  const fontSize = useSettingsStore((state) => state.fontSize);

  useEffect(() => {
    void check();
  }, [check]);
  useEffect(() => {
    reset();
  }, [accountId, reset]);
  useEffect(() => {
    if (status !== "idle" && status !== "checking") void load(true);
  }, [accountId, load, status]);
  useLayoutEffect(() => {
    const { dataset } = document.documentElement;
    dataset.theme = theme;
    dataset.accent = accent;
    dataset.fontSize = fontSize;
  }, [accent, fontSize, theme]);
  return null;
}

function Header() {
  return (
    <header className="site-header">
      <Link to="/" className="site-brand" aria-label="Zenith Chat home">
        <span className="brand-icon">
          <Logo size={27} />
        </span>
        <span>
          Zenith<span className="brand-ai"> AI</span>
        </span>
      </Link>
      <ThemeToggle />
    </header>
  );
}

function ModelCatalog() {
  const models = useModelStore((state) => state.catalog);
  const status = useModelStore((state) => state.status);
  const error = useModelStore((state) => state.error);
  const load = useModelStore((state) => state.load);
  return (
    <section
      className="model-section"
      id="models"
      aria-labelledby="model-heading"
    >
      <div className="model-heading-row">
        <h2 id="model-heading">Model catalog</h2>
        {status === "ready" && models.length > 1 && (
          <span className="model-count">{models.length} models</span>
        )}
      </div>
      {(status === "idle" || status === "loading") && (
        <p className="model-notice" role="status">
          Loading models…
        </p>
      )}
      {status === "error" && (
        <div className="model-notice model-error" role="alert">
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
      {status === "ready" && models.length === 0 && (
        <p className="model-notice">
          No models are available for this workspace yet.
        </p>
      )}
      {status === "ready" && models.length > 0 && (
        <ul className="model-list">
          {models.map((model) => (
            <li key={model.id} className="model-card">
              <span className="model-icon" aria-hidden="true">
                <Component size={23} strokeWidth={1.7} />
              </span>
              <div className="model-copy">
                <div className="model-name">
                  <h3>{model.name}</h3>
                  {model.badge && (
                    <span className="model-badge">{model.badge}</span>
                  )}
                </div>
                <p>{model.description}</p>
              </div>
              <div className="model-specs">
                {model.available ? (
                  <>
                    {model.capabilities.streaming && (
                      <span>
                        <Waves size={16} aria-hidden="true" /> Streaming
                      </span>
                    )}
                    <span>
                      {new Intl.NumberFormat().format(model.contextWindow)}{" "}
                      token context
                    </span>
                  </>
                ) : (
                  <span>Unavailable</span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function WorkspaceHome() {
  return (
    <main id="main-content" tabIndex={-1} className="workspace">
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-copy">
          <p className="hero-product">Zenith Chat</p>
          <h1 id="hero-title">Reach higher.</h1>
          <p className="hero-description">
            A workspace for asking questions, exploring ideas, and working
            through what’s next.
          </p>
          <div className="hero-actions">
            <Link to="/chat" className="hero-link">
              Open chat
            </Link>
            <a className="hero-secondary" href="#models">
              Explore models <ArrowDown size={17} aria-hidden="true" />
            </a>
          </div>
        </div>
        <div className="hero-mark" aria-hidden="true">
          <div className="hero-orbit hero-orbit-outer" />
          <div className="hero-orbit hero-orbit-inner" />
          <Logo size={235} className="hero-logo" />
        </div>
      </section>
      <ModelCatalog />
    </main>
  );
}

function NotFound() {
  return (
    <main id="main-content" tabIndex={-1} className="workspace missing">
      <h1>Page not found</h1>
      <Link to="/">Back to Zenith Chat</Link>
    </main>
  );
}

export default function App() {
  return (
    <>
      <WorkspaceState />
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <Routes>
        <Route
          path="/"
          element={
            <div className="site-frame">
              <Header />
              <WorkspaceHome />
            </div>
          }
        />
        <Route path="/chat/:conversationId?" element={<Chat />} />
        <Route path="/admin" element={<Admin />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/shared/:token" element={<SharedChat />} />
        <Route
          path="*"
          element={
            <div className="site-frame">
              <Header />
              <NotFound />
            </div>
          }
        />
      </Routes>
    </>
  );
}
