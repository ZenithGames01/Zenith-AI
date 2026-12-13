import { once } from "node:events";
import type { Server } from "node:http";
import { afterAll, beforeAll, expect, test } from "vitest";
import { createApp } from "../src/app.js";
import { parseConfig } from "../src/config.js";
import { openDatabase, type ZenithDatabase } from "../src/db/client.js";
import { getSigningSecret, type User } from "../src/middleware/auth.js";
import { createModelRegistry } from "../src/services/modelRegistry.js";

let db: ZenithDatabase;
let server: Server;
let origin: string;
const adminToken = "test-admin-enrollment-token-with-32-characters";
const password = "sample-passphrase-123";

beforeAll(async () => {
  const config = parseConfig({
    DATABASE_PATH: ":memory:",
    ADMIN_EMAIL: "operator@example.test",
    ADMIN_REGISTRATION_TOKEN: adminToken,
  }, process.cwd());
  db = openDatabase(config.databasePath);
  server = createApp(config, db, getSigningSecret(config), await createModelRegistry(db)).listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Expected an HTTP address.");
  origin = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
  if (server?.listening) {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
  if (db?.open) db.close();
});

function post(path: string, body: object, headers: Record<string, string> = {}) {
  return fetch(`${origin}/api/auth/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin, ...headers },
    body: JSON.stringify(body),
  });
}

function sessionCookie(response: Response) {
  const header = response.headers.get("set-cookie");
  expect(header).toContain("HttpOnly");
  expect(header).toContain("SameSite=Lax");
  const cookie = header?.split(";", 1)[0];
  if (!cookie) throw new Error("Expected a session cookie.");
  return cookie;
}

test("serves health and protects account requests", async () => {
  const health = await fetch(`${origin}/api/health`);
  expect(await health.json()).toEqual({ status: "ok" });
  expect(health.headers.get("x-content-type-options")).toBe("nosniff");
  const anonymous = await fetch(`${origin}/api/auth/me`);
  expect(anonymous.status).toBe(401);
  const foreign = await post("login", {}, { Origin: "https://outside.example.test" });
  expect(foreign.status).toBe(403);
  const invalid = await post("register", { name: "Taylor", email: "invalid", password: "short" });
  expect(invalid.status).toBe(400);
  expect(await invalid.json()).toMatchObject({ error: { code: "VALIDATION_ERROR" } });
});

test("registers one first admin, protects the reserved email, and rotates a revoked session", async () => {
  const reserved = { name: "Operator", email: "Operator@example.test", password };
  expect((await post("register", reserved)).status).toBe(403);

  const accounts = await Promise.all([
    post("register", { name: "Taylor", email: "taylor@example.test", password }),
    post("register", { name: "Jordan", email: "jordan@example.test", password }),
  ]);
  const registrations = await Promise.all(accounts.map(async (response) => {
    expect(response.status).toBe(201);
    const body: { user: User } = await response.json();
    expect(body.user).not.toHaveProperty("passwordHash");
    return { user: body.user, cookie: sessionCookie(response) };
  }));
  expect(registrations.map(({ user }) => user.role).sort()).toEqual(["admin", "user"]);
  const regular = registrations.find(({ user }) => user.role === "user");
  if (!regular) throw new Error("Expected a regular user.");

  const enrollment = await post("register", reserved, { "X-Admin-Registration-Token": adminToken });
  expect(enrollment.status).toBe(201);
  expect(await enrollment.json()).toMatchObject({ user: { role: "admin", email: "operator@example.test" } });
  const lookup = () => fetch(`${origin}/api/auth/me`, { headers: { Cookie: regular.cookie } });
  expect(await (await lookup()).json()).toMatchObject({ user: { id: regular.user.id, tier: "free" } });
  expect((await post("logout", {}, { Cookie: regular.cookie })).status).toBe(204);
  expect((await lookup()).status).toBe(401);
  expect((await post("login", { email: regular.user.email, password: "incorrect" })).status).toBe(401);
  const login = await post("login", { email: regular.user.email.toUpperCase(), password });
  expect(login.status).toBe(200);
  expect(sessionCookie(login)).not.toBe(regular.cookie);
});

test("keeps message branches in their own conversation", () => {
  const database = openDatabase(":memory:");
  try {
    database.exec(`
      INSERT INTO users (id, email, name, password_hash) VALUES ('user', 'user@example.test', 'User', 'sample');
      INSERT INTO conversations (id, user_id) VALUES ('one', 'user'), ('two', 'user');
      INSERT INTO messages (id, conversation_id, role, content) VALUES ('parent', 'one', 'user', 'Hello');
    `);
    const reply = database.prepare("INSERT INTO messages (id, conversation_id, parent_id, role, content) VALUES (?, ?, 'parent', 'assistant', 'Hi')");
    expect(() => reply.run("other", "two")).toThrow(/foreign key/i);
    expect(reply.run("child", "one").changes).toBe(1);
    database.prepare("DELETE FROM conversations WHERE id = ?").run("one");
    expect(database.prepare("SELECT id FROM messages").all()).toEqual([]);
  } finally {
    database.close();
  }
});

test("limits repeated authentication requests with a JSON error", async () => {
  // Use a separate app so its authentication counter starts empty.
  const config = parseConfig({ DATABASE_PATH: ":memory:" }, process.cwd());
  const database = openDatabase(config.databasePath);
  const app = createApp(config, database, getSigningSecret(config), await createModelRegistry(database));
  const rateServer = app.listen(0, "127.0.0.1");
  try {
    await once(rateServer, "listening");
    const address = rateServer.address();
    if (!address || typeof address === "string") throw new Error("Expected an HTTP address.");
    const loginUrl = `http://127.0.0.1:${address.port}/api/auth/login`;
    let response: Response | undefined;
    for (let index = 0; index < 21; index++) {
      response = await fetch(loginUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
    }
    expect(response?.status).toBe(429);
    expect(await response?.json()).toMatchObject({ error: { code: "RATE_LIMITED" } });
  } finally {
    await new Promise<void>((resolve, reject) => rateServer.close((error) => error ? reject(error) : resolve()));
    database.close();
  }
});
