# Zenith-AI

Place to work, build, and code new Zenith AI models. Feel free to use any of the free models when they are released on our website.

## Zenith Chat

**Reach higher.** Zenith Chat is Zenith AI's web chat app. The launch model, **Mini 0.5 Beta**, is configured for the built-in mock provider. Once the backend and UI are in place, this mode will demonstrate streaming without an API key, model downloads, or a GPU. The mock produces scripted demo replies.

We welcome contributors of all experience levels. See [CONTRIBUTING.md](CONTRIBUTING.md) for our guidelines and the checks to run.

## Architecture

- **Frontend** — React 18, Vite, and TypeScript render the chat, authentication, settings, sharing, and admin screens. Zustand holds client state. The browser calls `/api` on the same origin and reads chat events from the response stream.
- **Backend** — Express validates inputs with Zod, enforces authentication and tier access, and sends `start`, `token`, `done`, and `error` events over SSE. Chat cancellation reaches the provider through an abort signal. The chat service saves completed replies and maintains parent message IDs for branches.
- **Model registry** — [`config/models.config.ts`](config/models.config.ts) holds model definitions. The backend validates them at startup, reloads valid changes in development, and merges validated SQLite overrides. The model endpoints serve the resulting tier-filtered metadata for the frontend selector.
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

The backend supports account sessions, model discovery, conversation management, and streaming chat with the keyless mock. The web interface includes the model catalog and streaming chat workspace. The web app also supports account registration, sign-in, settings, and shared snapshots. To run the compiled backend, use `npm --prefix backend run build` followed by `npm --prefix backend start`.

Registration accepts `name`, `email`, and `password` as JSON. Login accepts `email` and `password`. Both set an HttpOnly session cookie. The first registered account becomes an administrator, so register it before making a fresh deployment reachable to others. To enroll a second administrator at a specific address, set `ADMIN_EMAIL` and `ADMIN_REGISTRATION_TOKEN` together. Send that token in the `X-Admin-Registration-Token` header when registering the reserved address. Keep it on the server and with the operator setting up the account.

## Try the chat API

Use the session cookie from registration or login. Create a conversation, then send a message. The mock streams without network access or credentials.

```sh
curl -sS -c /tmp/zenith-cookies -H 'Content-Type: application/json' \
  -d '{"name":"Demo","email":"demo@example.test","password":"choose-a-demo-password"}' \
  http://127.0.0.1:3001/api/auth/register
curl -sS -b /tmp/zenith-cookies -X POST http://127.0.0.1:3001/api/conversations
curl -N -b /tmp/zenith-cookies -H 'Content-Type: application/json' \
  -d '{"conversationId":"CONVERSATION_ID","modelId":"zenith-mini-0.5-beta","messages":[{"role":"user","content":"Explain how rainbows form"}]}' \
  http://127.0.0.1:3001/api/chat/stream
```

Replace `CONVERSATION_ID` with the `conversation.id` returned by the second request. The stream emits `start` with the saved user message and generation ID, `token` with text, and `done` with the stored reply. If a provider fails after the stream starts, it sends an `error` event. Errors before streaming use the normal JSON error format.

The server rebuilds history from the selected saved branch. Omit `parentId` to continue the latest branch, pass a saved assistant message ID to continue from that reply, or pass `null` to start a sibling at the root. `POST /api/chat/regenerate` takes a conversation ID and an optional message ID and creates a sibling reply. `POST /api/chat/stop` takes the conversation ID and an optional generation ID. A stopped stream leaves the user message available for retry and saves no partial assistant reply. Usage records cover completed chat replies and report estimated tokens.

`POST /api/conversations/:id/share` creates a snapshot of the selected branch, with an optional `messageId` to choose its final message. The public `GET /api/shared/:token` returns the read-only snapshot. Future changes stay private, and deleting the original conversation removes its shared snapshots.

## Admin dashboard and demo workspace

