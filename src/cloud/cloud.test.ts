import assert from "node:assert/strict";
import { test } from "node:test";
import { emailState, resetPasswordEmail, sendEmail } from "../../worker/email.ts";
import { hashDerived, verifyDerived } from "../../worker/password.ts";
import { derivePassword } from "./auth.ts";
import { parseEmailLink } from "./emailLink.ts";
import { isSyncedKey } from "./sync.ts";

test("seules les données de travail sont sauvegardées en ligne", () => {
  assert.ok(isSyncedKey("atelier_noir_kanban_v1"));
  assert.ok(isSyncedKey("xelup_doc_notes_f-123"));
  assert.ok(isSyncedKey("edulia_progression_state_v1"));
  assert.ok(!isSyncedKey("atelier_noir_api_connections_v1"));
  assert.ok(!isSyncedKey("atelier_noir_billing_prefs_v1"));
  assert.ok(!isSyncedKey("edulia_apicache_v3:abc"));
  assert.ok(!isSyncedKey("cloud:xelup:meta"));
});

test("le mot de passe est vérifié sans être stocké", async () => {
  const derived = await derivePassword(" Awa@Example.com ", "motdepasse-solide");
  assert.match(derived, /^[0-9a-f]{64}$/);
  assert.equal(derived, await derivePassword("awa@example.com", "motdepasse-solide"));
  const stored = await hashDerived(derived);
  assert.ok(!stored.includes(derived));
  assert.ok(await verifyDerived(stored, derived));
  assert.ok(!(await verifyDerived(stored, await derivePassword("awa@example.com", "autre"))));
});

test("le lien « mot de passe oublié » est relu correctement par l'application", () => {
  const mail = resetPasswordEmail("https://xelup.test", "jeton123", "awa+bac@example.com");
  const href = mail.text.match(/https:\S+/)![0];
  assert.deepEqual(parseEmailLink(href).reset, { token: "jeton123", email: "awa+bac@example.com" });
  assert.equal(parseEmailLink("https://xelup.test/").notice, null);
  assert.match(parseEmailLink("https://xelup.test/?email=confirme").notice!, /est confirmée/);
  assert.match(parseEmailLink("https://xelup.test/?email=confirme&error=TOKEN_EXPIRED").notice!, /plus valable/);
});

test("sans clé Resend, aucun e-mail ne part", async () => {
  assert.equal(emailState({}), "off");
  assert.equal(emailState({ RESEND_API_KEY: "x", EMAIL_FROM: "XELUP <onboarding@resend.dev>" }), "test");
  assert.equal(emailState({ RESEND_API_KEY: "x", EMAIL_FROM: "XELUP <bonjour@xelup.test>" }), "on");
  assert.equal(await sendEmail({}, "awa@example.com", { subject: "", html: "", text: "" }), false);
});
