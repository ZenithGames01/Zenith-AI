# Zenith-AI

Place to work, build, and code new Zenith AI models. Feel free to use any of the free models when they are released on our website.

## Zenith Chat

**Reach higher.** Zenith Chat is Zenith AI’s web chat app. It supports streaming replies, saved conversation branches, read-only sharing, account settings, and a model admin dashboard. **Mini 0.5 Beta** is the default model. Its built-in mock provider gives scripted demo replies without an API key, checkpoint download, or GPU.

We welcome contributors of all experience levels. See [CONTRIBUTING.md](CONTRIBUTING.md) and [AGENTS.md](AGENTS.md).

## Install and run

Run the commands from the root of a checkout containing Zenith Chat. The default address is `http://127.0.0.1:3000`. Open **Chat** and create an account. The first registered account becomes an administrator, so register it before opening a new installation to others.

### With Docker Compose

Use Docker with BuildKit enabled and Docker Compose 2.24 or newer.

```sh
docker compose up --build -d --wait
curl -fsS http://127.0.0.1:3000/api/health
```

Compose runs the Node backend and Nginx frontend. Nginx serves the site and proxies `/api`, including streamed replies. SQLite and the session signing key persist in the `zenith-data` volume. Stop the stack with `docker compose down` to keep that data. Removing the volume deletes it.

The default published port binds to loopback. If port `3000` is busy, start the stack with `ZENITH_PORT=3400 docker compose up --build -d --wait` and use `3400` in the URL. For a trusted HTTPS terminator, set `ZENITH_HTTPS_HOST` to its public hostname and forward that hostname in the `Host` header. The container itself serves HTTP. The default mock provider needs no `.env` file.

### Without Docker

Use Node.js 24 LTS and npm. Install both sets of dependencies:

```sh
npm --prefix backend ci
npm --prefix frontend ci
```

Start the backend and frontend in separate terminals, both from the repository root:

```sh
# Terminal 1
npm --prefix backend run dev
```

```sh
# Terminal 2
npm --prefix frontend run dev
```

Vite forwards `/api` to `http://127.0.0.1:3001`. If you run the backend at another address, set `ZENITH_API_TARGET` before starting Vite. The default SQLite database is `data/zenith.sqlite`. For custom settings, copy [`.env.example`](.env.example) to `.env` if you do not already have that file.

To build and start the compiled backend, run `npm --prefix backend run build` and `npm --prefix backend start`. Build the static frontend with `npm --prefix frontend run build`. Serve `frontend/dist` with a reverse proxy that forwards `/api` to the backend and sends other application routes to `index.html`, as the included [Nginx configuration](frontend/nginx.conf) does.

### Cloud Desktop and troubleshooting

- In Codex Cloud, open the local address in Chrome **inside the Cloud Desktop panel**. `127.0.0.1` in the Chromebook’s own browser refers to the Chromebook.
- For a configured Cloud HTTP preview with Vite, set `ZENITH_PREVIEW_HOST` to the preview hostname so Vite accepts that host and listens on `0.0.0.0`. For Compose, set `ZENITH_BIND_HOST=0.0.0.0` and use the configured preview port and HTTPS hostname. A private preview may still require authorization from the hosting service.
- If the chat page opens but models fail to load, check `/api/health` and `/api/models` at the frontend address. With Docker, run `docker compose ps` and `docker compose logs --tail=50 backend frontend`. Without Docker, check that both dev servers are running.
- If a Docker build needs a trusted proxy CA, pass the CA as the optional BuildKit build secret `proxy_ca` for both services. Keep TLS verification enabled. A native dependency installation without a prebuilt binary can require Python 3, `make`, and a C++ compiler on a non-Docker Linux installation.

## Use the workspace

- **Chat** supports cancellation, retry, edits, regenerated replies, branch navigation, feedback, and saved history. The microphone appears when the browser supports speech recognition in a secure context. Transcribed text goes into the draft for review before sending.
- **Share conversation** creates a read-only snapshot of the visible branch. Readers can open `/shared/:token` without a Zenith account where the site is reachable. Later messages stay private. Deleting a source conversation also revokes its shared links.
- **Settings** stores appearance and per-model parameters in the browser. Custom instructions belong to the account and are included in later requests to the selected chat model. **Export all data** downloads account information, instructions, chats, usage, snapshots, and browser preferences as JSON. Credentials, sessions, and share tokens are excluded. **Delete all conversations** removes the signed-in account’s chats and share links after confirmation.
- **Admin** appears in the sidebar for administrators. Admin accounts have unlimited chat usage in Zenith Chat, and their activity is recorded in usage reports. Model providers may apply their own limits. Open `/admin` to manage models, send a provider test, and review usage. Test requests do not save a conversation or add usage. Token counts are estimates.

To enroll another admin at a specific address, configure both `ADMIN_EMAIL` and `ADMIN_REGISTRATION_TOKEN` on the backend. Register the reserved address through `POST /api/auth/register` with the `X-Admin-Registration-Token` header. Keep the token with the operator who sets up the account.

### Model releases

