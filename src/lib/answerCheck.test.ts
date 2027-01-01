import assert from "node:assert/strict";
import { test } from "node:test";

import { checkAnswer, type Verdict } from "./answerCheck.ts";

const CASES: [given: string, expected: string, Verdict][] = [
  ["2x+3", "3+2x", "right"],
  ["0,5", "1/2", "right"],
  ["f'(x) = 2x", "$2x$", "right"],
  ["√2/2", "\\frac{\\sqrt{2}}{2}", "right"],
  ["3x²", "3x^2", "right"],
  ["(x+1)^2", "x²+2x+1", "right"],
  ["La Mitochondrie.", "la mitochondrie", "right"],
  // Une réponse courte contenue dans la bonne réponse n'est pas juste pour autant.
  ["x", "2x+3", "wrong"],
  ["2", "2x+3", "wrong"],
  ["12", "120", "wrong"],
  ["a", "la photosynthèse", "wrong"],
  ["La fonction n'est pas continue", "La fonction est continue", "wrong"],
  ["3,14", "3,142", "unsure"],
  ["une énergie lumineuse devenue énergie chimique", "Conversion de l'énergie lumineuse en énergie chimique", "unsure"],
];

for (const [given, expected, verdict] of CASES) {
  test(`« ${given} » pour « ${expected} » : ${verdict}`, () => assert.equal(checkAnswer(given, expected), verdict));
}
