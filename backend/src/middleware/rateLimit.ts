import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import type { NextFunction, Request, Response } from "express";
import { HttpError } from "./errorHandler.js";

export function createRateLimiters() {
  const options = {
    standardHeaders: "draft-8" as const,
    legacyHeaders: false,
    handler(_req: Request, _res: Response, next: NextFunction) {
      next(new HttpError(429, "RATE_LIMITED", "Please wait a moment and try again."));
    },
  };

  const userKey = (req: Request) => req.session?.user.id ?? ipKeyGenerator(req.ip ?? "");

  return {
    perIp: rateLimit({ ...options, windowMs: 60_000, limit: 180, identifier: "api-ip" }),
    perUser: rateLimit({
      ...options,
      windowMs: 60_000,
      limit: 120,
      identifier: "api-user",
      skip: (req: Request) => !req.session,
      keyGenerator: userKey,
    }),
    modelTest: rateLimit({ ...options, windowMs: 60_000, limit: 10, identifier: "model-test", keyGenerator: userKey }),
    auth: rateLimit({ ...options, windowMs: 15 * 60_000, limit: 20, identifier: "auth-ip" }),
  };
}
