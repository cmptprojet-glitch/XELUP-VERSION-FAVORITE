import { getAuth, readyProviders, type Env } from "./auth";
import { fail, json, readJson, str, type Json } from "./http";
import { perWindow } from "./quota";

/** Droits demandés seulement quand l'élève relie le service depuis l'application. */
export const LINK_SCOPES: Record<string, string[]> = {
  // drive.file : XELUP ne voit que les fichiers que l'élève choisit lui-même.
  google: [
    "https://www.googleapis.com/auth/drive.file",
    "https://www.googleapis.com/auth/calendar.events",
  ],
  microsoft: ["Files.Read", "Calendars.ReadWrite"],
  notion: [],
  apple: [],
};

const MAX_FILE = 24 * 1024 * 1024;
const ID = /^[\w!.-]{1,240}$/;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

class UpstreamError extends Error {
  constructor(readonly status: number) {
    super(`upstream ${status}`);
  }
}

async function call(token: string, url: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...(init.headers as Record<string, string>),
    },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new UpstreamError(res.status);
  return res;
}
const callJson = async <T>(token: string, url: string, init?: RequestInit) =>
  (await (await call(token, url, init)).json()) as T;

interface ExternalEvent {
  id: string;
  title: string;
  start: string;
  end: string;
  allDay: boolean;
  location?: string;
}

// ── Google ────────────────────────────────────────────────────────────────

const G_EVENTS = "https://www.googleapis.com/calendar/v3/calendars/primary/events";
type GTime = { date?: string; dateTime?: string };

async function googleEvents(token: string, from: string, to: string): Promise<ExternalEvent[]> {
  const q = new URLSearchParams({
    timeMin: from,
    timeMax: to,
    singleEvents: "true",
    orderBy: "startTime",
    maxResults: "250",
    fields: "items(id,summary,start,end,location,status)",
  });
  const { items = [] } = await callJson<{
    items?: { id: string; summary?: string; start: GTime; end: GTime; location?: string; status?: string }[];
  }>(token, `${G_EVENTS}?${q}`);
  return items
    .filter((e) => e.status !== "cancelled")
    .map((e) => ({
      id: e.id,
      title: e.summary ?? "Sans titre",
      start: e.start.dateTime ?? e.start.date ?? "",
      end: e.end.dateTime ?? e.end.date ?? "",
      allDay: !e.start.dateTime,
      location: e.location,
    }));
}

const GOOGLE_EXPORT: Record<string, string> = {
  "application/vnd.google-apps.document": "application/pdf",
  "application/vnd.google-apps.presentation": "application/pdf",
  "application/vnd.google-apps.spreadsheet": "application/pdf",
};

async function googleFile(token: string, id: string): Promise<Response> {
  const base = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}`;
  const meta = await callJson<{ name: string; mimeType: string; size?: string }>(
    token,
    `${base}?fields=name,mimeType,size&supportsAllDrives=true`
  );
  if (Number(meta.size ?? 0) > MAX_FILE) return fail(413, "Fichier trop volumineux (24 Mo au plus).");
  const exported = GOOGLE_EXPORT[meta.mimeType];
  const res = await call(
    token,
    exported ? `${base}/export?mimeType=${encodeURIComponent(exported)}` : `${base}?alt=media&supportsAllDrives=true`
  );
  return fileReply(res, exported ? `${meta.name}.pdf` : meta.name, exported ?? meta.mimeType);
}

// ── Microsoft ─────────────────────────────────────────────────────────────

const GRAPH = "https://graph.microsoft.com/v1.0/me";

async function microsoftEvents(token: string, from: string, to: string): Promise<ExternalEvent[]> {
  const q = new URLSearchParams({
    startDateTime: from,
    endDateTime: to,
    $top: "250",
    $orderby: "start/dateTime",
    $select: "id,subject,start,end,isAllDay,location,isCancelled",
  });
  const { value = [] } = await callJson<{
    value?: {
      id: string;
      subject?: string;
      start: { dateTime: string };
      end: { dateTime: string };
      isAllDay: boolean;
      isCancelled?: boolean;
      location?: { displayName?: string };
    }[];
  }>(token, `${GRAPH}/calendarView?${q}`, { headers: { Prefer: 'outlook.timezone="UTC"' } });
  const utc = (t: string, allDay: boolean) => (allDay ? t.slice(0, 10) : `${t.slice(0, 19)}Z`);
  return value
    .filter((e) => !e.isCancelled)
    .map((e) => ({
      id: e.id,
      title: e.subject || "Sans titre",
      start: utc(e.start.dateTime, e.isAllDay),
      end: utc(e.end.dateTime, e.isAllDay),
      allDay: e.isAllDay,
      location: e.location?.displayName || undefined,
    }));
}

async function microsoftFiles(token: string, query: string) {
  const fields = "$top=50&$select=id,name,size,file,lastModifiedDateTime";
  const url = query
    ? `${GRAPH}/drive/root/search(q='${encodeURIComponent(query.replace(/'/g, "''"))}')?${fields}`
    : `${GRAPH}/drive/recent?${fields}`;
  const { value = [] } = await callJson<{
    value?: { id: string; name: string; size?: number; file?: { mimeType?: string }; lastModifiedDateTime?: string }[];
  }>(token, url);
  return value
    .filter((f) => f.file)
    .map((f) => ({ id: f.id, name: f.name, size: f.size ?? 0, mime: f.file?.mimeType, updatedAt: f.lastModifiedDateTime }));
}

