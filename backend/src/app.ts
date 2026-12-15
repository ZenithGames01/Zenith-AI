import cors from "cors";
import express, { type Request } from "express";
import helmet from "helmet";
import type { AppConfig } from "./config.js";
import type { ZenithDatabase } from "./db/client.js";
import { createAuth } from "./middleware/auth.js";
import { errorHandler, HttpError, notFound } from "./middleware/errorHandler.js";
import { createRateLimiters } from "./middleware/rateLimit.js";
import { adminRouter } from "./routes/admin.js";
import { authRouter } from "./routes/auth.js";
import { chatRouter } from "./routes/chat.js";
import { conversationsRouter, sharedRouter } from "./routes/conversations.js";
import { modelsRouter } from "./routes/models.js";
import { settingsRouter } from "./routes/settings.js";
import { createChatService } from "./services/chatService.js";
import { createConversations } from "./services/conversationService.js";
import { createMiniMathMemory } from "./services/miniMathMemory.js";
import type { ModelRegistry } from "./services/modelRegistry.js";
import { createModeration } from "./services/moderation.js";
import { createUserSettings } from "./services/userSettings.js";

function allowsOrigin(req: Request, config: AppConfig): boolean {
  const origin = req.get("Origin");
  if (!origin) return true;
  if (config.corsOrigins.has(origin)) return true;
  const host = req.get("Host");
  try {
    return Boolean(host && new URL(`${req.protocol}://${host}`).origin === origin);
  } catch {
    return false;
  }
}

export function createApp(config: AppConfig, db: ZenithDatabase, signingSecret: string, registry: ModelRegistry) {
  const app = express();
  const api = express.Router();
  const auth = createAuth(db, signingSecret);
  const limits = createRateLimiters();
  const conversations = createConversations(db);
  const moderate = createModeration(config.moderationBlocklist);
  const settings = createUserSettings(db);
  const chat = createChatService(conversations, registry, moderate, settings, createMiniMathMemory(db, signingSecret));
  const databaseHealth = db.prepare("SELECT 1");

  app.disable("x-powered-by");
  app.set("trust proxy", config.trustProxyHops);
  app.use(helmet());
  app.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (req.method !== "GET" && req.method !== "HEAD" && !allowsOrigin(req, config)) {
      next(new HttpError(403, "ORIGIN_NOT_ALLOWED", "This request came from an unrecognized website."));
      return;
    }
    next();
  });
  app.use(cors<Request>((req, callback) => {
    callback(null, { origin: allowsOrigin(req, config), credentials: true });
  }));

  api.get("/health", (_req, res) => {
    databaseHealth.get();
    res.json({ status: "ok" });
  });
  api.use(auth.readSession, limits.perIp, limits.perUser, express.json({ limit: "256kb" }));
  api.use("/auth", authRouter(db, config, auth, limits.auth));
  api.use("/admin", adminRouter(db, registry, moderate, limits.modelTest));
  api.use("/models", modelsRouter(registry));
  api.use("/conversations", conversationsRouter(conversations, chat));
  api.use("/shared", sharedRouter(conversations));
  api.use("/settings", settingsRouter(db, settings, conversations));
  api.use("/chat", chatRouter(chat));

  app.use("/api", api);
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
