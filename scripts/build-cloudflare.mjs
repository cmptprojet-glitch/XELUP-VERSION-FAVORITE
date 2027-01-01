// Construit le site pour Cloudflare dans dist-cloud/, sans toucher à dist/.
import { spawnSync } from "node:child_process";
import { rmSync, writeFileSync } from "node:fs";

const out = "dist-cloud";
const res = spawnSync("npx", ["vite", "build", "--outDir", out, "--emptyOutDir"], {
  stdio: "inherit",
  env: { ...process.env, VITE_CLOUD: "1" },
});
if (res.status !== 0) process.exit(res.status ?? 1);

// Documents de travail collés dans AI Studio : ils ne doivent pas être publiés.
rmSync(`${out}/assets/aistudio`, { recursive: true, force: true });

writeFileSync(
  `${out}/_headers`,
  `/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: strict-origin-when-cross-origin
`
);
