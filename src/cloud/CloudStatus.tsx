import { useEffect, useState, useSyncExternalStore } from "react";
import { getEmailState, getUser, sendVerification, signOut, type EmailState } from "./auth.ts";
import { getLinkNotice } from "./emailLink.ts";
import { clearLocalData, flush, getNotice, readMeta, resolveConflict, subscribeNotice } from "./sync.ts";

const buttonClass =
  "cursor-pointer rounded-lg border border-[var(--border-strong)] px-3 py-1.5 text-sm font-semibold transition-colors hover:bg-[var(--surface-elevated)] disabled:opacity-60";

/** Messages de sauvegarde, affichés seulement quand il y a quelque chose à faire ou à savoir. */
export function CloudNotices() {
  const notice = useSyncExternalStore(subscribeNotice, getNotice);
  const [fileError, setFileError] = useState<string | null>(getLinkNotice);
  const [hidden, setHidden] = useState<unknown>(null);

  useEffect(() => {
    const onError = (e: Event) => setFileError((e as CustomEvent<string>).detail);
    window.addEventListener("xelup-cloud-file-error", onError);
    return () => window.removeEventListener("xelup-cloud-file-error", onError);
  }, []);

  const shown = notice && notice !== hidden ? notice : null;
  if (!shown && !fileError) return null;
  return (
    <div
      role="status"
      className="fixed inset-x-3 bottom-3 z-[9999] mx-auto max-w-md rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] p-4 text-sm text-[var(--foreground)] shadow-2xl"
    >
      {shown?.kind === "conflict" ? (
        <>
          <p>Ces données ont aussi été modifiées sur un autre appareil. Quelle version garder ?</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button className={buttonClass} onClick={() => void resolveConflict("online", shown.keys)}>
              Celle de l&apos;autre appareil
            </button>
            <button className={buttonClass} onClick={() => void resolveConflict("local", shown.keys)}>
              Celle de cet appareil
            </button>
          </div>
        </>
      ) : (
        <div className="flex items-start justify-between gap-3">
          <p>{shown?.text ?? fileError}</p>
          <button
            className={buttonClass}
            onClick={() => {
              setHidden(notice);
              setFileError(null);
            }}
          >
            Fermer
          </button>
        </div>
      )}
    </div>
  );
}

/** Carte « compte en ligne » de la page Profil. */
export function CloudAccountCard() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [emailState, setEmailState] = useState<EmailState>("off");
  const [unverified, setUnverified] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    void getEmailState().then(setEmailState);
    getUser()
      .then((user) => setUnverified(user && !user.emailVerified ? user.email : null))
      .catch(() => {});
  }, []);

  const verify = async (email: string) => {
    setBusy(true);
    setError(null);
    try {
      await sendVerification(email);
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Envoi impossible pour le moment.");
    }
    setBusy(false);
  };

  const leave = async () => {
    setBusy(true);
    setError(null);
    const saved = (await flush()) && readMeta().files.length === 0;
    if (!saved) setError("Des changements ne sont pas encore sauvegardés en ligne. Réessaie dans un instant.");
    else if (!(await signOut())) setError("Déconnexion impossible pour le moment. Réessaie.");
    else {
      clearLocalData();
      location.reload();
      return;
    }
    setBusy(false);
  };

  return (
    <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h4 className="font-semibold text-[var(--foreground)]">Compte en ligne</h4>
          <p className="break-words text-xs text-[var(--foreground-muted)]">
            Connecté avec {readMeta().ownerEmail}
          </p>
        </div>
        <button className={buttonClass} disabled={busy} onClick={() => void leave()}>
          {busy ? "Un instant…" : "Se déconnecter"}
        </button>
      </div>
      {unverified && emailState !== "off" && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <p role="status">
            {sent
              ? `E-mail demandé pour ${unverified}. Regarde aussi dans les indésirables.`
              : "Ton adresse e-mail n'est pas encore confirmée."}
          </p>
          {!sent && (
            <button className={buttonClass} disabled={busy} onClick={() => void verify(unverified)}>
              Recevoir l&apos;e-mail de confirmation
            </button>
          )}
        </div>
      )}
      {error && <p role="alert" className="mt-2 text-xs text-red-500">{error}</p>}
    </section>
  );
}
