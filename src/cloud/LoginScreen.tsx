import { useEffect, useState, type FormEvent } from "react";
import {
  getEmailState,
  requestPasswordReset,
  resetPassword,
  signIn,
  signUp,
  type CloudUser,
  type EmailState,
} from "./auth.ts";
import { getLinkNotice, type ResetLink } from "./emailLink.ts";

export interface NewProfile {
  firstName: string;
  lastName: string;
}

const inputClass =
  "mt-1 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2.5 text-base text-[var(--foreground)] outline-none focus:border-[#ff8a4c]";

const linkClass = "cursor-pointer py-2 underline underline-offset-4";

type Mode = "signIn" | "signUp" | "forgot" | "reset";

const TEXTS: Record<Mode, { title: string; intro: string; button: string }> = {
  signIn: {
    title: "Se connecter à XELUP",
    intro: "Tes cours, tes tâches et ta progression te suivent sur tous tes appareils.",
    button: "Me connecter",
  },
  signUp: {
    title: "Créer un compte XELUP",
    intro: "Tes cours, tes tâches et ta progression te suivent sur tous tes appareils.",
    button: "Créer mon compte",
  },
  forgot: {
    title: "Mot de passe oublié",
    intro: "Indique l'adresse de ton compte : tu recevras un lien pour choisir un nouveau mot de passe.",
    button: "Recevoir le lien",
  },
  reset: {
    title: "Nouveau mot de passe",
    intro: "Une fois changé, tes autres appareils devront se reconnecter.",
    button: "Changer et me connecter",
  },
};

export function LoginScreen({
  reset,
  onDone,
}: {
  reset: ResetLink | null;
  onDone: (user: CloudUser, profile: NewProfile | null) => Promise<string | null>;
}) {
  const [mode, setMode] = useState<Mode>(reset ? "reset" : "signIn");
  const [emailState, setEmailState] = useState<EmailState>("off");
  const [info, setInfo] = useState<string | null>(getLinkNotice);
  const creating = mode === "signUp";
  const choosing = creating || mode === "reset";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => void getEmailState().then(setEmailState), []);

  const go = (next: Mode) => {
    setMode(next);
    setError(null);
    setInfo(null);
  };

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const get = (name: string) => String(form.get(name) ?? "").trim();
    const password = String(form.get("password") ?? "");
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      if (mode === "forgot") {
        await requestPasswordReset(get("email"));
        setInfo(
          emailState === "test"
            ? "Demande reçue. L'envoi est encore en essai : seul le propriétaire de XELUP peut recevoir cet e-mail."
            : "Si un compte existe avec cette adresse, tu vas recevoir un lien valable une heure. Regarde aussi dans les indésirables."
        );
        setBusy(false);
        return;
      }
      const profile = creating ? { firstName: get("firstName"), lastName: get("lastName") } : null;
      const user = profile
        ? await signUp(`${profile.firstName} ${profile.lastName}`, get("email"), password)
        : mode === "reset" && reset
          ? await resetPassword(reset.token, reset.email, password)
          : await signIn(get("email"), password);
      setError(await onDone(user, profile));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Une erreur est survenue.");
    }
    setBusy(false);
  };

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[var(--background)] p-5 text-[var(--foreground)]">
      <div className="w-full max-w-sm">
        <h1 className="text-2xl font-semibold">
          {TEXTS[mode].title}
        </h1>
        <p className="mt-1.5 text-sm text-[var(--foreground-muted)]">
          {TEXTS[mode].intro}
        </p>
        <form onSubmit={submit} className="mt-6 space-y-4 text-sm font-medium">
          {creating && (
            <div className="grid grid-cols-2 gap-3">
              <label>
                Prénom
                <input name="firstName" required maxLength={60} autoComplete="given-name" className={inputClass} />
              </label>
              <label>
                Nom
                <input name="lastName" required maxLength={60} autoComplete="family-name" className={inputClass} />
              </label>
            </div>
          )}
          <label className="block">
            E-mail
            <input
              key={mode === "reset" ? "fixed" : "free"}
              name="email"
              type="email"
              required
              autoComplete="email"
              readOnly={mode === "reset"}
              defaultValue={mode === "reset" ? reset?.email : undefined}
              className={inputClass}
            />
          </label>
          {mode !== "forgot" && <label className="block">
            {mode === "reset" ? "Nouveau mot de passe" : "Mot de passe"}
            <input
              name="password"
              type="password"
              required
              minLength={choosing ? 10 : 1}
              autoComplete={choosing ? "new-password" : "current-password"}
              aria-describedby={choosing ? "password-help" : undefined}
              className={inputClass}
            />
          </label>}
          {choosing && (
            <p id="password-help" className="text-xs font-normal text-[var(--foreground-muted)]">
              10 caractères au moins.
              {creating &&
                emailState !== "on" &&
                " Garde-le bien : il n'est pas encore possible de le réinitialiser par e-mail."}
            </p>
          )}
          {info && (
            <p role="status" className="rounded-xl border border-[var(--border-strong)] px-3 py-2 font-normal">
              {info}
            </p>
          )}
          {error && (
            <p role="alert" className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 font-normal">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={busy}
            className="w-full cursor-pointer rounded-xl bg-[#ff8a4c] px-4 py-3 text-base font-semibold text-black disabled:cursor-wait disabled:opacity-60"
          >
            {busy ? "Un instant…" : TEXTS[mode].button}
          </button>
        </form>
        <div className="mt-5 flex flex-wrap gap-x-6 text-sm">
          <button type="button" disabled={busy} onClick={() => go(mode === "signIn" ? "signUp" : "signIn")} className={linkClass}>
            {mode === "signIn" ? "Créer un compte" : creating ? "J'ai déjà un compte" : "Revenir à la connexion"}
          </button>
          {(mode === "signIn" || mode === "reset") && emailState !== "off" && (
            <button type="button" disabled={busy} onClick={() => go("forgot")} className={linkClass}>
              {mode === "reset" ? "Demander un nouveau lien" : "Mot de passe oublié ?"}
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
