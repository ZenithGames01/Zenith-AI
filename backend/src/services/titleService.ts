import type { ZenithModel } from "../../../config/models.config.js";
import { createProvider } from "../providers/index.js";
import { titleFromText, titlePrompt } from "../utils/title.js";

export async function generateTitle(model: ZenithModel, firstMessage: string): Promise<string> {
  const fallback = titleFromText(firstMessage) || "Conversation";
  const provider = createProvider(model, { timeoutMs: 3000 });
  const deadline = AbortSignal.timeout(3000);
  let result = "";
  try {
    for await (const chunk of provider.streamChat([
      { role: "system", content: titlePrompt },
      { role: "user", content: firstMessage.slice(0, 1200) },
    ], { ...model.defaultParams, temperature: 0, maxTokens: Math.min(24, model.contextWindow) }, deadline)) {
      result += chunk;
      if (result.length > 180) break;
    }
  } catch {
    return fallback;
  }
  return titleFromText(result) || fallback;
}
