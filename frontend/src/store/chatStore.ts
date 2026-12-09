import { create } from "zustand";
import {
  api,
  type ConversationFilter,
  type RegenerateInput,
  type SendInput,
} from "../lib/api";
import type {
  ChatEvent,
  Conversation,
  ConversationDetail,
  Message,
  Model,
} from "../lib/contracts";
import { ApiError, readError } from "../lib/errors";

type Generation = {
  conversationId: string;
  generationId: string | null;
  model?: Model;
  text: string;
  stopping: boolean;
};
type Request =
  | { kind: "send"; input: SendInput }
  | { kind: "regenerate"; input: RegenerateInput };
type ConversationPatch = Parameters<typeof api.conversations.update>[1];
type ChatState = {
  conversations: Conversation[];
  details: Record<string, ConversationDetail>;
  activeConversationId: string | null;
  listStatus: "idle" | "loading" | "ready" | "error";
  generation: Generation | null;
  error: string | null;
  canRetry: boolean;
  retryConversationId: string | null;
  list: (filter?: ConversationFilter) => Promise<void>;
  open: (id: string | null) => Promise<void>;
  create: (title?: string) => Promise<Conversation>;
  update: (id: string, patch: ConversationPatch) => Promise<Conversation>;
  remove: (id: string) => Promise<void>;
  feedback: (
    id: string,
    messageId: string,
    value: Message["feedback"],
  ) => Promise<void>;
  selectBranch: (id: string, head: string) => void;
  send: (input: SendInput) => Promise<void>;
  regenerate: (input: RegenerateInput) => Promise<void>;
  stop: () => Promise<void>;
  retry: () => Promise<void>;
  reset: () => void;
};

const initial = {
  conversations: [],
  details: {},
  activeConversationId: null,
  listStatus: "idle" as const,
  generation: null,
  error: null,
  canRetry: false,
  retryConversationId: null,
};

