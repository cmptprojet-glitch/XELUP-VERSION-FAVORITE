import assert from "node:assert/strict";
import { test } from "node:test";

import { addedEvents, mergeCalendars, ownOnly, toCalendarEvents } from "./linkedCalendar.ts";

const own = [{ day: new Date(2027, 0, 5), events: [{ id: 7, name: "Maths", time: "18:00", endTime: "19:00", datetime: "2027-01-05" }] }];
const remote = toCalendarEvents(
  [
    { id: "a", title: "Cours de piano", start: new Date(2027, 0, 5, 14).toISOString(), end: new Date(2027, 0, 5, 15).toISOString(), allDay: false },
    { id: "b", title: "Vacances", start: "2027-01-09", end: "2027-01-11", allDay: true },
  ],
  "Google Agenda"
);

test("les événements reliés s'affichent à l'heure locale, sur le bon jour", () => {
  const merged = mergeCalendars(own, remote);
  assert.deepEqual(merged.map((d) => d.events.map((e) => `${e.name} ${e.time}`)), [["Maths 18:00", "Cours de piano 14:00"], ["Vacances 08:00"], ["Vacances 08:00"]]);
});
test("ils ne sont jamais enregistrés dans XELUP", () => {
  assert.deepEqual(ownOnly(mergeCalendars(own, remote)), own);
});
test("seuls les nouveaux créneaux de l'élève sont à copier", () => {
  const next = [{ ...own[0], events: [...own[0].events, { ...own[0].events[0], id: 8, name: "SVT" }, remote[0]] }];
  assert.deepEqual(addedEvents(own, next).map((e) => e.name), ["SVT"]);
});
