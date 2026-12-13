import { z } from "zod";
import { errorBody, model, type Model, type ModelParams } from "./contracts";

export const providers = [
  "mock",
  "openai-compatible",
  "ollama",
  "huggingface",
  "custom-http",
] as const;
export const badges = ["Beta", "New", "Pro", "Experimental"] as const;
export const tiers = ["free", "plus", "pro", "admin"] as const;
export const providerNames: Record<(typeof providers)[number], string> = {
  mock: "Mock",
  "openai-compatible": "OpenAI-compatible",
  ollama: "Ollama",
  huggingface: "Hugging Face",
  "custom-http": "Custom HTTP",
};
const mapping = z.object({
  format: z.enum(["json", "sse", "ndjson"]).optional(),
  requestPaths: z.record(z.string(), z.string().nullable()).optional(),
  textPath: z.string().optional(),
  donePath: z.string().optional(),
  errorPath: z.string().optional(),
  healthPath: z.string().optional(),
});
export const adminModel = model.extend({
  provider: z.enum(providers),
  enabled: z.boolean(),
  sortOrder: z.number(),
  systemPrompt: z.string(),
  providerConfig: z.object({
    baseUrl: z.string(),
    upstreamModel: z.string(),
    serverCredentials: z.boolean(),
    customHttp: mapping.optional(),
  }),
});
export type AdminModel = z.infer<typeof adminModel>;
export type AdminModelInput = {
  id: string;
  name: string;
  version: string;
  description?: string;
  provider: AdminModel["provider"];
  accessTier: Model["accessTier"];
  badge?: Model["badge"];
  contextWindow: number;
  sortOrder: number;
  defaultParams: ModelParams;
  systemPrompt: string;
  enabled: boolean;
  providerConfig: {
    baseUrl: string;
    upstreamModel: string;
    customHttp?: z.infer<typeof mapping>;
  };
};
export type AdminModelPatch = Partial<
  Omit<AdminModelInput, "id" | "badge" | "providerConfig">
> & {
  badge?: Model["badge"] | null;
  providerConfig?: Partial<
    Omit<AdminModelInput["providerConfig"], "customHttp">
  > & { customHttp?: z.infer<typeof mapping> | null };
};
export const adminStats = z.object({
  users: z.number(),
  conversations: z.number(),
  messages: z.number(),
  usageByModel: z.array(
    z.object({
      modelId: z.string(),
      name: z.string(),
      messageCount: z.number(),
      inputTokens: z.number(),
      outputTokens: z.number(),
      lastUsedAt: z.string().nullable(),
    }),
  ),
});
export type AdminStats = z.infer<typeof adminStats>;
export const modelTest = z.object({
  modelId: z.string(),
  healthy: z.boolean(),
  probeOk: z.boolean(),
  latencyMs: z.number(),
  error: errorBody.optional(),
});
export type ModelTest = z.infer<typeof modelTest>;
