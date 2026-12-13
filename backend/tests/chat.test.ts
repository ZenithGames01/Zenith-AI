import { once } from "node:events";
import type { Server } from "node:http";
import { afterAll, beforeAll, expect, test } from "vitest";
import { createApp } from "../src/app.js";
import { parseConfig } from "../src/config.js";
import { openDatabase, type ZenithDatabase } from "../src/db/client.js";
import { getSigningSecret } from "../src/middleware/auth.js";
import type { ConversationMessage } from "../src/services/conversationService.js";
import { createModelRegistry, type ModelRegistry } from "../src/services/modelRegistry.js";

const modelId = "zenith-mini-0.5-beta";
let db: ZenithDatabase;
let registry: ModelRegistry;
let server: Server;
let base: string;
let owner: string;
let visitor: string;

type Frame = {
  event: string;
  data: {
    generationId: string;
    text?: string;
    userMessage?: ConversationMessage;
    assistantMessage?: ConversationMessage | null;
    conversation?: { title: string };
    stopped?: boolean;
  };
};

function api(path: string, method = "GET", body?: unknown, cookie = owner) {
  return fetch(`${base}${path}`, {
    method,
    headers: { ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...(cookie ? { Cookie: cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function account(name: string) {
  const response = await api("/auth/register", "POST", { name, email: `${name}@example.test`, password: "sample-password-123" }, "");
  expect(response.status).toBe(201);
  const cookie = response.headers.get("set-cookie")?.split(";")[0];
  if (!cookie) throw new Error("Expected a session cookie.");
  return cookie;
}

beforeAll(async () => {
  const config = parseConfig({ DATABASE_PATH: ":memory:", MODERATION_BLOCKLIST: "sample blocked phrase" }, process.cwd());
  db = openDatabase(config.databasePath);
  registry = await createModelRegistry(db);
  server = createApp(config, db, getSigningSecret(config), registry).listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Expected an HTTP address.");
  base = `http://127.0.0.1:${address.port}/api`;
  owner = await account("owner");
  visitor = await account("visitor");
});

afterAll(async () => {
  if (server?.listening) {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
  registry?.close();
  if (db?.open) db.close();
});

async function makeConversation() {
  const response = await api("/conversations", "POST", {});
  expect(response.status).toBe(201);
  const { conversation } = await response.json();
  return conversation.id as string;
}

const stream = (id: string, content: string, parentId?: string | null) => api("/chat/stream", "POST", {
  conversationId: id, modelId, parentId, messages: [{ role: "user", content }],
});

function decode(text: string): Frame[] {
  return text.trim().split("\n\n").filter((frame) => frame.startsWith("event: ")).map((frame) => {
    const [event, payload] = frame.split("\n");
    if (!event || !payload) throw new Error(`Invalid stream frame: ${frame}`);
    return { event: event.slice(7), data: JSON.parse(payload.slice(6)) };
  });
}

async function complete(response: Response) {
  expect(response.status).toBe(200);
  expect(response.headers.get("content-type")).toMatch(/^text\/event-stream/);
  const frames = decode(await response.text());
  const start = frames[0];
  const done = frames.at(-1);
  expect(start?.event).toBe("start");
  expect(done?.event).toBe("done");
  const userMessage = start?.data.userMessage;
  const assistantMessage = done?.data.assistantMessage;
  if (!userMessage || !assistantMessage) throw new Error("Expected both saved messages.");
  const deltas = frames.filter((frame) => frame.event === "token");
  expect(deltas.map((frame) => frame.data.text).join("")).toBe(assistantMessage.content);
  return { userMessage, assistantMessage, title: done.data.conversation?.title, tokens: deltas.length };
}

test("lists only the beta lineup and blocks direct requests for unreleased models", async () => {
  const futureId = "zenith-exotic-1-0";
  registry.patch(futureId, { enabled: true });
  const response = await api("/models", "GET", undefined, "");
  expect(response.status).toBe(200);
  const { models, catalog } = await response.json();
  expect(models.map(({ id }: { id: string }) => id)).toEqual([modelId]);
  expect(catalog.map(({ name }: { name: string }) => name)).toEqual([
    "Mini 0.5 Beta", "Core 0.5", "Pro 0.5", "Code 0.5",
    "Pixma 0.5 Beta", "Vectra 0.5 Beta", "Helios 0.5 Beta",
  ]);
  expect((await api(`/models/${futureId}`, "GET", undefined, visitor)).status).toBe(404);
  const conversationId = await makeConversation();
  const blocked = await api("/chat/stream", "POST", {
    conversationId, modelId: futureId, messages: [{ role: "user", content: "Hello" }],
  });
  expect(blocked.status).toBe(404);
  expect(await blocked.json()).toMatchObject({ error: { code: "MODEL_NOT_FOUND" } });
});

test("streams and saves chat, creates a sibling on regenerate, and snapshots one branch", async () => {
  const id = await makeConversation();
  const first = await complete(await stream(id, "Explain how rainbows form"));
  expect(first.tokens).toBeGreaterThan(1);
  expect(first.assistantMessage).toMatchObject({ modelName: "Mini 0.5 Beta", modelBadge: "Beta" });
  expect(first.title).toBe("Explain how rainbows form");
  const regen = await complete(await api("/chat/regenerate", "POST", { conversationId: id, messageId: first.assistantMessage.id }));
  expect(regen.userMessage.id).toBe(first.userMessage.id);
  expect(regen.assistantMessage.id).not.toBe(first.assistantMessage.id);
  expect(regen.assistantMessage.parentId).toBe(first.userMessage.id);
  const vote = await api(`/conversations/${id}/messages/${first.assistantMessage.id}`, "PATCH", { feedback: "up" });
  expect(await vote.json()).toMatchObject({ message: { feedback: "up" } });
  const shared = await api(`/conversations/${id}/share`, "POST", { messageId: first.assistantMessage.id });
  expect(shared.status).toBe(201);
  const { token } = await shared.json();
  const edited = await complete(await stream(id, "Who are you?", null));
  expect(edited.userMessage.parentId).toBeNull();
  expect(edited.assistantMessage.content).toBe("I'm Mini 0.5 Beta by Zenith AI.");
  const followUp = await complete(await stream(id, "Tell me something about your work"));
  expect(followUp.userMessage.parentId).toBe(edited.assistantMessage.id);
  expect(followUp.assistantMessage.content).toContain("Your follow-up made it through.");
  const detail = await (await api(`/conversations/${id}`)).json();
  expect(detail.activeMessageId).toBe(followUp.assistantMessage.id);
  expect(detail.messages).toHaveLength(7);
  const stats = db.prepare<[string], { input: number; output: number }>(`
    SELECT input_tokens AS input, output_tokens AS output FROM usage_logs WHERE conversation_id = ?
  `).all(id);
  expect(stats).toHaveLength(4);
  expect(stats.every(({ input, output }) => input > 0 && output > 0)).toBe(true);

  const publicView = await (await api(`/shared/${token}`, "GET", undefined, "")).json();
  expect(publicView.conversation).toEqual({ title: "Explain how rainbows form" });
  expect(publicView.messages.map((message: ConversationMessage) => message.id)).toEqual([first.userMessage.id, first.assistantMessage.id]);
  expect(publicView.messages[1]).toMatchObject({ modelName: "Mini 0.5 Beta", modelBadge: "Beta" });
  expect(publicView.messages[1]).not.toHaveProperty("feedback");
  expect((await api(`/conversations/${id}`, "DELETE")).status).toBe(204);
  expect((await api(`/shared/${token}`, "GET", undefined, "")).status).toBe(404);
  expect(db.prepare("SELECT id FROM usage_logs WHERE conversation_id = ?").all(id)).toEqual([]);
});

test("cancels a running chat without saving a partial reply and retries the pending message", async () => {
  const id = await makeConversation();
  const response = await stream(id, "Share a quick example");
  expect(response.status).toBe(200);
  const reader = response.body?.getReader();
  if (!reader) throw new Error("Expected a reply stream.");
  const decoder = new TextDecoder();
  let received = "";
  while (!received.includes("event: token")) {
    const next = await reader.read();
    if (next.done) throw new Error("The stream ended before the first token.");
    received += decoder.decode(next.value, { stream: true });
  }
  const start = decode(received)[0];
  const generationId = start?.data.generationId;
  expect(generationId).toBeTruthy();
  expect((await stream(id, "Another request")).status).toBe(409);
  expect((await api("/chat/stop", "POST", { conversationId: id }, visitor)).status).toBe(404);
  const stale = await api("/chat/stop", "POST", { conversationId: id, generationId: "07b5e50b-6003-4a87-9b1a-06b2dab0ba63" });
  expect(await stale.json()).toEqual({ stopped: false });
  const stopped = await api("/chat/stop", "POST", { conversationId: id, generationId });
  expect(await stopped.json()).toEqual({ stopped: true });
  while (true) {
    const next = await reader.read();
    if (next.done) break;
    received += decoder.decode(next.value, { stream: true });
  }
  expect(decode(received).at(-1)).toMatchObject({ event: "done", data: { stopped: true, assistantMessage: null } });
  const pending = await (await api(`/conversations/${id}`)).json();
  expect(pending.messages.map((message: ConversationMessage) => message.role)).toEqual(["user"]);
  const retry = await complete(await stream(id, "Share a quick example"));
  expect(retry.userMessage.id).toBe(start?.data.userMessage?.id);
});

test("filters models, applies moderation, and keeps conversations private", async () => {
  const visible = await (await api("/models", "GET", undefined, "")).json();
  expect(visible.models).toEqual([expect.objectContaining({ id: modelId, name: "Mini 0.5 Beta" })]);
  expect(visible.models[0]).not.toHaveProperty("providerConfig");
  expect((await api("/models/zenith-pro-preview", "GET", undefined, "")).status).toBe(404);

  const id = await makeConversation();
  expect((await api(`/conversations/${id}`, "GET", undefined, visitor)).status).toBe(404);
  expect((await api(`/conversations/${id}/share`, "POST", {}, visitor)).status).toBe(404);
  const blocked = await stream(id, "Use this SAMPLE BLOCKED PHRASE in an example");
  expect(blocked.status).toBe(422);
  expect(await blocked.json()).toMatchObject({ error: { code: "INPUT_BLOCKED" } });
  expect((await (await api(`/conversations/${id}`)).json()).messages).toEqual([]);
  const edited = await api(`/conversations/${id}`, "PATCH", { title: "Review notes", pinned: true, archived: true });
  expect(await edited.json()).toMatchObject({ conversation: { title: "Review notes", pinned: true, archived: true } });
  const archived = await (await api("/conversations?archived=true&q=review")).json();
  expect(archived.conversations).toEqual([expect.objectContaining({ id })]);
  const active = await (await api("/conversations?q=review")).json();
  expect(active.conversations).toEqual([]);
});

test("keeps instructions, account export, and bulk deletion scoped to the current user", async () => {
  expect((await api("/settings/export", "GET", undefined, "")).status).toBe(401);
  const blocked = await api("/settings", "PATCH", { customInstructions: "A sample blocked phrase" });
  expect(blocked.status).toBe(200);
  const id = await makeConversation();
  expect((await stream(id, "Who are you?")).status).toBe(422);
  expect((await (await api("/settings", "GET", undefined, visitor)).json()).customInstructions).toBe("");
  const instructions = "Keep replies short.";
  expect(await (await api("/settings", "PATCH", { customInstructions: instructions })).json()).toEqual({ customInstructions: instructions });
  const reply = await complete(await stream(id, "Who are you?"));
  const link = await (await api(`/conversations/${id}/share`, "POST", { messageId: reply.assistantMessage.id })).json();
  const guest = await (await api("/conversations", "POST", { title: "Visitor private chat" }, visitor)).json();
  const data = await api("/settings/export");
  expect(data.headers.get("content-disposition")).toMatch(/attachment/);
  const backup = await data.json();
  expect(backup.account.email).toBe("owner@example.test");
  expect(backup.account).not.toHaveProperty("passwordHash");
  expect(backup.settings).toEqual({ customInstructions: instructions });
  expect(backup.conversations).toContainEqual(expect.objectContaining({ conversation: expect.objectContaining({ id }) }));
  expect(JSON.stringify(backup)).not.toContain(link.token);
  expect(JSON.stringify(backup)).not.toContain(guest.conversation.id);
  expect((await api("/conversations", "DELETE", undefined, "")).status).toBe(401);
  expect((await api("/conversations", "DELETE")).status).toBe(200);
  expect((await api(`/shared/${link.token}`, "GET", undefined, "")).status).toBe(404);
  expect((await api(`/conversations/${guest.conversation.id}`, "GET", undefined, visitor)).status).toBe(200);
  expect(await (await api("/settings")).json()).toEqual({ customInstructions: instructions });
});
