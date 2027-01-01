import { useEffect, useState, type FormEvent } from "react";
import {
  continueWith,
  getHealth,
  requestPasswordReset,
  resetPassword,
  sendEmailCode,
  signIn,
  signUp,
  verifyCode,
  type CloudUser,
  type CodeMethod,
  type Health,
} from "./auth.ts";
import { getLinkNotice, type ResetLink } from "./emailLink.ts";
import { SERVICE_NAMES, ServiceLogo, type ServiceId } from "./ServiceLogo.tsx";
import { Button, Field, Message } from "./ui.tsx";

export interface NewProfile {
  firstName: string;
  lastName: string;
}

const linkClass =
  "cursor-pointer rounded-lg py-2 text-[var(--foreground-muted)] underline-offset-4 transition-colors hover:text-[var(--foreground)] hover:underline disabled:opacity-60";

type Mode = "signIn" | "signUp" | "forgot" | "reset" | "code";

const TEXTS: Record<Mode, { title: string; intro: string; button: string }> = {
  signIn: {
    title: "Content de te revoir",
    intro: "Tes cours, tes tâches et ta progression te suivent sur tous tes appareils.",
    button: "Me connecter",
  },
  signUp: {
    title: "Créer ton espace",
    intro: "Cours, fiches, cartes et quiz au même endroit. C'est gratuit.",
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
  code: { title: "Vérification en deux étapes", intro: "", button: "Valider" },
};

const CODE_INTRO: Record<CodeMethod, string> = {
  totp: "Écris le code à 6 chiffres affiché dans ton application d'authentification.",
  otp: "Écris le code que tu viens de recevoir par e-mail. Il fonctionne 10 minutes.",
  backup: "Écris l'un de tes codes de secours. Chacun ne sert qu'une fois.",
};

export function LoginScreen({
  reset,
  onDone,
}: {
  reset: ResetLink | null;
  onDone: (user: CloudUser, profile: NewProfile | null) => Promise<string | null>;
}) {
  const [mode, setMode] = useState<Mode>(reset ? "reset" : "signIn");
  const [health, setHealth] = useState<Health | null>(null);
  const [info, setInfo] = useState<string | null>(getLinkNotice);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [method, setMethod] = useState<CodeMethod>("totp");
  const [methods, setMethods] = useState<string[]>([]);

  const emailState = health?.email ?? "off";
  const services = (health?.providers ?? []).filter((p) => p.ready).map((p) => p.id);
  const creating = mode === "signUp";
  const choosing = creating || mode === "reset";

  useEffect(() => void getHealth().then(setHealth), []);

  const go = (next: Mode) => {
    setMode(next);
    setError(null);
    setInfo(null);
  };

  const attempt = async (name: string, action: () => Promise<void>) => {
    setError(null);
    setInfo(null);
    setBusy(name);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Une erreur est survenue.");
    }
    setBusy(null);
  };

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const get = (name: string) => String(form.get(name) ?? "").trim();
    const password = String(form.get("password") ?? "");
    void attempt("form", async () => {
      if (mode === "code") {
        const user = await verifyCode(method, get("code"), form.get("trust") === "on");
        setError(await onDone(user, null));
        return;
      }
      if (mode === "forgot") {
        await requestPasswordReset(get("email"));
        setInfo(
          emailState === "test"
            ? "Demande reçue. L'envoi est encore en essai : seul le propriétaire de XELUP peut recevoir cet e-mail."
            : "Si un compte existe avec cette adresse, tu vas recevoir un lien valable une heure. Regarde aussi dans les indésirables."
        );
        return;
      }
      const profile = creating ? { firstName: get("firstName"), lastName: get("lastName") } : null;
      const result = profile
        ? await signUp(`${profile.firstName} ${profile.lastName}`.trim(), get("email"), password)
        : mode === "reset" && reset
          ? await resetPassword(reset.token, reset.email, password)
          : await signIn(get("email"), password);
      if ("user" in result) {
        setError(await onDone(result.user, profile));
        return;
      }
      setMethods(result.methods);
      setMethod(result.methods.includes("totp") ? "totp" : "otp");
      if (!result.methods.includes("totp")) await sendEmailCode();
      go("code");
    });
  };

  const social = (id: ServiceId) => attempt(id, () => continueWith(id));

  return (
    <main className="relative flex h-dvh justify-center overflow-y-auto bg-[var(--background)] px-5 py-10 text-[var(--foreground)]">
      <div aria-hidden="true" className="xelup-glow pointer-events-none fixed inset-x-0 top-0 h-80" />
      <div key={mode} className="xelup-in relative my-auto w-full max-w-sm">
        <p className="flex items-center gap-2.5 text-sm font-semibold tracking-wide">
          <span aria-hidden="true" className="size-3.5 rounded-full bg-[#ff8a4c] shadow-[0_0_18px_rgba(255,138,76,0.7)]" />
          XELUP
        </p>
        <h1 className="mt-7 text-2xl font-semibold tracking-tight">{TEXTS[mode].title}</h1>
        <p className="mt-2 text-sm leading-relaxed text-[var(--foreground-muted)]">
          {mode === "code" ? CODE_INTRO[method] : TEXTS[mode].intro}
        </p>

        {(mode === "signIn" || creating) && services.length > 0 && (
          <div className="mt-7">
            <div className={services.length > 2 ? "grid grid-cols-2 gap-2.5" : "grid gap-2.5"}>
              {services.map((id) => (
                <Button key={id} busy={busy === id} disabled={busy !== null} onClick={() => void social(id)}>
                  <ServiceLogo id={id} />
                  {services.length > 2 ? SERVICE_NAMES[id] : `Continuer avec ${SERVICE_NAMES[id]}`}
                </Button>
              ))}
            </div>
            <p className="mt-6 flex items-center gap-3 text-xs text-[var(--foreground-muted)] before:h-px before:flex-1 before:bg-[var(--border-subtle)] after:h-px after:flex-1 after:bg-[var(--border-subtle)]">
              ou avec ton e-mail
            </p>
          </div>
        )}

        <form onSubmit={submit} className="mt-6 space-y-4">
          {mode === "code" ? (
            <>
              <Field
                key={method}
                label={method === "backup" ? "Code de secours" : "Code"}
                name="code"
                required
                autoFocus
                autoComplete="one-time-code"
                inputMode={method === "backup" ? "text" : "numeric"}
                maxLength={method === "backup" ? 20 : 7}
              />
              <label className="flex cursor-pointer items-center gap-2.5 text-sm text-[var(--foreground-muted)]">
                <input name="trust" type="checkbox" className="size-4 accent-[#ff8a4c]" />
                Ne plus demander sur cet appareil pendant 30 jours
              </label>
            </>
          ) : (
            <>
              {creating && (
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Prénom" name="firstName" required maxLength={60} autoComplete="given-name" />
                  <Field label="Nom" name="lastName" maxLength={60} autoComplete="family-name" />
                </div>
              )}
              <Field
                key={mode === "reset" ? "fixed" : "free"}
                label="E-mail"
                name="email"
                type="email"
                required
                autoComplete="email"
                readOnly={mode === "reset"}
                defaultValue={mode === "reset" ? reset?.email : undefined}
              />
              {mode !== "forgot" && (
                <Field
                  label={mode === "reset" ? "Nouveau mot de passe" : "Mot de passe"}
                  name="password"
                  type="password"
                  required
                  minLength={choosing ? 10 : 1}
                  autoComplete={choosing ? "new-password" : "current-password"}
                  hint={
                    choosing &&
                    `10 caractères au moins. Une petite phrase est facile à retenir.${
                      creating && emailState !== "on" ? " Garde-le bien : on ne peut pas encore le réinitialiser par e-mail." : ""
                    }`
                  }
                />
              )}
            </>
          )}
          {info && <Message tone="info">{info}</Message>}
          {error && <Message tone="error">{error}</Message>}
          <Button type="submit" tone="main" busy={busy === "form"} disabled={busy !== null} className="min-h-12 w-full text-base">
            {TEXTS[mode].button}
          </Button>
        </form>

        <div className="mt-5 flex flex-wrap gap-x-6 text-sm">
          {mode === "code" ? (
            <>
              {method !== "backup" && (
                <button type="button" disabled={busy !== null} onClick={() => setMethod("backup")} className={linkClass}>
                  Utiliser un code de secours
                </button>
              )}
              {method !== "otp" && methods.includes("otp") && (
                <button
                  type="button"
                  disabled={busy !== null}
                  className={linkClass}
                  onClick={() =>
                    void attempt("mail", async () => {
                      await sendEmailCode();
                      setMethod("otp");
                    })
                  }
                >
                  Recevoir un code par e-mail
                </button>
              )}
              {method !== "totp" && methods.includes("totp") && (
                <button type="button" disabled={busy !== null} onClick={() => setMethod("totp")} className={linkClass}>
                  Utiliser mon application
                </button>
              )}
              <button type="button" disabled={busy !== null} onClick={() => go("signIn")} className={linkClass}>
                Revenir à la connexion
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => go(mode === "signIn" ? "signUp" : "signIn")}
              className={linkClass}
            >
              {mode === "signIn" ? "Créer un compte" : creating ? "J'ai déjà un compte" : "Revenir à la connexion"}
            </button>
          )}
          {(mode === "signIn" || mode === "reset") && emailState !== "off" && (
            <button type="button" disabled={busy !== null} onClick={() => go("forgot")} className={linkClass}>
              {mode === "reset" ? "Demander un nouveau lien" : "Mot de passe oublié ?"}
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