The public catalog starts with the 0.5 lineup, including betas. On launch day, set `MODEL_RELEASE_PHASE=release` in the backend environment and restart the backend. For each numbered update, use `update-1` through `update-6`. For example, `update-2` exposes 1.2 and earlier releases. The catalog labels released models without active providers as unavailable. Verify the providers and enable each model separately before it can serve chat requests. Admins can test providers through the admin dashboard ahead of release.

For a separate local demo database with three sample conversations, run:

```sh
npm --prefix backend run seed
DATABASE_PATH=./data/demo.sqlite npm --prefix backend run dev
```

The seed command creates `demo@example.test` and displays a generated password on the first run. Set `ZENITH_DEMO_EMAIL` and `ZENITH_DEMO_PASSWORD` before the first run to choose different credentials. Rerunning the seed preserves the original password and existing sample conversations.

## API and project layout

| API | Purpose |
| --- | --- |
| `/api/auth/register`, `/api/auth/login`, `/api/auth/me`, `/api/auth/logout` | Account creation and cookie sessions |
| `GET /api/models` | Runnable models and the released catalog for the caller’s tier |
| `GET /api/models/:id` | Details for a runnable model available to the caller |
| `/api/conversations`, `/api/conversations/:id` | Conversation list and management |
| `POST /api/chat/stream`, `POST /api/chat/regenerate`, `POST /api/chat/stop` | Streaming, regeneration, and cancellation |
| `POST /api/conversations/:id/share`, `GET /api/shared/:token` | Create or read a branch snapshot |
| `/api/settings`, `GET /api/settings/export` | Custom instructions and account export |
| `/api/admin/models`, `/api/admin/stats` | Admin model operations and usage |

`POST /api/chat/stream` takes a `conversationId`, a `modelId`, and a `messages` array whose last entry is the new user message. The server reconstructs the earlier history from the saved branch. Omit `parentId` to continue the latest branch, pass an assistant message ID to continue from that reply, or pass `null` to create a sibling at the root. Streams send `start`, `token`, and `done`, or `error` after streaming starts. A cancelled stream keeps the user message available for retry and saves no partial assistant reply.

- [Model definitions](config/models.config.ts) determine the upstream, prompt, generation defaults, capabilities, sort order, and tier. The registry validates definitions and applies SQLite overrides.
- [Backend](backend) contains the Express API, validation, SQLite schema, provider adapters, and tests.
- [Frontend](frontend) contains the React and Vite app, Zustand stores, streaming client, and Nginx setup.

## Checks

```sh
npm --prefix backend run build
npm --prefix backend test
npm --prefix frontend run build
npm --prefix frontend run lint
npm --prefix frontend run format:check
npm --prefix frontend test
docker compose config --quiet
```

The optional Python tools are separate from the chat app. On the Linux x86-64 workspace, use Python 3.12 and a virtual environment to install the CPU dependencies from [requirements.txt](requirements.txt). The smoke test uses synthetic inputs:

```sh
python -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
python test_pipeline.py
```

## How to add a new model in under one minute

1. Open [`config/models.config.ts`](config/models.config.ts) and paste this entry inside the existing `models` array. Keep the ID unique.
2. Replace the name, description, and system prompt with your own. The example runs with the keyless mock. For a real provider, set an appropriate `provider`, `providerConfig`, and `contextWindow`.
3. Save. Development reloads valid changes automatically. For the compiled backend, build and restart it. For Docker, run `docker compose up --build -d --wait`. Refresh the chat model selector and use **Admin → Test model** to check the entry.

```ts
{
  id: "zenith-study-demo",
  name: "Zenith Study Demo",
  version: "1.0",
  badge: "New",
  description: "A lightweight demo for study questions.",
  provider: "mock",
  providerConfig: { baseUrl: "", upstreamModel: "zenith-study-demo" },
  systemPrompt: "You are Zenith Study Demo. Explain ideas with short examples.",
  defaultParams: { temperature: 0.4, topP: 0.9, maxTokens: 256 },
  capabilities: {
    streaming: true,
    vision: false,
    fileUpload: false,
    codeExecution: false,
    webSearch: false,
    reasoning: false,
  },
  contextWindow: 4096,
  accessTier: "free",
  enabled: true,
  sortOrder: 40,
},
```

An administrator can also add a model from the dashboard. Database overrides take precedence over the source config. Models created in the dashboard start disabled unless enabled at creation. Provider origins for database overrides must appear in the source config or `PROVIDER_ALLOWED_ORIGINS`. Set credential variable names in the source config and their values in the server environment or untracked `.env`.

## How to connect Mini 0.5 Beta to your own trained model

Serve the trained checkpoint from an inference server the Zenith **backend** can reach. Use a lightweight checkpoint for CPU inference or run the model on a separate host that has the hardware it needs. The web app can still run on the Chromebook’s CPU-only Cloud workspace.

