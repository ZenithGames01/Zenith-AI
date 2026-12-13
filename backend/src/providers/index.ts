import type { ZenithModel } from "../../../config/models.config.js";
import type { BaseProvider, ProviderOptions } from "./base.js";
import { CustomHttpProvider } from "./customHttp.js";
import { HuggingFaceProvider } from "./huggingface.js";
import { MockProvider } from "./mock.js";
import { OllamaProvider } from "./ollama.js";
import { OpenAICompatibleProvider } from "./openaiCompatible.js";

const adapters: Record<ZenithModel["provider"], new (model: ZenithModel, options?: ProviderOptions) => BaseProvider> = {
  "openai-compatible": OpenAICompatibleProvider,
  ollama: OllamaProvider,
  huggingface: HuggingFaceProvider,
  "custom-http": CustomHttpProvider,
  mock: MockProvider,
};

export function createProvider(model: ZenithModel, options?: ProviderOptions): BaseProvider {
  return new adapters[model.provider](model, options);
}
