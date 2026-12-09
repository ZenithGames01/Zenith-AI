import { randomBytes, randomUUID } from "node:crypto";
import { linkSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { parse } from "cookie";
import type { CookieOptions, Request, RequestHandler, Response } from "express";
import jwt from "jsonwebtoken";
import type { AppConfig } from "../config.js";
import type { ZenithDatabase } from "../db/client.js";
import { HttpError } from "./errorHandler.js";

const cookieName = "zenith_session";
const lifetime = 7 * 24 * 60 * 60;
const issuer = "zenith-chat";
const audience = "zenith-web";

export interface User {
  id: string;
  email: string;
  name: string;
  role: "user" | "admin";
  tier: "free" | "plus" | "pro" | "admin";
  createdAt: string;
}

interface Session {
  id: string;
  user: User;
}

declare global {
  namespace Express {
    interface Request {
      session?: Session;
    }
  }
}

export function getSigningSecret(config: AppConfig): string {
  if (config.jwtSecret) return config.jwtSecret;
  const generated = randomBytes(48).toString("base64url");
  if (config.databasePath === ":memory:") return generated;

  const path = config.jwtSecretFile;
  const read = () => {
    const secret = readFileSync(path, "utf8").trim();
    if (secret.length < 32) throw new Error("The saved signing secret must have at least 32 characters.");
    return secret;
  };

  try {
    return read();
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) throw error;
  }

  // Publish the complete file atomically so concurrent startups use the same key.
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const temporary = `${path}.${randomUUID()}.tmp`;
  writeFileSync(temporary, generated, { mode: 0o600, flag: "wx" });
  try {
    linkSync(temporary, path);
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === "EEXIST")) throw error;
  } finally {
    rmSync(temporary, { force: true });
  }
  return read();
}

function cookieOptions(req: Request): CookieOptions {
  return { httpOnly: true, sameSite: "lax", secure: req.secure, path: "/api" };
}

export function createAuth(db: ZenithDatabase, signingSecret: string) {
  const lookup = db.prepare<[string, string, number], User>(`
    SELECT users.id, users.email, users.name, users.role, users.tier, users.created_at AS createdAt
    FROM auth_sessions JOIN users ON users.id = auth_sessions.user_id
    WHERE auth_sessions.id = ? AND users.id = ? AND auth_sessions.expires_at > ?
  `);
  const insert = db.prepare<[string, string, number]>(
    "INSERT INTO auth_sessions (id, user_id, expires_at) VALUES (?, ?, ?)",
  );
  const purge = db.prepare<[number]>("DELETE FROM auth_sessions WHERE expires_at <= ?");
  const remove = db.prepare<[string]>("DELETE FROM auth_sessions WHERE id = ?");
  const save = db.transaction((id: string, userId: string, now: number) => {
    purge.run(now);
    insert.run(id, userId, now + lifetime);
  });

  const readSession: RequestHandler = (req, _res, next) => {
    const token = req.headers.cookie && parse(req.headers.cookie)[cookieName];
    if (!token) return next();

    let claims: string | jwt.JwtPayload;
    try {
      claims = jwt.verify(token, signingSecret, { algorithms: ["HS256"], issuer, audience });
    } catch {
      return next();
    }
    if (typeof claims === "string" || !claims.jti || !claims.sub) return next();

    const user = lookup.get(claims.jti, claims.sub, Math.floor(Date.now() / 1000));
    if (user) req.session = { id: claims.jti, user };
    next();
  };

  return {
    readSession,
    startSession(req: Request, res: Response, user: User) {
      const id = randomUUID();
      const token = jwt.sign({}, signingSecret, {
        algorithm: "HS256", issuer, audience, subject: user.id, jwtid: id, expiresIn: lifetime,
      });
      save.immediate(id, user.id, Math.floor(Date.now() / 1000));
      res.cookie(cookieName, token, { ...cookieOptions(req), maxAge: lifetime * 1000 });
    },
    endSession(req: Request, res: Response) {
      if (req.session) remove.run(req.session.id);
      res.clearCookie(cookieName, cookieOptions(req));
    },
  };
}

export function currentUser(req: Request): User {
  if (!req.session) throw new HttpError(401, "AUTH_REQUIRED", "Please sign in to continue.");
  return req.session.user;
}

export const requireAuth: RequestHandler = (req, _res, next) => {
  currentUser(req);
  next();
};

export const requireAdmin: RequestHandler = (req, _res, next) => {
  if (currentUser(req).role !== "admin") {
    throw new HttpError(403, "ADMIN_REQUIRED", "This page is available to administrators.");
  }
  next();
};
