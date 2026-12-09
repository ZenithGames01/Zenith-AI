# Zenith-AI

Place to work, build, and code new Zenith AI models. Feel free to use any of the free models when they are released on our website.

## Zenith Chat

**Reach higher.** Zenith Chat is Zenith AI's web chat app. The launch model, **Mini 0.5 Beta**, is configured for the built-in mock provider. Once the backend and UI are in place, this mode will demonstrate streaming without an API key, model downloads, or a GPU. The mock produces scripted demo replies.

We welcome contributors of all experience levels. See [CONTRIBUTING.md](CONTRIBUTING.md) for our guidelines and the checks to run.

## Architecture

- **Frontend** — React 18, Vite, and TypeScript render the chat, authentication, settings, sharing, and admin screens. Zustand holds client state. The browser calls `/api` on the same origin and reads chat events from the response stream.
- **Backend** — Express validates inputs with Zod, enforces authentication and tier access, and sends `start`, `token`, `done`, and `error` events over SSE. Chat cancellation reaches the provider through an abort signal. The chat service saves completed replies and maintains parent message IDs for branches.
- **Model registry** — [`config/models.config.ts`](config/models.config.ts) holds model definitions. The backend will validate them at startup, reload them in development, merge validated SQLite overrides, and return safe, tier-filtered metadata through `/api/models`. The frontend selector reads that metadata.
- **Provider adapters** — A factory dispatches to Mock, OpenAI-compatible, Ollama, Hugging Face, or custom HTTP. Provider URLs, credentials, and system prompts stay on the backend. Each adapter implements the same streaming, completion, and health interface.
- **Persistence** — SQLite stores users, conversations, branches, shares, settings, overrides, and usage. Compose persists the database and generated JWT secret in a named volume and exposes only the frontend proxy.

## Run the backend

Node.js 24 is the supported version. Install dependencies, start the development server, and check its health from the repository root.

```sh
npm --prefix backend ci
npm --prefix backend run dev
```

```sh
curl http://127.0.0.1:3001/api/health
npm --prefix backend test
```

This phase supports registration, login, session lookup, and logout. The web UI and model endpoints arrive in later phases. To run the compiled backend, use `npm --prefix backend run build` followed by `npm --prefix backend start`.

Registration accepts `name`, `email`, and `password` as JSON. Login accepts `email` and `password`. Both set an HttpOnly session cookie. The first registered account becomes an administrator, so register it before making a fresh deployment reachable to others. To enroll a second administrator at a specific address, set `ADMIN_EMAIL` and `ADMIN_REGISTRATION_TOKEN` together. Send that token in the `X-Admin-Registration-Token` header when registering the reserved address. Keep it on the server and with the operator setting up the account.

## Phase 1 checks

Node.js 24 LTS can load the TypeScript config directly. Docker Compose 2.24 or newer is needed for the optional `.env` file. Phase 1 provides the registry definition and Compose configuration. The service builds become runnable when the application and Dockerfiles are added.

```sh
node --input-type=module -e 'import { models } from "./config/models.config.ts"; console.log(models.filter(model => model.enabled).map(model => model.id));'
docker compose config --quiet
```

The optional ML tooling uses Python 3.12 and a CPU PyTorch build for the Linux Chromebook cloud workspace. The smoke test runs a tiny synthetic batch locally.

```sh
python -m pip install -r requirements.txt
python test_pipeline.py
```

For the full application, copy `.env.example` to `.env` to customize settings. The default mock provider uses no API keys.

## How to add a new model in under one minute

1. Open `config/models.config.ts` and copy the `Zenith Mini 1.0` entry.
2. Change its `id`, `name`, and `sortOrder`. Pick the provider and set `baseUrl` and `upstreamModel` to values your backend can reach. For an offline demo, choose `mock` and use an empty `baseUrl`.
3. If the upstream requires a key, set `apiKeyEnv` to the name of a backend environment variable. Put the credential in `.env`.
4. Choose an `accessTier`, set `enabled: true`, and save. Once the registry service is available, the model will appear for eligible users after the development reload or a production restart.

For a real endpoint in Docker, use a hostname reachable from the backend container. `127.0.0.1` points to that container itself.

## Planned file tree

```text
Zenith-AI/
├── .dockerignore
├── .env.example
├── .gitignore
├── AGENTS.md
├── CONTRIBUTING.md
├── README.md
├── docker-compose.yml
├── requirements.txt
├── test_pipeline.py
├── config/
│   └── models.config.ts
├── backend/
│   ├── Dockerfile
│   ├── eslint.config.js
│   ├── package.json
│   ├── package-lock.json
│   ├── tsconfig.json
│   ├── src/
│   │   ├── app.ts
│   │   ├── config.ts
│   │   ├── index.ts
│   │   ├── routes/
│   │   │   ├── admin.ts
│   │   │   ├── auth.ts
│   │   │   ├── chat.ts
│   │   │   ├── conversations.ts
│   │   │   └── models.ts
│   │   ├── providers/
│   │   │   ├── base.ts
│   │   │   ├── customHttp.ts
│   │   │   ├── huggingface.ts
│   │   │   ├── index.ts
│   │   │   ├── mock.ts
│   │   │   ├── ollama.ts
│   │   │   └── openaiCompatible.ts
│   │   ├── services/
│   │   │   ├── chatService.ts
│   │   │   ├── modelRegistry.ts
│   │   │   ├── moderation.ts
│   │   │   └── titleService.ts
│   │   ├── middleware/
│   │   │   ├── auth.ts
│   │   │   ├── errorHandler.ts
│   │   │   ├── rateLimit.ts
│   │   │   └── validate.ts
│   │   ├── db/
│   │   │   ├── client.ts
│   │   │   ├── schema.sql
│   │   │   └── seed.ts
│   │   └── utils/
│   │       └── sse.ts
│   └── tests/
│       ├── foundation.test.ts
│       ├── modelRegistry.test.ts
│       └── providers.test.ts
└── frontend/
    ├── Dockerfile
    ├── eslint.config.js
    ├── index.html
    ├── nginx.conf
    ├── package.json
    ├── package-lock.json
    ├── postcss.config.js
    ├── tailwind.config.ts
    ├── tsconfig.json
    ├── vite.config.ts
    └── src/
        ├── App.tsx
        ├── main.tsx
        ├── components/
        │   ├── ChatWindow.tsx
        │   ├── CodeBlock.tsx
        │   ├── Composer.tsx
        │   ├── EmptyState.tsx
        │   ├── ErrorBanner.tsx
        │   ├── Logo.tsx
        │   ├── MessageBubble.tsx
        │   ├── ModelSelector.tsx
        │   ├── SettingsModal.tsx
        │   ├── Sidebar.tsx
        │   ├── ThemeToggle.tsx
        │   └── TypingIndicator.tsx
        ├── pages/
        │   ├── Admin.tsx
        │   ├── Chat.tsx
        │   ├── Login.tsx
        │   ├── Register.tsx
        │   └── SharedChat.tsx
        ├── store/
        │   ├── authStore.ts
        │   ├── chatStore.ts
        │   ├── modelStore.ts
        │   └── settingsStore.ts
        ├── hooks/
        │   ├── useAutoScroll.ts
        │   ├── useStream.ts
        │   └── useVoiceInput.ts
        ├── lib/
        │   ├── api.ts
        │   ├── sse.ts
        │   └── utils.ts
        └── styles/
            └── globals.css
```
