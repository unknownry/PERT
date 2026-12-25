import type { Tache } from "../types.js";
import { calculerNiveaux } from "./etape1-niveaux.js";

// Nettoyage du tableau avant la simplification (ajout du projet, absent du cours).
// Le graphe non simplifié, lui, garde tous les précédents saisis.
//
// Un précédent P de X est redondant quand un autre précédent Q de X vient déjà après P.
// Exemple : A dépend de B et C, et C dépend de B. Attendre C suffit, donc on retire B.
// Les dates ne changent pas, mais le graphe PERT a moins de tâches fictives.
//
// Modifie les tâches sur place et renvoie ce qui a été retiré, par ex. ["B pour A"].
export function supprimerRedondances(taches: Iterable<Tache>): string[] {
    const liste = [...taches];

    // Ancêtres d'une tâche = ses précédents + les ancêtres de ses précédents.
    // Dans l'ordre des niveaux, les ancêtres des précédents sont déjà connus.
    const ancetres = new Map<string, Set<string>>();
    for (const niveau of calculerNiveaux(liste)) for (const t of niveau) {
        ancetres.set(t.nom, new Set([...t.precedents].flatMap(p => [p, ...ancetres.get(p)!])));
    }

    const retires: string[] = [];
    for (const t of liste) {
        const precs = [...t.precedents];
        const redondants = precs.filter(p => precs.some(q => ancetres.get(q)!.has(p)));
        for (const p of redondants) {
            t.precedents.delete(p);
            retires.push(`${p} pour ${t.nom}`);
        }
    }
    return retires;
}
