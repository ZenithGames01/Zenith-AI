import { z } from "zod";
import type { ZenithModel } from "../../../config/models.config.js";
import { BaseProvider, malformed, type ChatMessage, type ChatParams, type ProviderOptions } from "./base.js";
import { appendPath, parseJson, responseJson, sseFrames } from "./http.js";

const message = z.object({ content: z.string().nullish(), refusal: z.string().nullish() });
const completion = z.object({
  error: z.unknown().optional(),
  choices: z.array(z.object({
    message: message.optional(),
    delta: message.optional(),
    finish_reason: z.string().nullish(),
  })),
});

function decode(value: unknown) {
  const result = completion.safeParse(value);
  if (!result.success || result.data.error) throw malformed();
  return result.data.choices[0];
}

export class OpenAICompatibleProvider extends BaseProvider {
  constructor(model: ZenithModel, options?: ProviderOptions) {
    super(model, options);
  }

  protected get apiBase(): string {
    const url = new URL(this.model.providerConfig.baseUrl);
    if (!url.pathname.replace(/\/+$/, "")) return appendPath(url.href, "v1").href;
    return url.href;
  }

  protected async *generate(messages: readonly ChatMessage[], params: ChatParams, signal: AbortSignal) {
    const stream = this.model.capabilities.streaming;
    const response = await this.request(appendPath(this.apiBase, "chat/completions"), signal, {
      model: this.model.providerConfig.upstreamModel,
      messages,
      stream,
      temperature: params.temperature,
      top_p: params.topP,
      max_tokens: params.maxTokens,
      frequency_penalty: params.frequencyPenalty,
      presence_penalty: params.presencePenalty,
    });

    if (!stream) {
      const result = decode(await responseJson(response))?.message;
      const text = result?.content ?? result?.refusal;
      if (text) yield text;
      return;
    }

    for await (const { data, event } of sseFrames(response)) {
      if (event === "error") throw malformed();
      if (data.trim() === "[DONE]") return;
      const choice = decode(parseJson(data));
      const text = choice?.delta?.content ?? choice?.delta?.refusal;
      if (text) yield text;
      if (choice?.finish_reason) return;
    }
    throw malformed();
  }

  protected probe(signal: AbortSignal) {
    return this.probeUrl(appendPath(this.apiBase, "models"), signal);
  }
}
