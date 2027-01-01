export interface ResetLink {
  token: string;
  email: string;
}

/** Lit un lien reçu par e-mail : nouveau mot de passe, ou retour de confirmation d'adresse. */
export function parseEmailLink(href: string): { reset: ResetLink | null; notice: string | null } {
  const url = new URL(href);
  const hash = new URLSearchParams(url.hash.slice(1));
  const token = hash.get("reset");
  const email = hash.get("email");
  const confirmed = url.searchParams.get("email") === "confirme";
  return {
    reset: token && email ? { token, email } : null,
    notice: !confirmed
      ? null
      : url.searchParams.has("error")
        ? "Ce lien de confirmation n'est plus valable. Demande-en un nouveau depuis ta page Profil."
        : "Ton adresse e-mail est confirmée.",
  };
}

let notice: string | null = null;

/** Retire aussitôt le lien de la barre d'adresse et de l'historique du navigateur. */
export function takeEmailLink(): ResetLink | null {
  const link = parseEmailLink(location.href);
  notice = link.notice;
  if (link.reset || link.notice) history.replaceState(null, "", location.pathname);
  return link.reset;
}

export const getLinkNotice = () => notice;
