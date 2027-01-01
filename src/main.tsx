import { createRoot } from "react-dom/client";
import { AppErrorBoundary } from "./components/AppErrorBoundary.tsx";
import { IS_CLOUD } from "./cloud/net.ts";
import { installGlobalApiGuard } from "./lib/requestGuard.ts";
import "./index.css";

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
