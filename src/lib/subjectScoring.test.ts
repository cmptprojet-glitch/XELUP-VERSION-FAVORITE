import assert from "node:assert/strict";
import { test } from "node:test";

import { decideSubject, rankSubjects, GENERIC_SUBJECT } from "./subjectScoring";
import { inferTableauSubject } from "./subjectColors";

const CHEMISTRY_BODY = `Formule topologique et semi-développée de l'acide
éthanoïque. Double liaison C=O (fonction carbonyle polarisée), groupe
fonctionnel caractéristique. Titrage acido-basique de la solution aqueuse,
équivalence repérée au saut de pH.`;

const MATHS_BODY = `Théorème de Pythagore dans un triangle rectangle. On calcule
l'hypoténuse, puis on vérifie la réciproque. Application à la fonction carrée et
à sa dérivée.`;

test("le tableau de chimie n'est plus classé en maths", () => {
  assert.equal(
    decideSubject("Formules topologique, semi-développée & titrage", CHEMISTRY_BODY),
    "Chimie"
  );
});

test("« fonction carbonyle » ne rapporte aucun point aux maths", () => {
  const ranked = rankSubjects("", "fonction carbonyle");
  assert.equal(ranked[0]?.subject, "Chimie");
  assert.ok(!ranked.some((r) => r.subject === "Mathématiques"));
});

test("un vrai tableau de maths reste en maths", () => {
  assert.equal(decideSubject("Théorème de Pythagore", MATHS_BODY), "Mathématiques");
});

test("le titre pèse plus que le corps", () => {
  const ranked = rankSubjects("Titrage acido-basique", "On calcule la dérivée.");
  assert.equal(ranked[0]?.subject, "Chimie");
});

test("les autres matières sont reconnues", () => {
  assert.equal(decideSubject("Lois de Newton et chute libre"), "Physique");
  assert.equal(decideSubject("Mitose et ADN en SVT"), "SVT");
  assert.equal(decideSubject("Kant et la conscience morale"), "Philosophie");
  assert.equal(decideSubject("Récursivité en Python (NSI)"), "NSI");
  assert.equal(decideSubject("Commentaire composé d'un poème de Baudelaire"), "Français");
});

test("rien n'est décidé quand le texte est vide ou vague", () => {
  assert.equal(decideSubject(""), null);
  assert.equal(decideSubject("Mes notes du jour"), null);
});

test("rien n'est décidé quand deux matières sont au coude à coude", () => {
  // One decisive term each, both in the body: no subject leads clearly.
  assert.equal(decideSubject("", "titrage et dérivée"), null);
});

test("un mot répété ne peut pas emporter la décision à lui seul", () => {
  const spam = Array.from({ length: 40 }, () => "fonction").join(" ");
  assert.notEqual(decideSubject("Titrage acido-basique", spam), "Mathématiques");
});

test("la matière enregistrée est prioritaire sur la devinette", () => {
  assert.equal(
    inferTableauSubject("Chimie", "Formules topologique & titrage", CHEMISTRY_BODY),
    "Chimie"
  );
});

test("une matière enregistrée générique laisse décider le score", () => {
  assert.equal(inferTableauSubject("Général", "Titrage acido-basique", ""), "Chimie");
  assert.equal(inferTableauSubject("", "Mes notes", ""), GENERIC_SUBJECT);
});

test("une matière personnalisée est conservée telle quelle", () => {
  assert.equal(inferTableauSubject("Option théâtre", "Titrage", ""), "Option théâtre");
});
