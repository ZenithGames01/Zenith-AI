export interface CustomHttpMapping {
  format?: "json" | "sse" | "ndjson";
  requestPaths?: Partial<Record<
    "model" | "messages" | "stream" | "temperature" | "topP" | "maxTokens" | "frequencyPenalty" | "presencePenalty",
    string | null
  >>;
  textPath?: string;
  donePath?: string;
  errorPath?: string;
  healthPath?: string;
}

export interface ZenithModel {
  id: string;
  name: string;
  version: string;
  badge?: "Beta" | "New" | "Pro" | "Experimental";
  description: string;
  tagline?: string;
  provider: "openai-compatible" | "ollama" | "huggingface" | "custom-http" | "mock";
  providerConfig: {
    baseUrl: string;
    apiKeyEnv?: string;
    upstreamModel: string;
    headers?: Record<string, string>;
    customHttp?: CustomHttpMapping;
  };
  systemPrompt: string;
  defaultParams: {
    temperature: number;
    topP: number;
    maxTokens: number;
    frequencyPenalty?: number;
    presencePenalty?: number;
  };
  capabilities: {
    streaming: boolean;
    vision: boolean;
    fileUpload: boolean;
    codeExecution: boolean;
    webSearch: boolean;
    reasoning: boolean;
  };
  contextWindow: number;
  accessTier: "free" | "plus" | "pro" | "admin";
  enabled: boolean;
  sortOrder: number;
  icon?: string;
}

const textChatCapabilities: ZenithModel["capabilities"] = {
  streaming: true,
  vision: false,
  fileUpload: false,
  codeExecution: false,
  webSearch: false,
  reasoning: false,
};

export const models: ZenithModel[] = [
  {
    id: "zenith-mini-0.5-beta",
    name: "Mini 0.5 Beta",
    version: "0.5",
    badge: "Beta",
    description: "Zenith AI's fast, lightweight model for everyday questions, writing, and coding help.",
    tagline: "Reach higher.",
    provider: "mock",
    providerConfig: { baseUrl: "", upstreamModel: "zenith-mini-0.5-beta" },
    // To use an OpenAI-compatible server, replace the two settings above with
    // this block and set the endpoint and model in the backend's environment.
    // provider: "openai-compatible",
    // providerConfig: {
    //   baseUrl: process.env.ZENITH_MINI_BASE_URL ?? "",
    //   apiKeyEnv: "ZENITH_MINI_API_KEY",
    //   upstreamModel: process.env.ZENITH_MINI_UPSTREAM_MODEL ?? "",
    // },
    systemPrompt: [
      "You are Mini 0.5 Beta by Zenith AI.",
      "When asked about your identity, identify yourself as \"Mini 0.5 Beta by Zenith AI\".",
      "Never claim to be another company's model.",
      "Be helpful, honest, and concise by default. Give details when asked.",
      "Admit uncertainty instead of inventing facts. Use clean Markdown.",
      "When relevant, mention that you are an early beta and may make mistakes.",
    ].join(" "),
    defaultParams: { temperature: 0.7, topP: 0.95, maxTokens: 512 },
    capabilities: { ...textChatCapabilities },
    contextWindow: 4096,
    accessTier: "free",
    enabled: true,
    sortOrder: 10,
    icon: "mountain",
  },
  {
    // Run Ollama on a host the backend can reach and pull qwen2.5:0.5b.
    // Set ZENITH_OLLAMA_BASE_URL if needed, then change enabled to true.
    id: "zenith-mini-1.0",
    name: "Zenith Mini 1.0",
    version: "1.0",
    badge: "New",
    description: "A lightweight chat option backed by Ollama.",
    provider: "ollama",
    providerConfig: {
      baseUrl: process.env.ZENITH_OLLAMA_BASE_URL || "http://127.0.0.1:11434",
      upstreamModel: "qwen2.5:0.5b",
    },
    systemPrompt: "You are Zenith Mini 1.0 by Zenith AI. Give clear, accurate answers and explain uncertainty.",
    defaultParams: { temperature: 0.6, topP: 0.9, maxTokens: 512 },
    capabilities: { ...textChatCapabilities },
    contextWindow: 4096,
    accessTier: "free",
    enabled: false,
    sortOrder: 20,
  },
  {
    // Set ZENITH_PRO_BASE_URL to the API base (usually ending in /v1) and
    // ZENITH_PRO_UPSTREAM_MODEL to the served model ID. Set the key if needed,
    // then change enabled to true. This entry is restricted to admins.
    id: "zenith-pro-preview",
    name: "Zenith Pro Preview",
    version: "0.1",
    badge: "Experimental",
    description: "An admin preview for testing a separate inference server.",
    provider: "openai-compatible",
    providerConfig: {
      baseUrl: process.env.ZENITH_PRO_BASE_URL || "http://127.0.0.1:8090/v1",
      apiKeyEnv: "ZENITH_PRO_API_KEY",
      upstreamModel: process.env.ZENITH_PRO_UPSTREAM_MODEL || "Qwen/Qwen2.5-0.5B-Instruct",
    },
    systemPrompt: "You are Zenith Pro Preview by Zenith AI. Give thoughtful answers and state relevant limits.",
    defaultParams: { temperature: 0.5, topP: 0.9, maxTokens: 768 },
    capabilities: { ...textChatCapabilities },
    contextWindow: 8192,
    accessTier: "admin",
    enabled: false,
    sortOrder: 30,
  },
];
