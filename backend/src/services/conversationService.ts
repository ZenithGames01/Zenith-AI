import { randomBytes, randomUUID } from "node:crypto";
import type { ZenithModel } from "../../../config/models.config.js";
import type { ZenithDatabase } from "../db/client.js";
import { HttpError } from "../middleware/errorHandler.js";

export const untitledConversation = "New chat";

export interface Conversation {
  id: string;
  title: string;
  pinned: boolean;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ConversationMessage {
  id: string;
  parentId: string | null;
  modelId: string | null;
  modelName: string | null;
  modelBadge: NonNullable<ZenithModel["badge"]> | null;
  role: "user" | "assistant" | "system";
  content: string;
  tokens: number | null;
  createdAt: string;
  feedback: "up" | "down" | null;
}

type ConversationRow = Omit<Conversation, "pinned" | "archived"> & { pinned: number; archived: number };
type Patch = Partial<Pick<Conversation, "title" | "pinned" | "archived">>;
type MessageInput = Pick<ConversationMessage, "parentId" | "modelId" | "role" | "content" | "tokens">
  & Partial<Pick<ConversationMessage, "modelName" | "modelBadge">>;
const conversationFields = "id, title, pinned, archived, created_at AS createdAt, updated_at AS updatedAt";
const messageFields = `id, parent_id AS parentId, model_id AS modelId, model_name AS modelName, model_badge AS modelBadge,
  role, content, tokens, created_at AS createdAt, feedback`;
const now = "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')";

function formatConversation(row: ConversationRow): Conversation {
  return { ...row, pinned: Boolean(row.pinned), archived: Boolean(row.archived) };
}

function missingConversation() {
  return new HttpError(404, "CONVERSATION_NOT_FOUND", "We couldn't find that conversation.");
}

function missingMessage() {
  return new HttpError(404, "MESSAGE_NOT_FOUND", "We couldn't find that message in this conversation.");
}

export type Conversations = ReturnType<typeof createConversations>;

export function createConversations(db: ZenithDatabase) {
  const find = db.prepare<[string, string], ConversationRow>(`SELECT ${conversationFields} FROM conversations WHERE id = ? AND user_id = ?`);
  const list = db.prepare<[string, number | null, number | null, string], ConversationRow>(`
    SELECT ${conversationFields} FROM conversations WHERE user_id = ? AND (? IS NULL OR archived = ?)
    AND instr(lower(title), lower(?)) > 0 ORDER BY pinned DESC, updated_at DESC, rowid DESC
  `);
  const insert = db.prepare<[string, string, string], ConversationRow>(`
    INSERT INTO conversations (id, user_id, title) VALUES (?, ?, ?) RETURNING ${conversationFields}
  `);
  const update = db.prepare<[string | null, number | null, number | null, string, string], ConversationRow>(`
    UPDATE conversations SET title = coalesce(?, title), pinned = coalesce(?, pinned),
    archived = coalesce(?, archived), updated_at = ${now}
    WHERE id = ? AND user_id = ? RETURNING ${conversationFields}
  `);
  const remove = db.prepare<[string, string]>("DELETE FROM conversations WHERE id = ? AND user_id = ?");
  const removeAll = db.prepare<[string]>("DELETE FROM conversations WHERE user_id = ?");
  const messages = db.prepare<[string], ConversationMessage>(`SELECT ${messageFields} FROM messages WHERE conversation_id = ? ORDER BY rowid`);
  const latest = db.prepare<[string], ConversationMessage>(`SELECT ${messageFields} FROM messages WHERE conversation_id = ? ORDER BY rowid DESC LIMIT 1`);
  const firstUser = db.prepare<[string], { content: string }>(`SELECT content FROM messages WHERE conversation_id = ? AND role = 'user' ORDER BY rowid LIMIT 1`);
  const anyAssistant = db.prepare<[string], { found: number }>("SELECT 1 AS found FROM messages WHERE conversation_id = ? AND role = 'assistant' LIMIT 1");
  const findMessage = db.prepare<[string, string], ConversationMessage>(`SELECT ${messageFields} FROM messages WHERE conversation_id = ? AND id = ?`);
  const branch = db.prepare<[string, string, string, number], ConversationMessage>(`
    WITH RECURSIVE path(message_id, parent, depth) AS (
      SELECT id, parent_id, 1 FROM messages WHERE conversation_id = ? AND id = ?
      UNION ALL
      SELECT messages.id, messages.parent_id, path.depth + 1 FROM messages JOIN path ON messages.id = path.parent
      WHERE messages.conversation_id = ? AND path.depth < ?
    ) SELECT ${messageFields} FROM messages JOIN path ON messages.id = path.message_id ORDER BY path.depth DESC
  `);
  const pending = db.prepare<[string, string | null, string], ConversationMessage>(`
    SELECT ${messageFields} FROM messages AS candidate
    WHERE conversation_id = ? AND parent_id IS ? AND content = ? AND role = 'user'
    AND NOT EXISTS (SELECT 1 FROM messages AS reply WHERE reply.parent_id = candidate.id AND reply.conversation_id = candidate.conversation_id AND reply.role = 'assistant')
    ORDER BY candidate.rowid DESC LIMIT 1
  `);
  const insertMessage = db.prepare<[string, string, string | null, string | null, string | null, ConversationMessage["modelBadge"], ConversationMessage["role"], string, number | null], ConversationMessage>(`
    INSERT INTO messages (id, conversation_id, parent_id, model_id, model_name, model_badge, role, content, tokens)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING ${messageFields}
  `);
  const touch = db.prepare<[string]>(`UPDATE conversations SET updated_at = ${now} WHERE id = ?`);
  const touchWithTitle = db.prepare<[string, string, string, string, string]>(`
    UPDATE conversations SET title = ?, updated_at = ${now}
    WHERE id = ? AND user_id = ? AND title = ? AND updated_at = ?
  `);
  const usage = db.prepare<[string, string, string, string, string, number, number]>(`
    INSERT INTO usage_logs (id, user_id, conversation_id, message_id, model_id, input_tokens, output_tokens)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const feedback = db.prepare<[ConversationMessage["feedback"], string, string], ConversationMessage>(`
    UPDATE messages SET feedback = ? WHERE conversation_id = ? AND id = ? AND role = 'assistant'
    RETURNING ${messageFields}
  `);
  const insertLink = db.prepare<[string, string, string]>("INSERT INTO shared_links (id, conversation_id, token) VALUES (?, ?, ?)");
  const insertSnapshot = db.prepare<[string, string]>("INSERT INTO shared_snapshots (link_id, snapshot) VALUES (?, ?)");
  const findSnapshot = db.prepare<[string], { snapshot: string }>(`
    SELECT shared_snapshots.snapshot FROM shared_snapshots JOIN shared_links ON shared_links.id = shared_snapshots.link_id
    WHERE shared_links.token = ? AND shared_links.revoked_at IS NULL
  `);

  function get(userId: string, id: string) {
    const row = find.get(id, userId);
    if (!row) throw missingConversation();
    return formatConversation(row);
  }
  function getMessage(id: string, messageId: string) {
    const message = findMessage.get(id, messageId);
    if (!message) throw missingMessage();
    return message;
  }
  function saveMessage(id: string, message: MessageInput) {
    const saved = insertMessage.get(randomUUID(), id, message.parentId, message.modelId,
      message.modelName ?? null, message.modelBadge ?? null, message.role, message.content, message.tokens);
    if (!saved) throw new Error("Could not read the saved message.");
    touch.run(id);
    return saved;
  }

  const saveUser = db.transaction((userId: string, id: string, message: MessageInput) => {
    get(userId, id);
    return pending.get(id, message.parentId, message.content) ?? saveMessage(id, message);
  });
  const saveAssistant = db.transaction((userId: string, id: string, message: MessageInput, inputTokens: number, outputTokens: number) => {
    const previous = get(userId, id);
    const titleSource = previous.title === untitledConversation && !anyAssistant.get(id) ? firstUser.get(id)?.content : undefined;
    if (!message.modelId) throw new Error("The completed reply needs a model ID.");
    const assistantMessage = saveMessage(id, message);
    usage.run(randomUUID(), userId, id, assistantMessage.id, message.modelId, inputTokens, outputTokens);
    return { conversation: get(userId, id), assistantMessage, titleSource };
  });

  const createShare = db.transaction((userId: string, id: string, messageId?: string) => {
    const { title } = get(userId, id);
    const head = messageId ? getMessage(id, messageId) : latest.get(id);
    const path = head ? branch.all(id, head.id, id, Number.MAX_SAFE_INTEGER) : [];
    const snapshot = {
      conversation: { title },
      messages: path.filter((message) => message.role !== "system")
        .map(({ id, role, content, modelId, modelName, modelBadge, createdAt }) => ({
          id, role, content, modelId, modelName, modelBadge, createdAt,
        })),
    };
    const shareId = randomUUID();
    const token = randomBytes(32).toString("base64url");
    insertLink.run(shareId, id, token);
    insertSnapshot.run(shareId, JSON.stringify(snapshot));
    return { token, path: `/shared/${token}` };
  });

  return {
    get,
    getMessage,
    list(userId: string, archived: boolean | null, query: string) {
      const flag = archived === null ? null : Number(archived);
      return list.all(userId, flag, flag, query).map(formatConversation);
    },
    create(userId: string, title = untitledConversation) {
      const row = insert.get(randomUUID(), userId, title);
      if (!row) throw new Error("Could not read the new conversation.");
      return formatConversation(row);
    },
    detail(userId: string, id: string) {
      const conversation = get(userId, id);
      const entries = messages.all(id);
      return { conversation, messages: entries, activeMessageId: entries.at(-1)?.id ?? null };
    },
    patch(userId: string, id: string, patch: Patch) {
      const row = update.get(patch.title ?? null, patch.pinned === undefined ? null : Number(patch.pinned),
        patch.archived === undefined ? null : Number(patch.archived), id, userId);
      if (!row) throw missingConversation();
      return formatConversation(row);
    },
    remove(userId: string, id: string) {
      if (!remove.run(id, userId).changes) throw missingConversation();
    },
    removeAll: (userId: string) => removeAll.run(userId).changes,
    latest: (id: string) => latest.get(id),
    path: (id: string, messageId: string) => branch.all(id, messageId, id, 256),
    saveUser: saveUser.immediate,
    saveAssistant: saveAssistant.immediate,
    setGeneratedTitle(userId: string, conversation: Conversation, title: string) {
      touchWithTitle.run(title, conversation.id, userId, untitledConversation, conversation.updatedAt);
      return get(userId, conversation.id);
    },
    feedback(userId: string, id: string, messageId: string, value: ConversationMessage["feedback"]) {
      get(userId, id);
      const message = feedback.get(value, id, messageId);
      if (!message) throw missingMessage();
      return message;
    },
    createShare: createShare.immediate,
    shared(token: string): unknown {
      const row = findSnapshot.get(token);
      if (!row) throw new HttpError(404, "SHARE_NOT_FOUND", "This shared conversation isn't available.");
      return JSON.parse(row.snapshot);
    },
  };
}
