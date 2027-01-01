import { api, linkService, unlinkService } from "./auth.ts";
import { SERVICE_NAMES, ServiceLogo, type ServiceId } from "./ServiceLogo.tsx";
import { Badge, Button, Message, useAction, useLoad } from "./ui.tsx";

export interface ServiceState {
  id: ServiceId;
  ready: boolean;
  linked: boolean;
  accountId?: string;
  files: boolean;
  calendar: boolean;
  scopes: string[];
}
export interface Services {
  hasPassword: boolean;
  providers: ServiceState[];
}
export const loadServices = () => api<Services>("/api/integrations");

const USES: Record<ServiceId, string> = {
  google: "Connexion, fichiers de Drive dans tes cours, et Google Agenda dans ton emploi du temps.",
  microsoft: "Connexion, fichiers de OneDrive, et calendrier Outlook dans ton emploi du temps.",
  apple: "Connexion seulement. Apple n'ouvre pas son calendrier aux sites web.",
  notion: "Connexion et import de tes pages dans tes cours.",
};

/** Services reliés au compte. Rien n'est affiché comme relié sans l'être vraiment. */
export function IntegrationsPanel() {
  const { data, error, reload } = useLoad(loadServices);
  const { busy, run, message } = useAction();
  if (error) return <Message tone="error">{error}</Message>;
  if (!data) return <p className="text-sm text-[var(--foreground-muted)]">Chargement…</p>;
  const linkedCount = data.providers.filter((p) => p.linked).length;

  return (
    <div className="xelup-in space-y-4">
      {message}
      <ul className="grid gap-4 sm:grid-cols-2">
        {data.providers.map((service) => {
          const missing = service.linked && service.scopes.length > 0 && !(service.files && service.calendar);
          // Sans mot de passe, le dernier service relié est la seule façon d'entrer.
          const onlyWayIn = !data.hasPassword && linkedCount === 1;
          return (
            <li
              key={service.id}
              className="flex flex-col gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-5"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-3 text-sm font-semibold">
                  <ServiceLogo id={service.id} />
                  {SERVICE_NAMES[service.id]}
                </span>
                <Badge on={service.linked}>{service.linked ? "Relié" : service.ready ? "Non relié" : "Bientôt"}</Badge>
              </div>
              <p className="flex-1 text-sm leading-relaxed text-[var(--foreground-muted)]">{USES[service.id]}</p>
              {service.ready && (
                <div className="flex flex-wrap gap-2.5">
                  {(!service.linked || missing) && (
                    <Button tone="main" busy={busy} onClick={() => void run(() => linkService(service.id, service.scopes))}>
                      {missing ? "Autoriser fichiers et agenda" : "Relier"}
                    </Button>
                  )}
                  {service.linked && service.accountId && (
                    <Button
                      disabled={busy || onlyWayIn}
                      title={onlyWayIn ? "Ajoute d'abord un mot de passe dans Sécurité" : undefined}
                      onClick={async () => {
                        if (await run(() => unlinkService(service.accountId!), `${SERVICE_NAMES[service.id]} n'est plus relié.`)) reload();
                      }}
                    >
                      Retirer
                    </Button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <p className="text-xs leading-relaxed text-[var(--foreground-muted)]">
        XELUP ne voit que les fichiers Drive que tu choisis toi-même. Tu peux retirer un service à tout moment.
      </p>
    </div>
  );
}
