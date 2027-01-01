import type { Env } from "./auth";
import { fail, json, readJson, readLimited } from "./http";
import { perWindow } from "./quota";

/** L'abonnement s'active seul dès que ces clés existent dans Cloudflare. */
export const billingReady = (env: Env) =>
  Boolean(env.STRIPE_SECRET_KEY && env.STRIPE_WEBHOOK_SECRET && env.STRIPE_PRICE_MONTHLY);

interface Row {
  customer_id: string;
  subscription_id: string | null;
  price_id: string | null;
  status: string;
  period_end: number | null;
  cancel_at_period_end: number;
}

const getRow = (env: Env, userId: string) =>
  env.DB.prepare(`select * from subscription where user_id = ?`).bind(userId).first<Row>();

/** « past_due » garde l'accès : Stripe retente le paiement pendant quelques jours. */
const isPaid = (row: Row | null) =>
  Boolean(row && ["active", "trialing", "past_due"].includes(row.status));

export const hasPlus = async (env: Env, userId: string) => isPaid(await getRow(env, userId));

async function stripe<T>(env: Env, path: string, form?: Record<string, string>, method?: string): Promise<T> {
  const res = await fetch(`${env.STRIPE_API_URL ?? "https://api.stripe.com"}/v1/${path}`, {
    method: method ?? (form ? "POST" : "GET"),
    headers: { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}` },
    body: form && new URLSearchParams(form),
    signal: AbortSignal.timeout(15_000),
  });
  const data = (await res.json()) as T & { error?: { code?: string; type?: string } };
  if (!res.ok) throw new Error(`Stripe ${res.status} ${data.error?.code ?? data.error?.type ?? ""}`);
  return data;
}

interface Plan {
  id: "monthly" | "yearly";
  amount: number;
  currency: string;
}
let plans: { at: number; list: Plan[] } | null = null;

/** Les prix affichés viennent de Stripe : ils ne peuvent pas différer du prix payé. */
async function getPlans(env: Env): Promise<Plan[]> {
  if (plans && Date.now() - plans.at < 3600_000) return plans.list;
  const load = async (id: Plan["id"], price?: string): Promise<Plan[]> => {
    if (!price) return [];
    const p = await stripe<{ unit_amount: number; currency: string }>(env, `prices/${encodeURIComponent(price)}`);
    return [{ id, amount: p.unit_amount, currency: p.currency }];
  };
  const found = [
    ...(await load("monthly", env.STRIPE_PRICE_MONTHLY)),
    ...(await load("yearly", env.STRIPE_PRICE_YEARLY)),
  ];
  plans = { at: Date.now(), list: found };
  return found;
}

export async function handleBilling(
  request: Request,
  env: Env,
  user: { id: string; email: string },
  url: URL,
  limits: { free: number; plus: number }
): Promise<Response> {
  const action = url.pathname.slice("/api/billing".length);
  const ready = billingReady(env);
  const row = await getRow(env, user.id);

  if (!action && request.method === "GET") {
    return json({
      ready,
      plan: isPaid(row) ? "plus" : "free",
      status: row?.status ?? null,
      periodEnd: row?.period_end ?? null,
      cancelAtPeriodEnd: Boolean(row?.cancel_at_period_end),
      plans: ready ? await getPlans(env).catch(() => []) : [],
      limits,
    });
  }
  if (request.method !== "POST") return fail(405, "Méthode refusée.");
  if (!ready) return fail(503, "L'abonnement n'est pas encore ouvert.", { code: "BILLING_OFF" });
  if (!(await perWindow(env.DB, user.id, "billing", 6))) return fail(429, "Patiente une minute puis réessaie.");

  if (action === "/portal") {
    if (!row) return fail(404, "Aucun abonnement sur ce compte.");
    const session = await stripe<{ url: string }>(env, "billing_portal/sessions", {
      customer: row.customer_id,
      return_url: `${url.origin}/?abonnement=retour`,
    });
    return json({ url: session.url });
  }

  if (action === "/checkout") {
    if (isPaid(row)) return fail(409, "Tu es déjà abonné.");
    const body = await readJson(request, 1000);
    const price = body?.plan === "yearly" ? env.STRIPE_PRICE_YEARLY : env.STRIPE_PRICE_MONTHLY;
    if (!price) return fail(400, "Formule inconnue.");
    const session = await stripe<{ url: string }>(env, "checkout/sessions", {
      mode: "subscription",
      "line_items[0][price]": price,
      "line_items[0][quantity]": "1",
      client_reference_id: user.id,
      "subscription_data[metadata][user_id]": user.id,
      ...(row ? { customer: row.customer_id } : { customer_email: user.email }),
      locale: "fr",
      success_url: `${url.origin}/?abonnement=ok`,
      cancel_url: `${url.origin}/?abonnement=annule`,
    });
    return json({ url: session.url });
  }
  return fail(404, "Action inconnue.");
}

/** Vérifie la signature Stripe (HMAC-SHA256 de « date.corps »), valable 5 minutes. */
export async function verifyStripeSignature(
  header: string,
  payload: string,
  secret: string,
  now = Date.now()
): Promise<boolean> {
  const parts = header.split(",").map((p) => p.trim().split("=") as [string, string]);
  const time = parts.find(([k]) => k === "t")?.[1] ?? "";
  if (!/^\d+$/.test(time) || Math.abs(now / 1000 - Number(time)) > 300) return false;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [
    "verify",
  ]);
  for (const [k, hex] of parts) {
    if (k !== "v1" || !/^[0-9a-f]{64}$/.test(hex)) continue;
    const signature = Uint8Array.from(hex.match(/../g)!, (b) => parseInt(b, 16));
    if (await crypto.subtle.verify("HMAC", key, signature, enc.encode(`${time}.${payload}`))) return true;
  }
  return false;
}

interface StripeSubscription {
  id: string;
  customer: string;
  status: string;
  cancel_at_period_end: boolean;
  current_period_end?: number;
  metadata: { user_id?: string };
  items: { data: { price: { id: string }; current_period_end?: number }[] };
}

export async function handleStripeWebhook(request: Request, env: Env): Promise<Response> {
  if (!billingReady(env)) return fail(404, "Inactif.");
  const body = await readLimited(request, 300_000);
  if (!body) return fail(413, "Trop volumineux.");
  const payload = new TextDecoder().decode(body);
  const signature = request.headers.get("Stripe-Signature") ?? "";
  if (!(await verifyStripeSignature(signature, payload, env.STRIPE_WEBHOOK_SECRET!))) {
    return fail(400, "Signature refusée.");
  }
  const event = JSON.parse(payload) as { type: string; data: { object: { id: string } } };
  if (event.type.startsWith("customer.subscription.")) {
    // Les messages peuvent arriver dans le désordre : l'état actuel est relu chez Stripe.
    const sub = await stripe<StripeSubscription>(env, `subscriptions/${encodeURIComponent(event.data.object.id)}`);
    const item = sub.items.data[0];
    const end = sub.current_period_end ?? item?.current_period_end;
    if (sub.metadata.user_id) {
      await env.DB.prepare(
        `insert into subscription
           (user_id, customer_id, subscription_id, price_id, status, period_end, cancel_at_period_end, updated_at)
         select ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8 where exists (select 1 from user where id = ?1)
         on conflict (user_id) do update set
           customer_id = excluded.customer_id, subscription_id = excluded.subscription_id,
           price_id = excluded.price_id, status = excluded.status, period_end = excluded.period_end,
           cancel_at_period_end = excluded.cancel_at_period_end, updated_at = excluded.updated_at`
      )
        .bind(
          sub.metadata.user_id,
          sub.customer,
          sub.id,
          item?.price.id ?? null,
          sub.status,
          end ? end * 1000 : null,
          sub.cancel_at_period_end ? 1 : 0,
          Date.now()
        )
        .run();
    }
  }
  return json({ received: true });
}

/** Avant d'effacer un compte : sans cela, Stripe continuerait de prélever. */
export async function cancelSubscription(env: Env, userId: string): Promise<void> {
  const row = await getRow(env, userId);
  if (!row?.subscription_id || ["canceled", "incomplete_expired"].includes(row.status)) return;
  await stripe(env, `subscriptions/${encodeURIComponent(row.subscription_id)}`, undefined, "DELETE");
}
