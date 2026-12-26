import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import { AppErrorBoundary } from "./components/AppErrorBoundary.tsx";
import { installGlobalApiGuard } from "./lib/requestGuard.ts";
import "./index.css";
import "./lib/scienceLibraries.ts";

installGlobalApiGuard();

createRoot(document.getElementById("root")!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
);
