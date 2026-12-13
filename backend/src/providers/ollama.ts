import { z } from "zod";
import type { ZenithModel } from "../../../config/models.config.js";
import { BaseProvider, malformed, type ChatMessage, type ChatParams, type ProviderOptions } from "./base.js";
import { appendPath, ndjsonFrames, responseJson } from "./http.js";

const resultSchema = z.object({
  message: z.object({ content: z.string() }).optional(),
  done: z.boolean(),
});

function decode(value: unknown) {
  const result = resultSchema.safeParse(value);
  if (!result.success) throw malformed();
  return result.data;
}

export class OllamaProvider extends BaseProvider {
  constructor(model: ZenithModel, options?: ProviderOptions) {
    super(model, options);
  }

  protected async *generate(messages: readonly ChatMessage[], params: ChatParams, signal: AbortSignal) {
    const stream = this.model.capabilities.streaming;
    const response = await this.request(appendPath(this.model.providerConfig.baseUrl, "api/chat"), signal, {
      model: this.model.providerConfig.upstreamModel,
      messages,
      stream,
      options: {
        temperature: params.temperature, top_p: params.topP, num_predict: params.maxTokens,
        frequency_penalty: params.frequencyPenalty, presence_penalty: params.presencePenalty,
      },
    });

    if (!stream) {
      const result = decode(await responseJson(response));
      if (!result.done) throw malformed();
      if (result.message?.content) yield result.message.content;
      return;
    }

    for await (const value of ndjsonFrames(response)) {
      const frame = decode(value);
      if (frame.message?.content) yield frame.message.content;
      if (frame.done) return;
    }
    throw malformed();
  }

  protected probe(signal: AbortSignal) {
    return this.probeUrl(appendPath(this.model.providerConfig.baseUrl, "api/tags"), signal);
  }
}
