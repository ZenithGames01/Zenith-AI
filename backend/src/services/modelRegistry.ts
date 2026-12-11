import { unwatchFile, watchFile } from "node:fs";
import { z } from "zod";
import type { ZenithModel } from "../../../config/models.config.js";
import { modelReleasePhases, type ModelReleasePhase } from "../config.js";
import type { ZenithDatabase } from "../db/client.js";
import { HttpError } from "../middleware/errorHandler.js";
import { modelId, zenithModelSchema } from "./modelSchema.js";

const tierRank: Record<ZenithModel["accessTier"], number> = { free: 0, plus: 1, pro: 2, admin: 3 };
const configExtension = import.meta.url.endsWith(".ts") ? "ts" : "js";
const configUrl = new URL(`../../../config/models.config.${configExtension}`, import.meta.url);
const definitionList = z.array(zenithModelSchema).max(200);
let configRevision = 0;

type OverrideRow = { model_id: string; definition: string; deleted: 0 | 1 };
type RegistryOptions = {
  source?: URL;
  watch?: boolean;
  providerOrigins?: ReadonlySet<string>;
  releasePhase?: ModelReleasePhase;
  onReloadError?: (message: string) => void;
};

type TrustedProviders = {
  origins: ReadonlySet<string>;
  definitions: ReadonlyMap<string, ZenithModel>;
};

function validationError(label: string, error: z.ZodError): Error {
  const issues = error.issues.map((issue) => `${issue.path.join(".") || "models"}: ${issue.message}`);
  return new Error(`${label}\n${issues.join("\n")}`);
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
}

const nestedSettings = ["providerConfig", "defaultParams", "capabilities"] as const;
const optionalSettings = ["badge", "tagline", "icon"] as const;

function mergeDefinition(base: object, patch: Record<string, unknown>) {
  const values = base as Record<string, unknown>;
  const merged = { ...values, ...patch };
  for (const field of nestedSettings) {
    const changes = asRecord(patch[field]);
    if (changes) merged[field] = { ...asRecord(values[field]), ...changes };
  }
  return merged;
}

function effectiveDefinition(base: ZenithModel | undefined, patch: Record<string, unknown>, id: string) {
  const result = { ...mergeDefinition(base ?? {}, patch), id } as Record<string, unknown>;
  for (const field of optionalSettings) {
    if (result[field] === null) delete result[field];
  }
  const upstream = asRecord(result.providerConfig);
  if (upstream?.customHttp === null) delete upstream.customHttp;
  return result;
}

function equalHeaders(first: Record<string, string>, second: Record<string, string>): boolean {
  return Object.keys(first).length === Object.keys(second).length
    && Object.entries(first).every(([key, value]) => Object.hasOwn(second, key) && second[key] === value);
}

function verifyOverrideProvider(model: ZenithModel, trusted: TrustedProviders): void {
  if (model.provider === "mock") return;
  const { baseUrl, apiKeyEnv, headers = {} } = model.providerConfig;
  const origin = new URL(baseUrl).origin;
  const configured = [...trusted.definitions.values()].filter((item) =>
    item.provider !== "mock" && new URL(item.providerConfig.baseUrl).origin === origin,
  );
  if (!trusted.origins.has(origin) && !configured.length) {
    throw new HttpError(400, "PROVIDER_ORIGIN_NOT_ALLOWED", `Model override ${model.id} needs a provider origin approved in the config or environment.`);
  }
  // A database override can reuse credentials only for the provider and origin chosen in source config.
  if ((apiKeyEnv || Object.keys(headers).length) && !configured.some((item) =>
    item.provider === model.provider && item.providerConfig.apiKeyEnv === apiKeyEnv
    && equalHeaders(headers, item.providerConfig.headers ?? {}),
  )) {
    throw new HttpError(400, "PROVIDER_CREDENTIAL_BINDING", `Model override ${model.id} needs its provider credentials configured on the server.`);
  }
}

export function publicModel(model: ZenithModel) {
  return {
    id: model.id, name: model.name, version: model.version, badge: model.badge,
    description: model.description, tagline: model.tagline, icon: model.icon,
    capabilities: { ...model.capabilities }, defaultParams: { ...model.defaultParams },
    contextWindow: model.contextWindow, accessTier: model.accessTier,
  };
}

export type PublicModel = ReturnType<typeof publicModel>;
export type ModelRegistry = Awaited<ReturnType<typeof createModelRegistry>>;

