import { setTimeout as delay } from "node:timers/promises";
import { expect, test, vi } from "vitest";
import { models, type ZenithModel } from "../../config/models.config.js";
import { createProvider } from "../src/providers/index.js";

const launchEntry = models.find((model) => model.id === "zenith-mini-0.5-beta");
if (!launchEntry) throw new Error("Test requires the launch model.");
const launch: ZenithModel = launchEntry;
const params = launch.defaultParams;
const messages = [{ role: "user", content: "Hello" }] as const;

function remote(provider: ZenithModel["provider"], config: Partial<ZenithModel["providerConfig"]> = {}): ZenithModel {
  return { ...launch, provider, providerConfig: { baseUrl: "https://fixture.test", upstreamModel: "sample", ...config } };
}

function stream(chunks: string[]) {
  const encoder = new TextEncoder();
  return new Response(new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  }));
}

const delta = (text: string) => JSON.stringify({ choices: [{ delta: { content: text } }] });

test("the keyless mock streams small chunks and supports cancellation", async () => {
  const provider = createProvider(launch);
  expect(await provider.healthCheck()).toBe(true);
  expect(await provider.chat(messages, params)).toContain("Mini 0.5 Beta by Zenith AI");
  const controller = new AbortController();
  const reply = provider.streamChat(messages, params, controller.signal);
  expect(await reply.next()).toEqual({ done: false, value: "Hi! " });
  controller.abort();
  await expect(reply.next()).rejects.toMatchObject({ name: "AbortError" });
});

test("retries a rate limit and consumes OpenAI SSE split across CRLF chunks", async () => {
  const fetcher = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(new Response(null, { status: 429, headers: { "Retry-After": "0" } }))
    .mockResolvedValueOnce(stream([`:ping\r\ndata: ${delta("Hello")}\r`, `\n\r\ndata: ${delta(" there")}\r\n\r\n`, "data: [DONE]\n\n"]));
  const provider = createProvider(remote("openai-compatible", { apiKeyEnv: "TEST_PROVIDER_KEY" }), {
    fetch: fetcher, env: { TEST_PROVIDER_KEY: "sample-token" }, retryBaseMs: 1,
  });
  expect(await provider.chat(messages, params)).toBe("Hello there");
  expect(fetcher).toHaveBeenCalledTimes(2);
  const [target, init] = fetcher.mock.calls[0] ?? [];
  expect(String(target)).toBe("https://fixture.test/v1/chat/completions");
  expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer sample-token");
  expect(init?.redirect).toBe("error");
  expect(JSON.parse(String(init?.body))).toMatchObject({ model: "sample", stream: true, max_tokens: params.maxTokens });
});

test("handles HF chat completions without streaming and Ollama NDJSON", async () => {
  const hfFetch = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ choices: [{ message: { content: "HF reply" } }] }));
  const hfModel = remote("huggingface", { baseUrl: "https://fixture.test/inference" });
  hfModel.capabilities = { ...hfModel.capabilities, streaming: false };
  const hf = createProvider(hfModel, { fetch: hfFetch });
  expect(await hf.chat(messages, params)).toBe("HF reply");
  expect(String(hfFetch.mock.calls[0]?.[0])).toBe("https://fixture.test/inference/v1/chat/completions");

  const ollamaFetch = vi.fn<typeof fetch>().mockResolvedValue(stream([
    '{"message":{"content":"Ollama "},"done":false}\n{"mess', 'age":{"content":"reply"},"done":true}\n',
  ]));
  const ollama = createProvider(remote("ollama"), { fetch: ollamaFetch });
  expect(await ollama.chat(messages, params)).toBe("Ollama reply");
  expect(String(ollamaFetch.mock.calls[0]?.[0])).toBe("https://fixture.test/api/chat");
});

test("maps a custom HTTP request and nested JSON response", async () => {
  const fetcher = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ output: [{ answer: "Mapped reply" }] }));
  const provider = createProvider(remote("custom-http", {
    baseUrl: "https://fixture.test/respond",
    customHttp: {
      requestPaths: { model: null, messages: "$.requests[0].messages", maxTokens: "limits.tokens" },
      textPath: "$.output[0].answer",
    },
  }), { fetch: fetcher });
  expect(await provider.chat(messages, params)).toBe("Mapped reply");
  expect(String(fetcher.mock.calls[0]?.[0])).toBe("https://fixture.test/respond");
  const body = JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body));
  expect(body).toMatchObject({ requests: [{ messages }], limits: { tokens: params.maxTokens } });
  expect(body).not.toHaveProperty("model");
});

test("does not retry after delivering part of a response", async () => {
  let upstream!: ReadableStreamDefaultController<Uint8Array>;
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      upstream = controller;
      controller.enqueue(new TextEncoder().encode(`data: ${delta("Partial reply")}\n\n`));
    },
  });
  const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(body));
  const provider = createProvider(remote("openai-compatible"), { fetch: fetcher });
  const reply = provider.streamChat(messages, params);
  expect(await reply.next()).toEqual({ done: false, value: "Partial reply" });
  upstream.error(new TypeError("connection closed"));
  await expect(reply.next()).rejects.toMatchObject({ code: "UPSTREAM_UNAVAILABLE" });
  expect(fetcher).toHaveBeenCalledTimes(1);
});

test("times out upstreams and rejects a truncated event", async () => {
  const stalled = vi.fn<typeof fetch>().mockImplementation(async (_url, init) => {
    await delay(1000, undefined, { signal: init?.signal ?? undefined });
    return new Response();
  });
  const provider = createProvider(remote("openai-compatible"), { fetch: stalled, timeoutMs: 20, retryBaseMs: 1 });
  await expect(provider.chat(messages, params)).rejects.toMatchObject({ code: "UPSTREAM_TIMEOUT" });
  expect(stalled).toHaveBeenCalledTimes(3);
  const truncated = vi.fn<typeof fetch>().mockResolvedValue(stream([`data: ${delta("Unfinished")}`]));
  await expect(createProvider(remote("openai-compatible"), { fetch: truncated }).chat(messages, params))
    .rejects.toMatchObject({ code: "UPSTREAM_MALFORMED" });
  expect(truncated).toHaveBeenCalledTimes(1);
});
