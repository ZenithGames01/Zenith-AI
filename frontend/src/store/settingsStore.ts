import { create } from "zustand";
import { persist } from "zustand/middleware";
import { z } from "zod";
import {
  parameterOverrides,
  type Model,
  type ModelParams,
} from "../lib/contracts";

const theme = z.enum(["system", "light", "dark"]);
const accent = z.enum(["zenith", "blue", "violet", "teal"]);
const fontSize = z.enum(["small", "medium", "large"]);
const preferences = z.object({
  theme: theme.default("system"),
  accent: accent.default("zenith"),
  fontSize: fontSize.default("medium"),
  modelParams: z
    .record(
      z.string().regex(/^[a-z0-9]+(?:[.-][a-z0-9]+)*$/),
      parameterOverrides,
    )
    .default({}),
});

type Preferences = z.infer<typeof preferences>;
type Settings = Preferences & {
  setTheme: (value: Preferences["theme"]) => void;
  setAccent: (value: Preferences["accent"]) => void;
  setFontSize: (value: Preferences["fontSize"]) => void;
  setModelParams: (model: Model, values: Partial<ModelParams>) => void;
};

export const useSettingsStore = create<Settings>()(
  persist(
    (set) => ({
      ...preferences.parse({}),
      setTheme: (value) => set({ theme: value }),
      setAccent: (value) => set({ accent: value }),
      setFontSize: (value) => set({ fontSize: value }),
      setModelParams(model, values) {
        const result = parameterOverrides.safeParse(values);
        if (!result.success) return;
        const params = result.data;
        if (params.maxTokens !== undefined)
          params.maxTokens = Math.min(
            params.maxTokens,
            model.contextWindow,
            131_072,
          );
        set((state) => ({
          modelParams: { ...state.modelParams, [model.id]: params },
        }));
      },
    }),
    {
      name: "zenith-chat-preferences",
      partialize: ({ theme, accent, fontSize, modelParams }) => ({
        theme,
        accent,
        fontSize,
        modelParams,
      }),
      merge(persisted, current) {
        const result = preferences.safeParse(persisted);
        return result.success ? { ...current, ...result.data } : current;
      },
    },
  ),
);
