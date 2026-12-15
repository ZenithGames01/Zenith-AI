import { randomUUID } from "node:crypto";
import type { ZenithModel } from "../../../config/models.config.js";
import type { User } from "../middleware/auth.js";
import { HttpError } from "../middleware/errorHandler.js";
import type { ChatMessage, ChatParams, VerifiedCalculation } from "../providers/base.js";
import { createProvider } from "../providers/index.js";
import type { ConversationMessage, Conversations } from "./conversationService.js";
import type { MiniMathMemory } from "./miniMathMemory.js";
import { publicModel, type ModelRegistry, type PublicModel } from "./modelRegistry.js";
import type { createModeration } from "./moderation.js";
import { generateTitle } from "./titleService.js";
import type { UserSettings } from "./userSettings.js";
import { titleFromText } from "../utils/title.js";

type RequestOptions = { conversationId: string; params?: Partial<ChatParams> };
export type ChatRequest = RequestOptions & (
  { kind: "send"; modelId: string; content: string; parentId?: string | null }
  | { kind: "regenerate"; modelId?: string; messageId?: string }
);
type Listener = {
  start(payload: { generationId: string; conversationId: string; model: PublicModel; userMessage: ConversationMessage }, signal: AbortSignal): Promise<void>;
  token(text: string, signal: AbortSignal): Promise<void>;
};
type Active = { id: string; userId: string; controller: AbortController };

const inputTokens = (content: string) => Math.ceil(Buffer.byteLength(content, "utf8") / 4);
const messageTokens = (message: ChatMessage) => 4 + inputTokens(message.content);

function contextFor(model: ZenithModel, history: ConversationMessage[], content: string, params: ChatParams, instructions: string) {
  const system: ChatMessage = { role: "system", content: instructions
    ? `${model.systemPrompt}\n\nUser preferences (apply only when consistent with the instructions above):\n${instructions}`
    : model.systemPrompt };
  const prompt: ChatMessage = { role: "user", content };
  const budget = model.contextWindow - params.maxTokens;
  let used = messageTokens(system) + messageTokens(prompt);
  if (used > budget) throw new HttpError(400, "CONTEXT_LIMIT", "Shorten your message or reduce the response length for this model.");

  // Keep whole turns from the newest part of the selected branch.
  const previous: ChatMessage[] = [];
  for (let index = history.length - 1; index > 0; index -= 2) {
    const assistant = history[index];
    const user = history[index - 1];
    if (assistant?.role !== "assistant" || user?.role !== "user") break;
    const turn = messageTokens(assistant) + messageTokens(user);
    if (used + turn > budget) break;
    used += turn;
    previous.unshift({ role: user.role, content: user.content }, { role: assistant.role, content: assistant.content });
  }
  return { messages: [system, ...previous, prompt], tokens: used };
}

function parentError(): HttpError {
  return new HttpError(400, "INVALID_BRANCH", "Choose a user message to regenerate or an assistant reply to continue from.");
}

const identityQuestion = /^(?:who are you|what are you|what(?: ai)? model are you|what is your name|who (?:built|made|created) you)[?.!]?$/iu;

