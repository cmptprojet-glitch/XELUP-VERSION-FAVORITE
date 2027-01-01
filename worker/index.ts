import { getAuth, type Env } from "./auth";
import { emailState } from "./email";

const MAX_VALUE_BYTES = 1_900_000; // D1 refuse les lignes de plus de 2 Mo
const MAX_KEYS = 300;
const MAX_FILE_BYTES = 24 * 1024 * 1024; // KV refuse les valeurs de plus de 25 Mio
const MAX_USER_BYTES = 100 * 1024 * 1024;
const FILE_RETENTION_MS = 30 * 24 * 3600 * 1000;

const KEY_PATTERN = /^(atelier_noir|xelup|edulia)_[\w.:-]{1,180}$/;
const FILE_ID_PATTERN = /^[\w.:-]{1,180}$/;

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const fail = (status: number, error: string, extra: object = {}) =>
  json({ error, ...extra }, status);

async function readLimited(request: Request, max: number): Promise<ArrayBuffer | null> {
  if (Number(request.headers.get("Content-Length") ?? 0) > max) return null;
  const body = await request.arrayBuffer();
  return body.byteLength > max ? null : body;
}

async function handleSync(request: Request, env: Env, userId: string, url: URL) {
  const key = decodeURIComponent(url.pathname.slice("/api/sync/".length));

  if (!key) {
    if (request.method !== "GET") return fail(405, "Méthode refusée.");
    const { results } = await env.DB.prepare(
      `select key, version, value is null as deleted from user_data where user_id = ?`
    )
      .bind(userId)
      .all<{ key: string; version: number; deleted: number }>();
    return json({
      entries: results.map((r) => ({ ...r, deleted: Boolean(r.deleted) })),
    });
  }
  if (!KEY_PATTERN.test(key)) return fail(400, "Clé refusée.");

  if (request.method === "GET") {
    const row = await env.DB.prepare(
      `select value, version from user_data where user_id = ? and key = ?`
    )
      .bind(userId, key)
      .first<{ value: string | null; version: number }>();
    if (!row || row.value === null) return fail(404, "Donnée introuvable.");
    return new Response(row.value, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Version": String(row.version),
      },
    });
  }

  if (request.method !== "PUT" && request.method !== "DELETE") {
    return fail(405, "Méthode refusée.");
  }
  const base = Number(url.searchParams.get("base") ?? 0);
  if (!Number.isInteger(base) || base < 0) return fail(400, "Version invalide.");

  let value: string | null = null;
  if (request.method === "PUT") {
    const body = await readLimited(request, MAX_VALUE_BYTES);
    if (!body) return fail(413, "Donnée trop volumineuse.");
    value = new TextDecoder().decode(body);
  }

  // Écrit seulement si personne n'a modifié la clé depuis la version connue du client.
  const row = await env.DB.prepare(
    `insert into user_data (user_id, key, value, version, updated_at)
     select ?1, ?2, ?3, 1, ?4
     where exists (select 1 from user_data where user_id = ?1 and key = ?2)
        or (select count(*) from user_data where user_id = ?1) < ${MAX_KEYS}
     on conflict (user_id, key) do update
       set value = excluded.value, version = user_data.version + 1, updated_at = excluded.updated_at
       where user_data.version = ?5
     returning version`
  )
    .bind(userId, key, value, Date.now(), base)
    .first<{ version: number }>();
  if (row) return json({ version: row.version });

  const current = await env.DB.prepare(
    `select version from user_data where user_id = ? and key = ?`
  )
    .bind(userId, key)
    .first<{ version: number }>();
  return current
    ? fail(409, "Modifié sur un autre appareil.", { version: current.version })
    : fail(507, "Trop de données pour ce compte.");
}