Sign in as an administrator and choose **Admin** in the chat sidebar, or visit `/admin`. Use the dashboard to add, edit, test, enable, disable, or delete models and review activity. The available models update in the chat selector as you change them.

Sign in as an administrator to use `/api/admin`. `GET /api/admin/models` includes disabled entries. `POST /api/admin/models` creates a disabled model by default. `PATCH /api/admin/models/:id` updates selected fields, including nested generation parameters. `DELETE /api/admin/models/:id` removes a database model or hides a model from the source config. Existing conversation replies retain their saved model labels.

To create a mock model, send `id`, `name`, `provider: "mock"`, and `systemPrompt`. For a remote model, also supply `providerConfig.baseUrl` and `providerConfig.upstreamModel`. A remote origin must be in the source config or in `PROVIDER_ALLOWED_ORIGINS`. Configure credentials in the server config and environment. Admin responses show whether credentials are configured without returning their values or environment variable names.

`POST /api/admin/models/:id/test` sends a test prompt without saving a conversation or adding usage. It accepts an optional `message` and returns `healthy`, `probeOk`, and `latencyMs`. A model can answer the test even if its optional health endpoint is unavailable. `GET /api/admin/stats` returns totals and usage by model. Token counts are estimates.

For local development, create and run a separate demo workspace:

```sh
npm --prefix backend run seed
DATABASE_PATH=./data/demo.sqlite npm --prefix backend run dev
```

The seed command creates `demo@example.test` with a generated password shown only on the first run, plus three sample conversations. Set `ZENITH_DEMO_EMAIL` or `ZENITH_DEMO_PASSWORD` before the first run to choose them. Rerunning the command leaves the account password and existing sample conversations intact. Set `DATABASE_PATH` on the seed command and the server command to choose a different demo database.

## Run the frontend

With the backend already running, start Vite from the repository root:

```sh
npm --prefix frontend ci
npm --prefix frontend run dev
```

Open `http://127.0.0.1:3000` and choose **Open chat**. Sign in, create an account, or use the local demo seed command. Vite forwards `/api` to the backend listening on `127.0.0.1:3001`. Set `ZENITH_API_TARGET` before starting Vite if the backend uses a different address. For a Codex Cloud preview, set `ZENITH_PREVIEW_HOST` to the hostname of your configured HTTP preview so Vite accepts that host and listens on `0.0.0.0`.

Run `npm --prefix frontend run build`, `npm --prefix frontend run lint`, and `npm --prefix frontend test` to check frontend changes.

## Settings and sharing

Open **Settings** from the chat header to change appearance, adjust generation parameters per model, or save custom instructions. Appearance and model parameters stay in the browser. Custom instructions belong to the signed-in account and are included in later chat requests to the selected model.

**Export all data** downloads the account profile, instructions, conversations, usage records, shared snapshots, and browser preferences as JSON. Credentials, sessions, and share tokens stay out of the export. **Delete all conversations** removes that account’s conversations and revokes their share links after confirmation.

Use **Share conversation** to create a read-only snapshot of the branch you are viewing. The `/shared/:token` page can open without a Zenith Chat account. The link follows the access restrictions of the site where Zenith Chat is running.

The microphone button appears in secure contexts with browser speech recognition support. It adds transcribed text to the draft for review before sending. Microphone permission and speech recognition are handled by the browser.

## Run with Docker Compose

Docker Compose builds the backend and the static frontend, then serves both from one address.

```sh
docker compose up --build -d
```

Open `http://127.0.0.1:3000`. Register the first account to set up the administrator. Mini 0.5 Beta works with the mock provider without API keys. SQLite data and the session signing secret persist in the named `zenith-data` volume. `docker compose down` stops the stack and keeps its data.

The default port binds to loopback. To change the port, set `ZENITH_PORT`. When running behind a trusted TLS terminator, set `ZENITH_HTTPS_HOST` to its public hostname and ensure the terminator forwards that host and serves HTTPS. A Docker build behind a custom trust proxy can provide its CA as the optional BuildKit secret `proxy_ca` for both services.

