import { cloudFetch } from "./net.ts";

export interface CloudUser {
  id: string;
  email: string;
  name: string;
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

async function post(path: string, body: object): Promise<CloudUser> {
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
  const data = (await res.json().catch(() => ({}))) as { user?: CloudUser; code?: string };
  if (res.ok && data.user) return data.user;
  if (res.status === 429) throw new Error("Trop d'essais. Attends une minute puis réessaie.");
  if (data.code?.startsWith("USER_ALREADY_EXISTS"))
    throw new Error("Un compte existe déjà avec cet e-mail. Connecte-toi.");
  if (data.code === "INVALID_EMAIL") throw new Error("Cette adresse e-mail n'est pas valide.");
  if (res.status === 401) throw new Error("E-mail ou mot de passe incorrect.");
  throw new Error("Le serveur n'a pas répondu correctement. Réessaie dans un instant.");
}

export const signIn = async (email: string, password: string) =>
  post("sign-in/email", { email, password: await derivePassword(email, password) });

export const signUp = async (name: string, email: string, password: string) =>
  post("sign-up/email", { name, email, password: await derivePassword(email, password) });

export async function signOut(): Promise<boolean> {
  const res = await cloudFetch("/api/auth/sign-out", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  }).catch(() => null);
  return Boolean(res?.ok);
}
