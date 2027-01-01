export interface ResetLink {
  token: string;
  email: string;
}

const SERVICES: Record<string, string> = {
  google: "Google",
  microsoft: "Microsoft",
  apple: "Apple",
  notion: "Notion",
};

const OAUTH_ERRORS: Record<string, string> = {
  account_not_linked:
    "Un compte XELUP existe déjà avec cette adresse. Connecte-toi avec ton mot de passe, puis relie ce service dans Profil, Intégrations.",
  access_denied: "Tu as annulé la connexion avec ce service.",
  email_not_found: "Ce service n'a pas transmis d'adresse e-mail. Choisis une autre façon de te connecter.",
  account_already_linked_to_different_user: "Ce compte est déjà relié à un autre compte XELUP.",
};

/** Lit un lien reçu par e-mail : nouveau mot de passe, ou retour de confirmation d'adresse. */
export function parseEmailLink(href: string): { reset: ResetLink | null; notice: string | null } {
  const url = new URL(href);
  const hash = new URLSearchParams(url.hash.slice(1));
  const token = hash.get("reset");
  const email = hash.get("email");
  const linked = url.searchParams.get("relie");
  const error = url.searchParams.get("error");
  const paid = url.searchParams.get("abonnement");
  const confirmed = url.searchParams.get("email") === "confirme";
  return {
    reset: token && email ? { token, email } : null,
    notice: !confirmed
      ? error
        ? OAUTH_ERRORS[error] ?? "La connexion avec ce service n'a pas abouti. Réessaie."
        : linked
          ? `${SERVICES[linked] ?? "Le service"} est relié à ton compte.`
          : paid === "ok"
            ? "Merci ! Ton abonnement est actif d'ici une minute."
            : null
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
  if (link.reset || link.notice || location.search) history.replaceState(null, "", location.pathname);
  return link.reset;
}

export const getLinkNotice = () => notice;
