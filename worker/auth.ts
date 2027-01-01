import { betterAuth } from "better-auth";
import { DERIVED_PASSWORD, hashDerived, verifyDerived } from "./password";

export interface Env {
  DB: D1Database;
  FILES: KVNamespace;
  ASSETS: Fetcher;
  BETTER_AUTH_SECRET: string;
  AI_ENABLED: string;
}

function createAuth(env: Env, origin: string) {
  return betterAuth({
    appName: "XELUP",
    baseURL: origin,
    secret: env.BETTER_AUTH_SECRET,
    database: env.DB,
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 64,
      maxPasswordLength: 64,
      password: {
        hash: async (password) => {
          if (!DERIVED_PASSWORD.test(password)) throw new Error("Empreinte invalide");
          return hashDerived(password);
        },
        verify: ({ hash, password }) => verifyDerived(hash, password),
      },
    },
    session: { expiresIn: 60 * 60 * 24 * 30, updateAge: 60 * 60 * 24 },
    rateLimit: {
      enabled: true,
      storage: "database",
      window: 60,
      max: 60,
      customRules: {
        "/sign-in/email": { window: 60, max: 10 },
        "/sign-up/email": { window: 600, max: 10 },
      },
    },
    advanced: { ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] } },
    telemetry: { enabled: false },
  });
}

let cached: { origin: string; auth: ReturnType<typeof createAuth> } | null = null;

export function getAuth(env: Env, origin: string) {
  if (cached?.origin !== origin) cached = { origin, auth: createAuth(env, origin) };
  return cached.auth;
}