export const useChatStore = create<ChatState>((set, get) => {
  let scope = 0;
  let listRequest: AbortController | undefined;
  let generationRequest: AbortController | undefined;
  let openRequest: AbortController | undefined;
  let lastRequest: Request | undefined;
  let filter: ConversationFilter = {};

  function conversationIndex(
    conversations: Conversation[],
    item: Conversation,
  ) {
    const q = filter.q?.trim().toLowerCase() ?? "";
    const matches =
      (filter.archived === "all" ||
        item.archived === (filter.archived ?? false)) &&
      item.title.toLowerCase().includes(q);
    const index = conversations.filter(({ id }) => id !== item.id);
    if (matches) index.push(item);
    return index.sort(
      (a, b) =>
        Number(b.pinned) - Number(a.pinned) ||
        b.updatedAt.localeCompare(a.updatedAt),
    );
  }

  function writeMessage(
    entry: ConversationDetail,
    message: Message,
    focus = false,
  ): ConversationDetail {
    const found = entry.messages.some(({ id }) => id === message.id);
    return {
      ...entry,
      messages: found
        ? entry.messages.map((old) => (old.id === message.id ? message : old))
        : [...entry.messages, message],
      activeMessageId: focus ? message.id : entry.activeMessageId,
    };
  }

  async function run(request: Request) {
    if (generationRequest)
      throw new ApiError(
        409,
        "GENERATION_ACTIVE",
        "Stop the current reply before starting another.",
      );
    const { conversationId } = request.input;
    const current = scope;
    const controller = new AbortController();
    generationRequest = controller;
    lastRequest = request;
    set({
      generation: {
        conversationId,
        generationId: null,
        text: "",
        stopping: false,
      },
      error: null,
      canRetry: false,
      retryConversationId: conversationId,
    });
    try {
      if (!get().details[conversationId]) {
        const entry = await api.conversations.get(
          conversationId,
          controller.signal,
        );
        if (controller.signal.aborted) return;
        set((state) => ({
          details: { ...state.details, [conversationId]: entry },
        }));
      }
      const source =
        request.kind === "send"
          ? api.chat.send(request.input, controller.signal)
          : api.chat.regenerate(request.input, controller.signal);
      for await (const update of source) {
        if (scope !== current || controller.signal.aborted) return;
        apply(conversationId, update);
      }
    } catch (error) {
      if (scope === current && !controller.signal.aborted)
        set({ error: readError(error), canRetry: true });
    } finally {
      if (generationRequest === controller) {
        generationRequest = undefined;
        set({ generation: null });
      }
    }
  }

  function apply(id: string, update: ChatEvent) {
    if (update.event === "error")
      throw new ApiError(
        502,
        update.data.code,
        update.data.message,
        update.data.details,
      );
    if (update.event === "token") {
      set((state) => ({
        generation: state.generation && {
          ...state.generation,
          text: state.generation.text + update.data.text,
        },
      }));
      return;
    }
    if (update.event === "start") {
      set((state) => {
        const detail = state.details[id];
        return {
          generation: state.generation && {
            ...state.generation,
            generationId: update.data.generationId,
            model: update.data.model,
          },
          ...(detail
            ? {
                details: {
                  ...state.details,
                  [id]: writeMessage(detail, update.data.userMessage, true),
                },
              }
            : {}),
        };
      });
      return;
    }
    set((state) => {
      const { assistantMessage, conversation, stopped } = update.data;
      const detail = state.details[id];
      if (stopped) return { canRetry: true };
      const saved =
        detail && assistantMessage
          ? writeMessage(detail, assistantMessage, true)
          : detail;
      lastRequest = undefined;
      return {
        canRetry: false,
        retryConversationId: null,
        conversations: conversationIndex(state.conversations, conversation),
        ...(saved
          ? { details: { ...state.details, [id]: { ...saved, conversation } } }
          : {}),
      };
    });
  }

  return {
    ...initial,
    async list(next = {}) {
      filter = next;
      listRequest?.abort();
      const request = new AbortController();
      listRequest = request;
      set({ listStatus: "loading", error: null });
      const previous = get().conversations;
      try {
        let conversations = await api.conversations.list(next, request.signal);
        if (request.signal.aborted) return;
        // Keep local edits that finished while the list request was in flight.
        const local = get().conversations;
        if (local !== previous) {
          const prior = new Map(previous.map((item) => [item.id, item]));
          const kept = new Set(local.map((item) => item.id));
          conversations = conversations.filter(
            (item) => !prior.has(item.id) || kept.has(item.id),
          );
          for (const item of local)
            if (prior.get(item.id) !== item)
              conversations = conversationIndex(conversations, item);
        }
        set({ conversations, listStatus: "ready" });
      } catch (error) {
        if (!request.signal.aborted)
          set({ listStatus: "error", error: readError(error) });
      }
    },
    async open(id) {
      openRequest?.abort();
      set({ activeConversationId: id, error: null });
      if (!id) return;
      const request = new AbortController();
      const original = get().details[id];
      openRequest = request;
      try {
        const entry = await api.conversations.get(id, request.signal);
        if (!request.signal.aborted && get().details[id] === original) {
          set((state) => ({ details: { ...state.details, [id]: entry } }));
        }
      } catch (error) {
        if (!request.signal.aborted) set({ error: readError(error) });
      }
    },
    async create(title) {
      const current = scope;
      const conversation = await api.conversations.create(title);
      if (current === scope)
        set((state) => ({
          activeConversationId: conversation.id,
          conversations: conversationIndex(state.conversations, conversation),
          details: {
            ...state.details,
            [conversation.id]: {
              conversation,
              messages: [],
              activeMessageId: null,
            },
          },
        }));
      return conversation;
    },
    async update(id, patch) {
      const current = scope;
      const conversation = await api.conversations.update(id, patch);
      if (current === scope)
        set((state) => {
          const entry = state.details[id];
          return {
            conversations: conversationIndex(state.conversations, conversation),
            ...(entry
              ? {
                  details: {
                    ...state.details,
                    [id]: { ...entry, conversation },
                  },
                }
              : {}),
          };
        });
      return conversation;
    },
    async remove(id) {
      const current = scope;
      await api.conversations.remove(id);
      if (current !== scope) return;
      if (get().generation?.conversationId === id) generationRequest?.abort();
      if (get().activeConversationId === id) openRequest?.abort();
      set((state) => {
        const details = { ...state.details };
        delete details[id];
        return {
          details,
          conversations: state.conversations.filter((item) => item.id !== id),
          activeConversationId:
            state.activeConversationId === id
              ? null
              : state.activeConversationId,
        };
      });
    },
    async feedback(id, messageId, value) {
      const current = scope;
      const message = await api.conversations.feedback(id, messageId, value);
      if (current !== scope) return;
      const entry = get().details[id];
      if (entry)
        set((state) => ({
          details: { ...state.details, [id]: writeMessage(entry, message) },
        }));
    },
    selectBranch(id, head) {
      const entry = get().details[id];
      if (entry?.messages.some((message) => message.id === head)) {
        set((state) => ({
          details: {
            ...state.details,
            [id]: { ...entry, activeMessageId: head },
          },
        }));
      }
    },
    send(input) {
      const entry = get().details[input.conversationId];
      const head = entry?.messages.find(
        (message) => message.id === entry.activeMessageId,
      );
      const parentId =
        input.parentId !== undefined
          ? input.parentId
          : head?.role === "assistant"
            ? head.id
            : head?.parentId;
      return run({ kind: "send", input: { ...input, parentId } });
    },
    regenerate: (input) => run({ kind: "regenerate", input }),
    async stop() {
      const generation = get().generation;
      const request = generationRequest;
      if (!request || !generation || generation.stopping) return;
      if (!generation.generationId) {
        request.abort();
        set({ canRetry: true });
        return;
      }
      set({ generation: { ...generation, stopping: true } });
      try {
        await api.chat.stop(generation.conversationId, generation.generationId);
      } catch {
        if (request === generationRequest) {
          request.abort();
          set({ canRetry: true });
        }
      }
    },
    async retry() {
      if (lastRequest && !generationRequest) await run(lastRequest);
    },
    reset() {
      scope++;
      listRequest?.abort();
      openRequest?.abort();
      generationRequest?.abort();
      generationRequest = undefined;
      lastRequest = undefined;
      filter = {};
      set(initial);
    },
  };
});
