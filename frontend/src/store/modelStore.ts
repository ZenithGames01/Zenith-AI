import { create } from "zustand";
import { api } from "../lib/api";
import type { Model } from "../lib/contracts";
import { readError } from "../lib/errors";

type ModelState = {
  models: Model[];
  selectedModelId: string | null;
  status: "idle" | "loading" | "ready" | "error";
  error: string | null;
  load: (clear?: boolean) => Promise<void>;
  select: (id: string) => void;
};

export const useModelStore = create<ModelState>((set, get) => {
  let controller: AbortController | undefined;
  return {
    models: [],
    selectedModelId: null,
    status: "idle",
    error: null,
    async load(clear = false) {
      controller?.abort();
      const request = new AbortController();
      controller = request;
      const selected = get().selectedModelId;
      set({
        status: "loading",
        error: null,
        ...(clear ? { models: [], selectedModelId: null } : {}),
      });
      try {
        const models = await api.models.list(request.signal);
        if (request.signal.aborted) return;
        const preferred = get().selectedModelId ?? selected;
        const selectedModelId =
          models.find(({ id }) => id === preferred)?.id ??
          models[0]?.id ??
          null;
        set({ models, selectedModelId, status: "ready" });
      } catch (error) {
        if (!request.signal.aborted)
          set({ status: "error", error: readError(error) });
      } finally {
        if (controller === request) controller = undefined;
      }
    },
    select(id) {
      if (get().models.some((model) => model.id === id))
        set({ selectedModelId: id });
    },
  };
});
