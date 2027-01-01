import assert from "node:assert/strict";
import { test } from "node:test";

import { linesToMarkdown } from "./ocrLayout.ts";

const line = (text: string, group = "1", height = 20, confidence = 90) => ({ text, group, height, confidence });

test("titres, listes et paragraphes sont remis en forme", () => {
  assert.equal(
    linesToMarkdown([
      line("Les suites", "1", 40),
      line("Une suite est une fonc-", "2"),
      line("tion définie sur N.", "2"),
      line("• Croissante", "3"),
      line("e Bornée", "3"),
    ]),
    "# Les suites\n\nUne suite est une fonction définie sur N.\n\n- Croissante\n- Bornée"
  );
});

test("un mot qui commence par « e » n'est pas pris pour une puce", () => {
  assert.equal(linesToMarkdown([line("et la suite converge vers zéro.")]), "et la suite converge vers zéro.");
  assert.equal(linesToMarkdown([line("élève sérieux, travail régulier.")]), "élève sérieux, travail régulier.");
});
