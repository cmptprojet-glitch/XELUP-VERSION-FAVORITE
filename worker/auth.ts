import { betterAuth } from "better-auth";
import { twoFactor } from "better-auth/plugins/two-factor";
import { waitUntil } from "cloudflare:workers";
import {
  emailState,
  resetPasswordEmail,
  sendEmail,
  signInCodeEmail,
  verifyAddressEmail,
  type EmailEnv,
} from "./email";
import { DERIVED_PASSWORD, hashDerived, verifyDerived } from "./password";

export interface Env extends EmailEnv {
  DB: D1Database;
  FILES: KVNamespace;
  ASSETS: Fetcher;
  /** Absent des aperçus : l'assistant y est donc éteint. */
  AI?: Ai;
  BETTER_AUTH_SECRET: string;
  AI_ENABLED: string;
  AI_DAILY_NEURONS?: string;

  // « Se connecter avec ». Un service s'affiche dès que ses deux clés existent.
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  /** Clé publique du sélecteur de fichiers Google, limitée au site dans la console Google. */
  GOOGLE_PICKER_KEY?: string;
  MICROSOFT_CLIENT_ID?: string;
  MICROSOFT_CLIENT_SECRET?: string;
  APPLE_CLIENT_ID?: string;
  APPLE_CLIENT_SECRET?: string;
  NOTION_CLIENT_ID?: string;
  NOTION_CLIENT_SECRET?: string;

  // Abonnement.
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  STRIPE_PRICE_MONTHLY?: string;
  STRIPE_PRICE_YEARLY?: string;
  /** Utilisé seulement pour les essais en local. */
  STRIPE_API_URL?: string;
}

export const PROVIDERS = ["google", "microsoft", "apple", "notion"] as const;
export type Provider = (typeof PROVIDERS)[number];

const credentials = (env: Env): Record<Provider, [string | undefined, string | undefined]> => ({
  google: [env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET],
  microsoft: [env.MICROSOFT_CLIENT_ID, env.MICROSOFT_CLIENT_SECRET],
  apple: [env.APPLE_CLIENT_ID, env.APPLE_CLIENT_SECRET],
  notion: [env.NOTION_CLIENT_ID, env.NOTION_CLIENT_SECRET],
});

/** Services dont les clés sont enregistrées dans Cloudflare. */
export function readyProviders(env: Env): Provider[] {
  const all = credentials(env);
  return PROVIDERS.filter((p) => all[p].every(Boolean));
}

function socialProviders(env: Env) {
  const all = credentials(env);
  const ready = readyProviders(env);
  const keys = (p: Provider) => ({ clientId: all[p][0]!, clientSecret: all[p][1]! });
  return {
    ...(ready.includes("google") && {
      google: { ...keys("google"), accessType: "offline" as const, prompt: "select_account" as const },
    }),
    ...(ready.includes("microsoft") && {
      microsoft: { ...keys("microsoft"), disableProfilePhoto: true, prompt: "select_account" as const },
    }),
    ...(ready.includes("apple") && { apple: keys("apple") }),
    ...(ready.includes("notion") && { notion: keys("notion") }),
  };
}

function createAuth(env: Env, origin: string) {
  const mail = emailState(env);
  const canEmail = mail !== "off";
  return betterAuth({
    appName: "XELUP",
    baseURL: origin,
    secret: env.BETTER_AUTH_SECRET,
    database: env.DB,
    // Apple répond par un formulaire envoyé depuis son propre site.
    trustedOrigins: readyProviders(env).includes("apple") ? ["https://appleid.apple.com"] : [],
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
    socialProviders: socialProviders(env),
    onAPIError: { errorURL: `${origin}/` },
    account: {
      // Les accès à Drive et Agenda sont chiffrés dans la base.
      encryptOAuthTokens: true,
      accountLinking: {
        enabled: true,
        // Depuis le profil, on peut relier une adresse différente de celle du compte.
        allowDifferentEmails: true,
        // À la connexion, le rattachement automatique exige que les deux adresses soient confirmées.
        requireLocalEmailVerified: true,
        trustedProviders: [],
      },
    },
    session: { expiresIn: 60 * 60 * 24 * 30, updateAge: 60 * 60 * 24 },
    plugins: [
      twoFactor({
        issuer: "XELUP",
        // Le code par e-mail s'active seul dès que les e-mails partent pour tout le monde.
        ...(mail === "on" && {
          otpOptions: {
            period: 10,
            storeOTP: "hashed" as const,
            sendOTP: async ({ user, otp }: { user: { email: string }; otp: string }) => {
              await sendEmail(env, user.email, signInCodeEmail(otp));
            },
          },
        }),
      }),
    ],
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
        "/change-password": { window: 600, max: 10 },
        "/two-factor/send-otp": { window: 600, max: 5 },
        "/two-factor/*": { window: 60, max: 10 },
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
