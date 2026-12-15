import { setTimeout as delay } from "node:timers/promises";
import type { ZenithModel } from "../../../config/models.config.js";

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };
export type ChatParams = ZenithModel["defaultParams"];
export type VerifiedCalculation = { answer: string; tokens: number };
export type ProviderOptions = {
  fetch?: typeof fetch;
  env?: Readonly<NodeJS.ProcessEnv>;
  timeoutMs?: number;
  retryBaseMs?: number;
  onVerifiedCalculation?: (calculation: VerifiedCalculation) => void;
};

type ProviderCode = "UPSTREAM_UNAVAILABLE" | "UPSTREAM_RATE_LIMITED" | "UPSTREAM_TIMEOUT"
  | "UPSTREAM_REJECTED" | "UPSTREAM_MALFORMED" | "PROVIDER_CONFIGURATION";

export class ProviderError extends Error {
  constructor(
    readonly code: ProviderCode,
    message: string,
    readonly retryable = false,
    readonly retryAfterMs?: number,
  ) {
    super(message);
    this.name = "ProviderError";
  }
}

export function malformed(): ProviderError {
  return new ProviderError("UPSTREAM_MALFORMED", "The model sent an incomplete or unreadable response.");
}

function retryAfter(header: string | null): number | undefined {
  if (!header) return undefined;
  const interval = /^\d+$/.test(header) ? Number(header) * 1000 : Date.parse(header) - Date.now();
  return Number.isFinite(interval) ? Math.max(0, Math.min(interval, 30_000)) : undefined;
}

function responseError(response: Response): ProviderError {
  const status = response.status;
  const wait = retryAfter(response.headers.get("retry-after"));
  if (status === 429) return new ProviderError("UPSTREAM_RATE_LIMITED", "The model is busy. Please try again shortly.", true, wait);
  if ([408, 425, 500, 502, 503, 504].includes(status)) {
    return new ProviderError("UPSTREAM_UNAVAILABLE", "The model is having trouble connecting. Please try again.", true, wait);
  }
  return new ProviderError("UPSTREAM_REJECTED", "The model could not accept this request.");
}

export abstract class BaseProvider {
  protected constructor(protected readonly model: ZenithModel, private readonly options: ProviderOptions = {}) {}

  protected abstract generate(messages: readonly ChatMessage[], params: ChatParams, signal: AbortSignal): AsyncGenerator<string>;
  protected abstract probe(signal: AbortSignal): Promise<boolean>;

  protected reportVerifiedCalculation(calculation: VerifiedCalculation) {
    this.options.onVerifiedCalculation?.(calculation);
  }

  async *streamChat(messages: readonly ChatMessage[], params: ChatParams, signal?: AbortSignal): AsyncGenerator<string> {
    for (let attempt = 0; ; attempt++) {
      signal?.throwIfAborted();
      const deadline = AbortSignal.timeout(this.options.timeoutMs ?? 60_000);
      const combined = signal ? AbortSignal.any([signal, deadline]) : deadline;
      let characters = 0;
      try {
        for await (const text of this.generate(messages, params, combined)) {
          combined.throwIfAborted();
          if (!text) continue;
          characters += text.length;
          if (characters > 2_000_000) throw malformed();
          yield text;
        }
        combined.throwIfAborted();
        if (!characters) throw malformed();
        return;
      } catch (error) {
        signal?.throwIfAborted();
        const failure = deadline.aborted
          ? new ProviderError("UPSTREAM_TIMEOUT", "The model took too long to respond. Please try again.", true)
          : error instanceof ProviderError ? error
          : error instanceof TypeError
            ? new ProviderError("UPSTREAM_UNAVAILABLE", "The model is having trouble connecting. Please try again.", true)
            : malformed();
        // A retry after yielding text could duplicate parts of the answer.
        if (characters || !failure.retryable || attempt >= 2) throw failure;
        await delay(Math.max(failure.retryAfterMs ?? 0, (this.options.retryBaseMs ?? 250) * 2 ** attempt), undefined, { signal });
      }
    }
  }

  async chat(messages: readonly ChatMessage[], params: ChatParams): Promise<string> {
    const chunks: string[] = [];
    for await (const chunk of this.streamChat(messages, params)) chunks.push(chunk);
    return chunks.join("");
  }

  async healthCheck(signal?: AbortSignal): Promise<boolean> {
    const deadline = AbortSignal.timeout(Math.min(this.options.timeoutMs ?? 5000, 5000));
    try {
      const combined = signal ? AbortSignal.any([signal, deadline]) : deadline;
      combined.throwIfAborted();
      return await this.probe(combined);
    } catch {
      return false;
    }
  }

  protected async request(url: URL, signal: AbortSignal, body?: unknown): Promise<Response> {
    const headers = new Headers(this.model.providerConfig.headers);
    if (body !== undefined) headers.set("Content-Type", "application/json");
    const name = this.model.providerConfig.apiKeyEnv;
    const key = name && (this.options.env ?? process.env)[name];
    if (key && !headers.has("Authorization")) {
      headers.set("Authorization", `Bearer ${key}`);
    }
    const response = await (this.options.fetch ?? fetch)(url, {
      method: body === undefined ? "GET" : "POST",
      body: body === undefined ? undefined : JSON.stringify(body),
      headers,
      signal,
      redirect: "error",
    });
    if (!response.ok) {
      void response.body?.cancel().catch(() => {});
      throw responseError(response);
    }
    return response;
  }

  protected async probeUrl(url: URL, signal: AbortSignal): Promise<boolean> {
    const response = await this.request(url, signal);
    await response.body?.cancel();
    return true;
  }
}