1. In [`config/models.config.ts`](config/models.config.ts), locate `zenith-mini-0.5-beta`. Replace its `provider` and `providerConfig` with one of the following examples. Keep its ID and display name to retain the same model entry. Set `contextWindow` to the context size your server supports and keep `defaultParams.maxTokens` below it so there is room for the prompt.
2. Fill in the backend environment variables in `.env` or in the process environment. Use actual model names, and only use `ZENITH_MINI_API_KEY` if the selected endpoint requires a bearer token. If the dashboard has an override for the entry, check it after editing the source because the override may take precedence.
3. Reload the backend. In development, editing `models.config.ts` reloads the registry, while a change to `.env` requires a process restart. Rebuild compiled or Docker deployments after a TypeScript change. Use **Admin → Test model**, then send a chat prompt such as “Explain how rainbows form” to check the real endpoint. Zenith answers common direct identity questions itself, so those questions do not test the upstream.

### Ollama

For an Ollama-compatible GGUF, point an Ollama `Modelfile` at your checkpoint with `FROM ./my-model.gguf`, then run `ollama create zenith-mini-custom -f Modelfile` on the inference host. Use the model tag shown by `ollama list`.

```dotenv
ZENITH_MINI_BASE_URL=http://127.0.0.1:11434
ZENITH_MINI_UPSTREAM_MODEL=zenith-mini-custom
```

```ts
provider: "ollama",
providerConfig: {
  baseUrl: process.env.ZENITH_MINI_BASE_URL ?? "",
  upstreamModel: process.env.ZENITH_MINI_UPSTREAM_MODEL ?? "",
},
```

The adapter appends `/api/chat` for generation and `/api/tags` for the health probe. Change the base URL when Ollama and the backend run on different hosts or containers.

### vLLM or another OpenAI-compatible server

Start vLLM on a compatible host with your checkpoint and its chat template. Use the served model name reported by `GET /v1/models`. If you configured a served name such as `zenith-mini-custom`, use that value rather than the checkpoint path.

```dotenv
ZENITH_MINI_BASE_URL=https://inference.example.test/v1
ZENITH_MINI_UPSTREAM_MODEL=zenith-mini-custom
```

```ts
provider: "openai-compatible",
providerConfig: {
  baseUrl: process.env.ZENITH_MINI_BASE_URL ?? "",
  upstreamModel: process.env.ZENITH_MINI_UPSTREAM_MODEL ?? "",
  apiKeyEnv: "ZENITH_MINI_API_KEY",
},
```

Replace the example hostname with your endpoint. The adapter appends `/chat/completions` to the API base and expects OpenAI-style SSE when `capabilities.streaming` is `true`. Set `streaming: false` if the endpoint only returns a complete chat response. Hugging Face’s chat-compatible inference endpoints use the `huggingface` adapter with their API base and upstream model ID.

### Custom HTTP

Use the full generation URL. For example, a server can read the conversation from `input.messages`, the response limit from `options.max_tokens`, and return `{"output":{"text":"A model reply"}}`.

```dotenv
ZENITH_MINI_BASE_URL=https://inference.example.test/generate
ZENITH_MINI_UPSTREAM_MODEL=zenith-mini-custom
```

```ts
provider: "custom-http",
providerConfig: {
  baseUrl: process.env.ZENITH_MINI_BASE_URL ?? "",
  upstreamModel: process.env.ZENITH_MINI_UPSTREAM_MODEL ?? "",
  apiKeyEnv: "ZENITH_MINI_API_KEY",
  customHttp: {
    format: "json",
    requestPaths: {
      messages: "$.input.messages",
      maxTokens: "$.options.max_tokens",
      stream: null,
    },
    textPath: "$.output.text",
    healthPath: "/health",
  },
},
```

Unmapped fields retain their default names. Use `null` to omit a request field the endpoint does not accept. For streaming, choose `sse` or `ndjson` and set `capabilities.streaming: true`. SSE must carry JSON in each `data:` event and can end with `[DONE]`. NDJSON sends one JSON value per line. A `donePath` can identify a Boolean completion field. The endpoint must return the chunk text at `textPath`.

Inside Docker, `127.0.0.1` means the backend container. If the inference server runs in another Compose service, use its service name and container port on a shared network. For a remote inference host, use its reachable HTTPS address. When a model fails its test, check the address from the backend’s network, confirm the served model ID, and review the key configuration. In **Admin → Test model**, an optional health probe may fail even when generation succeeds. To return to scripted demo replies, restore `provider: "mock"` with `providerConfig: { baseUrl: "", upstreamModel: "zenith-mini-0.5-beta" }` and reload the backend.

## Train and try Mini 0.5 Beta locally

The optional CPU workflow trains a small LoRA adapter on top of Qwen2.5-0.5B-Instruct. The examples in [`ml/examples.json`](ml/examples.json) are synthetic. The evaluation split stays out of training. Its loss measures how closely a model predicts these reference answers and is only a small preliminary check.

Using the Python environment with `requirements.txt` installed, run these commands from the repository root to reproduce the training and evaluation.

```sh
python ml/train.py
python ml/eval.py data/mini-adapter --generate
```

