import cors from "cors";
import express, { type Request } from "express";
import helmet from "helmet";
import type { AppConfig } from "./config.js";
import type { ZenithDatabase } from "./db/client.js";
import { createAuth } from "./middleware/auth.js";
import { errorHandler, HttpError, notFound } from "./middleware/errorHandler.js";
import { createRateLimiters } from "./middleware/rateLimit.js";
import { authRouter } from "./routes/auth.js";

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

export function createApp(config: AppConfig, db: ZenithDatabase, signingSecret: string) {
  const app = express();
  const api = express.Router();
  const auth = createAuth(db, signingSecret);
  const limits = createRateLimiters();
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
  api.use(limits.perIp, auth.readSession, limits.perUser, express.json({ limit: "256kb" }));
  api.use("/auth", authRouter(db, config, auth, limits.auth));

  app.use("/api", api);
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
