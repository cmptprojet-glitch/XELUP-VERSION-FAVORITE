import { useEffect, useState } from "react";
import { api, linkService } from "./auth.ts";
import { loadServices, type ServiceState } from "./IntegrationsPanel.tsx";
import { IS_CLOUD, cloudFetch } from "./net.ts";
import { ServiceLogo, type ServiceId } from "./ServiceLogo.tsx";
import { Button, Message, useAction } from "./ui.tsx";

const LABELS: Partial<Record<ServiceId, string>> = { google: "Google Drive", microsoft: "OneDrive", notion: "Notion" };

interface RemoteFile {
  id: string;
  name: string;
}

/** Le choix de fichiers de Google : XELUP ne reçoit l'accès qu'aux fichiers choisis. */
interface GooglePicker {
  Action: { PICKED: string; CANCEL: string };
  ViewId: { DOCS: string };
  PickerBuilder: new () => Record<
    "addView" | "setOAuthToken" | "setDeveloperKey" | "setAppId" | "setLocale" | "setCallback" | "build",
    (value?: unknown) => never
  >;
}
declare global {
  interface Window {
    gapi?: { load: (name: string, done: () => void) => void };
    google?: { picker?: GooglePicker };
  }
}

let pickerScript: Promise<GooglePicker> | null = null;
function loadPicker(): Promise<GooglePicker> {
  pickerScript ??= new Promise<GooglePicker>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://apis.google.com/js/api.js";
    script.onload = () => window.gapi!.load("picker", () => resolve(window.google!.picker!));
    script.onerror = () => reject(new Error("Google ne répond pas. Réessaie dans un instant."));
    document.head.append(script);
  }).catch((err: unknown) => {
    pickerScript = null;
    throw err;
  });
  return pickerScript;
}

async function pickFromGoogle(): Promise<RemoteFile | null> {
  const [picker, access] = await Promise.all([
    loadPicker(),
    api<{ token: string; key: string; appId: string }>("/api/integrations/google/picker"),
  ]);
  return new Promise((resolve) => {
    interface Builder {
      addView(v: unknown): Builder;
      setOAuthToken(v: string): Builder;
      setDeveloperKey(v: string): Builder;
      setAppId(v: string): Builder;
      setLocale(v: string): Builder;
      setCallback(v: (data: { action: string; docs?: RemoteFile[] }) => void): Builder;
      build(): { setVisible(v: boolean): void };
    }
    (new picker.PickerBuilder() as unknown as Builder)
      .addView(picker.ViewId.DOCS)
      .setOAuthToken(access.token)
      .setDeveloperKey(access.key)
      .setAppId(access.appId)
      .setLocale("fr")
      .setCallback((data) => {
        if (data.action === picker.Action.PICKED) resolve(data.docs?.[0] ?? null);
        else if (data.action === picker.Action.CANCEL) resolve(null);
      })
      .build()
      .setVisible(true);
  });
}

async function download(service: ServiceId, file: RemoteFile): Promise<File> {
  if (service === "notion") {
    const { markdown } = await api<{ markdown: string }>(`/api/integrations/notion/pages/${encodeURIComponent(file.id)}`);
    return new File([markdown], `${file.name}.md`, { type: "text/markdown" });
  }
  const res = await cloudFetch(`/api/integrations/${service}/files/${encodeURIComponent(file.id)}`);
  if (!res.ok) {
    const problem = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(problem?.error ?? "Ce fichier n'a pas pu être récupéré.");
  }
  const name = decodeURIComponent(res.headers.get("X-File-Name") ?? encodeURIComponent(file.name));
  return new File([await res.blob()], name, { type: res.headers.get("Content-Type") ?? "" });
}

/** Boutons pour prendre un document dans Drive, OneDrive ou Notion. Invisible si rien n'est configuré. */
export function CloudFilePicker({ onFile }: { onFile: (file: File) => void }) {
  const [services, setServices] = useState<ServiceState[]>([]);
  const [browsing, setBrowsing] = useState<ServiceId | null>(null);
  const { busy, run, message } = useAction();

  useEffect(() => {
    if (!IS_CLOUD) return;
    loadServices()
      .then(({ providers }) => setServices(providers.filter((p) => p.ready && LABELS[p.id])))
      .catch(() => {});
  }, []);
  if (!services.length) return null;

  const take = (service: ServiceId, file: RemoteFile) =>
    run(async () => {
      onFile(await download(service, file));
      setBrowsing(null);
    });

  const open = (service: ServiceState) => {
    if (!service.files) return void run(() => linkService(service.id, service.scopes));
    if (service.id !== "google") return setBrowsing(browsing === service.id ? null : service.id);
    void run(async () => {
      const file = await pickFromGoogle();
      if (file) onFile(await download("google", file));
    });
  };

  return (
    <div className="mt-3 space-y-3">
      <div className="flex flex-wrap gap-2">
        {services.map((service) => (
          <Button key={service.id} disabled={busy} aria-expanded={browsing === service.id} onClick={() => open(service)}>
            <ServiceLogo id={service.id} />
            {service.files ? LABELS[service.id] : `Relier ${LABELS[service.id]}`}
          </Button>
        ))}
      </div>
      {browsing && <RemoteList key={browsing} service={browsing} busy={busy} onPick={(file) => void take(browsing, file)} />}
      {message}
    </div>
  );
}

function RemoteList({
  service,
  busy,
  onPick,
}: {
  service: ServiceId;
  busy: boolean;
  onPick: (file: RemoteFile) => void;
}) {
  const [query, setQuery] = useState("");
  const [files, setFiles] = useState<RemoteFile[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    const timer = window.setTimeout(() => {
      const path = service === "notion" ? "notion/pages" : `${service}/files`;
      api<{ files: RemoteFile[] }>(`/api/integrations/${path}?q=${encodeURIComponent(query)}`)
        .then((data) => live && (setFiles(data.files), setError(null)))
        .catch((err: Error) => live && setError(err.message));
    }, query ? 350 : 0);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [service, query]);

  return (
    <div className="xelup-in rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] p-2.5">
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
        placeholder={`Chercher dans ${LABELS[service]}`}
        aria-label={`Chercher dans ${LABELS[service]}`}
        className="w-full rounded-lg bg-[var(--surface-subtle)] px-3 py-2 text-sm text-[var(--foreground)] outline-none placeholder:text-[var(--foreground-faint)]"
      />
      {error && <Message tone="error">{error}</Message>}
      {!files && !error && <p className="px-3 py-3 text-sm text-[var(--foreground-muted)]">Chargement…</p>}
      {files?.length === 0 && <p className="px-3 py-3 text-sm text-[var(--foreground-muted)]">Aucun document trouvé.</p>}
      <ul className="mt-1.5 max-h-52 overflow-y-auto">
        {files?.map((file) => (
          <li key={file.id}>
            <button
              type="button"
              disabled={busy}
              onClick={() => onPick(file)}
              className="w-full cursor-pointer truncate rounded-lg px-3 py-2 text-left text-sm text-[var(--foreground)] transition-colors hover:bg-[var(--surface-subtle)] disabled:opacity-55"
            >
              {file.name}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