The first run downloads the base checkpoint (about 1 GB). Training writes a fresh adapter under `data/mini-adapter`. You can also try the [bundled adapter](ml/checkpoints/mini-0.5-beta) directly.

```sh
python ml/serve.py --adapter ml/checkpoints/mini-0.5-beta
```

The inference server listens on loopback and is intended for local development. Omit `--adapter` to serve the base checkpoint.

The Mini inference server includes a calculator. In chat, send an expression such as `(8 − 2) × 5 ÷ 3`, a supported word problem like `What is 12.5% of 80?`, or a conversion like `Convert 1.25 MiB into bytes. Give only digits.` It uses exact arithmetic for the four basic operations, common single-question word problems, and supported unit conversion factors. A request with a missing conversion unit gets a clarification. Other prompts go to the model. Results work in both streaming and non-streaming chat.

Mini can check a proposed answer such as `Is 7 × 8 = 58?` and finish a supported conversion when you supply the starting unit in the next message. When Zenith Chat connects to the local Mini inference server, it saves up to 256 verified answers per account. Asking the same standalone question in a new chat reuses the verified answer. The memory stores a keyed fingerprint and the answer, and deleting the source chat removes its remembered answers. Context-dependent answers and model guesses stay out of this memory.

In a separate terminal, start the backend with real Mini inference enabled, then start the frontend as usual.

```sh
ZENITH_MINI_BASE_URL=http://127.0.0.1:8095/v1 npm --prefix backend run dev
```

With an empty `ZENITH_MINI_BASE_URL`, the app uses scripted Mini replies. For a separately hosted OpenAI-compatible endpoint, set the URL and upstream model ID. Set an API key in the backend environment if the endpoint requires one.

### Continue Mini training in short sessions

The [broader curriculum](ml/mini-curriculum.json) adds school subjects, beginner coding, quick answers, event summaries from supplied notes, and examples of asking for missing information. Training interleaves these subjects with the original examples. The curriculum includes a separate evaluation split for each subject.

```sh
python ml/train.py --curriculum ml/mini-curriculum.json \
  --start-from ml/checkpoints/mini-0.5-beta --output data/mini-round-1 \
  --epochs 1 --learning-rate 0.00012 --minutes 15
```

A timed session saves the adapter and a training state file. If the step count is below the total, resume with the same base, curriculum, learning rate, precision, and number of epochs. Use a new output directory.

```sh
python ml/train.py --curriculum ml/mini-curriculum.json \
  --resume data/mini-round-1 --output data/mini-round-1-resumed \
  --epochs 1 --learning-rate 0.00012 --minutes 15
```

On a CPU with hardware bfloat16 support, add `--bf16` to every command in the training run. The budget includes loading the model. The trainer stops between steps to leave time for saving.

Compare the finished adapter with the original on the held-out examples. Pass the output directory of the last session.

```sh
python ml/eval.py data/mini-round-1 --curriculum ml/mini-curriculum.json \
  --reference-adapter ml/checkpoints/mini-0.5-beta --generate
```

The [follow-up curriculum](ml/mini-followup.json) practices worked math, preserving key facts in summaries, and following requested answer formats. Start this second pass from the first completed adapter. Repeat `--curriculum` so the broader examples stay in the mix.

```sh
python ml/train.py --curriculum ml/mini-curriculum.json --curriculum ml/mini-followup.json \
  --start-from data/mini-round-1 --output data/mini-round-2 \
  --epochs 1 --learning-rate 0.0001 --minutes 15
```

The [answer-completion curriculum](ml/mini-completion.json) practices finishing clear requests, answering fill-in questions, and asking one focused question when an essential detail is missing. Start from the second completed adapter for this pass.

```sh
python ml/train.py --curriculum ml/mini-curriculum.json --curriculum ml/mini-followup.json \
  --curriculum ml/mini-completion.json --start-from data/mini-round-2 \
  --output data/mini-round-3 --epochs 1 --learning-rate 0.00006 --minutes 15
```

The [curriculum checkpoint](ml/checkpoints/mini-0.5-beta-curriculum) includes the final adapter and the results of these checks.

### Train on the Zenith Mini 0.5 prompt batch

[Batch 01](ml/mini-prompt-batch-01.jsonl) contains 50 examples in the prompt's JSONL format. It emphasizes brief answers, interpretation of informal wording, clarification and uncertainty, conversions, and short runnable code. The [evaluation questions](ml/mini-prompt-batch-01-eval.json) are separate from the batch.

```sh
python ml/train.py --mini-prompt --curriculum ml/mini-prompt-batch-01.jsonl \
  --start-from ml/checkpoints/mini-0.5-beta-curriculum --output data/mini-prompt-batch-01 \
  --epochs 1 --learning-rate 0.00008 --minutes 15

python ml/eval.py data/mini-prompt-batch-01 --mini-prompt \
  --curriculum ml/mini-prompt-batch-01-eval.json \
  --reference-adapter ml/checkpoints/mini-0.5-beta-curriculum --generate
```

The training command also replays the 14 foundation examples. The `--mini-prompt` flag uses the Zenith Mini 0.5 persona in training and evaluation. For a CPU with hardware bfloat16 support, add `--bf16` to both commands.

