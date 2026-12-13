import { Router } from "express";
import type { ZenithDatabase } from "../db/client.js";
import { currentUser, requireAuth, type User } from "../middleware/auth.js";
import { parseBody } from "../middleware/validate.js";
import type { Conversations } from "../services/conversationService.js";
import { instructionSettings, type UserSettings } from "../services/userSettings.js";

export function settingsRouter(db: ZenithDatabase, settings: UserSettings, conversations: Conversations) {
  const router = Router();
  router.use(requireAuth);
  const usage = db.prepare<[string]>(`
    SELECT conversation_id AS conversationId, message_id AS messageId, model_id AS modelId,
      input_tokens AS inputTokens, output_tokens AS outputTokens, created_at AS createdAt
    FROM usage_logs WHERE user_id = ? ORDER BY rowid
  `);
  const shares = db.prepare<[string], { conversationId: string; createdAt: string; revokedAt: string | null; snapshot: string }>(`
    SELECT shared_links.conversation_id AS conversationId, shared_links.created_at AS createdAt,
      shared_links.revoked_at AS revokedAt, shared_snapshots.snapshot
    FROM shared_links JOIN shared_snapshots ON shared_snapshots.link_id = shared_links.id
    JOIN conversations ON conversations.id = shared_links.conversation_id WHERE conversations.user_id = ?
    ORDER BY shared_links.rowid
  `);
  const exportData = db.transaction((account: User) => ({
    exportedAt: new Date().toISOString(),
    account,
    settings: settings.get(account.id),
    conversations: conversations.list(account.id, null, "").map(({ id }) => conversations.detail(account.id, id)),
    usage: usage.all(account.id),
    shares: shares.all(account.id).map(({ snapshot, ...row }) => ({ ...row, snapshot: JSON.parse(snapshot) })),
  }));

  router.get("/", (req, res) => { res.json(settings.get(currentUser(req).id)); });
  router.patch("/", (req, res) => {
    res.json(settings.save(currentUser(req).id, parseBody(instructionSettings, req.body)));
  });
  router.get("/export", (req, res) => {
    res.attachment("zenith-chat-export.json").json(exportData(currentUser(req)));
  });
  return router;
}
