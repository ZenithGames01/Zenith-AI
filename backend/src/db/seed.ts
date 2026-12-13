import { randomBytes } from "node:crypto";
import { resolve } from "node:path";
import bcrypt from "bcrypt";
import { config as loadDotenv } from "dotenv";
import { z } from "zod";
import { openDatabase, type ZenithDatabase } from "./client.js";

const demoId = "34d5d39f-fb8b-4a1e-bf50-06d349fbec56";
const launch = { id: "zenith-mini-0.5-beta", name: "Mini 0.5 Beta", badge: "Beta" };
const settings = z.strictObject({
  email: z.string().trim().max(254).pipe(z.email()).transform((email) => email.toLowerCase()).default("demo@example.test"),
  password: z.string().min(8).refine((value) => Buffer.byteLength(value, "utf8") <= 72).optional(),
});

const examples = [
  {
    id: "687992cc-b2f9-4787-96bf-21fe63904b26", title: "Plan a weekend hike", daysAgo: 0, pinned: 1, archived: 0,
    questionId: "768d3b6f-5d7d-430b-98b0-efd2188a558d", replyId: "ad5a3392-275d-4059-a9ac-8133b7041cfe",
    question: "Help me plan a short weekend hike.",
    reply: "Pick a well-marked trail, check the weather, and bring water. Leave enough daylight to finish at a comfortable pace.",
  },
  {
    id: "83f0f59a-997a-47f6-a53d-dff77af58a9e", title: "Understand Python sets", daysAgo: 1, pinned: 0, archived: 0,
    questionId: "945fea2f-375c-4976-8d79-27f3b837c1f6", replyId: "a8931308-61f2-4035-8dbd-9c62a70f224a",
    question: "When should I use a set in Python?",
    reply: "Use a set when each value should appear once, or when you often need to check whether a value is present. For example, `set([2, 2, 3])` gives `{2, 3}`.",
  },
  {
    id: "d0e08897-0e83-4693-a4e4-9b1bb5ad7663", title: "Write a club announcement", daysAgo: 8, pinned: 0, archived: 1,
    questionId: "af31dbba-3330-4704-8200-34ff6cc0501e", replyId: "121357d9-12f6-422b-b535-9e00fa6120cc",
    question: "Draft a friendly announcement for our art club.",
    reply: "Join us for an afternoon of drawing and shared ideas. Bring a sketchbook if you have one. Everyone is welcome.",
  },
];

const estimate = (content: string) => Math.ceil(Buffer.byteLength(content, "utf8") / 4);

export async function seedDemo(db: ZenithDatabase, input: { email?: string; password?: string } = {}) {
  const options = settings.safeParse(input);
  if (!options.success) throw new Error("Use a valid demo email and a password of at least 8 characters and at most 72 UTF-8 bytes.");
  const email = options.data.email;
  const password = options.data.password ?? randomBytes(24).toString("base64url");
  const passwordHash = await bcrypt.hash(password, 12);
  const account = db.prepare<[string, string], { id: string; email: string; role: string; tier: string }>(
    "SELECT id, email, role, tier FROM users WHERE id = ? OR email = ?",
  );
  const addAccount = db.prepare<[string, string, string]>(`
    INSERT INTO users (id, email, name, password_hash, role, tier) VALUES (?, ?, 'Demo Admin', ?, 'admin', 'admin')
  `);
  const addSettings = db.prepare<[string]>("INSERT INTO settings (user_id) VALUES (?) ON CONFLICT(user_id) DO NOTHING");
  const conversationOwner = db.prepare<[string], { userId: string }>("SELECT user_id AS userId FROM conversations WHERE id = ?");
  const addConversation = db.prepare<[string, string, string, number, number, string, string]>(`
    INSERT INTO conversations (id, user_id, title, pinned, archived, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING
  `);
  const addQuestion = db.prepare<[string, string, string, string, number, string]>(`
    INSERT INTO messages (id, conversation_id, model_id, role, content, tokens, created_at)
    VALUES (?, ?, ?, 'user', ?, ?, ?) ON CONFLICT(id) DO NOTHING
  `);
  const addReply = db.prepare<[string, string, string, string, string, string, string, number, string]>(`
    INSERT INTO messages (id, conversation_id, parent_id, model_id, model_name, model_badge, role, content, tokens, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 'assistant', ?, ?, ?) ON CONFLICT(id) DO NOTHING
  `);
  const addUsage = db.prepare<[string, string, string, string, string, number, number, string]>(`
    INSERT INTO usage_logs (id, user_id, conversation_id, message_id, model_id, input_tokens, output_tokens, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(message_id) DO NOTHING
  `);

  return db.transaction(() => {
    const matches = account.all(demoId, email);
    if (matches.some((user) => user.id !== demoId || user.email !== email || user.role !== "admin" || user.tier !== "admin")) {
      throw new Error("The demo account conflicts with an existing account. Use a separate demo database or the original demo email.");
    }
    const created = matches.length === 0;
    if (created) addAccount.run(demoId, email, passwordHash);
    addSettings.run(demoId);
    let conversationsAdded = 0;
    for (const sample of examples) {
      const existing = conversationOwner.get(sample.id);
      if (existing && existing.userId !== demoId) throw new Error("A sample conversation ID is already in use.");
      if (existing) continue;
      const time = Date.now() - sample.daysAgo * 86_400_000;
      const questionAt = new Date(time - 1000).toISOString();
      const replyAt = new Date(time).toISOString();
      addConversation.run(sample.id, demoId, sample.title, sample.pinned, sample.archived, questionAt, replyAt);
      const inputTokens = estimate(sample.question);
      const outputTokens = estimate(sample.reply);
      addQuestion.run(sample.questionId, sample.id, launch.id, sample.question, inputTokens, questionAt);
      addReply.run(sample.replyId, sample.id, sample.questionId, launch.id, launch.name, launch.badge, sample.reply, outputTokens, replyAt);
      addUsage.run(sample.replyId, demoId, sample.id, sample.replyId, launch.id, inputTokens, outputTokens, replyAt);
      conversationsAdded++;
    }
    const generatedPassword = created && options.data.password === undefined ? password : undefined;
    return { email, created, conversationsAdded, generatedPassword };
  }).immediate();
}

if (import.meta.main) {
  let database: ZenithDatabase | undefined;
  try {
    const root = resolve("..");
    const selected = process.env.DATABASE_PATH?.trim();
    loadDotenv({ path: resolve(root, ".env"), quiet: true });
    if (process.env.NODE_ENV === "production") throw new Error("The demo seed command is for local development.");
    if (selected === ":memory:") throw new Error("Choose a file so the demo data persists.");
    const path = resolve(root, selected || "data/demo.sqlite");
    database = openDatabase(path);
    const result = await seedDemo(database, { email: process.env.ZENITH_DEMO_EMAIL, password: process.env.ZENITH_DEMO_PASSWORD });
    console.log(`Demo database: ${path}`);
    console.log(`Admin email: ${result.email}`);
    if (result.generatedPassword) console.log(`Generated password: ${result.generatedPassword}`);
    else if (!result.created) console.log("The demo account already exists. Its password is unchanged.");
    console.log(`Sample conversations added: ${result.conversationsAdded}`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Could not seed the demo workspace.");
    process.exitCode = 1;
  } finally {
    database?.close();
  }
}
