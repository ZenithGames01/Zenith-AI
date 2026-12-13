import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { currentUser, requireAuth } from "../middleware/auth.js";
import { HttpError } from "../middleware/errorHandler.js";
import { parseBody } from "../middleware/validate.js";
import { ProviderError } from "../providers/base.js";
import type { ChatRequest, ChatService } from "../services/chatService.js";
import { modelId, paramsSchema } from "../services/modelSchema.js";
import { createEventStream } from "../utils/sse.js";

const content = z.string().max(30_000)
  .transform((text) => text.replace(/\r\n?/g, "\n"))
  .refine((text) => text.trim().length > 0 && !/[^\P{Cc}\t\n]/u.test(text), "Enter a message without control characters.");
const messages = z.array(z.strictObject({ role: z.enum(["user", "assistant"]), content, id: z.uuid().optional() }))
  .min(1).max(120).refine((items) => items.at(-1)?.role === "user", "The last message must come from the user.");
const send = z.strictObject({
  conversationId: z.uuid(), modelId, parentId: z.uuid().nullable().optional(), messages, params: paramsSchema.partial().optional(),
});
const regenerate = z.strictObject({
  conversationId: z.uuid(), modelId: modelId.optional(), messageId: z.uuid().optional(), params: paramsSchema.partial().optional(),
});
const stop = z.strictObject({ conversationId: z.uuid(), generationId: z.uuid().optional() });

export function chatRouter(chat: ChatService) {
  const router = Router();
  router.use(requireAuth);

  async function respond(req: Request, res: Response, request: ChatRequest) {
    const connection = new AbortController();
    const disconnect = () => connection.abort();
    res.once("close", disconnect);
    const stream = createEventStream(res);
    let generationId: string | undefined;
    try {
      const result = await chat.run(currentUser(req), request, {
        start(payload, signal) {
          generationId = payload.generationId;
          return stream.send("start", payload, signal);
        },
        token(text, signal) {
          return stream.send("token", { text }, signal);
        },
      }, connection.signal);
      if (!connection.signal.aborted) await stream.send("done", result, connection.signal);
    } catch (error) {
      if (connection.signal.aborted) return;
      if (!res.headersSent) throw error;
      const known = error instanceof ProviderError || error instanceof HttpError;
      if (!known) console.error("Chat stream failed", error instanceof Error ? error.name : "Unknown error");
      await stream.send("error", {
        generationId, code: known ? error.code : "CHAT_ERROR",
        message: known ? error.message : "Something went wrong while preparing the reply. Please try again.",
      }, connection.signal).catch((failure: unknown) => {
        if (!connection.signal.aborted) throw failure;
      });
    } finally {
      res.removeListener("close", disconnect);
      stream.close();
    }
  }

  router.post("/stream", async (req, res) => {
    const { messages: submitted, ...body } = parseBody(send, req.body);
    const last = submitted.at(-1);
    if (!last) throw new HttpError(400, "VALIDATION_ERROR", "Enter a message to send.");
    await respond(req, res, { kind: "send", ...body, content: last.content });
  });
  router.post("/regenerate", async (req, res) => {
    const body = parseBody(regenerate, req.body);
    await respond(req, res, { kind: "regenerate", ...body });
  });
  router.post("/stop", (req, res) => {
    const body = parseBody(stop, req.body);
    res.json({ stopped: chat.stop(currentUser(req).id, body.conversationId, body.generationId) });
  });
  return router;
}
