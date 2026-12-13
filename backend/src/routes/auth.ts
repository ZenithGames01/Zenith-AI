import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import bcrypt from "bcrypt";
import { Router, type RequestHandler } from "express";
import { z } from "zod";
import type { AppConfig } from "../config.js";
import type { ZenithDatabase } from "../db/client.js";
import { currentUser, requireAuth, type createAuth, type User } from "../middleware/auth.js";
import { HttpError } from "../middleware/errorHandler.js";
import { parseBody } from "../middleware/validate.js";

const rounds = 12;
const password = z.string().min(1).refine((value) => Buffer.byteLength(value, "utf8") <= 72, {
  message: "Use a shorter password (72 UTF-8 bytes maximum).",
});
const login = z.strictObject({
  email: z.string().trim().max(254).pipe(z.email()).transform((email) => email.toLowerCase()),
  password,
});
const registration = login.extend({
  name: z.string().trim().min(1).max(80).regex(/^[^\p{Cc}]+$/u, "Use a name without control characters."),
  password: password.refine((value) => [...value].length >= 8, "Use at least eight characters."),
});
const logout = z.strictObject({}).optional();
const selectUser = "SELECT id, email, name, role, tier, created_at AS createdAt FROM users";

function matchesToken(supplied: string | undefined, expected: string | undefined): boolean {
  if (!supplied || !expected) return false;
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(supplied), digest(expected));
}

export function authRouter(
  db: ZenithDatabase,
  config: AppConfig,
  auth: ReturnType<typeof createAuth>,
  authLimit: RequestHandler,
): Router {
  const router = Router();
  const findPublicUser = db.prepare<[string], User>(`${selectUser} WHERE id = ?`);
  const findLoginUser = db.prepare<[string], User & { passwordHash: string }>(`
    SELECT id, email, name, role, tier, created_at AS createdAt, password_hash AS passwordHash
    FROM users WHERE email = ?
  `);
  const hasUser = db.prepare<[], { found: number }>("SELECT 1 AS found FROM users LIMIT 1");
  const createUser = db.prepare<[string, string, string, string, User["role"], User["tier"]]>(`
    INSERT INTO users (id, email, name, password_hash, role, tier) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(email) DO NOTHING
  `);
  const createSettings = db.prepare<[string]>("INSERT INTO settings (user_id) VALUES (?)");
  const dummyHash = bcrypt.hashSync(randomUUID(), rounds);

  const register = db.transaction((body: z.output<typeof registration>, hash: string, isReserved: boolean) => {
    const id = randomUUID();
    const admin = !hasUser.get() || isReserved;
    const result = createUser.run(id, body.email, body.name, hash, admin ? "admin" : "user", admin ? "admin" : "free");
    if (!result.changes) {
      throw new HttpError(409, "EMAIL_IN_USE", "An account already uses this email. Please sign in.");
    }
    createSettings.run(id);
    const user = findPublicUser.get(id);
    if (!user) throw new Error("The newly registered account could not be read.");
    return user;
  });

  router.post("/register", authLimit, async (req, res) => {
    const body = parseBody(registration, req.body);
    const isReserved = Boolean(config.adminEmail && config.adminEmail === body.email);
    if (isReserved && !matchesToken(req.get("X-Admin-Registration-Token"), config.adminRegistrationToken)) {
      throw new HttpError(403, "ADMIN_TOKEN_REQUIRED", "This email requires an administrator registration token.");
    }

    const hash = await bcrypt.hash(body.password, rounds);
    const user = register.immediate(body, hash, isReserved);
    auth.startSession(req, res, user);
    res.status(201).json({ user });
  });

  router.post("/login", authLimit, async (req, res) => {
    const body = parseBody(login, req.body);
    const account = findLoginUser.get(body.email);
    const matches = await bcrypt.compare(body.password, account?.passwordHash ?? dummyHash);
    if (!account || !matches) {
      throw new HttpError(401, "INVALID_CREDENTIALS", "That email and password didn't match.");
    }
    const { passwordHash: _passwordHash, ...user } = account;
    auth.startSession(req, res, user);
    res.json({ user });
  });

  router.get("/me", requireAuth, (req, res) => {
    res.json({ user: currentUser(req) });
  });

  router.post("/logout", (req, res) => {
    parseBody(logout, req.body);
    auth.endSession(req, res);
    res.status(204).end();
  });

  return router;
}
