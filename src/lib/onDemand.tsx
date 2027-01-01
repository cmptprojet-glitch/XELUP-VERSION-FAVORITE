import { lazy, Suspense, useRef, type ComponentType, type ReactNode } from "react";

const loaders: (() => Promise<unknown>)[] = [];

/** Un écran ou une fenêtre téléchargé seulement quand on l'ouvre, pour un démarrage léger.
 *  Une fenêtre (propriété « open ») n'est chargée qu'à sa première ouverture. */
export function onDemand<M, K extends keyof M>(
  load: () => Promise<M>,
  name: K,
  { fallback = null, preload = true }: { fallback?: ReactNode; preload?: boolean } = {}
): M[K] extends ComponentType<infer P> ? ComponentType<P> : never {
  if (preload) loaders.push(load);
  const Inner = lazy(async () => ({ default: (await load())[name] as ComponentType<object> }));
  function OnDemand(props: { open?: boolean }) {
    const opened = useRef(false);
    opened.current ||= props.open !== false;
    if (!opened.current) return null;
    return (
      <Suspense fallback={fallback}>
        <Inner {...props} />
      </Suspense>
    );
  }
  return OnDemand as never;
}

/** Une fois l'appli affichée, prépare les autres écrans un par un, sans gêner l'élève. */
export function preloadScreens() {
  const connection = (navigator as { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (connection?.saveData || /2g|3g/.test(connection?.effectiveType ?? "")) return;
  const next = () => {
    const load = loaders.shift();
    if (!load) return;
    void load()
      .catch(() => {})
      .then(() => window.setTimeout(next, 150));
  };
  window.setTimeout(next, 2500);
}
