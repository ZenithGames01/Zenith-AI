import { Router } from "express";
import { z } from "zod";
import { currentUser, requireAuth } from "../middleware/auth.js";
import { HttpError } from "../middleware/errorHandler.js";
import { parseBody } from "../middleware/validate.js";
import type { ChatService } from "../services/chatService.js";
import type { Conversations } from "../services/conversationService.js";

const title = z.string().trim().min(1).max(100).regex(/^[^\p{Cc}]+$/u, "Use a title without control characters.");
const create = z.strictObject({ title: title.optional() }).optional();
const patch = z.strictObject({ title: title.optional(), pinned: z.boolean().optional(), archived: z.boolean().optional() })
  .refine((body) => Object.keys(body).length > 0, "Choose a field to update.");
const filter = z.strictObject({ archived: z.enum(["true", "false", "all"]).optional(), q: z.string().trim().max(100).optional() });
const share = z.strictObject({ messageId: z.uuid().optional() }).optional();
const feedback = z.strictObject({ feedback: z.enum(["up", "down"]).nullable() });
const shareToken = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

function pathId(value: string | undefined) {
  const id = z.uuid().safeParse(value);
  if (!id.success) throw new HttpError(404, "NOT_FOUND", "We couldn't find that item.");
  return id.data;
}

export function conversationsRouter(conversations: Conversations, chat: ChatService) {
  const router = Router();
  router.use(requireAuth);
  router.get("/", (req, res) => {
    const query = parseBody(filter, req.query);
    const archived = query.archived === "all" ? null : query.archived === "true";
    res.json({ conversations: conversations.list(currentUser(req).id, archived, query.q ?? "") });
  });
  router.post("/", (req, res) => {
    const body = parseBody(create, req.body);
    res.status(201).json({ conversation: conversations.create(currentUser(req).id, body?.title) });
  });
  router.delete("/", (req, res) => {
    const userId = currentUser(req).id;
    chat.stopAll(userId);
    res.json({ deleted: conversations.removeAll(userId) });
  });
  router.get("/:id", (req, res) => {
    res.json(conversations.detail(currentUser(req).id, pathId(req.params.id)));
  });
  router.patch("/:id", (req, res) => {
    const body = parseBody(patch, req.body);
    res.json({ conversation: conversations.patch(currentUser(req).id, pathId(req.params.id), body) });
  });
  router.delete("/:id", (req, res) => {
    const userId = currentUser(req).id;
    const id = pathId(req.params.id);
    chat.stop(userId, id);
    conversations.remove(userId, id);
    res.status(204).end();
  });
  router.post("/:id/share", (req, res) => {
    const body = parseBody(share, req.body);
    res.status(201).json(conversations.createShare(currentUser(req).id, pathId(req.params.id), body?.messageId));
  });
  router.patch("/:id/messages/:messageId", (req, res) => {
    const body = parseBody(feedback, req.body);
    res.json({ message: conversations.feedback(currentUser(req).id, pathId(req.params.id), pathId(req.params.messageId), body.feedback) });
  });
  return router;
}

export function sharedRouter(conversations: Conversations) {
  const router = Router();
  router.get("/:token", (req, res) => {
    const token = shareToken.safeParse(req.params.token);
    if (!token.success) throw new HttpError(404, "SHARE_NOT_FOUND", "This shared conversation isn't available.");
    res.json(conversations.shared(token.data));
  });
  return router;
}