[Batch 01 checkpoint and results](ml/checkpoints/mini-0.5-prompt-batch-01)

### Continue with prompt batch 02

[Batch 02](ml/mini-prompt-batch-02.jsonl) contains 50 new examples. Its [48 supplemental drills](ml/mini-prompt-batch-02-repair.jsonl) focus on the errors from Batch 01. They practice unit factors, exact output formats, and questions where a starting unit is missing. Regenerate the drills with `python ml/build_mini_repair.py`.

```sh
python ml/train.py --mini-prompt --curriculum ml/mini-prompt-batch-02.jsonl \
  --curriculum ml/mini-prompt-batch-02-repair.jsonl \
  --start-from ml/checkpoints/mini-0.5-prompt-batch-01 --output data/mini-prompt-batch-02 \
  --epochs 1 --learning-rate 0.00013 --minutes 15

python ml/verify_mini.py ml/checkpoints/mini-0.5-prompt-batch-01 data/mini-prompt-batch-02
```

The generated-answer check reports the six earlier failures separately from eight new questions. Cases match defined answer patterns for numbers, units, format, and clarification. For hardware-supported bfloat16 on CPU, add `--bf16` to both commands.

For the focused follow-up, start from the completed Batch 02 pass and replay only the repair drills and the foundation examples.

```sh
python ml/train.py --mini-prompt --curriculum ml/mini-prompt-batch-02-repair.jsonl \
  --start-from data/mini-prompt-batch-02 --output data/mini-prompt-batch-02-focused \
  --epochs 1 --learning-rate 0.00012 --minutes 15
```

[Batch 02 checkpoint and verification results](ml/checkpoints/mini-0.5-prompt-batch-02)

### Batch 03 and checked conversions

[Batch 03](ml/mini-prompt-batch-03.jsonl) adds 50 examples. Its [46 repair drills](ml/mini-prompt-batch-03-repair.jsonl) vary the wording of conversion, clarification, and answer-format questions. The calculator supplies the numerical answers in the drills. Regenerate them with `python ml/build_mini_batch_03_drills.py`.

```sh
python ml/train.py --mini-prompt --curriculum ml/mini-prompt-batch-03.jsonl \
  --curriculum ml/mini-prompt-batch-03-repair.jsonl \
  --start-from ml/checkpoints/mini-0.5-prompt-batch-02 --output data/mini-prompt-batch-03 \
  --epochs 1 --learning-rate 0.00012 --minutes 15

python ml/verify_mini.py ml/checkpoints/mini-0.5-prompt-batch-02 data/mini-prompt-batch-03
python ml/verify_mini.py ml/checkpoints/mini-0.5-prompt-batch-02 data/mini-prompt-batch-03 \
  --checks ml/mini-prompt-batch-03-checks.json
```

The standalone calculator accepts a number and explicit unit codes. It handles supported length, time, data, volume, and temperature conversions with exact factors before rounding. Missing and ambiguous units produce a clarification. It can run locally without loading Mini.

```sh
python ml/mini_conversions.py 3.25 --from-unit UK-gal --to-unit L --places 2
python ml/mini_conversions.py 7 --from-unit MiB --to-unit byte --number-only
python ml/test_mini_conversions.py
```

If Batch 03 loses previously checked behaviors, compare a lower-rate run that replays the Batch 02 drills. Start from the same Batch 02 checkpoint for both runs.

```sh
python ml/train.py --mini-prompt --curriculum ml/mini-prompt-batch-03.jsonl \
  --curriculum ml/mini-prompt-batch-03-repair.jsonl --curriculum ml/mini-prompt-batch-02-repair.jsonl \
  --start-from ml/checkpoints/mini-0.5-prompt-batch-02 --output data/mini-prompt-batch-03-replay \
  --epochs 1 --learning-rate 0.000045 --minutes 15
```

For hardware-supported bfloat16 on CPU, add `--bf16` to the training and evaluation commands.

[Batch 03 checkpoint and comparison](ml/checkpoints/mini-0.5-prompt-batch-03)

### Batch 04 and paired questions

[Batch 04](ml/mini-prompt-batch-04.jsonl) adds 50 examples and [20 matched pairs](ml/mini-prompt-batch-04-pairs.jsonl). Each pair keeps the quantity fixed and changes whether Mini has enough information to calculate an answer. Regenerate the pairs with `python ml/build_mini_batch_04_pairs.py`.

```sh
python ml/train.py --mini-prompt --curriculum ml/mini-prompt-batch-04.jsonl \
  --curriculum ml/mini-prompt-batch-04-pairs.jsonl \
  --start-from ml/checkpoints/mini-0.5-prompt-batch-02 --output data/mini-prompt-batch-04 \
  --epochs 1 --learning-rate 0.000035 --minutes 15

python ml/verify_mini.py ml/checkpoints/mini-0.5-prompt-batch-02 data/mini-prompt-batch-04 \
  --checks ml/mini-prompt-batch-04-checks.json
```

