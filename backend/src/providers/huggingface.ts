import { appendPath } from "./http.js";
import { OpenAICompatibleProvider } from "./openaiCompatible.js";

// The HF inference router and chat-enabled Inference Endpoints expose the chat API under /v1.
export class HuggingFaceProvider extends OpenAICompatibleProvider {
  protected override get apiBase(): string {
    const url = new URL(this.model.providerConfig.baseUrl);
    return url.pathname.replace(/\/+$/, "").endsWith("/v1") ? url.href : appendPath(url.href, "v1").href;
  }

  protected override async probe(signal: AbortSignal): Promise<boolean> {
    try {
      return await super.probe(signal);
    } catch {
      signal.throwIfAborted();
      const health = new URL(this.apiBase);
      health.pathname = health.pathname.replace(/\/v1\/?$/, "/health");
      return this.probeUrl(health, signal);
    }
  }
}
