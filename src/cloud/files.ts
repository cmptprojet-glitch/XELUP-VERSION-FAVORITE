/** Copie en ligne des fichiers de cours (l'original reste dans IndexedDB). */
import { cloudFetch, IS_CLOUD } from "./net.ts";
import { readMeta, updateMeta } from "./sync.ts";

const fileUrl = (id: string) => `/api/files/${encodeURIComponent(id)}`;
const setPending = (id: string, pending: boolean) =>
  updateMeta((m) => {
    m.files = m.files.filter((f) => f !== id);
    if (pending) m.files.push(id);
  });

export async function uploadFile(id: string, dataUrl: string): Promise<void> {
  if (!IS_CLOUD || !dataUrl.startsWith("data:")) return;
  setPending(id, true);
  try {
    const blob = await (await fetch(dataUrl)).blob();
    const res = await cloudFetch(fileUrl(id), {
      method: "PUT",
      headers: { "Content-Type": blob.type || "application/octet-stream" },
      body: blob,
    });
    if (res.ok) return void setPending(id, false);
    const { error } = (await res.json().catch(() => ({}))) as { error?: string };
    // Refus définitif (trop lourd, espace plein) : inutile de réessayer à chaque démarrage.
    if ([400, 413, 507].includes(res.status)) setPending(id, false);
    window.dispatchEvent(
      new CustomEvent("xelup-cloud-file-error", {
        detail: `Le fichier reste sur cet appareil : ${error ?? "envoi impossible."}`,
      })
    );
  } catch {
    // Hors ligne : nouvel essai au prochain démarrage ou au retour du réseau.
  }
}

export async function downloadFile(id: string): Promise<string | null> {
  if (!IS_CLOUD) return null;
  try {
    const res = await cloudFetch(fileUrl(id));
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export async function removeFile(id: string): Promise<void> {
  if (!IS_CLOUD) return;
  setPending(id, false);
  await cloudFetch(fileUrl(id), { method: "DELETE" }).catch(() => {});
}

export async function retryPendingFiles(load: (id: string) => Promise<string | null>) {
  for (const id of readMeta().files) {
    const dataUrl = await load(id);
    if (dataUrl) await uploadFile(id, dataUrl);
    else setPending(id, false);
  }
}
