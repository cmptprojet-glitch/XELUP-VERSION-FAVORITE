import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";

import { verifyStripeSignature } from "./billing.ts";

const SECRET = "whsec_essai";
const BODY = '{"type":"customer.subscription.updated"}';
const sign = (time: number, body = BODY, secret = SECRET) =>
  `t=${time},v1=${createHmac("sha256", secret).update(`${time}.${body}`).digest("hex")}`;
const now = () => Math.floor(Date.now() / 1000);

test("seul un message signé par Stripe, récent et intact est accepté", async () => {
  assert.equal(await verifyStripeSignature(sign(now()), BODY, SECRET), true);
  assert.equal(await verifyStripeSignature(sign(now()), `${BODY} `, SECRET), false);
  assert.equal(await verifyStripeSignature(sign(now(), BODY, "autre"), BODY, SECRET), false);
  assert.equal(await verifyStripeSignature(sign(now() - 3600), BODY, SECRET), false);
  assert.equal(await verifyStripeSignature("", BODY, SECRET), false);
});
