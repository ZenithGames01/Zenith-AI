import { once } from "node:events";
import { createServer, type Server } from "node:http";
import { expect, test } from "vitest";
import { createApp } from "../src/app.js";
import { parseConfig } from "../src/config.js";
import { openDatabase } from "../src/db/client.js";
import { getSigningSecret } from "../src/middleware/auth.js";
import { createModelRegistry } from "../src/services/modelRegistry.js";
import { titlePrompt } from "../src/utils/title.js";

const modelId = "zenith-mini-0.5-beta";
const expression = "What is 17 × 19?";

async function listen(server: Server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Expected a local address.");
  return `http://127.0.0.1:${address.port}`;
}

async function close(server: Server) {
  server.closeAllConnections();
  await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
}

test("Mini recalls calculator-verified math per account and forgets it when the source chat is deleted", async () => {
  const asked: string[] = [];
  const upstream = createServer(async (request, response) => {
    const chunks: Uint8Array[] = [];
    for await (const chunk of request) chunks.push(chunk);
    const body = JSON.parse(Buffer.concat(chunks).toString("utf8")) as { messages: { content: string }[] };
    const prompt = body.messages.at(-1)?.content ?? "";
    const title = body.messages[0]?.content === titlePrompt;
    if (!title) asked.push(prompt);
    const verified = !title && prompt === expression;
    const content = title ? "A practice question" : verified ? "323" : "8";
    const frame = { choices: [{ delta: { content } }], ...(verified && { zenith_calculation: { tokens: 3 } }) };
    response.writeHead(200, { "Content-Type": "text/event-stream" });
    response.end(`data: ${JSON.stringify(frame)}\n\ndata: [DONE]\n\n`);
  });
  const origin = await listen(upstream);
  const config = parseConfig({ DATABASE_PATH: ":memory:", PROVIDER_ALLOWED_ORIGINS: origin }, process.cwd());
  const db = openDatabase(config.databasePath);
  const registry = await createModelRegistry(db, { providerOrigins: config.providerOrigins });
  registry.patch(modelId, { provider: "openai-compatible", providerConfig: { baseUrl: `${origin}/v1`, upstreamModel: modelId } });
  const server = createServer(createApp(config, db, getSigningSecret(config), registry));
  const base = `${await listen(server)}/api`;

  async function account(name: string) {
    const response = await fetch(`${base}/auth/register`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email: `${name}@example.test`, password: "sample-password-123" }),
    });
    expect(response.status).toBe(201);
    const cookie = response.headers.get("set-cookie")?.split(";")[0];
    if (!cookie) throw new Error("Expected a session cookie.");
    return cookie;
  }

  async function ask(cookie: string, prompt: string, expected: string, maxTokens?: number) {
    const headers = { Cookie: cookie, "Content-Type": "application/json" };
    const created = await fetch(`${base}/conversations`, { method: "POST", headers, body: "{}" });
    expect(created.status).toBe(201);
    const { conversation } = await created.json() as { conversation: { id: string } };
    const response = await fetch(`${base}/chat/stream`, {
      method: "POST", headers, body: JSON.stringify({
        conversationId: conversation.id, modelId, messages: [{ role: "user", content: prompt }],
        ...(maxTokens !== undefined && { params: { maxTokens } }),
      }),
    });
    expect(response.status).toBe(200);
    const stream = await response.text();
    expect(stream).toContain(`event: token\ndata: {"text":"${expected}"}`);
    expect(stream).toContain("event: done");
    return conversation.id;
  }

  try {
    const owner = await account("calculator-owner");
    const other = await account("calculator-other");
    const source = await ask(owner, expression, "323");
    await ask(owner, expression, "323");
    expect(asked).toEqual([expression]);
    await ask(owner, expression, "323", 2);
    await ask(other, expression, "323");
    expect(asked).toEqual([expression, expression, expression]);

    await ask(owner, "Can you explain this?", "8");
    await ask(owner, "Can you explain this?", "8");
    expect(asked.slice(-2)).toEqual(["Can you explain this?", "Can you explain this?"]);
    expect(db.prepare("SELECT COUNT(*) AS count FROM mini_math_memory").get()).toEqual({ count: 2 });

    const deleted = await fetch(`${base}/conversations/${source}`, { method: "DELETE", headers: { Cookie: owner } });
    expect(deleted.status).toBe(204);
    expect(db.prepare("SELECT COUNT(*) AS count FROM mini_math_memory").get()).toEqual({ count: 1 });
    await ask(owner, expression, "323");
    await ask(other, expression, "323");
    expect(asked).toHaveLength(6);
  } finally {
    await Promise.all([close(server), close(upstream)]);
    registry.close();
    db.close();
  }
});
