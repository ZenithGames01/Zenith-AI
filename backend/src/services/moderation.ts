import { HttpError } from "../middleware/errorHandler.js";

export type ModerationResult = { allowed: true } | { allowed: false };
export type ModerationHook = (input: string, signal?: AbortSignal) => ModerationResult | Promise<ModerationResult>;

const normalize = (value: string) => value.normalize("NFKC").toLowerCase().replace(/\s+/gu, " ").trim();

export function blocklistModeration(blocklist: string): ModerationHook {
  const patterns = [...new Set(blocklist.split(",").map(normalize).filter(Boolean))].map((term) => {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(?:^|[^\\p{L}\\p{N}\\p{M}])${escaped}(?:$|[^\\p{L}\\p{N}\\p{M}])`, "u");
  });
  return (input) => {
    const text = normalize(input);
    return patterns.some((pattern) => pattern.test(text)) ? { allowed: false } : { allowed: true };
  };
}

export function createModeration(blocklist: string, additional?: ModerationHook) {
  const checkBlocklist = blocklistModeration(blocklist);
  return async (input: string, signal?: AbortSignal): Promise<void> => {
    signal?.throwIfAborted();
    const blocked = () => new HttpError(422, "INPUT_BLOCKED", "Please rephrase your message and try again.");
    if (!(await checkBlocklist(input, signal)).allowed) throw blocked();
    if (additional) {
      const result = await additional(input, signal);
      signal?.throwIfAborted();
      if (!result.allowed) throw blocked();
    }
  };
}
