import { createRoot } from "react-dom/client";
import { AppErrorBoundary } from "./components/AppErrorBoundary.tsx";
import { IS_CLOUD } from "./cloud/net.ts";
import { installGlobalApiGuard } from "./lib/requestGuard.ts";
import "./index.css";

// Après une mise en ligne, un onglet resté ouvert demande des fichiers qui n'existent plus :
// un seul rechargement suffit pour retrouver la version actuelle.
window.addEventListener("vite:preloadError", (event) => {
  const last = Number(sessionStorage.getItem("xelup-reloaded") ?? 0);
  if (!navigator.onLine || Date.now() - last < 60_000) return;
  event.preventDefault();
  sessionStorage.setItem("xelup-reloaded", String(Date.now()));
  window.location.reload();
});

async function start() {
  const container = document.getElementById("root")!;
  if (IS_CLOUD) {
    const { bootCloud } = await import("./cloud/boot.tsx");
    await bootCloud(container);
  }

  installGlobalApiGuard();
  // Chargée après la connexion : l'application lit le stockage local dès son démarrage.
  await import("./lib/scienceLibraries.ts");
  const [{ default: App }, { CloudNotices }] = await Promise.all([
    import("./App.tsx"),
    import("./cloud/CloudStatus.tsx"),
  ]);

  createRoot(container).render(
    <AppErrorBoundary>
      <App />
      {IS_CLOUD && <CloudNotices />}
    </AppErrorBoundary>
  );
}

void start();
