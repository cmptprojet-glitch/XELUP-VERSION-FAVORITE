import { IS_CLOUD } from "../cloud/net.ts";

/** Cours, tâches et quiz d'exemple : seulement dans la version de démonstration.
 *  En ligne, un compte neuf est vide et ce qui est supprimé reste supprimé. */
export const SHOW_EXAMPLES = !IS_CLOUD;