async function microsoftFile(token: string, id: string): Promise<Response> {
  const base = `${GRAPH}/drive/items/${encodeURIComponent(id)}`;
  const meta = await callJson<{ name: string; size?: number; file?: { mimeType?: string } }>(
    token,
    `${base}?$select=name,size,file`
  );
  if ((meta.size ?? 0) > MAX_FILE) return fail(413, "Fichier trop volumineux (24 Mo au plus).");
  // Le lien de téléchargement est déjà signé : Graph y redirige tout seul.
  return fileReply(await call(token, `${base}/content`), meta.name, meta.file?.mimeType ?? "");
}

// ── Notion ────────────────────────────────────────────────────────────────

const NOTION = "https://api.notion.com/v1";
const NOTION_HEADERS = { "Notion-Version": "2022-06-28" };
type RichText = { plain_text: string }[];
const plain = (t?: RichText) => (t ?? []).map((x) => x.plain_text).join("");

async function notionPages(token: string, query: string) {
  const { results } = await callJson<{
    results: { id: string; last_edited_time: string; properties: Record<string, { type: string; title?: RichText }> }[];
  }>(token, `${NOTION}/search`, {
    method: "POST",
    headers: NOTION_HEADERS,
    body: JSON.stringify({ query, page_size: 50, filter: { property: "object", value: "page" } }),
  });
  return results.map((p) => ({
    id: p.id,
    name: plain(Object.values(p.properties).find((x) => x.type === "title")?.title) || "Sans titre",
    updatedAt: p.last_edited_time,
  }));
}

const NOTION_PREFIX: Record<string, string> = {
  heading_1: "# ",
  heading_2: "## ",
  heading_3: "### ",
  bulleted_list_item: "- ",
  numbered_list_item: "1. ",
  quote: "> ",
  callout: "> ",
};

/** Texte d'une page Notion en Markdown (300 premiers blocs, sans les sous-pages). */
async function notionPage(token: string, id: string): Promise<string> {
  const lines: string[] = [];
  let cursor = "";
  for (let page = 0; page < 3; page++) {
    const data = await callJson<{
      results: { type: string; [k: string]: unknown }[];
      has_more: boolean;
      next_cursor: string | null;
    }>(
      token,
      `${NOTION}/blocks/${encodeURIComponent(id)}/children?page_size=100${cursor ? `&start_cursor=${cursor}` : ""}`,
      { headers: NOTION_HEADERS }
    );
    for (const block of data.results) {
      const content = block[block.type] as
        | { rich_text?: RichText; expression?: string; language?: string; checked?: boolean }
        | undefined;
      if (block.type === "equation") lines.push(`$$\n${content?.expression ?? ""}\n$$`);
      else if (block.type === "divider") lines.push("---");
      else if (block.type === "code") lines.push(`\`\`\`${content?.language ?? ""}\n${plain(content?.rich_text)}\n\`\`\``);
      else if (block.type === "to_do") lines.push(`- [${content?.checked ? "x" : " "}] ${plain(content?.rich_text)}`);
      else {
        const text = plain(content?.rich_text);
        if (text) lines.push((NOTION_PREFIX[block.type] ?? "") + text);
      }
    }
    if (!data.has_more || !data.next_cursor) break;
    cursor = data.next_cursor;
  }
  return lines.join("\n\n");
}

// ── Réponses ──────────────────────────────────────────────────────────────