The earlier checks are in `ml/mini-prompt-batch-02-checks.json` and `ml/mini-prompt-batch-03-checks.json`. For a CPU with hardware bfloat16 support, add `--bf16` to training and evaluation.

[Batch 04 checkpoint and comparison](ml/checkpoints/mini-0.5-prompt-batch-04)

### Batch 05 and local calculator evaluation

[Batch 05](ml/mini-prompt-batch-05.jsonl) adds 50 examples and [30 drills](ml/mini-prompt-batch-05-drills.jsonl) that practice using checked conversion results and asking for missing details. Regenerate the drills with `python ml/build_mini_batch_05_drills.py`.

```sh
python ml/train.py --mini-prompt --curriculum ml/mini-prompt-batch-05.jsonl \
  --curriculum ml/mini-prompt-batch-05-drills.jsonl \
  --start-from ml/checkpoints/mini-0.5-prompt-batch-02 --output data/mini-prompt-batch-05 \
  --epochs 1 --learning-rate 0.00003 --minutes 15

python ml/verify_mini.py ml/checkpoints/mini-0.5-prompt-batch-02 data/mini-prompt-batch-05 \
  --checks ml/mini-prompt-batch-05-checks.json
```

The local calculator recognizes a limited set of single conversion questions. It reuses the exact arithmetic in `ml/mini_conversions.py` and asks for a starting unit or volume system when needed. Add `--calculator` to the verifier to use it for recognized inputs and have Mini answer the rest. The report marks which component answered each question. For CPU hardware with bfloat16 support, add `--bf16` to training and evaluation.

```sh
python ml/mini_convert_prompt.py 'How many bytes are in 10.75 MiB? Digits only.'
python ml/mini_convert_prompt.py 'Convert -9.75 to °F. Only give the number.'
python ml/test_mini_convert_prompt.py
```

[Batch 05 checkpoint and calculator comparison](ml/checkpoints/mini-0.5-prompt-batch-05)

### Batch 06 and local answers

[Batch 06](ml/mini-prompt-batch-06.jsonl) adds 50 examples. Its [28 drills](ml/mini-prompt-batch-06-drills.jsonl) practice quantities written in words, source-unit clarification, and exact model-name replies. Regenerate the drills with `python ml/build_mini_batch_06_drills.py`.

```sh
python ml/train.py --mini-prompt --curriculum ml/mini-prompt-batch-06.jsonl \
  --curriculum ml/mini-prompt-batch-06-drills.jsonl \
  --start-from ml/checkpoints/mini-0.5-prompt-batch-02 --output data/mini-prompt-batch-06 \
  --epochs 1 --learning-rate 0.000015 --minutes 15
```

The local calculator accepts English whole numbers from zero to ninety-nine, common fractional phrases such as “and a half,” and supported unit clarifications. The verifier's `--local-answers` mode also answers recognized requests for Mini's exact name. It labels each reply as calculator, identity, or model output. Use repeated `--checks` flags to compare on several checklists in one run.

```sh
python ml/mini_convert_prompt.py 'How many seconds are in sixteen and a quarter minutes? Give only digits.'
python ml/test_mini_batch_06_answers.py
python ml/verify_mini.py ml/checkpoints/mini-0.5-prompt-batch-02 data/mini-prompt-batch-06 \
  --checks ml/mini-prompt-batch-06-checks.json --local-answers
```

For CPU hardware with bfloat16 support, add `--bf16` to both training and model evaluation.

[Batch 06 checkpoint and verification results](ml/checkpoints/mini-0.5-prompt-batch-06)

### Batch 07 and the unaided comparison

[Batch 07](ml/mini-prompt-batch-07.jsonl) contains 50 new examples. Its first training run used those examples, [56 contrastive drills](ml/mini-prompt-batch-07-drills.jsonl), and the 14 foundation examples. The selected run started again from Batch 02 and used [88 focused drills](ml/mini-prompt-batch-07-focused.jsonl) plus the foundation examples. The focused drills practice asking one short question and stopping when a unit is missing, while rehearsing conversions with explicit units.

```sh
python ml/build_mini_batch_07_drills.py
python ml/build_mini_batch_07_focused.py
python ml/train.py --mini-prompt --curriculum ml/mini-prompt-batch-07-focused.jsonl \
  --start-from ml/checkpoints/mini-0.5-prompt-batch-02 --output data/mini-prompt-batch-07-focused \
  --epochs 1 --learning-rate 0.00009 --minutes 15
python ml/verify_mini.py ml/checkpoints/mini-0.5-prompt-batch-02 data/mini-prompt-batch-07-focused \
  --checks ml/mini-prompt-batch-07-checks.json
```

The comparison used the Batch 02 through Batch 06 checklists for checkpoint selection and reserved the [Batch 07 checklist](ml/mini-prompt-batch-07-checks.json) for the final comparison. On CPU hardware with bfloat16 support, add `--bf16` to the training and evaluation commands.

[Batch 07 selected checkpoint and comparison](ml/checkpoints/mini-0.5-prompt-batch-07)

