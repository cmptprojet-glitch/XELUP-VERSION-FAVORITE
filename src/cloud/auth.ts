import { cloudFetch } from "./net.ts";
import type { ServiceId } from "./ServiceLogo.tsx";

export interface CloudUser {
  id: string;
  email: string;
  name: string;
  emailVerified?: boolean;
  twoFactorEnabled?: boolean;
}

/** Empreinte lente calculée ici : le mot de passe ne quitte jamais le navigateur. */
export async function derivePassword(email: string, password: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(password.normalize("NFKC")), "PBKDF2", false, [
    "deriveBits",
  ]);
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: enc.encode(`xelup:${email.trim().toLowerCase()}`),
      iterations: 600_000,
    },
    key,
    256
  );
  return Array.from(new Uint8Array(bits), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Lève une erreur si le serveur est injoignable ; renvoie null si personne n'est connecté. */
export async function getUser(): Promise<CloudUser | null> {
  const res = await cloudFetch("/api/auth/get-session");
  if (!res.ok) throw new Error(`session ${res.status}`);
  const data = (await res.json()) as { user?: CloudUser } | null;
  return data?.user ?? null;
}

type Reply = { user?: CloudUser; code?: string } & Record<string, unknown>;

/** Connexion acceptée, ou deuxième étape à passer. */
export type SignInResult = { user: CloudUser } | { methods: string[] };

const isReply = (value: unknown): value is Reply => Boolean(value && typeof value === "object");

async function send(path: string, body: object): Promise<{ res: Response; data: Reply }> {
  let res: Response;
  try {
    res = await cloudFetch(`/api/auth/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("Pas de connexion internet. Réessaie dans un instant.");
  }
  if (res.status === 429) throw new Error("Trop d'essais. Attends quelques minutes puis réessaie.");
  return { res, data: ((await res.json().catch(() => null)) ?? {}) as Reply };
}

const SERVER_ERROR = "Le serveur n'a pas répondu correctement. Réessaie dans un instant.";

function explain(res: Response, data: Reply): Error {
  const code = String(data.code ?? "");
  if (code.startsWith("USER_ALREADY_EXISTS")) return new Error("Un compte existe déjà avec cet e-mail. Connecte-toi.");
  if (code === "INVALID_EMAIL") return new Error("Cette adresse e-mail n'est pas valide.");
  if (code === "INVALID_PASSWORD") return new Error("Mot de passe incorrect.");
  if (code === "SESSION_NOT_FRESH" || code === "SESSION_OLD")
    return new Error("Par sécurité, déconnecte-toi, reconnecte-toi, puis recommence.");
  if (/CODE|TOTP|OTP/.test(code)) return new Error("Ce code n'est pas bon ou a expiré.");
  if (res.status === 401) return new Error("E-mail ou mot de passe incorrect.");
  return new Error(typeof data.error === "string" ? data.error : SERVER_ERROR);
}

async function post(path: string, body: object): Promise<Reply> {
  const { res, data } = await send(path, body);
  if (!res.ok) throw explain(res, data);
  return data;
}

async function enter(email: string, derived: string): Promise<SignInResult> {
  const data = await post("sign-in/email", { email, password: derived });
  if (data.twoFactorRedirect) return { methods: (data.twoFactorMethods as string[]) ?? ["totp"] };
  if (!data.user) throw new Error(SERVER_ERROR);
  return { user: data.user };
}

export const signIn = async (email: string, password: string) => enter(email, await derivePassword(email, password));

export async function signUp(name: string, email: string, password: string): Promise<SignInResult> {
  const data = await post("sign-up/email", { name, email, password: await derivePassword(email, password) });
  if (!data.user) throw new Error(SERVER_ERROR);
  return { user: data.user };
}

export type CodeMethod = "totp" | "otp" | "backup";

/** Deuxième étape de connexion. */
export async function verifyCode(method: CodeMethod, code: string, trustDevice: boolean): Promise<CloudUser> {
  const clean = method === "backup" ? code.trim() : code.replace(/\D/g, "");
  await post(`two-factor/verify-${method === "backup" ? "backup-code" : method}`, { code: clean, trustDevice });
  const user = await getUser();
  if (!user) throw new Error(SERVER_ERROR);
  return user;
}
export const sendEmailCode = () => post("two-factor/send-otp", {});

// ── Services externes ───────────────────────────────────────────────────

/** Ouvre la page de connexion du service ; on revient ensuite sur XELUP. */
export async function continueWith(provider: ServiceId): Promise<void> {
  const data = await post("sign-in/social", { provider, callbackURL: "/", errorCallbackURL: "/" });
  if (typeof data.url !== "string") throw new Error(SERVER_ERROR);
  location.assign(data.url);
}

export async function linkService(provider: ServiceId, scopes: string[]): Promise<void> {
  const data = await post("link-social", {
    provider,
    scopes,
    callbackURL: `/?relie=${provider}`,
    errorCallbackURL: "/",
    // Sans « consent », Google ne redonne pas toujours l'accès durable à l'agenda.
    ...(provider === "google" && { additionalParams: { prompt: "consent" } }),
  });
  if (typeof data.url !== "string") throw new Error(SERVER_ERROR);
  location.assign(data.url);
}
export const unlinkService = (accountId: string) => post("unlink-account", { accountId });

// ── Sécurité du compte ──────────────────────────────────────────────────

export async function changePassword(email: string, current: string, next: string): Promise<void> {
  const [currentPassword, newPassword] = await Promise.all([derivePassword(email, current), derivePassword(email, next)]);
  await post("change-password", { currentPassword, newPassword, revokeOtherSessions: true });
}

export interface DeviceSession {
  id: string;
  token: string;
  createdAt: string;
  updatedAt: string;
  userAgent?: string | null;
}

export async function listDevices(): Promise<{ current: string; devices: DeviceSession[] }> {
  const [list, now] = await Promise.all([
    cloudFetch("/api/auth/list-sessions").then((r) => r.json() as Promise<DeviceSession[]>),
    cloudFetch("/api/auth/get-session").then((r) => r.json() as Promise<{ session: { token: string } }>),
  ]);
  return { current: now.session.token, devices: Array.isArray(list) ? list : [] };
}
export const closeDevice = (token: string) => post("revoke-session", { token });
export const closeOtherDevices = () => post("revoke-other-sessions", {});

export async function startTwoFactor(email: string, password: string) {
  const data = await post("two-factor/enable", { password: await derivePassword(email, password) });
  return { uri: String(data.totpURI), backupCodes: data.backupCodes as string[] };
}
export const confirmTwoFactor = (code: string) => post("two-factor/verify-totp", { code: code.replace(/\D/g, "") });
export const stopTwoFactor = async (email: string, password: string) =>
  post("two-factor/disable", { password: await derivePassword(email, password) });
export async function newBackupCodes(email: string, password: string): Promise<string[]> {
  const data = await post("two-factor/generate-backup-codes", { password: await derivePassword(email, password) });
  return data.backupCodes as string[];
}

/** Appel aux adresses de XELUP qui ne dépendent pas du système de connexion. */
export async function api<T = Record<string, unknown>>(path: string, method = "GET", body?: object): Promise<T> {
  let res: Response;
  try {
    res = await cloudFetch(path, {
      method,
      ...(method !== "GET" && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) }),
    });
  } catch {
    throw new Error("Pas de connexion internet. Réessaie dans un instant.");
  }
  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) throw explain(res, isReply(data) ? data : {});
  return data as T;
}

export const addPassword = async (email: string, password: string) =>
  api("/api/account/password", "POST", { password: await derivePassword(email, password) });

export const deleteAccount = async (email: string, password: string) =>
  api("/api/account", "DELETE", { password: password && (await derivePassword(email, password)) });

// ── État du service ─────────────────────────────────────────────────────

export type EmailState = "off" | "test" | "on";

export interface Health {
  email: EmailState;
  billing: boolean;
  aiEnabled: boolean;
  providers: { id: ServiceId; ready: boolean }[];
}

let health: Promise<Health> | null = null;

/** Ce qui est configuré sur le serveur. Tout est éteint s'il ne répond pas. */
export function getHealth(): Promise<Health> {
  health ??= cloudFetch("/api/health")
    .then(async (res) => (await res.json()) as Health)
    .catch(() => {
      health = null;
      return { email: "off" as const, billing: false, aiEnabled: false, providers: [] };
    });
  return health;
}
export const getEmailState = async () => (await getHealth()).email;

export async function requestPasswordReset(email: string): Promise<void> {
  const { res } = await send("request-password-reset", { email });
  if (!res.ok) throw new Error(SERVER_ERROR);
}

export async function resetPassword(token: string, email: string, password: string): Promise<SignInResult> {
  const derived = await derivePassword(email, password);
  const { res, data } = await send("reset-password", { token, newPassword: derived });
  if (data.code === "INVALID_TOKEN")
    throw new Error("Ce lien n'est plus valable. Demande un nouvel e-mail.");
  if (!res.ok) throw new Error(SERVER_ERROR);
  return enter(email, derived);
}

export async function sendVerification(email: string): Promise<void> {
  const { res } = await send("send-verification-email", { email });
  if (!res.ok) throw new Error(SERVER_ERROR);
}

export async function signOut(): Promise<boolean> {
  const res = await cloudFetch("/api/auth/sign-out", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  }).catch(() => null);
  return Boolean(res?.ok);
}
