import { setTimeout as delay } from "node:timers/promises";
import type { ZenithModel } from "../../../config/models.config.js";
import { titleFromText, titlePrompt } from "../utils/title.js";
import { BaseProvider, type ChatMessage, type ChatParams, type ProviderOptions } from "./base.js";

export class MockProvider extends BaseProvider {
  constructor(model: ZenithModel, options?: ProviderOptions) {
    super(model, options);
  }

  protected async *generate(messages: readonly ChatMessage[], _params: ChatParams, signal: AbortSignal) {
    const lastUser = messages.findLast((message) => message.role === "user");
    if (messages[0]?.role === "system" && messages[0].content === titlePrompt && lastUser) {
      yield titleFromText(lastUser.content) || "Conversation";
      return;
    }
    const identity = this.model.id === "zenith-mini-0.5-beta" ? "Mini 0.5 Beta" : this.model.name;
    const followsUp = messages.filter((message) => message.role === "user").length > 1;
    const greeting = `Hi! I'm ${identity} by Zenith AI. This workspace is using the built-in demo provider.`;
    const text = !lastUser
      ? greeting
      : `${greeting}\n\n${followsUp ? "Your follow-up made it through." : "Your message made it through."} `
        + "This reply streams a word at a time so you can try Zenith Chat without setting up an inference server.";
    if (!this.model.capabilities.streaming) {
      yield text;
      return;
    }
    for (const word of text.match(/\S+\s*|\s+/gu) ?? []) {
      await delay(20, undefined, { signal });
      yield word;
    }
  }

  protected async probe(signal: AbortSignal): Promise<boolean> {
    signal.throwIfAborted();
    return true;
  }
}