### Batch 08 and explicit-unit rehearsal

[Batch 08](ml/mini-prompt-batch-08.jsonl) adds 50 examples and [56 drills](ml/mini-prompt-batch-08-drills.jsonl). The drills give Mini more practice on complete conversions and include reminders to ask when a starting unit is absent. Regenerate them with `python ml/build_mini_batch_08_drills.py`.

```sh
python ml/train.py --mini-prompt --curriculum ml/mini-prompt-batch-08.jsonl \
  --curriculum ml/mini-prompt-batch-08-drills.jsonl \
  --start-from ml/checkpoints/mini-0.5-prompt-batch-07 --output data/mini-prompt-batch-08 \
  --epochs 1 --learning-rate 0.000035 --minutes 15
```

The checkpoint comparison uses the 72 earlier checks for selection and [16 fresh questions](ml/mini-prompt-batch-08-checks.json) for the final comparison. Tests count unaided model replies independently from the optional local calculator and exact-name handler.

The interpolation trials used matching LoRA adapters and moved 25%, 45%, or 65% of the way from Batch 07 toward the Batch 08 training result. The 65% trial scored highest on the 72 earlier questions. The [scale repair drills](ml/mini-prompt-batch-08-scale-repair.jsonl) pair fully specified temperature conversions with prompts missing their starting scale. The [confirmation checks](ml/mini-prompt-batch-08-confirmation.json) are separate from the original 16 fresh questions used to diagnose the regression.

```sh
python ml/blend_mini_adapters.py ml/checkpoints/mini-0.5-prompt-batch-07 \
  data/mini-prompt-batch-08 data/mini-prompt-batch-08-blend-65 --fraction 0.65
python ml/build_mini_batch_08_scale_repair.py
python ml/train.py --mini-prompt --curriculum ml/mini-prompt-batch-08-scale-repair.jsonl \
  --start-from data/mini-prompt-batch-08-blend-65 --output data/mini-prompt-batch-08-scale-repair \
  --epochs 1 --learning-rate 0.000025 --minutes 15
```

Use the same `--bf16` setting in training and verification when running on a CPU that supports it.

The selected checkpoint blended 40% of the scale repair into the 65% trial, then trained on [24 exact-name and temperature drills](ml/mini-prompt-batch-08-name-repair.jsonl) alongside the foundation examples.

```sh
python ml/blend_mini_adapters.py data/mini-prompt-batch-08-blend-65 \
  data/mini-prompt-batch-08-scale-repair data/mini-prompt-batch-08-repair-blend-40 --fraction 0.40
python ml/build_mini_batch_08_name_repair.py
python ml/train.py --mini-prompt --curriculum ml/mini-prompt-batch-08-name-repair.jsonl \
  --start-from data/mini-prompt-batch-08-repair-blend-40 --output data/mini-prompt-batch-08-name-repair \
  --epochs 1 --learning-rate 0.000025 --minutes 15
python ml/verify_mini.py ml/checkpoints/mini-0.5-prompt-batch-07 data/mini-prompt-batch-08-name-repair \
  --checks ml/mini-prompt-batch-08-confirmation.json
```

[Batch 08 selected checkpoint and evaluation](ml/checkpoints/mini-0.5-prompt-batch-08)

### Batch 09 and 300 targeted questions

[Batch 09](ml/mini-prompt-batch-09.jsonl) adds 300 distinct question-and-answer examples. It includes exact conversions, missing-unit pairs, volume-system clarification, name-only formatting, and short school, coding, and summary examples. The generator uses the local calculator for conversion labels. The [24 new evaluation questions](ml/mini-prompt-batch-09-checks.json) are separate from the training data.

```sh
python ml/build_mini_batch_09.py
python ml/test_mini_batch_09_data.py
python ml/train.py --mini-prompt --curriculum ml/mini-prompt-batch-09.jsonl \
  --start-from ml/checkpoints/mini-0.5-prompt-batch-08 --output data/mini-prompt-batch-09 \
  --epochs 1 --minutes 15 --snapshot-every 80 --learning-rate 0.000025
```

The trainer saves evaluation adapters at steps 80, 160, and 240 for this run. The output directory contains the final adapter and the optimizer state if the run has to stop at its time limit. Use the earlier checklists to compare checkpoints, then use the Batch 09 checklist for the final comparison. On CPU hardware with bfloat16 support, add `--bf16` to the training and evaluation commands.

[Batch 09 selected checkpoint and evaluation](ml/checkpoints/mini-0.5-prompt-batch-09)

### Batch 10 and 750 new questions

[Batch 10](ml/mini-prompt-batch-10.jsonl) includes 400 everyday arithmetic questions, 252 unit conversions and clarification questions, and 98 school, Python, summary, and short-answer examples. The arithmetic questions practice discounts, fractions, medians, area, and other common calculations. The conversion questions pair complete measurements with ones that omit the source unit.

