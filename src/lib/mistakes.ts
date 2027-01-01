import {
  loadFlashcardDecks,
  normalizeFlashcardDeck,
  saveFlashcardDecks,
  type FlashcardDeck,
} from "../types/flashcards.ts";

/** Carnet d'erreurs : chaque erreur de quiz devient une carte qui revient au bon moment. */

export const MISTAKES_DECK_PREFIX = "deck-erreurs-";
const MAX_CARDS = 150;

export interface Mistake {
  subject: string;
  question: string;
  answer: string;
  explanation?: string;
}

const deckId = (subject: string) =>
  MISTAKES_DECK_PREFIX +
  subject
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-");

/** Ajoute les erreurs aux cartes à revoir. Renvoie le nombre de cartes ajoutées ou remises à zéro. */
export function rememberMistakes(mistakes: Mistake[]): number {
  const usable = mistakes.filter((m) => m.question.trim() && m.answer.trim());
  if (!usable.length) return 0;
  const decks = loadFlashcardDecks();
  const now = Date.now();
  usable.forEach((m, i) => {
    const id = deckId(m.subject);
    let deck = decks.find((d) => d.id === id);
    if (!deck) {
      deck = normalizeFlashcardDeck({
        id,
        title: `Mes erreurs · ${m.subject}`,
        subject: m.subject,
        description: "Tes erreurs de quiz, à revoir jusqu'à ce qu'elles soient acquises.",
        algorithm: "fsrs",
        cards: [],
        createdAt: now,
      });
      decks.unshift(deck);
    }
    const known = deck.cards.find((c) => c.front === m.question);
    const card: FlashcardDeck["cards"][number] = {
      id: known?.id ?? `err-${now}-${i}`,
      type: "qa",
      front: m.question,
      back: m.answer,
      deepExplanation: m.explanation?.trim() || undefined,
      repetitions: 0,
      intervalDays: 0,
      easeFactor: 2.5,
      nextReviewAt: 0,
      totalReviews: known?.totalReviews ?? 0,
      correctReviews: known?.correctReviews ?? 0,
      fsrsLapses: (known?.fsrsLapses ?? -1) + 1,
    };
    deck.cards = [card, ...deck.cards.filter((c) => c !== known)].slice(0, MAX_CARDS);
    deck.updatedAt = now;
  });
  saveFlashcardDecks(decks);
  return usable.length;
}

/** Les notions les plus fragiles, données à l'assistant pour qu'il y revienne. */
export function weakPoints(max = 6): string[] {
  return loadFlashcardDecks()
    .filter((d) => d.id.startsWith(MISTAKES_DECK_PREFIX))
    .flatMap((d) => d.cards.filter((c) => c.repetitions < 2).map((c) => ({ subject: d.subject, ...c })))
    .sort((a, b) => (b.fsrsLapses ?? 0) - (a.fsrsLapses ?? 0))
    .slice(0, max)
    .map((c) => `${c.subject} : ${c.front.replace(/\s+/g, " ").slice(0, 120)}`);
}
