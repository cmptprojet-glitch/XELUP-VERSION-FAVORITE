import { cloudFetch } from "./net.ts";

export interface CloudUser {
  id: string;
  email: string;
  name: string;
  emailVerified?: boolean;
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

type Reply = { user?: CloudUser; code?: string };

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

async function post(path: string, body: object): Promise<CloudUser> {
  const { res, data } = await send(path, body);
  if (res.ok && data.user) return data.user;
  if (data.code?.startsWith("USER_ALREADY_EXISTS"))
    throw new Error("Un compte existe déjà avec cet e-mail. Connecte-toi.");
  if (data.code === "INVALID_EMAIL") throw new Error("Cette adresse e-mail n'est pas valide.");
  if (res.status === 401) throw new Error("E-mail ou mot de passe incorrect.");
  throw new Error(SERVER_ERROR);
}

export const signIn = async (email: string, password: string) =>
  post("sign-in/email", { email, password: await derivePassword(email, password) });

export const signUp = async (name: string, email: string, password: string) =>
  post("sign-up/email", { name, email, password: await derivePassword(email, password) });

export type EmailState = "off" | "test" | "on";

/** État de l'envoi d'e-mails ; « off » si le serveur ne répond pas. */
export async function getEmailState(): Promise<EmailState> {
  try {
    const res = await cloudFetch("/api/health");
    return ((await res.json()) as { email?: EmailState }).email ?? "off";
  } catch {
    return "off";
  }
}

export async function requestPasswordReset(email: string): Promise<void> {
  const { res } = await send("request-password-reset", { email });
  if (!res.ok) throw new Error(SERVER_ERROR);
}

export async function resetPassword(token: string, email: string, password: string): Promise<CloudUser> {
  const derived = await derivePassword(email, password);
  const { res, data } = await send("reset-password", { token, newPassword: derived });
  if (data.code === "INVALID_TOKEN")
    throw new Error("Ce lien n'est plus valable. Demande un nouvel e-mail.");
  if (!res.ok) throw new Error(SERVER_ERROR);
  return post("sign-in/email", { email, password: derived });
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
