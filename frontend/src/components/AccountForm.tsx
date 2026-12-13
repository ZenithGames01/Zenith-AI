import { ArrowLeft } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { readError } from "../lib/errors";
import { useAuthStore } from "../store/authStore";
import { ErrorBanner } from "./ErrorBanner";
import { Logo } from "./Logo";
import { ThemeToggle } from "./ThemeToggle";

function chatDestination(state: unknown) {
  const from =
    state && typeof state === "object" && "from" in state
      ? state.from
      : undefined;
  return typeof from === "string" &&
    (from === "/admin" || /^\/chat(?:\/[0-9a-f-]{36})?$/i.test(from))
    ? from
    : "/chat";
}

export function AccountForm({ mode }: { mode: "login" | "register" }) {
  const { user, status, login, register } = useAuthStore();
  const { state } = useLocation();
  const [error, setError] = useState("");
  const pending = useRef(false);
  const registration = mode === "register";
  const busy = status === "idle" || status === "checking";
  if (user) return <Navigate to={chatDestination(state)} replace />;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email"));
    const password = String(data.get("password"));
    const name = String(data.get("name") ?? "").trim();
    setError("");
    if (
      registration &&
      (!name ||
        [...password].length < 8 ||
        new TextEncoder().encode(password).byteLength > 72)
    ) {
      setError(
        "Enter a name and a password of at least eight characters and at most 72 UTF-8 bytes.",
      );
      return;
    }
    pending.current = true;
    try {
      if (registration) await register({ name, email, password });
      else await login({ email, password });
    } catch (failure) {
      setError(readError(failure));
    } finally {
      pending.current = false;
    }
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
        <form
          className="chat-gate-card"
          onSubmit={(event) => void submit(event)}
          aria-busy={busy}
        >
          <span className="chat-welcome-mark">
            <Logo size={39} />
          </span>
          <h1>{registration ? "Create your account" : "Sign in to chat"}</h1>
          {error && <ErrorBanner>{error}</ErrorBanner>}
          {registration && (
            <label>
              Name
              <input name="name" autoComplete="name" maxLength={80} required />
            </label>
          )}
          <label>
            Email
            <input
              name="email"
              type="email"
              autoComplete="username"
              maxLength={254}
              required
            />
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              minLength={registration ? 8 : undefined}
              autoComplete={registration ? "new-password" : "current-password"}
              required
            />
          </label>
          <button className="chat-primary" type="submit" disabled={busy}>
            {registration ? "Create account" : "Sign in"}
          </button>
          <p>
            {registration ? "Already have an account?" : "New to Zenith Chat?"}{" "}
            <Link
              className="account-link"
              to={registration ? "/login" : "/register"}
              state={state}
            >
              {registration ? "Sign in" : "Create an account"}
            </Link>
          </p>
          <Link to="/" className="gate-back">
            <ArrowLeft size={16} aria-hidden="true" />
            Back to Zenith Chat
          </Link>
        </form>
      </main>
    </div>
  );
}
