import { Router, type RequestHandler } from "express";
import { z } from "zod";
import type { ZenithModel } from "../../../config/models.config.js";
import type { ZenithDatabase } from "../db/client.js";
import { requireAdmin } from "../middleware/auth.js";
import { HttpError } from "../middleware/errorHandler.js";
import { parseBody } from "../middleware/validate.js";
import { ProviderError } from "../providers/base.js";
import { createProvider } from "../providers/index.js";
import { publicModel, type ModelRegistry } from "../services/modelRegistry.js";
import { createModelSchema, modelId, patchModelSchema } from "../services/modelSchema.js";
import type { createModeration } from "../services/moderation.js";

const testInput = z.strictObject({ message: z.string().trim().min(1).max(2000).optional() }).optional();
const defaultTestMessage = "Say hello in one short sentence.";

type Usage = {
  modelId: string;
  messageCount: number;
  inputTokens: number;
  outputTokens: number;
  lastUsedAt: string | null;
};

function editView(model: ZenithModel) {
  const { baseUrl, upstreamModel, customHttp, apiKeyEnv, headers } = model.providerConfig;
  return {
    ...publicModel(model),
    enabled: model.enabled,
    sortOrder: model.sortOrder,
    systemPrompt: model.systemPrompt,
    provider: model.provider,
    providerConfig: { baseUrl, upstreamModel, customHttp, serverCredentials: Boolean(apiKeyEnv || Object.keys(headers ?? {}).length) },
  };
}

function pathModelId(value: unknown): string {
  const id = modelId.safeParse(value);
  if (!id.success) throw new HttpError(404, "MODEL_NOT_FOUND", "We couldn't find that model.");
  return id.data;
}

export function adminRouter(
  db: ZenithDatabase,
  registry: ModelRegistry,
  moderate: ReturnType<typeof createModeration>,
  limitTests: RequestHandler,
) {
  const router = Router();
  router.use(requireAdmin);

  const totals = db.prepare<[], { users: number; conversations: number; messages: number }>(`
    SELECT (SELECT count(*) FROM users) AS users,
      (SELECT count(*) FROM conversations) AS conversations,
      (SELECT count(*) FROM messages) AS messages
  `);
  const usage = db.prepare<[], Usage>(`
    SELECT model_id AS modelId, count(*) AS messageCount,
      coalesce(sum(input_tokens), 0) AS inputTokens, coalesce(sum(output_tokens), 0) AS outputTokens,
      max(created_at) AS lastUsedAt
    FROM usage_logs GROUP BY model_id
  `);
  const statistics = db.transaction(() => {
    const names = new Map(registry.listAll().map((model) => [model.id, model.name]));
    const rows = new Map(usage.all().map((entry) => [entry.modelId, entry]));
    const ids = new Set([...names.keys(), ...rows.keys()]);
    const usageByModel = [...ids].map((id) => ({
      name: names.get(id) ?? id,
      ...(rows.get(id) ?? { modelId: id, messageCount: 0, inputTokens: 0, outputTokens: 0, lastUsedAt: null }),
    }));
    return { ...totals.get(), usageByModel };
  });

  router.get("/models", (_req, res) => {
    res.json({ models: registry.listAll().map(editView) });
  });
  router.post("/models", (req, res) => {
    const body = parseBody(createModelSchema, req.body);
    res.status(201).json({ model: editView(registry.create(body.id, body)) });
  });
  router.patch("/models/:id", (req, res) => {
    const body = parseBody(patchModelSchema, req.body);
    res.json({ model: editView(registry.patch(pathModelId(req.params.id), body)) });
  });
  router.delete("/models/:id", (req, res) => {
    registry.remove(pathModelId(req.params.id));
    res.status(204).end();
  });
  router.post("/models/:id/test", limitTests, async (req, res) => {
    const id = pathModelId(req.params.id);
    const model = registry.get(id);
    if (!model) throw new HttpError(404, "MODEL_NOT_FOUND", "We couldn't find that model.");
    const message = parseBody(testInput, req.body)?.message ?? defaultTestMessage;
    const connection = new AbortController();
    const disconnect = () => connection.abort();
    res.once("close", disconnect);
    const deadline = AbortSignal.timeout(8000);
    const signal = AbortSignal.any([connection.signal, deadline]);
    try {
      await moderate(message, connection.signal);
      if (connection.signal.aborted) return;
      const provider = createProvider(model, { timeoutMs: 3500 });
      const probe = provider.healthCheck(signal);
      const started = performance.now();
      let error: { code: string; message: string } | undefined;
      try {
        let length = 0;
        for await (const chunk of provider.streamChat([
          { role: "system", content: model.systemPrompt }, { role: "user", content: message },
        ], { ...model.defaultParams, maxTokens: Math.min(32, model.defaultParams.maxTokens) }, signal)) {
          length += chunk.length;
          if (length >= 1000) break;
        }
      } catch (failure) {
        error = failure instanceof ProviderError ? { code: failure.code, message: failure.message }
          : deadline.aborted ? { code: "UPSTREAM_TIMEOUT", message: "The test took too long to complete." }
          : { code: "MODEL_TEST_FAILED", message: "The selected model could not answer the test message." };
      }
      const latencyMs = Math.round(performance.now() - started);
      const probeOk = await probe;
      if (!connection.signal.aborted) res.json({ modelId: id, healthy: !error, probeOk, latencyMs, ...(error && { error }) });
    } catch (error) {
      if (!connection.signal.aborted) throw error;
    } finally {
      res.removeListener("close", disconnect);
    }
  });
  router.get("/stats", (_req, res) => {
    res.json(statistics());
  });

  return router;
}
