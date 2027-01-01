/** Ajoute « amount » au compteur s'il reste sous la limite. Renvoie false si elle est atteinte. */
export async function take(
  db: D1Database,
  bucket: string,
  limit: number,
  ttlMs: number,
  amount = 1
): Promise<boolean> {
  if (amount > limit) return false;
  const now = Date.now();
  const row = await db
    .prepare(
      `insert into quota (bucket, amount, expires_at) values (?1, ?2, ?3)
       on conflict (bucket) do update set amount = quota.amount + ?2
         where quota.amount + ?2 <= ?4
       returning amount`
    )
    .bind(bucket, amount, now + ttlMs, limit)
    .first();
  return row !== null;
}

/** Corrige un compteur, à la hausse ou à la baisse, sans vérifier la limite. */
export const adjust = (db: D1Database, bucket: string, amount: number) =>
  db.prepare(`update quota set amount = max(0, amount + ?) where bucket = ?`).bind(amount, bucket).run();

export async function read(db: D1Database, bucket: string): Promise<number> {
  const row = await db
    .prepare(`select amount from quota where bucket = ?`)
    .bind(bucket)
    .first<{ amount: number }>();
  return row?.amount ?? 0;
}

export const MINUTE = 60_000;
export const DAY = 24 * 3600_000;
export const today = () => new Date().toISOString().slice(0, 10);

/** Limite glissante simple : au plus « max » demandes par fenêtre et par compte. */
export const perWindow = (db: D1Database, userId: string, name: string, max: number, windowMs = MINUTE) =>
  take(db, `${name}:${userId}:${Math.floor(Date.now() / windowMs)}`, max, 2 * windowMs);
