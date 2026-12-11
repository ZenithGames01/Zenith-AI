import { z } from "zod";
import {
  adminModel,
  adminStats,
  modelTest,
  type AdminModelInput,
  type AdminModelPatch,
} from "./adminContracts";
import {
  catalogModel,
  conversation,
  detail,
  message,
  model,
  sharedConversation,
  user,
  type Conversation,
  type Message,
  type ModelParams,
} from "./contracts";
import { ApiError, responseError } from "./errors";
import { readChatStream } from "./sse";

type Credentials = { email: string; password: string };
type Options = {
  method?: "POST" | "PATCH" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
  accept?: string;
};
export type SendInput = {
  conversationId: string;
  modelId: string;
  content: string;
  parentId?: string | null;
  params?: Partial<ModelParams>;
};
export type RegenerateInput = {
  conversationId: string;
  modelId?: string;
  messageId?: string;
  params?: Partial<ModelParams>;
};
export type ConversationFilter = { archived?: boolean | "all"; q?: string };

const segment = encodeURIComponent;

async function call(
  path: string,
  { method, body, signal, accept = "application/json" }: Options = {},
) {
  const headers = new Headers({ Accept: accept });
  if (body !== undefined) headers.set("Content-Type", "application/json");
  return fetch(`/api${path}`, {
    method,
    headers,
    signal,
    credentials: "same-origin",
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function json<T extends z.ZodType>(
  path: string,
  schema: T,
  options?: Options,
): Promise<z.output<T>> {
  const response = await call(path, options);
  if (!response.ok) throw await responseError(response);
  const result = schema.safeParse(await response.json().catch(() => undefined));
  if (!result.success)
    throw new ApiError(
      502,
      "INVALID_RESPONSE",
      "Zenith Chat received an unexpected response. Please try again.",
    );
  return result.data;
}

async function empty(path: string, options: Options) {
  const response = await call(path, options);
  if (!response.ok) throw await responseError(response);
}

const authResponse = z.object({ user });
const conversationResponse = z.object({ conversation });
function conversationPath(id: string) {
  return `/conversations/${segment(id)}`;
}

async function* chatStream(path: string, body: unknown, signal: AbortSignal) {
  yield* readChatStream(
    await call(path, {
      method: "POST",
      body,
      signal,
      accept: "text/event-stream",
    }),
  );
}

export const api = {
  admin: {
    list: async (signal?: AbortSignal) =>
      (
        await json("/admin/models", z.object({ models: z.array(adminModel) }), {
          signal,
        })
      ).models,
    stats: (signal?: AbortSignal) =>
      json("/admin/stats", adminStats, { signal }),
    create: async (body: AdminModelInput) =>
      (
        await json("/admin/models", z.object({ model: adminModel }), {
          method: "POST",
          body,
        })
      ).model,
    update: async (id: string, body: AdminModelPatch) =>
      (
        await json(
          `/admin/models/${segment(id)}`,
          z.object({ model: adminModel }),
          { method: "PATCH", body },
        )
      ).model,
    remove: (id: string) =>
      empty(`/admin/models/${segment(id)}`, { method: "DELETE" }),
    test: (id: string, message?: string, signal?: AbortSignal) =>
      json(`/admin/models/${segment(id)}/test`, modelTest, {
        method: "POST",
        body: { message },
        signal,
      }),
  },
  settings: {
    get: (signal?: AbortSignal) =>
      json("/settings", z.object({ customInstructions: z.string() }), {
        signal,
      }),
    save: (customInstructions: string) =>
      json("/settings", z.object({ customInstructions: z.string() }), {
        method: "PATCH",
        body: { customInstructions },
      }),
    export: () =>
      json(
        "/settings/export",
        z.object({
          exportedAt: z.string(),
          account: user,
          settings: z.object({ customInstructions: z.string() }),
          conversations: z.array(detail),
          usage: z.array(z.unknown()),
          shares: z.array(z.unknown()),
        }),
      ),
  },
  auth: {
    me: async (signal?: AbortSignal) =>
      (await json("/auth/me", authResponse, { signal })).user,
    login: async (body: Credentials) =>
      (await json("/auth/login", authResponse, { method: "POST", body })).user,
    register: async (body: Credentials & { name: string }) =>
      (await json("/auth/register", authResponse, { method: "POST", body }))
        .user,
    logout: () => empty("/auth/logout", { method: "POST" }),
  },
  models: {
    list: (signal?: AbortSignal) =>
      json(
        "/models",
        z.object({ models: z.array(model), catalog: z.array(catalogModel) }),
        { signal },
      ),
  },
  conversations: {
    removeAll: () =>
      json("/conversations", z.object({ deleted: z.number() }), {
        method: "DELETE",
      }),
    async list(filter: ConversationFilter = {}, signal?: AbortSignal) {
      const query = new URLSearchParams();
      if (filter.archived !== undefined)
        query.set("archived", String(filter.archived));
      if (filter.q) query.set("q", filter.q);
      return (
        await json(
          `/conversations${query.size ? `?${query}` : ""}`,
          z.object({ conversations: z.array(conversation) }),
          { signal },
        )
      ).conversations;
    },
    get: (id: string, signal?: AbortSignal) =>
      json(conversationPath(id), detail, { signal }),
    create: async (title?: string) =>
      (
        await json("/conversations", conversationResponse, {
          method: "POST",
          body: { title },
        })
      ).conversation,
    update: async (
      id: string,
      body: Partial<Pick<Conversation, "title" | "pinned" | "archived">>,
    ) =>
      (
        await json(conversationPath(id), conversationResponse, {
          method: "PATCH",
          body,
        })
      ).conversation,
    remove: (id: string) => empty(conversationPath(id), { method: "DELETE" }),
    share: (id: string, messageId?: string) =>
      json(
        `${conversationPath(id)}/share`,
        z.object({ token: z.string(), path: z.string() }),
        { method: "POST", body: { messageId } },
      ),
    feedback: async (
      id: string,
      messageId: string,
      feedback: Message["feedback"],
    ) =>
      (
        await json(
          `${conversationPath(id)}/messages/${segment(messageId)}`,
          z.object({ message }),
          { method: "PATCH", body: { feedback } },
        )
      ).message,
  },
  shared: (token: string, signal?: AbortSignal) =>
    json(`/shared/${segment(token)}`, sharedConversation, { signal }),
  chat: {
    send: ({ content, ...body }: SendInput, signal: AbortSignal) =>
      chatStream(
        "/chat/stream",
        { ...body, messages: [{ role: "user", content }] },
        signal,
      ),
    regenerate: (body: RegenerateInput, signal: AbortSignal) =>
      chatStream("/chat/regenerate", body, signal),
    stop: (conversationId: string, generationId?: string) =>
      json("/chat/stop", z.object({ stopped: z.boolean() }), {
        method: "POST",
        body: { conversationId, generationId },
      }),
  },
};