```sh
python ml/build_mini_batch_10.py
python ml/test_mini_batch_10_data.py
python ml/train.py --mini-prompt --curriculum ml/mini-prompt-batch-10.jsonl \
  --start-from ml/checkpoints/mini-0.5-prompt-batch-09 --output data/mini-prompt-batch-10 \
  --epochs 1 --minutes 15 --snapshot-every 180 --learning-rate 0.000015
```

The earlier checklists and [16 development math questions](ml/mini-prompt-batch-10-development.json) are for checkpoint selection. Use the [48 held-out questions](ml/mini-prompt-batch-10-checks.json) for the final comparison. Add `--bf16` to training and verification on CPUs that support bfloat16.

[Batch 10 selected checkpoint and evaluation](ml/checkpoints/mini-0.5-prompt-batch-10)

### Batch 11 and 1,000 mistake-focused questions

[Batch 11](ml/mini-prompt-batch-11.jsonl) uses 480 arithmetic examples, 300 conversion and clarification examples, 100 questions with a missing arithmetic detail, and 120 Python and summary examples. The arithmetic includes brief worked steps when the prompt asks for them.

```sh
python ml/build_mini_batch_11.py
python ml/train.py --mini-prompt --curriculum ml/mini-prompt-batch-11.jsonl \
  --start-from ml/checkpoints/mini-0.5-prompt-batch-10 --output data/mini-prompt-batch-11 \
  --epochs 1 --minutes 12 --snapshot-every 200 --learning-rate 0.000018 --bf16
```

If the first session stops before step 1014, resume with the same settings.

```sh
python ml/train.py --mini-prompt --curriculum ml/mini-prompt-batch-11.jsonl \
  --resume data/mini-prompt-batch-11 --output data/mini-prompt-batch-11-resumed \
  --epochs 1 --minutes 15 --snapshot-every 200 --learning-rate 0.000018 --bf16
```

Use the same precision across sessions. On CPUs without bfloat16 support, omit `--bf16` from both commands. The [development questions](ml/mini-prompt-batch-11-development.json) support checkpoint selection. Keep the [52 fresh questions](ml/mini-prompt-batch-11-checks.json) for final evaluation. `ml/verify_mini.py` scores the model alone by default. Add `--calculator` to test the same calculator the inference server uses.

[Batch 11 selected checkpoint and evaluation](ml/checkpoints/mini-0.5-prompt-batch-11)

### Batch 12 and 1,000 new correction questions

[Batch 12](ml/mini-prompt-batch-12.jsonl) includes 440 arithmetic corrections, 288 conversion questions paired with requests that omit the source unit, 112 questions on when to answer or ask for a missing detail, and 160 Python, classroom, and summary questions.

```sh
python ml/build_mini_batch_12.py
python ml/test_mini_batch_12_data.py
```

Use the [development questions](ml/mini-prompt-batch-12-development.json) for checkpoint selection and the [48 held-out questions](ml/mini-prompt-batch-12-checks.json) for the final evaluation. During timed training, each saved intermediate checkpoint includes optimizer and random-number state. If a session is interrupted, pass the most recent saved checkpoint directory to `--resume` with the original training settings.

```sh
python ml/train.py --mini-prompt --curriculum ml/mini-prompt-batch-12.jsonl \
  --start-from ml/checkpoints/mini-0.5-prompt-batch-11 --output data/mini-prompt-batch-12 \
  --epochs 1 --minutes 11 --snapshot-every 200 --learning-rate 0.000014 --bf16
```

If the run stops before step 1014, resume to a new directory with the same base, precision, and curriculum.

```sh
python ml/train.py --mini-prompt --curriculum ml/mini-prompt-batch-12.jsonl \
  --resume data/mini-prompt-batch-12 --output data/mini-prompt-batch-12-resumed \
  --epochs 1 --minutes 12 --snapshot-every 200 --learning-rate 0.000014 --bf16
```

[Batch 12 experimental checkpoint and evaluation](ml/checkpoints/mini-0.5-prompt-batch-12)

### Batch 13 and 1,000 new correction questions

[Batch 13](ml/mini-prompt-batch-13.jsonl) includes 200 everyday arithmetic problems and corrections, 250 paired conversion and missing-unit questions, 240 source-grounding and summary examples, 160 Python traces, and 150 classroom and exact-name questions. Training started from the Batch 11 checkpoint.

```sh
python ml/build_mini_batch_13.py
python ml/test_mini_batch_13_data.py
python ml/train.py --mini-prompt --curriculum ml/mini-prompt-batch-13.jsonl \
  --start-from ml/checkpoints/mini-0.5-prompt-batch-11 --output data/mini-prompt-batch-13 \
  --epochs 1 --minutes 11 --snapshot-every 200 --learning-rate 0.000014 --bf16
```

If the session stops before step 1014, resume from the latest complete save using the same base, curriculum, learning rate, precision, and epoch count. Use the [16 development questions](ml/mini-prompt-batch-13-development.json) during checkpoint selection and the [48 fresh questions](ml/mini-prompt-batch-13-checks.json) for the final comparison.

[Batch 13 selected checkpoint and evaluation](ml/checkpoints/mini-0.5-prompt-batch-13)
