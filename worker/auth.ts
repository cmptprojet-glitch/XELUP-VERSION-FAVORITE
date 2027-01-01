import { betterAuth } from "better-auth";
import { waitUntil } from "cloudflare:workers";
import { emailState, resetPasswordEmail, sendEmail, verifyAddressEmail, type EmailEnv } from "./email";
import { DERIVED_PASSWORD, hashDerived, verifyDerived } from "./password";

export interface Env extends EmailEnv {
  DB: D1Database;
  FILES: KVNamespace;
  ASSETS: Fetcher;
  BETTER_AUTH_SECRET: string;
  AI_ENABLED: string;
}

function createAuth(env: Env, origin: string) {
  const canEmail = emailState(env) !== "off";
  return betterAuth({
    appName: "XELUP",
    baseURL: origin,
    secret: env.BETTER_AUTH_SECRET,
    database: env.DB,
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 64,
      maxPasswordLength: 64,
      resetPasswordTokenExpiresIn: 3600,
      revokeSessionsOnPasswordReset: true,
      ...(canEmail && {
        sendResetPassword: async ({ user, token }) => {
          await sendEmail(env, user.email, resetPasswordEmail(origin, token, user.email));
        },
      }),
      password: {
        hash: async (password) => {
          if (!DERIVED_PASSWORD.test(password)) throw new Error("Empreinte invalide");
          return hashDerived(password);
        },
        verify: ({ hash, password }) => verifyDerived(hash, password),
      },
    },
    // L'adresse est à confirmer, mais un compte non confirmé reste utilisable.
    ...(canEmail && {
      emailVerification: {
        sendOnSignUp: true,
        expiresIn: 60 * 60 * 24,
        sendVerificationEmail: async ({ user, token }) => {
          await sendEmail(env, user.email, verifyAddressEmail(origin, token));
        },
      },
    }),
    session: { expiresIn: 60 * 60 * 24 * 30, updateAge: 60 * 60 * 24 },
    rateLimit: {
      enabled: true,
      storage: "database",
      window: 60,
      max: 60,
      customRules: {
        "/sign-in/email": { window: 60, max: 10 },
        "/sign-up/email": { window: 600, max: 10 },
        "/request-password-reset": { window: 600, max: 5 },
        "/send-verification-email": { window: 600, max: 5 },
      },
    },
    advanced: {
      ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] },
      // L'e-mail part après la réponse : sa durée ne révèle pas si un compte existe.
      backgroundTasks: { handler: waitUntil },
    },
    telemetry: { enabled: false },
  });
}

let cached: { origin: string; auth: ReturnType<typeof createAuth> } | null = null;

export function getAuth(env: Env, origin: string) {
  if (cached?.origin !== origin) cached = { origin, auth: createAuth(env, origin) };
  return cached.auth;
}
