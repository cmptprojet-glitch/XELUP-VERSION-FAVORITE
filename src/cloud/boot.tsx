import { createRoot } from "react-dom/client";
import { DEFAULT_PROFILE_IDENTITY, PROFILE_STORAGE_KEY } from "../lib/profileIdentity.ts";
import { loadLocalBinary } from "../lib/pdfBlobStore.ts";
import { getUser, type CloudUser } from "./auth.ts";
import { takeEmailLink, type ResetLink } from "./emailLink.ts";
import { retryPendingFiles } from "./files.ts";
import { LoginScreen, type NewProfile } from "./LoginScreen.tsx";
import { cloudFetch } from "./net.ts";
import { clearLocalData, pull, readMeta, startSync } from "./sync.ts";

const UNREACHABLE = "Impossible de récupérer tes données. Vérifie ta connexion puis réessaie.";

async function openAccount(user: CloudUser, profile: NewProfile | null): Promise<string | null> {
  const meta = readMeta();
  if (meta.owner && meta.owner !== user.id) {
    const unsaved = meta.dirty.length + meta.files.length > 0;
    if (
      unsaved &&
      !window.confirm(
        `Cet appareil contient des changements non sauvegardés du compte ${meta.ownerEmail}. Les effacer et continuer ?`
      )
    ) {
      return `Connecte-toi d'abord avec ${meta.ownerEmail} pour les sauvegarder.`;
    }
    clearLocalData();
  }
  try {
    await pull(user.id, user.email);
  } catch {
    return UNREACHABLE;
  }
  startSync();
  if (!localStorage.getItem(PROFILE_STORAGE_KEY)) {
    const [first, ...rest] = user.name.split(" ");
    const firstName = profile?.firstName ?? first;
    const lastName = profile?.lastName ?? rest.join(" ");
    localStorage.setItem(
      PROFILE_STORAGE_KEY,
      JSON.stringify({
        ...DEFAULT_PROFILE_IDENTITY,
        firstName,
        lastName,
        displayName: `${firstName} ${lastName}`.trim(),
        email: user.email,
        role: "Élève",
      })
    );
  }
  return null;
}

function reportErrors() {
  let sent = 0;
  const report = (message: string, stack?: string) => {
    if (sent++ >= 10) return;
    void cloudFetch("/api/client-error", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message, stack: stack?.slice(0, 4000), page: location.pathname }),
    }).catch(() => {});
  };
  window.addEventListener("error", (e) => report(e.message, e.error?.stack));
  window.addEventListener("unhandledrejection", (e) =>
    report(String(e.reason?.message ?? e.reason), e.reason?.stack)
  );
  window.addEventListener("xelup-app-crash", (e) => {
    const err = (e as CustomEvent<Error>).detail;
    report(err.message, err.stack);
  });
}

function askLogin(root: HTMLElement, reset: ResetLink | null): Promise<void> {
  return new Promise((resolve) => {
    const view = createRoot(root);
    view.render(
      <LoginScreen
        reset={reset}
        onDone={async (user, profile) => {
          const problem = await openAccount(user, profile);
          if (!problem) {
            view.unmount();
            resolve();
          }
          return problem;
        }}
      />
    );
  });
}

/** Connecte l'utilisateur et charge ses données. L'application démarre seulement après. */
export async function bootCloud(root: HTMLElement) {
  const reset = takeEmailLink();
  let ready = false;
  try {
    const user = reset ? null : await getUser();
    ready = Boolean(user) && (await openAccount(user!, null)) === null;
  } catch {
    // Serveur injoignable : on continue hors ligne avec les données de l'appareil.
    if (readMeta().owner) {
      startSync();
      ready = true;
    }
  }
  if (!ready) await askLogin(root, reset);

  reportErrors();
  void retryPendingFiles(loadLocalBinary);
  window.addEventListener("online", () => void retryPendingFiles(loadLocalBinary));
  window.addEventListener("xelup-delete-account", async () => {
    const res = await cloudFetch("/api/account", { method: "DELETE" }).catch(() => null);
    if (!res?.ok) {
      window.dispatchEvent(
        new CustomEvent("xelup-cloud-file-error", {
          detail: "Le compte en ligne n'a pas pu être supprimé. Réessaie dans un instant.",
        })
      );
      return;
    }
    clearLocalData();
    location.reload();
  });
}
