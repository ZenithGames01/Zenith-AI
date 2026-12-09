import { z } from "zod";
import { parseFieldPath, setField } from "../providers/fieldPaths.js";

export const modelId = z.string().min(1).max(80).regex(/^[a-z0-9]+(?:[.-][a-z0-9]+)*$/);
export const accessTier = z.enum(["free", "plus", "pro", "admin"]);
const provider = z.enum(["openai-compatible", "ollama", "huggingface", "custom-http", "mock"]);
const requiredText = (max: number) => z.string().trim().min(1).max(max);

const fieldPath = z.string().superRefine((path, ctx) => {
  try {
    parseFieldPath(path);
  } catch (error) {
    ctx.addIssue({ code: "custom", message: error instanceof Error ? error.message : "Invalid field path." });
  }
});
const requestField = fieldPath.refine((path) => path !== "$" && !path.startsWith("$["), "The request body must be an object.");
const requestPaths = z.strictObject({
  model: requestField.nullable().optional(),
  messages: requestField.nullable().optional(),
  stream: requestField.nullable().optional(),
  temperature: requestField.nullable().optional(),
  topP: requestField.nullable().optional(),
  maxTokens: requestField.nullable().optional(),
  frequencyPenalty: requestField.nullable().optional(),
  presencePenalty: requestField.nullable().optional(),
});

export const defaultRequestPaths = {
  model: "model",
  messages: "messages",
  stream: "stream",
  temperature: "temperature",
  topP: "topP",
  maxTokens: "maxTokens",
  frequencyPenalty: "frequencyPenalty",
  presencePenalty: "presencePenalty",
} as const;

const customHttp = z.strictObject({
  format: z.enum(["json", "sse", "ndjson"]).optional(),
  requestPaths: requestPaths.optional(),
  textPath: fieldPath.optional(),
  donePath: fieldPath.optional(),
  errorPath: fieldPath.optional(),
  healthPath: z.string().regex(/^\/(?!\/)[a-zA-Z0-9._~/-]*$/).optional(),
}).superRefine((mapping, ctx) => {
  const probe = {};
  for (const [name, path] of Object.entries({ ...defaultRequestPaths, ...mapping.requestPaths })) {
    if (path == null) continue;
    try {
      setField(probe, path, true);
    } catch (error) {
      ctx.addIssue({ code: "custom", path: ["requestPaths", name],
        message: error instanceof Error ? error.message : "Invalid request path." });
    }
  }
});

const headerName = z.string().regex(/^[!#$%&'*+.^_`|~0-9a-zA-Z-]+$/).refine((value) =>
  !["host", "content-length", "transfer-encoding", "connection", "upgrade", "proxy-authorization", "cookie"].includes(value.toLowerCase()),
  "This header is managed by the server.",
);
const headerValue = z.string().max(1024).regex(/^[\t\x20-\x7e\x80-\xff]*$/);
export const paramsSchema = z.strictObject({
  temperature: z.number().min(0).max(2),
  topP: z.number().gt(0).max(1),
  maxTokens: z.number().int().positive().max(131_072),
  frequencyPenalty: z.number().min(-2).max(2).optional(),
  presencePenalty: z.number().min(-2).max(2).optional(),
});

const providerConfigSchema = z.strictObject({
  baseUrl: z.string().trim().max(2048),
  apiKeyEnv: z.string().regex(/^[A-Z][A-Z0-9_]{0,127}$/).optional(),
  upstreamModel: requiredText(256),
  headers: z.record(headerName, headerValue).optional(),
  customHttp: customHttp.optional(),
});

const modelDefinition = z.strictObject({
  id: modelId,
  name: requiredText(100),
  version: requiredText(32),
  badge: z.enum(["Beta", "New", "Pro", "Experimental"]).optional(),
  description: requiredText(500),
  tagline: requiredText(100).optional(),
  provider,
  providerConfig: providerConfigSchema,
  systemPrompt: requiredText(20_000),
  defaultParams: paramsSchema,
  capabilities: z.strictObject({
    streaming: z.boolean(), vision: z.boolean(), fileUpload: z.boolean(),
    codeExecution: z.boolean(), webSearch: z.boolean(), reasoning: z.boolean(),
  }),
  contextWindow: z.number().int().positive().max(2_000_000),
  accessTier,
  enabled: z.boolean(),
  sortOrder: z.number().int().min(0).max(100_000),
  icon: z.string().regex(/^[a-z0-9-]{1,40}$/).optional(),
});

const editableProviderConfig = providerConfigSchema.omit({ apiKeyEnv: true, headers: true }).partial();
const emptyCapabilities = { streaming: true, vision: false, fileUpload: false, codeExecution: false, webSearch: false, reasoning: false };

export const createModelSchema = modelDefinition.extend({
  version: modelDefinition.shape.version.default("1.0"),
  description: modelDefinition.shape.description.optional(),
  providerConfig: editableProviderConfig.default({}),
  defaultParams: paramsSchema.partial().default({}),
  capabilities: modelDefinition.shape.capabilities.partial().default({}),
  contextWindow: modelDefinition.shape.contextWindow.default(4096),
  accessTier: accessTier.default("free"),
  enabled: z.boolean().default(false),
  sortOrder: modelDefinition.shape.sortOrder.default(100),
}).transform((model) => ({
  ...model,
  description: model.description ?? `${model.name} model for Zenith Chat.`,
  providerConfig: {
    ...model.providerConfig,
    baseUrl: model.providerConfig.baseUrl ?? "",
    upstreamModel: model.providerConfig.upstreamModel ?? (model.provider === "mock" ? model.id : ""),
  },
  defaultParams: { temperature: 0.7, topP: 0.95, maxTokens: 512, ...model.defaultParams },
  capabilities: { ...emptyCapabilities, ...model.capabilities },
}));

export const patchModelSchema = modelDefinition.omit({ id: true }).partial().extend({
  providerConfig: editableProviderConfig.extend({ customHttp: customHttp.nullable().optional() }).optional(),
  defaultParams: paramsSchema.partial().optional(),
  capabilities: modelDefinition.shape.capabilities.partial().optional(),
  badge: modelDefinition.shape.badge.nullable(),
  tagline: modelDefinition.shape.tagline.nullable(),
  icon: modelDefinition.shape.icon.nullable(),
}).refine((patch) => Object.values(patch).some((value) =>
  value === null || typeof value !== "object" || Object.keys(value).length > 0), "Choose at least one model setting to update.");

export const zenithModelSchema = modelDefinition.superRefine((model, ctx) => {
  if (model.provider !== "mock") {
    const url = URL.parse(model.providerConfig.baseUrl);
    if (!url || !["https:", "http:"].includes(url.protocol) || url.username || url.password || url.hash || url.search) {
      ctx.addIssue({ code: "custom", path: ["providerConfig", "baseUrl"],
        message: "Use an HTTP or HTTPS URL without credentials, query parameters, or a fragment." });
    }
  }
  if (model.provider !== "custom-http" && model.providerConfig.customHttp) {
    ctx.addIssue({ code: "custom", path: ["providerConfig", "customHttp"], message: "Mappings apply to custom HTTP providers." });
  }
  if (model.defaultParams.maxTokens > model.contextWindow) {
    ctx.addIssue({ code: "custom", path: ["defaultParams", "maxTokens"], message: "Use a value within the context window." });
  }
});