## Model and CPU checks

Node.js 24 LTS can load the TypeScript config directly. Docker Compose 2.24 or newer supports the optional `.env` file.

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
4. Choose an `accessTier`, set `enabled: true`, and save. Development reloads the registry automatically. Production loads changes at startup. The model endpoints show enabled entries to eligible users.

For a real endpoint in Docker, use a hostname reachable from the backend container. `127.0.0.1` points to that container itself.

## Provider configuration

- OpenAI-compatible servers accept an API base such as `https://host.example/v1`. A host without a path uses `/v1`. Ollama uses its server base URL and the tag returned by `ollama list`.
- Hugging Face uses the chat completions API on the inference router or a chat-enabled dedicated Inference Endpoint. Set the API base, upstream model ID, and the name of the key environment variable.
- Custom HTTP posts to the full configured URL. It expects JSON with a `text` field by default. Set `providerConfig.customHttp.format` to `sse` or `ndjson` for a streaming endpoint. You can use paths such as `$.reply[0].text` for `textPath` or `$.input.messages` for `requestPaths.messages`. Use `null` to omit a request field. `donePath`, `errorPath`, and `healthPath` are optional.
- Store upstream authentication settings in the server config. SQLite overrides can use origins in the source config or `PROVIDER_ALLOWED_ORIGINS`. They can reuse source credentials only with the configured origin and adapter.

`MODERATION_BLOCKLIST` accepts comma-separated words or phrases. The moderation hook matches complete terms after normalizing case, spacing, and Unicode. The chat routes call this hook before sending user messages upstream.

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
│   ├── models.config.ts
│   └── package.json
├── backend/
│   ├── Dockerfile
│   ├── eslint.config.js
│   ├── package.json
│   ├── package-lock.json
│   ├── tsconfig.build.json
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
│   │   │   ├── models.ts
│   │   │   └── settings.ts
│   │   ├── providers/
│   │   │   ├── base.ts
│   │   │   ├── customHttp.ts
│   │   │   ├── fieldPaths.ts
│   │   │   ├── http.ts
│   │   │   ├── huggingface.ts
│   │   │   ├── index.ts
│   │   │   ├── mock.ts
│   │   │   ├── ollama.ts
│   │   │   └── openaiCompatible.ts
│   │   ├── services/
│   │   │   ├── chatService.ts
│   │   │   ├── conversationService.ts
│   │   │   ├── modelRegistry.ts
│   │   │   ├── modelSchema.ts
│   │   │   ├── moderation.ts
│   │   │   ├── titleService.ts
│   │   │   └── userSettings.ts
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
│   │       ├── sse.ts
│   │       └── title.ts
│   └── tests/
│       ├── admin.test.ts
│       ├── chat.test.ts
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
    ├── tests/
    │   ├── branches.test.ts
    │   └── sse.test.ts
    └── src/
        ├── App.tsx
        ├── main.tsx
        ├── components/
        │   ├── AccountForm.tsx
        │   ├── AdminModelForm.tsx
        │   ├── AdminModelTest.tsx
        │   ├── ChatWindow.tsx
        │   ├── CodeBlock.tsx
        │   ├── Composer.tsx
        │   ├── Dialog.tsx
        │   ├── EmptyState.tsx
        │   ├── ErrorBanner.tsx
        │   ├── Logo.tsx
        │   ├── MessageBubble.tsx
        │   ├── MessageMarkdown.tsx
        │   ├── ModelSelector.tsx
        │   ├── SettingsModal.tsx
        │   ├── ShareDialog.tsx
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
        │   ├── useDisclosure.ts
        │   ├── useStream.ts
        │   └── useVoiceInput.ts
        ├── lib/
        │   ├── adminContracts.ts
        │   ├── api.ts
        │   ├── contracts.ts
        │   ├── errors.ts
        │   ├── sse.ts
        │   └── utils.ts
        └── styles/
            ├── account.css
            ├── admin.css
            ├── chat.css
            └── globals.css
```