export async function createModelRegistry(db: ZenithDatabase, options: RegistryOptions = {}) {
  const source = options.source ?? configUrl;
  const origins = options.providerOrigins ?? new Set<string>();
  const releaseIndex = modelReleasePhases.indexOf(options.releasePhase ?? "beta");
  const overrides = db.prepare<[], OverrideRow>("SELECT model_id, definition, deleted FROM model_overrides");
  const overrideById = db.prepare<[string], OverrideRow>("SELECT model_id, definition, deleted FROM model_overrides WHERE model_id = ?");
  const writeOverride = db.prepare<[string, string, number]>(`
    INSERT INTO model_overrides (model_id, definition, deleted) VALUES (?, ?, ?)
    ON CONFLICT(model_id) DO UPDATE SET definition = excluded.definition, deleted = excluded.deleted,
      updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  `);
  const removeOverride = db.prepare<[string]>("DELETE FROM model_overrides WHERE model_id = ?");
  let closed = false;
  let queue: Promise<unknown> = Promise.resolve();

  async function loadDefinitions(): Promise<ReadonlyMap<string, ZenithModel>> {
    const url = new URL(source);
    url.searchParams.set("revision", String(configRevision++));
    let file: { models?: unknown };
    try {
      file = await import(url.href);
    } catch (error) {
      const detail = error instanceof Error ? error.message.split("\n")[0] : "Unknown error";
      throw new Error(`Unable to load the model config. ${detail}`);
    }
    const result = definitionList.safeParse(file.models);
    if (!result.success) throw validationError("Check models.config.ts.", result.error);
    const definitions = new Map<string, ZenithModel>();
    for (const model of result.data) {
      if (definitions.has(model.id)) throw new Error(`Duplicate model ID in models.config.ts: ${model.id}`);
      definitions.set(model.id, model);
    }
    return definitions;
  }

  function readOverride(row: OverrideRow) {
    const patch = asRecord(JSON.parse(row.definition));
    if (!patch || (Object.hasOwn(patch, "id") && patch.id !== row.model_id)) {
      throw new Error(`Model override ${row.model_id} does not match its stored ID.`);
    }
    return patch;
  }

  function validateOverride(id: string, patch: Record<string, unknown>, definitions: ReadonlyMap<string, ZenithModel>) {
    const result = zenithModelSchema.safeParse(effectiveDefinition(definitions.get(id), patch, id));
    if (!result.success) {
      const message = validationError(`Check model override ${id}.`, result.error).message;
      const details = result.error.issues.map((issue) => ({ field: issue.path.join("."), message: issue.message }));
      throw new HttpError(400, "INVALID_MODEL", message, details);
    }
    verifyOverrideProvider(result.data, { origins, definitions });
    return result.data;
  }

  function effectiveModels(definitions: ReadonlyMap<string, ZenithModel>) {
    const models = new Map(definitions);
    for (const row of overrides.all()) {
      if (!modelId.safeParse(row.model_id).success) throw new Error("A model override has an invalid ID.");
      if (row.deleted) models.delete(row.model_id);
      else models.set(row.model_id, validateOverride(row.model_id, readOverride(row), definitions));
    }
    return models;
  }

  let definitions = await loadDefinitions();
  effectiveModels(definitions);

  function reload() {
    const result = queue.then(async () => {
      if (closed) return;
      const updated = await loadDefinitions();
      if (closed) return;
      effectiveModels(updated);
      definitions = updated;
    });
    queue = result.catch(() => {});
    return result;
  }

  const onChange = () => {
    void reload().catch((error: unknown) => {
      const message = error instanceof Error ? error.message : "Unable to reload the model config.";
      (options.onReloadError ?? console.error)(`Keeping the previous model config. ${message}`);
    });
  };
  if (options.watch) watchFile(source, { interval: 250, persistent: false }, onChange);

  function listAll() {
    return [...effectiveModels(definitions).values()]
      .sort((first, second) => first.sortOrder - second.sortOrder || first.id.localeCompare(second.id))
      .map((model) => structuredClone(model));
  }
  function get(id: string) {
    const model = effectiveModels(definitions).get(id);
    return model && structuredClone(model);
  }
  function missingModel() {
    return new HttpError(404, "MODEL_NOT_FOUND", "We couldn't find that model.");
  }
  const create = db.transaction((id: string, patch: Record<string, unknown>) => {
    if (definitions.has(id) || overrideById.get(id)) {
      throw new HttpError(409, "MODEL_ID_IN_USE", "A model already uses this ID. Choose a different ID.");
    }
    const model = validateOverride(id, patch, definitions);
    writeOverride.run(id, JSON.stringify(patch), 0);
    return model;
  });
  const patch = db.transaction((id: string, changes: Record<string, unknown>) => {
    const row = overrideById.get(id);
    if (row?.deleted || (!row && !definitions.has(id))) throw missingModel();
    const overrides = mergeDefinition(row ? readOverride(row) : {}, changes);
    const model = validateOverride(id, overrides, definitions);
    writeOverride.run(id, JSON.stringify(overrides), 0);
    return model;
  });
  const remove = db.transaction((id: string) => {
    const row = overrideById.get(id);
    if (row?.deleted || (!row && !definitions.has(id))) throw missingModel();
    if (definitions.has(id)) writeOverride.run(id, "{}", 1);
    else removeOverride.run(id);
  });

  function versionReleased(version: string) {
    if (/^0\.5(?: beta)?$/i.test(version)) return true;
    const match = /^1\.([0-9]+)(?: beta)?$/i.exec(version);
    return match !== null && Number(match[1]) + 1 <= releaseIndex;
  }

  function released(model: ZenithModel) {
    const sourceVersion = definitions.get(model.id)?.version ?? model.version;
    return versionReleased(sourceVersion) && versionReleased(model.version);
  }

  function canView(model: ZenithModel, tier: ZenithModel["accessTier"]) {
    return tierRank[tier] >= tierRank[model.accessTier];
  }

  function allows(model: ZenithModel, tier: ZenithModel["accessTier"]) {
    return model.enabled && canView(model, tier) && (model.accessTier === "admin" || released(model));
  }

  return {
    listAll,
    get,
    create: create.immediate,
    patch: patch.immediate,
    remove: remove.immediate,
    listForTier: (tier: ZenithModel["accessTier"]) => listAll().filter((model) => allows(model, tier)).map(publicModel),
    catalogForTier: (tier: ZenithModel["accessTier"]) => listAll()
      .filter((model) => model.accessTier !== "admin" && canView(model, tier) && released(model))
      .map((model) => ({ ...publicModel(model), available: model.enabled })),
    getForTier(id: string, tier: ZenithModel["accessTier"]) {
      const model = get(id);
      return model && allows(model, tier) ? model : undefined;
    },
    reload,
    close() {
      closed = true;
      if (options.watch) unwatchFile(source, onChange);
    },
  };
}
