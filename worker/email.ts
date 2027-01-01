/** Réglages d'envoi. La clé est un secret du Worker : elle n'est jamais dans le code. */
export interface EmailEnv {
  RESEND_API_KEY?: string;
  /** Expéditeur, par exemple « XELUP <bonjour@mon-domaine.fr> ». Le domaine doit être vérifié chez Resend. */
  EMAIL_FROM?: string;
  /** Utilisé seulement pour les essais en local. */
  RESEND_API_URL?: string;
}

export interface EmailMessage {
  subject: string;
  html: string;
  text: string;
}

/** Expéditeur d'essai de Resend : il n'écrit qu'au propriétaire du compte Resend. */
const TEST_SENDER = "XELUP <onboarding@resend.dev>";

/** off : pas de clé. test : seul le propriétaire du compte Resend reçoit. on : tout le monde. */
export function emailState(env: EmailEnv): "off" | "test" | "on" {
  if (!env.RESEND_API_KEY) return "off";
  return !env.EMAIL_FROM || /@resend\.dev>?\s*$/i.test(env.EMAIL_FROM) ? "test" : "on";
}

const escapeHtml = (text: string) =>
  text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

function message(subject: string, intro: string, button: string, url: string, outro: string): EmailMessage {
  const href = escapeHtml(url);
  return {
    subject,
    text: `${intro}\n\n${button} : ${url}\n\n${outro}\n`,
    html: `<!doctype html><html lang="fr"><body style="margin:0;padding:24px;background:#f5f5f5;font-family:Arial,sans-serif;color:#1a1a1a">
<div style="max-width:480px;margin:0 auto;padding:28px;background:#ffffff;border-radius:16px">
<p style="margin:0 0 20px;font-size:20px;font-weight:bold">XELUP</p>
<p style="margin:0 0 24px;font-size:16px;line-height:1.5">${intro}</p>
<p style="margin:0 0 24px"><a href="${href}" style="display:inline-block;padding:14px 22px;background:#ff8a4c;border-radius:12px;color:#000000;font-size:16px;font-weight:bold;text-decoration:none">${button}</a></p>
<p style="margin:0;font-size:14px;line-height:1.5;color:#555555">${outro}</p>
</div></body></html>`,
  };
}

/**
 * Le jeton est placé après « # » : il n'est ainsi envoyé à aucun serveur à l'ouverture du lien.
 * L'adresse l'accompagne, car le navigateur en a besoin pour calculer l'empreinte du mot de passe.
 */
export function resetPasswordEmail(origin: string, token: string, email: string): EmailMessage {
  return message(
    "Choisis un nouveau mot de passe XELUP",
    "Tu as demandé à changer le mot de passe de ton compte XELUP.",
    "Choisir un nouveau mot de passe",
    `${origin}/#${new URLSearchParams({ reset: token, email })}`,
    "Ce lien fonctionne une seule fois, pendant une heure. Si tu n'as rien demandé, ignore cet e-mail : ton mot de passe ne change pas."
  );
}

export function verifyAddressEmail(origin: string, token: string): EmailMessage {
  const query = new URLSearchParams({ token, callbackURL: "/?email=confirme" });
  return message(
    "Confirme ton adresse e-mail XELUP",
    "Confirme que cette adresse est bien la tienne.",
    "Confirmer mon adresse",
    `${origin}/api/auth/verify-email?${query}`,
    "Ce lien fonctionne pendant 24 heures. Si tu n'as pas de compte XELUP, ignore cet e-mail."
  );
}

export function signInCodeEmail(code: string): EmailMessage {
  const intro = `Ton code de connexion XELUP est ${code}.`;
  const outro =
    "Il fonctionne pendant 10 minutes. Ne le donne à personne. Si tu n'essaies pas de te connecter, change ton mot de passe.";
  return {
    subject: `${code} est ton code XELUP`,
    text: `${intro}\n\n${outro}\n`,
    html: `<!doctype html><html lang="fr"><body style="margin:0;padding:24px;background:#f5f5f5;font-family:Arial,sans-serif;color:#1a1a1a">
<div style="max-width:480px;margin:0 auto;padding:28px;background:#ffffff;border-radius:16px">
<p style="margin:0 0 20px;font-size:20px;font-weight:bold">XELUP</p>
<p style="margin:0 0 16px;font-size:16px;line-height:1.5">Ton code de connexion :</p>
<p style="margin:0 0 24px;font-size:32px;font-weight:bold;letter-spacing:6px">${escapeHtml(code)}</p>
<p style="margin:0;font-size:14px;line-height:1.5;color:#555555">${outro}</p>
</div></body></html>`,
  };
}

/** N'échoue jamais : un e-mail refusé est noté dans les journaux et ne bloque pas le compte. */
export async function sendEmail(env: EmailEnv, to: string, mail: EmailMessage): Promise<boolean> {
  if (!env.RESEND_API_KEY) return false;
  try {
    const res = await fetch(env.RESEND_API_URL ?? "https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
        "User-Agent": "xelup-worker", // Resend refuse les demandes sans User-Agent
      },
      body: JSON.stringify({ from: env.EMAIL_FROM || TEST_SENDER, to: [to], ...mail }),
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) return true;
    // Le nom de l'erreur suffit : le message de Resend peut contenir une adresse.
    const { name } = (await res.json().catch(() => ({}))) as { name?: string };
    console.error("E-mail refusé par Resend", res.status, name ?? "", mail.subject);
  } catch (err) {
    console.error("Resend injoignable", err instanceof Error ? err.name : "", mail.subject);
  }
  return false;
}
