import { api } from "./auth.ts";
import { Badge, Button, Message, Panel, useAction, useLoad } from "./ui.tsx";

interface Billing {
  ready: boolean;
  plan: "free" | "plus";
  status: string | null;
  periodEnd: number | null;
  cancelAtPeriodEnd: boolean;
  plans: { id: "monthly" | "yearly"; amount: number; currency: string }[];
  limits: { free: number; plus: number };
}
interface AiStatus {
  enabled: boolean;
  used: number;
  limit: number;
  available: boolean;
}

const load = async () => {
  const [billing, ai] = await Promise.all([api<Billing>("/api/billing"), api<AiStatus>("/api/ai/status")]);
  return { billing, ai };
};
const price = (amount: number, currency: string) =>
  new Intl.NumberFormat("fr-FR", { style: "currency", currency }).format(amount / 100);
const day = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" });
const go = async (path: string, body?: object) => location.assign((await api<{ url: string }>(path, "POST", body)).url);

/** Formule actuelle et usage réel de l'assistant. Le paiement se fait chez Stripe, jamais ici. */
export function BillingPanel() {
  const { data, error } = useLoad(load);
  const { busy, run, message } = useAction();
  if (error) return <Message tone="error">{error}</Message>;
  if (!data) return <p className="text-sm text-[var(--foreground-muted)]">Chargement…</p>;
  const { billing, ai } = data;
  const plus = billing.plan === "plus";

  return (
    <div className="xelup-in space-y-5">
      <Panel
        title={plus ? "Formule Plus" : "Formule gratuite"}
        intro={
          plus && billing.periodEnd
            ? `${billing.cancelAtPeriodEnd ? "Elle s'arrête" : "Elle se renouvelle"} le ${day.format(billing.periodEnd)}.`
            : "Cours, tâches, emploi du temps, fiches, cartes, quiz, scan et dictée : tout est compris, sans limite de durée."
        }
        aside={<Badge on>Formule actuelle</Badge>}
      >
        <div>
          <div className="flex justify-between text-sm">
            <span>Assistant, aujourd&apos;hui</span>
            <span className="tabular-nums text-[var(--foreground-muted)]">
              {ai.enabled ? `${ai.used} sur ${ai.limit} demandes` : "Désactivé"}
            </span>
          </div>
          <div
            role="progressbar"
            aria-label="Demandes utilisées aujourd'hui"
            aria-valuemin={0}
            aria-valuemax={ai.limit}
            aria-valuenow={ai.used}
            className="mt-2.5 h-2 overflow-hidden rounded-full bg-[var(--surface-elevated)]"
          >
            <div
              className="h-full rounded-full bg-[#ff8a4c] transition-[width] duration-500"
              style={{ width: `${Math.min(100, (ai.used / ai.limit) * 100)}%` }}
            />
          </div>
        </div>
        {billing.status === "past_due" && (
          <Message tone="error">Le dernier paiement n&apos;est pas passé. Mets ta carte à jour pour garder la formule Plus.</Message>
        )}
        {billing.status && billing.ready && (
          <Button busy={busy} onClick={() => void run(() => go("/api/billing/portal"))}>
            Gérer mon abonnement et mes factures
          </Button>
        )}
      </Panel>

      {!plus && (
        <Panel
          title="Formule Plus"
          intro={`${billing.limits.plus} demandes à l'assistant par jour au lieu de ${billing.limits.free}. Le reste de XELUP est identique.`}
          aside={!billing.ready && <Badge on={false}>Bientôt</Badge>}
        >
          {billing.ready && (
            <div className="grid gap-3 sm:grid-cols-2">
              {billing.plans.map((plan) => (
                <Button
                  key={plan.id}
                  tone={plan.id === "yearly" || billing.plans.length === 1 ? "main" : "plain"}
                  busy={busy}
                  className="min-h-14"
                  onClick={() => void run(() => go("/api/billing/checkout", { plan: plan.id }))}
                >
                  {price(plan.amount, plan.currency)} {plan.id === "yearly" ? "par an" : "par mois"}
                </Button>
              ))}
            </div>
          )}
          <p className="text-xs leading-relaxed text-[var(--foreground-muted)]">
            {billing.ready
              ? "Paiement sur la page sécurisée de Stripe. XELUP ne voit jamais ta carte. Tu es mineur ? Demande l'accord d'un parent."
              : "Le paiement n'est pas encore ouvert. Aucune carte n'est demandée."}
          </p>
        </Panel>
      )}
      {message}
    </div>
  );
}
