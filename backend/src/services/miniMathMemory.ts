import { createHmac } from "node:crypto";
import type { ZenithModel } from "../../../config/models.config.js";
import type { ZenithDatabase } from "../db/client.js";
import type { VerifiedCalculation } from "../providers/base.js";

const miniId = "zenith-mini-0.5-beta";
const memoryLimit = 256;
const loopback = new Set(["127.0.0.1", "localhost", "[::1]"]);

export function createMiniMathMemory(db: ZenithDatabase, signingSecret: string) {
  const find = db.prepare<[string, string, number], { answer: string }>(`
    SELECT answer FROM mini_math_memory WHERE user_id = ? AND question_key = ? AND required_tokens <= ?
  `);
  const insert = db.prepare<[string, string, number, string, string]>(`
    INSERT INTO mini_math_memory (user_id, question_key, answer, required_tokens, conversation_id, source_message_id)
    SELECT conversations.user_id, ?, ?, ?, messages.conversation_id, messages.id
    FROM messages JOIN conversations ON conversations.id = messages.conversation_id
    WHERE messages.id = ? AND conversations.user_id = ? AND messages.role = 'user'
    ON CONFLICT (user_id, question_key) DO NOTHING
  `);
  const prune = db.prepare<[string, string, number]>(`
    DELETE FROM mini_math_memory WHERE user_id = ? AND rowid IN (
      SELECT rowid FROM mini_math_memory WHERE user_id = ? ORDER BY rowid DESC LIMIT -1 OFFSET ?
    )
  `);
  const remember = db.transaction((userId: string, key: string, messageId: string, calculation: VerifiedCalculation) => {
    const saved = insert.run(key, calculation.answer, calculation.tokens, messageId, userId);
    if (saved.changes) prune.run(userId, userId, memoryLimit);
  });

  return {
    key(model: ZenithModel, userId: string, prompt: string): string | undefined {
      if (model.id !== miniId || model.provider !== "openai-compatible" || model.providerConfig.upstreamModel !== miniId) {
        return undefined;
      }
      const url = URL.parse(model.providerConfig.baseUrl);
      if (!url || !loopback.has(url.hostname)) return undefined;
      const text = prompt.trim();
      if (!text || text.length > 240 || /[\r\n]/.test(text)) return undefined;
      return createHmac("sha256", signingSecret).update(`mini-math-v1\0${userId}\0${text}`).digest("hex");
    },
    lookup: (userId: string, key: string, maxTokens: number) => find.get(userId, key, maxTokens)?.answer,
    remember: remember.immediate,
  };
}

export type MiniMathMemory = ReturnType<typeof createMiniMathMemory>;
