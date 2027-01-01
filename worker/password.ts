const encoder = new TextEncoder();

/** Le navigateur envoie une empreinte PBKDF2 (600 000 tours), jamais le mot de passe. */
export const DERIVED_PASSWORD = /^[0-9a-f]{64}$/;

const toHex = (bytes: Uint8Array) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

/**
 * Le calcul lent est fait côté navigateur, car l'offre gratuite limite le Worker à
 * 10 ms de calcul. L'empreinte reçue fait 256 bits : un SHA-256 salé suffit pour
 * qu'une copie de la base ne permette pas de se connecter.
 */
async function digest(salt: string, derived: string): Promise<Uint8Array> {
  return new Uint8Array(
    await crypto.subtle.digest("SHA-256", encoder.encode(`${salt}:${derived}`))
  );
}

export async function hashDerived(derived: string): Promise<string> {
  const salt = toHex(crypto.getRandomValues(new Uint8Array(16)));
  return `${salt}:${toHex(await digest(salt, derived))}`;
}

export async function verifyDerived(stored: string, derived: string): Promise<boolean> {
  const [salt, expected] = stored.split(":");
  if (!salt || !expected || !DERIVED_PASSWORD.test(derived)) return false;
  const actual = toHex(await digest(salt, derived));
  if (actual.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < actual.length; i++) {
    diff |= actual.charCodeAt(i) ^ expected.charCodeAt(i);
  }
  return diff === 0;
}
