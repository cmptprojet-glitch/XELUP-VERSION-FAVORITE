import { useState, type FormEvent } from "react";
import { signIn, signUp, type CloudUser } from "./auth.ts";

export interface NewProfile {
  firstName: string;
  lastName: string;
}

const inputClass =
  "mt-1 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2.5 text-base text-[var(--foreground)] outline-none focus:border-[#ff8a4c]";

export function LoginScreen({
  onDone,
}: {
  onDone: (user: CloudUser, profile: NewProfile | null) => Promise<string | null>;
}) {
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const get = (name: string) => String(form.get(name) ?? "").trim();
    const password = String(form.get("password") ?? "");
    setError(null);
    setBusy(true);
    try {
      const profile = creating ? { firstName: get("firstName"), lastName: get("lastName") } : null;
      const user = profile
        ? await signUp(`${profile.firstName} ${profile.lastName}`, get("email"), password)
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
          {creating ? "Créer un compte XELUP" : "Se connecter à XELUP"}
        </h1>
        <p className="mt-1.5 text-sm text-[var(--foreground-muted)]">
          Tes cours, tes tâches et ta progression te suivent sur tous tes appareils.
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
            <input name="email" type="email" required autoComplete="email" className={inputClass} />
          </label>
          <label className="block">
            Mot de passe
            <input
              name="password"
              type="password"
              required
              minLength={creating ? 10 : 1}
              autoComplete={creating ? "new-password" : "current-password"}
              aria-describedby={creating ? "password-help" : undefined}
              className={inputClass}
            />
          </label>
          {creating && (
            <p id="password-help" className="text-xs font-normal text-[var(--foreground-muted)]">
              10 caractères au moins. Garde-le bien : il n&apos;est pas encore possible de le
              réinitialiser par e-mail.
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
            {busy ? "Un instant…" : creating ? "Créer mon compte" : "Me connecter"}
          </button>
        </form>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setCreating(!creating);
            setError(null);
          }}
          className="mt-5 cursor-pointer py-2 text-sm underline underline-offset-4"
        >
          {creating ? "J'ai déjà un compte" : "Créer un compte"}
        </button>
      </div>
    </main>
  );
}
