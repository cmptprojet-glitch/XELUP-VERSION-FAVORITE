import { useEffect, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from "react";

/** Éléments communs à la connexion et aux réglages du compte, aux couleurs de l'application. */

const cx = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join(" ");

export function Button({
  tone = "plain",
  busy,
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: "plain" | "main" | "danger"; busy?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      disabled={props.disabled || busy}
      aria-busy={busy || undefined}
      className={cx(
        "inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-[background-color,border-color,opacity,transform] duration-200 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-55",
        tone === "main" && "bg-[#ff8a4c] text-black hover:bg-[#ff9c66]",
        tone === "plain" &&
          "border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--foreground)] hover:bg-[var(--surface-elevated)]",
        tone === "danger" && "border border-rose-500/50 bg-rose-500/10 text-rose-500 hover:bg-rose-500/20",
        className
      )}
    >
      {busy ? "Un instant…" : children}
    </button>
  );
}

export function Field({
  label,
  hint,
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: ReactNode }) {
  return (
    <label className={cx("block text-sm font-medium text-[var(--foreground)]", className)}>
      {label}
      <input
        {...props}
        className="mt-1.5 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2.5 text-base text-[var(--foreground)] outline-none transition-[border-color,box-shadow] duration-200 placeholder:text-[var(--foreground-faint)] focus:border-[#ff8a4c] focus:shadow-[0_0_0_3px_rgba(255,138,76,0.18)]"
      />
      {hint && <span className="mt-1.5 block text-xs font-normal text-[var(--foreground-muted)]">{hint}</span>}
    </label>
  );
}

export function Message({ tone, children }: { tone: "info" | "error" | "ok"; children: ReactNode }) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={cx(
        "xelup-in rounded-xl border px-3.5 py-2.5 text-sm leading-relaxed text-[var(--foreground)]",
        tone === "error" && "border-rose-500/40 bg-rose-500/10",
        tone === "ok" && "border-emerald-500/40 bg-emerald-500/10",
        tone === "info" && "border-[var(--border-strong)] bg-[var(--surface-subtle)]"
      )}
    >
      {children}
    </p>
  );
}

export function Panel({
  title,
  intro,
  aside,
  children,
}: {
  title: string;
  intro?: ReactNode;
  aside?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 sm:flex-nowrap">
        <div className="min-w-0 max-w-prose">
          <h4 className="text-sm font-semibold text-[var(--foreground)]">{title}</h4>
          {intro && <p className="mt-1 text-sm leading-relaxed text-[var(--foreground-muted)]">{intro}</p>}
        </div>
        {aside && <div className="shrink-0">{aside}</div>}
      </div>
      {children}
    </section>
  );
}

export function Badge({ on, children }: { on: boolean; children: ReactNode }) {
  return (
    <span
      className={cx(
        "shrink-0 rounded-lg px-2.5 py-1 text-xs font-semibold",
        on ? "bg-emerald-500/12 text-emerald-500" : "bg-[var(--surface-elevated)] text-[var(--foreground-muted)]"
      )}
    >
      {children}
    </span>
  );
}

/** Charge une donnée, avec l'erreur éventuelle et un moyen de recharger. */
export function useLoad<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    let live = true;
    load()
      .then((value) => live && (setData(value), setError(null)))
      .catch((err: unknown) => live && setError(err instanceof Error ? err.message : "Chargement impossible."));
    return () => void (live = false);
    // « load » est stable pour un même écran : seul « turn » relance la lecture.
  }, [turn]);
  return { data, error, reload: () => setTurn((n) => n + 1) };
}

/** Lance une action et garde son état : en cours, réussie ou en erreur. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const run = async (action: () => Promise<unknown>, done?: string) => {
    setBusy(true);
    setNote(null);
    try {
      await action();
      if (done) setNote({ tone: "ok", text: done });
      return true;
    } catch (err) {
      setNote({ tone: "error", text: err instanceof Error ? err.message : "Une erreur est survenue." });
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, run, clear: () => setNote(null), message: note && <Message tone={note.tone}>{note.text}</Message> };
}