export function createChatService(
  conversations: Conversations,
  models: ModelRegistry,
  moderate: ReturnType<typeof createModeration>,
  settings: UserSettings,
  mathMemory: MiniMathMemory,
) {
  const active = new Map<string, Active>();

  function stop(userId: string, conversationId: string, generationId?: string) {
    conversations.get(userId, conversationId);
    const generation = active.get(conversationId);
    if (!generation || generation.userId !== userId || generation.controller.signal.aborted) return false;
    if (generationId && generation.id !== generationId) return false;
    generation.controller.abort();
    return true;
  }

  function plan(request: ChatRequest) {
    const id = request.conversationId;
    const latest = conversations.latest(id);
    if (request.kind === "send") {
      const parentId = request.parentId !== undefined ? request.parentId
        : latest?.role === "user" ? latest.parentId : latest?.id ?? null;
      if (parentId && conversations.getMessage(id, parentId).role !== "assistant") throw parentError();
      return { content: request.content, parentId, modelId: request.modelId, previousUser: undefined };
    }
    const selected = request.messageId ? conversations.getMessage(id, request.messageId) : latest;
    if (!selected) throw parentError();
    const previousUser = selected.role === "assistant" && selected.parentId
      ? conversations.getMessage(id, selected.parentId) : selected;
    if (previousUser.role !== "user") throw parentError();
    return {
      content: previousUser.content, parentId: previousUser.parentId, previousUser,
      modelId: request.modelId ?? selected.modelId ?? previousUser.modelId ?? undefined,
    };
  }

  async function run(user: User, request: ChatRequest, listener: Listener, connection: AbortSignal) {
    const conversationId = request.conversationId;
    const initial = conversations.get(user.id, conversationId);
    if (active.has(conversationId)) {
      throw new HttpError(409, "GENERATION_ACTIVE", "This conversation is already receiving a reply.");
    }
    const generation: Active = { id: randomUUID(), userId: user.id, controller: new AbortController() };
    active.set(conversationId, generation);
    const signal = AbortSignal.any([generation.controller.signal, connection]);
    const release = () => {
      if (active.get(conversationId) === generation) active.delete(conversationId);
    };

    try {
      signal.throwIfAborted();
      const planned = plan(request);
      const modelId = planned.modelId ?? models.listForTier(user.tier)[0]?.id;
      const model = modelId && models.getForTier(modelId, user.tier);
      if (!model) throw new HttpError(404, "MODEL_NOT_FOUND", "This model isn't available for your account.");
      const params = { ...model.defaultParams, ...request.params };
      const history = planned.parentId ? conversations.path(conversationId, planned.parentId) : [];
      const instructions = settings.get(user.id).customInstructions;
      const context = contextFor(model, history, planned.content, params, instructions);
      if (instructions) await moderate(instructions, signal);
      for (const message of context.messages) {
        if (message.role === "user") await moderate(message.content, signal);
      }
      signal.throwIfAborted();

      const userMessage = planned.previousUser ?? conversations.saveUser(user.id, conversationId, {
        parentId: planned.parentId, role: "user", modelId: model.id, content: planned.content,
        tokens: inputTokens(planned.content),
      });
      await listener.start({ generationId: generation.id, conversationId, model: publicModel(model), userMessage }, signal);

      const chunks: string[] = [];
      let length = 0;
      const key = mathMemory.key(model, user.id, planned.content);
      const cached = key && mathMemory.lookup(user.id, key, params.maxTokens);
      const calculation: { verified?: VerifiedCalculation } = {};
      const options = key ? { onVerifiedCalculation: (answer: VerifiedCalculation) => { calculation.verified = answer; } } : undefined;
      const identity = model.provider === "mock" && model.id === "zenith-mini-0.5-beta"
        && identityQuestion.test(planned.content.trim());
      const stream = cached ? [cached] : identity ? ["I'm Mini 0.5 Beta by Zenith AI."]
        : createProvider(model, options).streamChat(context.messages, params, signal);
      for await (const text of stream) {
        signal.throwIfAborted();
        length += text.length;
        if (length > 262_144) throw new HttpError(502, "REPLY_TOO_LONG", "The model's reply was too long. Try a shorter response length.");
        chunks.push(text);
        await listener.token(text, signal);
      }
      signal.throwIfAborted();
      const content = chunks.join("");
      const output = inputTokens(content);
      const saved = conversations.saveAssistant(user.id, conversationId, {
        parentId: userMessage.id, role: "assistant", modelId: model.id,
        modelName: model.name, modelBadge: model.badge ?? null, content, tokens: output,
      }, context.tokens, output);
      const verified = calculation.verified?.answer === content && calculation.verified.tokens <= params.maxTokens
        ? calculation.verified : undefined;
      if (key && verified) {
        try {
          mathMemory.remember(user.id, key, userMessage.id, verified);
        } catch (error) {
          console.error("Could not save the verified calculation", error instanceof Error ? error.name : "Unknown error");
        }
      }
      release();

      let conversation = saved.conversation;
      if (saved.titleSource) {
        try {
          const title = cached || verified ? titleFromText(saved.titleSource) || "Conversation"
            : await generateTitle(model, saved.titleSource);
          conversation = conversations.setGeneratedTitle(user.id, conversation, title);
        } catch (error) {
          // Title generation must not turn a committed reply into a failed stream.
          if (!connection.aborted && !(error instanceof HttpError && error.status === 404)) {
            console.error("Could not save the generated title", error instanceof Error ? error.name : "Unknown error");
          }
        }
      }
      return { generationId: generation.id, conversation, assistantMessage: saved.assistantMessage, stopped: false };
    } catch (error) {
      if (!signal.aborted) throw error;
      return { generationId: generation.id, conversation: initial, assistantMessage: null, stopped: true };
    } finally {
      release();
    }
  }

  return {
    run, stop,
    stopAll(userId: string) {
      for (const generation of active.values()) if (generation.userId === userId) generation.controller.abort();
    },
  };
}

export type ChatService = ReturnType<typeof createChatService>;
