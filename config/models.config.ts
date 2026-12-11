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
    id: "zenith-core-0-5",
    name: "Core 0.5",
    version: "0.5",
    badge: "Experimental",
    description: "Everyday questions and intermediate reasoning.",
    provider: "mock",
    providerConfig: { baseUrl: "", upstreamModel: "zenith-core-0-5" },
    systemPrompt: "You are Core 0.5 by Zenith AI. Be helpful, honest, and respectful. Avoid profanity.",
    defaultParams: { temperature: 0.7, topP: 0.95, maxTokens: 512 },
    capabilities: { ...textChatCapabilities },
    contextWindow: 4096,
    accessTier: "free",
    enabled: false,
    sortOrder: 20,
  },
  {
    id: "zenith-pro-0-5",
    name: "Pro 0.5",
    version: "0.5",
    badge: "Experimental",
    description: "Research, planning, and detailed reasoning.",
    provider: "mock",
    providerConfig: { baseUrl: "", upstreamModel: "zenith-pro-0-5" },
    systemPrompt: "You are Pro 0.5 by Zenith AI. Be helpful, honest, and respectful. Avoid profanity.",
    defaultParams: { temperature: 0.7, topP: 0.95, maxTokens: 512 },
    capabilities: { ...textChatCapabilities },
    contextWindow: 4096,
    accessTier: "free",
    enabled: false,
    sortOrder: 30,
  },
  {
    id: "zenith-exotic-1-0",
    name: "Exotic 1.0",
    version: "1.0",
    badge: "Experimental",
    description: "Complex questions, academic topics, and research.",
    provider: "mock",
    providerConfig: { baseUrl: "", upstreamModel: "zenith-exotic-1-0" },
    systemPrompt: "You are Exotic 1.0 by Zenith AI. Be helpful, honest, and respectful. Avoid profanity.",
    defaultParams: { temperature: 0.7, topP: 0.95, maxTokens: 512 },
    capabilities: { ...textChatCapabilities },
    contextWindow: 4096,
    accessTier: "free",
    enabled: false,
    sortOrder: 40,
  },
  {
    id: "zenith-stratos-1-1",
    name: "Stratos 1.1",
    version: "1.1",
    badge: "Experimental",
    description: "Complex questions and detailed answers.",
    provider: "mock",
    providerConfig: { baseUrl: "", upstreamModel: "zenith-stratos-1-1" },
    systemPrompt: "You are Stratos 1.1 by Zenith AI. Be helpful, honest, and respectful. Avoid profanity.",
    defaultParams: { temperature: 0.7, topP: 0.95, maxTokens: 512 },
    capabilities: { ...textChatCapabilities },
    contextWindow: 4096,
    accessTier: "free",
    enabled: false,
    sortOrder: 50,
  },
  {
    id: "zenith-code-0-5",
    name: "Code 0.5",
    version: "0.5",
    badge: "Experimental",
    description: "Fast coding help and explanations.",
    provider: "mock",
    providerConfig: { baseUrl: "", upstreamModel: "zenith-code-0-5" },
    systemPrompt: "You are Code 0.5 by Zenith AI. Be helpful, honest, and respectful. Avoid profanity.",
    defaultParams: { temperature: 0.7, topP: 0.95, maxTokens: 512 },
    capabilities: { ...textChatCapabilities },
    contextWindow: 4096,
    accessTier: "free",
    enabled: false,
    sortOrder: 60,
  },
  {
    id: "zenith-matrix-1-0",
    name: "Matrix 1.0",
    version: "1.0",
    badge: "Experimental",
    description: "Coding, project planning, and software problems.",
    provider: "mock",
    providerConfig: { baseUrl: "", upstreamModel: "zenith-matrix-1-0" },
    systemPrompt: "You are Matrix 1.0 by Zenith AI. Be helpful, honest, and respectful. Avoid profanity.",
    defaultParams: { temperature: 0.7, topP: 0.95, maxTokens: 512 },
    capabilities: { ...textChatCapabilities },
    contextWindow: 4096,
    accessTier: "free",
    enabled: false,
    sortOrder: 70,
  },
  {
    id: "zenith-orbit-1-1",
    name: "Orbit 1.1",
    version: "1.1",
    badge: "Experimental",
    description: "Coding, software planning, and complex responses.",
    provider: "mock",
    providerConfig: { baseUrl: "", upstreamModel: "zenith-orbit-1-1" },
    systemPrompt: "You are Orbit 1.1 by Zenith AI. Be helpful, honest, and respectful. Avoid profanity.",
    defaultParams: { temperature: 0.7, topP: 0.95, maxTokens: 512 },
    capabilities: { ...textChatCapabilities },
    contextWindow: 4096,
    accessTier: "free",
    enabled: false,
    sortOrder: 80,
  },
  {
    id: "zenith-hyperion-1-6",
    name: "Hyperion 1.6",
    version: "1.6",
    badge: "Experimental",
    description: "Coding, software projects, and technical research.",
    provider: "mock",
    providerConfig: { baseUrl: "", upstreamModel: "zenith-hyperion-1-6" },
    systemPrompt: "You are Hyperion 1.6 by Zenith AI. Be helpful, honest, and respectful. Avoid profanity.",
    defaultParams: { temperature: 0.7, topP: 0.95, maxTokens: 512 },
    capabilities: { ...textChatCapabilities },
    contextWindow: 4096,
    accessTier: "free",
    enabled: false,
    sortOrder: 90,
  },
  {
    id: "zenith-pixma-0-5",
    name: "Pixma 0.5 Beta",
    version: "0.5",
    badge: "Beta",
    description: "Fast image generation.",
    provider: "mock",
    providerConfig: { baseUrl: "", upstreamModel: "zenith-pixma-0-5" },
    systemPrompt: "You are Pixma 0.5 by Zenith AI. Be helpful, honest, and respectful. Avoid profanity.",
    defaultParams: { temperature: 0.7, topP: 0.95, maxTokens: 512 },
    capabilities: { ...textChatCapabilities },
    contextWindow: 4096,
    accessTier: "free",
    enabled: false,
    sortOrder: 100,
  },
  {
    id: "zenith-vectra-0-5",
    name: "Vectra 0.5 Beta",
    version: "0.5",
    badge: "Beta",
    description: "Single image generation.",
    provider: "mock",
    providerConfig: { baseUrl: "", upstreamModel: "zenith-vectra-0-5" },
    systemPrompt: "You are Vectra 0.5 by Zenith AI. Be helpful, honest, and respectful. Avoid profanity.",
    defaultParams: { temperature: 0.7, topP: 0.95, maxTokens: 512 },
    capabilities: { ...textChatCapabilities },
    contextWindow: 4096,
    accessTier: "free",
    enabled: false,
    sortOrder: 110,
  },
  {
    id: "zenith-chroma-1-0",
    name: "Chroma 1.0",
    version: "1.0",
    badge: "Experimental",
    description: "Detailed image generation.",
    provider: "mock",
    providerConfig: { baseUrl: "", upstreamModel: "zenith-chroma-1-0" },
    systemPrompt: "You are Chroma 1.0 by Zenith AI. Be helpful, honest, and respectful. Avoid profanity.",
    defaultParams: { temperature: 0.7, topP: 0.95, maxTokens: 512 },
    capabilities: { ...textChatCapabilities },
    contextWindow: 4096,
    accessTier: "free",
    enabled: false,
    sortOrder: 120,
  },
  {
    id: "zenith-sovereign-1-5",
    name: "Sovereign 1.5",
    version: "1.5",
    badge: "Experimental",
    description: "Video generation from text or images.",
    provider: "mock",
    providerConfig: { baseUrl: "", upstreamModel: "zenith-sovereign-1-5" },
    systemPrompt: "You are Sovereign 1.5 by Zenith AI. Be helpful, honest, and respectful. Avoid profanity.",
    defaultParams: { temperature: 0.7, topP: 0.95, maxTokens: 512 },
    capabilities: { ...textChatCapabilities },
    contextWindow: 4096,
    accessTier: "free",
    enabled: false,
    sortOrder: 130,
  },
  {
    id: "zenith-helios-0-5",
    name: "Helios 0.5 Beta",
    version: "0.5",
    badge: "Beta",
    description: "Web search and research.",
    provider: "mock",
    providerConfig: { baseUrl: "", upstreamModel: "zenith-helios-0-5" },
    systemPrompt: "You are Helios 0.5 by Zenith AI. Be helpful, honest, and respectful. Avoid profanity.",
    defaultParams: { temperature: 0.7, topP: 0.95, maxTokens: 512 },
    capabilities: { ...textChatCapabilities },
    contextWindow: 4096,
    accessTier: "free",
    enabled: false,
    sortOrder: 140,
  },
  {
    id: "zenith-nova-1-1",
    name: "Nova 1.1",
    version: "1.1",
    badge: "Experimental",
    description: "Research and academic questions.",
    provider: "mock",
    providerConfig: { baseUrl: "", upstreamModel: "zenith-nova-1-1" },
    systemPrompt: "You are Nova 1.1 by Zenith AI. Be helpful, honest, and respectful. Avoid profanity.",
    defaultParams: { temperature: 0.7, topP: 0.95, maxTokens: 512 },
    capabilities: { ...textChatCapabilities },
    contextWindow: 4096,
    accessTier: "admin",
    enabled: false,
    sortOrder: 150,
  },
  {
    id: "zenith-artemis-1-2",
    name: "Artemis 1.2",
    version: "1.2",
    badge: "Experimental",
    description: "Research, strategy, and planning.",
    provider: "mock",
    providerConfig: { baseUrl: "", upstreamModel: "zenith-artemis-1-2" },
    systemPrompt: "You are Artemis 1.2 by Zenith AI. Be helpful, honest, and respectful. Avoid profanity.",
    defaultParams: { temperature: 0.7, topP: 0.95, maxTokens: 512 },
    capabilities: { ...textChatCapabilities },
    contextWindow: 4096,
    accessTier: "admin",
    enabled: false,
    sortOrder: 160,
  },
  {
    id: "zenith-apollo-1-2",
    name: "Apollo 1.2",
    version: "1.2",
    badge: "Experimental",
    description: "Research, planning, and detailed responses.",
    provider: "mock",
    providerConfig: { baseUrl: "", upstreamModel: "zenith-apollo-1-2" },
    systemPrompt: "You are Apollo 1.2 by Zenith AI. Be helpful, honest, and respectful. Avoid profanity.",
    defaultParams: { temperature: 0.7, topP: 0.95, maxTokens: 512 },
    capabilities: { ...textChatCapabilities },
    contextWindow: 4096,
    accessTier: "admin",
    enabled: false,
    sortOrder: 170,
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
