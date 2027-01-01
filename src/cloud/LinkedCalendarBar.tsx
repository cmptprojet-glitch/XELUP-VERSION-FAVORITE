import { useEffect, useMemo, useState } from "react";
import type { CalendarData, CalendarEvent } from "../components/ui/fullscreen-calendar.tsx";
import { api, linkService } from "./auth.ts";
import { loadServices, type ServiceState } from "./IntegrationsPanel.tsx";
import { addedEvents, mergeCalendars, ownOnly, toCalendarEvents, type RemoteEvent } from "./linkedCalendar.ts";
import { IS_CLOUD } from "./net.ts";
import { ServiceLogo, type ServiceId } from "./ServiceLogo.tsx";
import { Button, useAction } from "./ui.tsx";

const NAMES: Partial<Record<ServiceId, string>> = { google: "Google Agenda", microsoft: "Calendrier Outlook" };
const COPY_KEY = "atelier_noir_calendar_copy_v1";
const DAY = 86_400_000;

/** Emploi du temps enrichi des agendas reliés. Renvoie ce qu'il faut afficher et la ligne de réglage. */
export function useLinkedCalendars(own: CalendarData[], setOwn: (next: CalendarData[]) => void, active: boolean) {
  const [services, setServices] = useState<ServiceState[]>([]);
  const [remote, setRemote] = useState<CalendarEvent[]>([]);
  const [copy, setCopy] = useState(() => localStorage.getItem(COPY_KEY) === "1");
  const { busy, run, message } = useAction();

  const refresh = (list: ServiceState[]) =>
    run(async () => {
      const range = `from=${new Date(Date.now() - 31 * DAY).toISOString()}&to=${new Date(Date.now() + 120 * DAY).toISOString()}`;
      const all = await Promise.all(
        list
          .filter((s) => s.calendar)
          .map(async ({ id }) => {
            const { events } = await api<{ events: RemoteEvent[] }>(`/api/integrations/${id}/events?${range}`);
            return toCalendarEvents(events, NAMES[id]!);
          })
      );
      // Un numéro unique pour chaque événement, tous agendas confondus.
      setRemote(all.flat().map((event, i) => ({ ...event, id: -(i + 1) })));
    });

  useEffect(() => {
    if (!IS_CLOUD || !active) return;
    loadServices()
      .then(({ providers }) => {
        const list = providers.filter((p) => p.ready && NAMES[p.id]);
        setServices(list);
        if (list.some((s) => s.calendar)) void refresh(list);
      })
      .catch(() => {});
  }, [active]);

  const linked = services.filter((s) => s.calendar);
  const data = useMemo(() => mergeCalendars(own, remote), [own, remote]);

  const change = (next: CalendarData[]) => {
    const mine = ownOnly(next);
    const fresh = copy && linked.length ? addedEvents(own, mine) : [];
    setOwn(mine);
    if (!fresh.length) return;
    void run(
      () =>
        Promise.all(
          fresh.map((event) =>
            api(`/api/integrations/${linked[0].id}/events`, "POST", {
              title: event.name,
              description: event.description ?? "",
              start: new Date(`${event.datetime}T${event.time}`).toISOString(),
              end: new Date(`${event.datetime}T${event.endTime ?? event.time}`).toISOString(),
            })
          )
        ),
      `Ajouté aussi dans ${NAMES[linked[0].id]}.`
    );
  };

  const bar = services.length > 0 && (
    <div className="mx-auto flex w-full max-w-5xl shrink-0 flex-wrap items-center gap-x-4 gap-y-2 px-4 pt-3 text-sm sm:px-6">
      {services.map((service) =>
        service.calendar ? (
          <span key={service.id} className="inline-flex items-center gap-2 font-medium text-[var(--foreground)]">
            <ServiceLogo id={service.id} />
            {NAMES[service.id]}
          </span>
        ) : (
          <Button key={service.id} disabled={busy} onClick={() => void run(() => linkService(service.id, service.scopes))}>
            <ServiceLogo id={service.id} />
            Relier {NAMES[service.id]}
          </Button>
        )
      )}
      {linked.length > 0 && (
        <>
          <button
            type="button"
            disabled={busy}
            onClick={() => void refresh(services)}
            className="cursor-pointer rounded-lg py-1.5 text-[var(--foreground-muted)] underline-offset-4 hover:text-[var(--foreground)] hover:underline disabled:opacity-55"
          >
            {busy ? "Mise à jour…" : "Actualiser"}
          </button>
          <label className="inline-flex cursor-pointer items-center gap-2 text-[var(--foreground-muted)]">
            <input
              type="checkbox"
              className="size-4 accent-[#ff8a4c]"
              checked={copy}
              onChange={(e) => {
                setCopy(e.target.checked);
                localStorage.setItem(COPY_KEY, e.target.checked ? "1" : "0");
              }}
            />
            Y copier mes nouveaux créneaux
          </label>
        </>
      )}
      {message}
    </div>
  );

  return { data, change, bar };
}
