import { z } from "zod";

export const user = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  role: z.enum(["admin", "user"]),
  tier: z.enum(["free", "plus", "pro", "admin"]),
  createdAt: z.string(),
});
export type User = z.infer<typeof user>;

const badge = z.enum(["Beta", "New", "Pro", "Experimental"]);
const modelParams = z.object({
  temperature: z.number().min(0).max(2),
  topP: z.number().gt(0).max(1),
  maxTokens: z.number().int().positive(),
  frequencyPenalty: z.number().min(-2).max(2).optional(),
  presencePenalty: z.number().min(-2).max(2).optional(),
});
export const parameterOverrides = modelParams.partial();
export type ModelParams = z.infer<typeof modelParams>;

export const model = z.object({
  id: z.string(),
  name: z.string(),
  version: z.string(),
  description: z.string(),
  badge: badge.optional(),
  tagline: z.string().optional(),
  icon: z.string().optional(),
  accessTier: user.shape.tier,
  contextWindow: z.number().int().positive(),
  defaultParams: modelParams,
  capabilities: z.object({
    streaming: z.boolean(),
    vision: z.boolean(),
    fileUpload: z.boolean(),
    codeExecution: z.boolean(),
    webSearch: z.boolean(),
    reasoning: z.boolean(),
  }),
});
export type Model = z.infer<typeof model>;
export const catalogModel = model.extend({ available: z.boolean() });
export type CatalogModel = z.infer<typeof catalogModel>;

export const conversation = z.object({
  id: z.string(),
  title: z.string(),
  pinned: z.boolean(),
  archived: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Conversation = z.infer<typeof conversation>;

export const message = z.object({
  id: z.string(),
  parentId: z.string().nullable(),
  role: z.enum(["user", "assistant", "system"]),
  content: z.string(),
  modelId: z.string().nullable(),
  modelName: z.string().nullable(),
  modelBadge: badge.nullable(),
  tokens: z.number().nullable(),
  createdAt: z.string(),
  feedback: z.enum(["up", "down"]).nullable(),
});
export type Message = z.infer<typeof message>;

export const detail = z.object({
  conversation,
  messages: z.array(message),
  activeMessageId: z.string().nullable(),
});
export type ConversationDetail = z.infer<typeof detail>;

export const sharedConversation = z.object({
  conversation: conversation.pick({ title: true }),
  messages: z.array(
    message.pick({
      id: true,
      role: true,
      content: true,
      modelId: true,
      modelName: true,
      modelBadge: true,
      createdAt: true,
    }),
  ),
});
export const errorBody = z.object({
  code: z.string(),
  message: z.string(),
  details: z.unknown().optional(),
});

export const chatEvents = {
  start: z.object({
    generationId: z.string(),
    conversationId: z.string(),
    model,
    userMessage: message,
  }),
  token: z.object({ text: z.string() }),
  done: z.object({
    generationId: z.string(),
    conversation,
    assistantMessage: message.nullable(),
    stopped: z.boolean(),
  }),
  error: errorBody.extend({ generationId: z.string().optional() }),
};
export type ChatEvent = {
  [Event in keyof typeof chatEvents]: {
    event: Event;
    data: z.infer<(typeof chatEvents)[Event]>;
  };
}[keyof typeof chatEvents];
