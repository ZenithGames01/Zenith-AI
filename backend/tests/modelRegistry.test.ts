import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { expect, test, vi } from "vitest";
import { models } from "../../config/models.config.js";
import { modelReleasePhases } from "../src/config.js";
import { openDatabase } from "../src/db/client.js";
import { createModelRegistry } from "../src/services/modelRegistry.js";
import { createModeration } from "../src/services/moderation.js";

const launchId = "zenith-mini-0.5-beta";

async function registryFixture(run: (db: ReturnType<typeof openDatabase>, source: URL) => Promise<void>) {
  const directory = await mkdtemp(join(tmpdir(), "zenith-models-"));
  const db = openDatabase(":memory:");
  const source = pathToFileURL(join(directory, "models.mjs"));
  try {
    await writeFile(source, `export const models = ${JSON.stringify(models)};`);
    await run(db, source);
  } finally {
    db.close();
    await rm(directory, { recursive: true, force: true });
  }
}

test("filters by tier and combines model overrides without exposing provider settings", async () => {
  await registryFixture(async (db, source) => {
    const registry = await createModelRegistry(db, { source });
    try {
      const patch = db.prepare("INSERT INTO model_overrides (model_id, definition, deleted) VALUES (?, ?, ?)");
      patch.run(launchId, JSON.stringify({ defaultParams: { temperature: 0.2 } }), 0);
      patch.run("zenith-pro-preview", JSON.stringify({ enabled: true }), 0);
      patch.run("zenith-mini-1.0", "{}", 1);
      expect(registry.listForTier("free")).toEqual([expect.objectContaining({
        id: launchId,
        defaultParams: { temperature: 0.2, topP: 0.95, maxTokens: 512 },
      })]);
      const publicEntry = registry.listForTier("free")[0];
      expect(publicEntry).not.toHaveProperty("providerConfig");
      expect(publicEntry).not.toHaveProperty("systemPrompt");
      expect(registry.getForTier("zenith-pro-preview", "pro")).toBeUndefined();
      expect(registry.getForTier("zenith-pro-preview", "admin")?.provider).toBe("openai-compatible");
      expect(registry.get("zenith-mini-1.0")).toBeUndefined();
    } finally {
      registry.close();
    }
  });
});

test("reveals each 1.x version at its numbered milestone while keeping availability separate", async () => {
  await registryFixture(async (db, source) => {
    const launch = models.find((model) => model.id === launchId)!;
    const updateModels = [3, 4].map((number) => ({
      ...launch, id: `fixture-1-${number}`, version: `1.${number}`,
    }));
    await writeFile(source, `export const models = ${JSON.stringify([...models, ...updateModels])};`);
    const insert = db.prepare("INSERT INTO model_overrides (model_id, definition, deleted) VALUES (?, ?, 0)");
    insert.run("zenith-exotic-1-0", JSON.stringify({ enabled: true, version: "0.5" }));
    insert.run("zenith-artemis-1-2", JSON.stringify({ enabled: true }));

    for (const [index, releasePhase] of modelReleasePhases.entries()) {
      const registry = await createModelRegistry(db, { source, releasePhase });
      try {
        const catalog = registry.catalogForTier("free");
        const visible = new Set(catalog.map(({ id }) => id));
        expect(visible).toEqual(new Set([...models, ...updateModels]
          .filter(({ version, accessTier }) => accessTier !== "admin" &&
            (version === "0.5" || Number(version.split(".")[1]) < index))
          .map(({ id }) => id)));
        expect(catalog.find(({ id }) => id === "zenith-helios-0-5")).toMatchObject({ available: false });
        expect(Boolean(registry.getForTier("zenith-exotic-1-0", "free"))).toBe(index >= 1);
        expect(Boolean(registry.getForTier("zenith-artemis-1-2", "free"))).toBe(index >= 3);
      } finally {
        registry.close();
      }
    }
  });
});

test("blocks unapproved database provider destinations and credential reassignment", async () => {
  await registryFixture(async (db, source) => {
    const insert = db.prepare("INSERT INTO model_overrides (model_id, definition) VALUES (?, ?)");
    insert.run("zenith-pro-preview", JSON.stringify({ providerConfig: { baseUrl: "https://example.test/v1" } }));
    await expect(createModelRegistry(db, { source })).rejects.toThrow(/approved.*origin|origin approved/);
    await expect(createModelRegistry(db, { source, providerOrigins: new Set(["https://example.test"]) }))
      .rejects.toThrow(/credentials configured/);
  });
});

test("validates the source on startup and watches for a valid edit after an invalid save", async () => {
  await registryFixture(async (db, source) => {
    await writeFile(source, "export const models = [{}];");
    await expect(createModelRegistry(db, { source })).rejects.toThrow(/Check models.config.ts/);
    await writeFile(source, `export const models = ${JSON.stringify(models)};`);
    const error = vi.fn();
    const registry = await createModelRegistry(db, { source, watch: true, onReloadError: error });
    try {
      await writeFile(source, "export const models = [{ id: 'incomplete' }];");
      await vi.waitFor(() => expect(error).toHaveBeenCalledWith(expect.stringContaining("Keeping the previous model config")));
      expect(registry.get(launchId)?.name).toBe("Mini 0.5 Beta");
      const edited = models.map((model) => model.id === launchId ? { ...model, name: "Updated Mini" } : model);
      await writeFile(source, `export const models = ${JSON.stringify(edited)};`);
      await vi.waitFor(() => expect(registry.get(launchId)?.name).toBe("Updated Mini"));
    } finally {
      registry.close();
    }
  });
});

test("checks normalized phrases and supports an additional moderation check", async () => {
  const additional = vi.fn((input: string) => ({ allowed: input !== "Needs review" }));
  const moderate = createModeration("block, review this", additional);
  await expect(moderate("A blockchain example")).resolves.toBeUndefined();
  await expect(moderate("Please ＲＥＶＩＥＷ\nTHIS!")).rejects.toMatchObject({ code: "INPUT_BLOCKED" });
  expect(additional).toHaveBeenCalledTimes(1);
  await expect(moderate("Needs review")).rejects.toMatchObject({ code: "INPUT_BLOCKED" });
});
