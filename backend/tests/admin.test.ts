import { once } from "node:events";
import type { Server } from "node:http";
import { afterAll, beforeAll, expect, test } from "vitest";
import { createApp } from "../src/app.js";
import { parseConfig } from "../src/config.js";
import { openDatabase, type ZenithDatabase } from "../src/db/client.js";
import { seedDemo } from "../src/db/seed.js";
import { getSigningSecret } from "../src/middleware/auth.js";
import { createModelRegistry, type ModelRegistry } from "../src/services/modelRegistry.js";

const seedPassword = "sample-test-passphrase";
const createInput = { id: "community-demo", name: "Community Demo", version: "0.5", provider: "mock", systemPrompt: "Welcome the user." };
let db: ZenithDatabase;
let registry: ModelRegistry;
let server: Server;
let base: string;
let admin: string;
let member: string;

function api(path: string, method = "GET", body?: unknown, cookie = admin) {
  return fetch(`${base}${path}`, {
    method,
    headers: { ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...(cookie ? { Cookie: cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function session(response: Response) {
  const cookie = response.headers.get("set-cookie")?.split(";")[0];
  if (!cookie) throw new Error("Expected a session cookie.");
  return cookie;
}

beforeAll(async () => {
  const config = parseConfig({ DATABASE_PATH: ":memory:", MODERATION_BLOCKLIST: "sample blocked phrase" }, process.cwd());
  db = openDatabase(config.databasePath);
  const seeded = await seedDemo(db, { password: seedPassword });
  expect(seeded).toMatchObject({ email: "demo@example.test", created: true, conversationsAdded: 3 });
  registry = await createModelRegistry(db);
  server = createApp(config, db, getSigningSecret(config), registry).listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Expected an HTTP address.");
  base = `http://127.0.0.1:${address.port}/api`;
  const logIn = await api("/auth/login", "POST", { email: seeded.email, password: seedPassword }, "");
  expect(logIn.status).toBe(200);
  admin = session(logIn);
  const register = await api("/auth/register", "POST", { name: "Member", email: "member@example.test", password: seedPassword }, "");
  expect(register.status).toBe(201);
  member = session(register);
});

afterAll(async () => {
  if (server?.listening) {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
  registry?.close();
  if (db?.open) db.close();
});

test("requires an admin session and redacts server credentials even from the admin view", async () => {
  expect((await api("/admin/models", "GET", undefined, "")).status).toBe(401);
  expect((await api("/admin/models", "GET", undefined, member)).status).toBe(403);
  expect((await api("/admin/models", "POST", createInput, member)).status).toBe(403);
  expect((await api("/admin/stats", "GET", undefined, member)).status).toBe(403);
  const response = await api("/admin/models");
  const { models } = await response.json();
  const preview = models.find((model: { id: string }) => model.id === "zenith-pro-preview");
  expect(preview).toMatchObject({ enabled: false, providerConfig: { serverCredentials: true } });
  expect(preview.providerConfig).not.toHaveProperty("apiKeyEnv");
  expect(preview.providerConfig).not.toHaveProperty("headers");
});

test("creates, tests, updates, and deletes models through persisted overrides", async () => {
  const remote = await api("/admin/models", "POST", {
    ...createInput, id: "unapproved", provider: "custom-http",
    providerConfig: { baseUrl: "https://fixture.example.test/chat", upstreamModel: "example" },
  });
  expect(remote.status).toBe(400);
  expect(await remote.json()).toMatchObject({ error: { code: "PROVIDER_ORIGIN_NOT_ALLOWED" } });
  expect(registry.get("unapproved")).toBeUndefined();
  const credentials = await api("/admin/models", "POST", { ...createInput, providerConfig: { apiKeyEnv: "JWT_SECRET" } });
  expect(credentials.status).toBe(400);

  const response = await api("/admin/models", "POST", createInput);
  expect(response.status).toBe(201);
  expect(await response.json()).toMatchObject({ model: { id: createInput.id, enabled: false, defaultParams: { maxTokens: 512 } } });
  expect((await api("/models/community-demo")).status).toBe(404);
  expect((await api("/admin/models", "POST", createInput)).status).toBe(409);
  expect((await api("/admin/models/community-demo/test", "POST", {}, member)).status).toBe(403);
  expect((await api("/admin/models/community-demo/test", "POST", { message: "A sample blocked phrase" })).status).toBe(422);
  const health = await api("/admin/models/community-demo/test", "POST", {});
  expect(await health.json()).toEqual({ modelId: createInput.id, healthy: true, probeOk: true, latencyMs: expect.any(Number) });

  const first = await api("/admin/models/community-demo", "PATCH", { enabled: true, badge: "New", defaultParams: { topP: 0.7 } });
  expect(first.status).toBe(200);
  const rejected = await api("/admin/models/community-demo", "PATCH", { enabled: false, defaultParams: { maxTokens: 50_000 } });
  expect(await rejected.json()).toMatchObject({ error: { code: "INVALID_MODEL" } });
  const second = await api("/admin/models/community-demo", "PATCH", { badge: null, defaultParams: { temperature: 0.2 } });
  expect(await second.json()).toMatchObject({ model: { defaultParams: { topP: 0.7, temperature: 0.2 } } });
  const publicModel = await (await api("/models/community-demo", "GET", undefined, member)).json();
  expect(publicModel.model).not.toHaveProperty("badge");
  expect(publicModel.model).not.toHaveProperty("systemPrompt");
  const reread = await createModelRegistry(db);
  try {
    expect(reread.get(createInput.id)).toMatchObject({ enabled: true, defaultParams: { topP: 0.7, temperature: 0.2 } });
    expect((await api("/admin/models/community-demo", "DELETE")).status).toBe(204);
    expect(reread.get(createInput.id)).toBeUndefined();
    expect((await api("/admin/models/zenith-mini-1.0", "DELETE")).status).toBe(204);
    expect(reread.get("zenith-mini-1.0")).toBeUndefined();
    expect(db.prepare("SELECT deleted FROM model_overrides WHERE model_id = ?").get("zenith-mini-1.0")).toEqual({ deleted: 1 });
  } finally {
    reread.close();
  }
});

test("seeding leaves an existing password and sample data intact, with usage visible to admins", async () => {
  const second = await seedDemo(db, { password: "sample-replacement-password" });
  expect(second).toMatchObject({ created: false, conversationsAdded: 0 });
  expect((await api("/auth/login", "POST", { email: second.email, password: seedPassword }, "")).status).toBe(200);
  await expect(seedDemo(db, { email: "member@example.test", password: seedPassword })).rejects.toThrow(/conflicts with an existing account/);
  expect((await api("/admin/stats", "GET", undefined, member)).status).toBe(403);
  const stats = await (await api("/admin/stats")).json();
  expect(stats).toMatchObject({ users: 2, conversations: 3, messages: 6 });
  expect(stats.usageByModel).toContainEqual({
    modelId: "zenith-mini-0.5-beta", name: "Mini 0.5 Beta", messageCount: 3,
    inputTokens: expect.any(Number), outputTokens: expect.any(Number), lastUsedAt: expect.any(String),
  });
});

test("allows admin chat after API rate limits are exhausted and records model usage", async () => {
  const conversation = await (await api("/conversations", "POST", {})).json();
  const conversationId: string = conversation.conversation.id;
  const prompt = {
    conversationId,
    modelId: "zenith-mini-0.5-beta",
    messages: [{ role: "user", content: "Who are you?" }],
  };

  async function exhaustRequests(cookie: string, limit: number) {
    for (let count = 0; count <= limit; count++) {
      const response = await api("/models", "GET", undefined, cookie);
      if (response.status === 429) return response.json();
      expect(response.status).toBe(200);
      await response.arrayBuffer();
    }
    throw new Error("Expected the API to rate limit repeated requests.");
  }

  expect(await exhaustRequests(member, 120)).toMatchObject({ error: { code: "RATE_LIMITED" } });
  expect((await api("/chat/stream", "POST", prompt, member)).status).toBe(429);
  expect(await exhaustRequests("", 180)).toMatchObject({ error: { code: "RATE_LIMITED" } });
  expect((await api("/models")).status).toBe(429);
  expect((await api("/chat/stream", "POST", prompt, "")).status).toBe(429);

  const reply = await api("/chat/stream", "POST", prompt);
  expect(reply.status).toBe(200);
  expect(reply.headers.get("content-type")).toMatch(/^text\/event-stream/);
  expect(await reply.text()).toContain("event: done");
  const retry = await api("/chat/regenerate", "POST", { conversationId });
  expect(retry.status).toBe(200);
  expect(await retry.text()).toContain("event: done");
  const stop = await api("/chat/stop", "POST", { conversationId });
  expect(stop.status).toBe(200);
  expect(await stop.json()).toEqual({ stopped: false });
  expect(db.prepare("SELECT id FROM usage_logs WHERE conversation_id = ?").all(conversationId)).toHaveLength(2);
});