async function handleFile(request: Request, env: Env, userId: string, url: URL) {
  const id = decodeURIComponent(url.pathname.slice("/api/files/".length));
  if (!FILE_ID_PATTERN.test(id)) return fail(400, "Fichier refusé.");
  const objectKey = `${userId}/${id}`;

  if (request.method === "GET") {
    const row = await env.DB.prepare(
      `select mime from user_file where user_id = ? and id = ? and deleted_at is null`
    )
      .bind(userId, id)
      .first<{ mime: string }>();
    const body = row && (await env.FILES.get(objectKey, "stream"));
    if (!row || !body) return fail(404, "Fichier introuvable.");
    return new Response(body, {
      headers: {
        "Content-Type": row.mime,
        "Content-Disposition": "attachment",
        "Content-Security-Policy": "sandbox",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  }

  if (request.method === "PUT") {
    const mime = (request.headers.get("Content-Type") ?? "").split(";")[0].trim();
    if (!/^[\w.+-]+\/[\w.+-]+$/.test(mime)) return fail(400, "Type de fichier invalide.");
    const body = await readLimited(request, MAX_FILE_BYTES);
    if (!body) return fail(413, "Fichier trop volumineux (24 Mo au plus).");
    const used = await env.DB.prepare(
      `select coalesce(sum(size), 0) as total from user_file where user_id = ? and id <> ?`
    )
      .bind(userId, id)
      .first<{ total: number }>();
    if ((used?.total ?? 0) + body.byteLength > MAX_USER_BYTES) {
      return fail(507, "Espace de fichiers plein (100 Mo par compte).");
    }
    await env.FILES.put(objectKey, body);
    await env.DB.prepare(
      `insert into user_file (user_id, id, mime, size, created_at) values (?, ?, ?, ?, ?)
       on conflict (user_id, id) do update
         set mime = excluded.mime, size = excluded.size, deleted_at = null`
    )
      .bind(userId, id, mime, body.byteLength, Date.now())
      .run();
    return json({ ok: true });
  }

  if (request.method === "DELETE") {
    // Le contenu est effacé 30 jours plus tard par la tâche quotidienne.
    await env.DB.prepare(
      `update user_file set deleted_at = ? where user_id = ? and id = ? and deleted_at is null`
    )
      .bind(Date.now(), userId, id)
      .run();
    return json({ ok: true });
  }
  return fail(405, "Méthode refusée.");
}

async function deleteAccount(env: Env, userId: string) {
  const { results } = await env.DB.prepare(`select id from user_file where user_id = ?`)
    .bind(userId)
    .all<{ id: string }>();
  for (const { id } of results) await env.FILES.delete(`${userId}/${id}`);
  // Tout est effacé explicitement, sans dépendre des suppressions en cascade.
  await env.DB.batch(
    [
      `delete from user_data where user_id = ?`,
      `delete from user_file where user_id = ?`,
      `delete from session where "userId" = ?`,
      `delete from account where "userId" = ?`,
      `delete from user where id = ?`,
    ].map((sql) => env.DB.prepare(sql).bind(userId))
  );
  return json({ ok: true });
}

async function handleApi(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  const aiEnabled = env.AI_ENABLED === "true";

  if (path === "/api/health") return json({ ok: true, aiEnabled, email: emailState(env) });
  if (path.startsWith("/api/auth/")) return getAuth(env, url.origin).handler(request);

  // Une page d'un autre site ne doit pas pouvoir agir au nom de l'utilisateur.
  if (!["GET", "HEAD"].includes(request.method) && request.headers.get("Origin") !== url.origin) {
    return fail(403, "Origine refusée.");
  }

  const session = await getAuth(env, url.origin).api.getSession({ headers: request.headers });
  if (!session) return fail(401, "Connexion requise.");
  const userId = session.user.id;

  if (path === "/api/sync" || path.startsWith("/api/sync/")) {
    return handleSync(request, env, userId, url);
  }
  if (path.startsWith("/api/files/")) return handleFile(request, env, userId, url);
  if (path === "/api/account" && request.method === "DELETE") return deleteAccount(env, userId);
  if (path === "/api/client-error" && request.method === "POST") {
    const body = await readLimited(request, 8_000);
    if (body) console.error("Erreur navigateur", userId, new TextDecoder().decode(body));
    return json({ ok: true });
  }

  // Place réservée à l'assistant IA (chat, fiches, quiz, voix...). Ces routes vivent
  // encore dans server.ts ; elles seront branchées ici, derrière la connexion.
  if (path === "/api/models" && request.method === "GET") {
    return json({ ok: true, updatedAt: Date.now(), geminiConnected: false, providers: [], models: [] });
  }
  return fail(503, "L'assistant IA est désactivé pour le moment.", { code: "AI_DISABLED" });
}

async function dailyCleanup(env: Env) {
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const { results } = await env.DB.prepare(
    `select user_id, id from user_file where deleted_at < ? limit 400`
  )
    .bind(now - FILE_RETENTION_MS)
    .all<{ user_id: string; id: string }>();
  for (const f of results) {
    await env.FILES.delete(`${f.user_id}/${f.id}`);
    await env.DB.prepare(`delete from user_file where user_id = ? and id = ?`)
      .bind(f.user_id, f.id)
      .run();
  }
  await env.DB.batch([
    env.DB.prepare(`delete from session where "expiresAt" < ?`).bind(nowIso),
    env.DB.prepare(`delete from verification where "expiresAt" < ?`).bind(nowIso),
    env.DB.prepare(`delete from "rateLimit" where "lastRequest" < ?`).bind(now - 3600_000),
  ]);
  console.log(`Nettoyage quotidien : ${results.length} fichier(s) effacé(s).`);
}

export default {
  async fetch(request, env) {
    try {
      return await handleApi(request, env);
    } catch (err) {
      console.error(err);
      return fail(500, "Erreur du serveur. Réessayez dans un instant.");
    }
  },
  async scheduled(_event, env) {
    await dailyCleanup(env);
  },
} satisfies ExportedHandler<Env>;