const fileReply = (res: Response, name: string, mime: string) =>
  new Response(res.body, {
    headers: {
      "Content-Type": /^[\w.+-]+\/[\w.+-]+$/.test(mime) ? mime : "application/octet-stream",
      "X-File-Name": encodeURIComponent(name),
      "Content-Disposition": "attachment",
      "Content-Security-Policy": "sandbox",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });

async function summary(request: Request, env: Env, origin: string) {
  const accounts = await getAuth(env, origin).api.listUserAccounts({ headers: request.headers });
  const ready = readyProviders(env);
  return json({
    hasPassword: accounts.some((a) => a.providerId === "credential"),
    providers: ["google", "microsoft", "apple", "notion"].map((id) => {
      const account = accounts.find((a) => a.providerId === id);
      const scopes = account?.scopes ?? [];
      const has = (s: string) => scopes.some((x) => x.toLowerCase().endsWith(s));
      return {
        id,
        ready: ready.includes(id as (typeof ready)[number]),
        linked: Boolean(account),
        accountId: account?.id,
        files: id === "google" ? has("drive.file") : id === "microsoft" ? has("files.read") : id === "notion" && Boolean(account),
        calendar: has("calendar.events") || has("calendars.readwrite"),
        scopes: LINK_SCOPES[id],
      };
    }),
  });
}

/** /api/integrations… : les jetons restent sur le serveur, sauf pour le sélecteur de Google. */
export async function handleIntegrations(request: Request, env: Env, userId: string, url: URL): Promise<Response> {
  const [provider = "", what = "", id = ""] = url.pathname
    .slice("/api/integrations".length)
    .split("/")
    .filter(Boolean)
    .map(decodeURIComponent);
  if (!provider) return summary(request, env, url.origin);
  if (!readyProviders(env).some((p) => p === provider)) return fail(404, "Ce service n'est pas encore disponible.");
  if (!(await perWindow(env.DB, userId, "link", 40))) return fail(429, "Trop de demandes. Patiente une minute.");
  if (id && !ID.test(id)) return fail(400, "Élément refusé.");

  const { api } = getAuth(env, url.origin);
  let token: string;
  try {
    const account = (await api.listUserAccounts({ headers: request.headers })).find((a) => a.providerId === provider);
    if (!account) return fail(409, "Relie d'abord ce compte.", { code: "RELINK" });
    const t = await api.getAccessToken({ body: { accountId: account.id }, headers: request.headers });
    token = t.accessToken;
  } catch {
    return fail(409, "Relie d'abord ce compte, ou relie-le à nouveau.", { code: "RELINK" });
  }

  const query = str(url.searchParams.get("q"), 100);
  try {
    if (what === "events" && (provider === "google" || provider === "microsoft")) {
      if (request.method === "GET") {
        const from = url.searchParams.get("from") ?? "";
        const to = url.searchParams.get("to") ?? "";
        if (!ISO.test(from) || !ISO.test(to)) return fail(400, "Dates invalides.");
        return json({ events: await (provider === "google" ? googleEvents : microsoftEvents)(token, from, to) });
      }
      if (request.method === "POST") {
        const body = await readJson(request, 10_000);
        return body ? createEvent(provider, token, body) : fail(400, "Créneau illisible.");
      }
    }
    if (request.method === "GET") {
      if (provider === "google" && what === "picker") {
        return env.GOOGLE_PICKER_KEY
          ? json({ token, key: env.GOOGLE_PICKER_KEY, appId: env.GOOGLE_CLIENT_ID?.split("-")[0] })
          : fail(404, "Le choix de fichiers Google n'est pas encore configuré.");
      }
      if (provider === "google" && what === "files" && id) return await googleFile(token, id);
      if (provider === "microsoft" && what === "files") {
        return id ? await microsoftFile(token, id) : json({ files: await microsoftFiles(token, query) });
      }
      if (provider === "notion" && what === "pages") {
        return id ? json({ markdown: await notionPage(token, id) }) : json({ files: await notionPages(token, query) });
      }
    }
    return fail(404, "Action inconnue.");
  } catch (err) {
    const status = err instanceof UpstreamError ? err.status : 0;
    console.error("Service externe", provider, what, status || err);
    if (status === 401 || status === 403) {
      return fail(409, "L'autorisation manque ou a expiré. Relie ce compte à nouveau.", { code: "RELINK" });
    }
    if (status === 404) return fail(404, "Élément introuvable.");
    return fail(502, "Ce service ne répond pas. Réessaie dans un instant.");
  }
}

async function createEvent(provider: string, token: string, body: Json): Promise<Response> {
  const title = str(body.title, 200, "Séance de révision");
  const description = str(body.description, 2000);
  const start = str(body.start, 30);
  const end = str(body.end, 30);
  if (!ISO.test(start) || !ISO.test(end) || end <= start) return fail(400, "Horaires invalides.");
  const created =
    provider === "google"
      ? await callJson<{ id: string }>(token, G_EVENTS, {
          method: "POST",
          body: JSON.stringify({ summary: title, description, start: { dateTime: start }, end: { dateTime: end } }),
        })
      : await callJson<{ id: string }>(token, `${GRAPH}/events`, {
          method: "POST",
          body: JSON.stringify({
            subject: title,
            body: { contentType: "text", content: description },
            start: { dateTime: start.slice(0, 19), timeZone: "UTC" },
            end: { dateTime: end.slice(0, 19), timeZone: "UTC" },
          }),
        });
  return json({ id: created.id });
}
