import { z } from "zod";
import type { ZenithModel } from "../../../config/models.config.js";
import { BaseProvider, malformed, type ChatMessage, type ChatParams, type ProviderOptions } from "./base.js";
import { appendPath, parseJson, responseJson, sseFrames } from "./http.js";

const message = z.object({ content: z.string().nullish(), refusal: z.string().nullish() });
const completion = z.object({
  error: z.unknown().optional(),
  zenith_calculation: z.unknown().optional(),
  choices: z.array(z.object({
    message: message.optional(),
    delta: message.optional(),
    finish_reason: z.string().nullish(),
  })),
});
const calculation = z.object({ tokens: z.number().int().min(1).max(512) });

function decode(value: unknown) {
  const result = completion.safeParse(value);
  if (!result.success || result.data.error) throw malformed();
  return result.data;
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

  private recordCalculation(marker: unknown, text: string) {
    const verified = calculation.safeParse(marker);
    if (verified.success && text.length <= 256 && /^-?[0-9]/.test(text)) {
      this.reportVerifiedCalculation({ answer: text, tokens: verified.data.tokens });
    }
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
      const payload = decode(await responseJson(response));
      const result = payload.choices[0]?.message;
      const text = result?.content ?? result?.refusal;
      if (text) {
        this.recordCalculation(payload.zenith_calculation, text);
        yield text;
      }
      return;
    }

    for await (const { data, event } of sseFrames(response)) {
      if (event === "error") throw malformed();
      if (data.trim() === "[DONE]") return;
      const payload = decode(parseJson(data));
      const choice = payload.choices[0];
      const text = choice?.delta?.content ?? choice?.delta?.refusal;
      if (text) {
        this.recordCalculation(payload.zenith_calculation, text);
        yield text;
      }
      if (choice?.finish_reason) return;
    }
    throw malformed();
  }

  protected probe(signal: AbortSignal) {
    return this.probeUrl(appendPath(this.apiBase, "models"), signal);
  }
}
