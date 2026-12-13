import { z } from "zod";
import type { ZenithDatabase } from "../db/client.js";

export const instructionSettings = z.strictObject({
  customInstructions: z.string().trim().max(2000).refine(
    (text) => !/[^\P{Cc}\t\r\n]/u.test(text), "Remove control characters from your instructions.",
  ),
});

export function createUserSettings(db: ZenithDatabase) {
  const select = db.prepare<[string], { preferences: string }>("SELECT preferences FROM settings WHERE user_id = ?");
  const upsert = db.prepare<[string, string]>(`
    INSERT INTO settings (user_id, preferences) VALUES (?, json_object('customInstructions', ?))
    ON CONFLICT(user_id) DO UPDATE SET
      preferences = json_patch(settings.preferences, excluded.preferences),
      updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  `);
  function get(userId: string) {
    const row = select.get(userId);
    const stored: { customInstructions?: unknown } = row ? JSON.parse(row.preferences) : {};
    const parsed = instructionSettings.safeParse({ customInstructions: stored.customInstructions ?? "" });
    return parsed.success ? parsed.data : { customInstructions: "" };
  }
  return {
    get,
    save(userId: string, settings: z.output<typeof instructionSettings>) {
      upsert.run(userId, settings.customInstructions);
      return get(userId);
    },
  };
}

export type UserSettings = ReturnType<typeof createUserSettings>;
