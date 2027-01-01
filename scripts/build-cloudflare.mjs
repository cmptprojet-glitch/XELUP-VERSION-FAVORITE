// Construit le site pour Cloudflare dans dist-cloud/, sans toucher à dist/.
import { spawnSync } from "node:child_process";
import { rmSync, writeFileSync } from "node:fs";

const out = process.env.OUT_DIR ?? "dist-cloud";
const res = spawnSync("npx", ["vite", "build", "--outDir", out, "--emptyOutDir"], {
  stdio: "inherit",
  env: { ...process.env, VITE_CLOUD: "1" },
});
if (res.status !== 0) process.exit(res.status ?? 1);

// Documents de travail collés dans AI Studio : ils ne doivent pas être publiés.
rmSync(`${out}/assets/aistudio`, { recursive: true, force: true });

// Ce que le navigateur a le droit de charger. Tout vient du site lui-même, sauf la fenêtre
// de choix de fichiers de Google Drive. Une page piégée ne peut donc ni ajouter de script
// ni envoyer les données de l'élève ailleurs.
const csp = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval' https://apis.google.com https://www.gstatic.com",
  "style-src 'self' 'unsafe-inline' https://www.gstatic.com",
  "img-src 'self' data: blob: https://*.googleusercontent.com https://*.gstatic.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "media-src 'self' data: blob:",
  "connect-src 'self' data: blob: https://apis.google.com",
  "worker-src 'self' blob:",
  "frame-src 'self' blob: https://docs.google.com https://drive.google.com https://accounts.google.com https://content.googleapis.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

writeFileSync(
  `${out}/_headers`,
  `/*
  Content-Security-Policy: ${csp}
  Strict-Transport-Security: max-age=31536000
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(self), microphone=(self), geolocation=(), payment=(), usb=()
`
);
