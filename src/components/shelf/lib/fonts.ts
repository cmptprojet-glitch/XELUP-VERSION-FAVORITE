// Waits for every face the window uses and for the photos: the layout is measured from the text widths.
import { AVATAR, PHOTO } from "../content";

const FACES = ['400 1em "Geist"', '450 1em "Geist"', '500 1em "Geist"', '600 1em "Geist"', '400 1em "Geist Mono"'];

function decode(src: string) {
  const img = new Image();
  img.src = src;
  return img.decode().catch(() => undefined);
}

export async function loadAssets() {
  try {
    await Promise.all([...FACES.map((f) => document.fonts.load(f)), decode(PHOTO), decode(AVATAR)]);
    await document.fonts.ready;
  } catch {
    // Fall back to system fonts; the layout is measured from whatever loaded.
  }
}
