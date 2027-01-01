import assert from "node:assert/strict";
import { test } from "node:test";
import { hashDerived, verifyDerived } from "../../worker/password.ts";
import { derivePassword } from "./auth.ts";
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
