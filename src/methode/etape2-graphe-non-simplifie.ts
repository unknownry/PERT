import type { Arc, GraphePert, Tache } from "../types.js";

// ÉTAPE 2 : graphe non simplifié
//
// d = début du projet, f = fin du projet.
// Chaque tâche X a deux étapes à elle : dX (début) et fX (fin).
//
//   dX ──X(durée)──▶ fX    la tâche elle-même (trait plein)
//   d  - - - - - - ▶ dX    si X n'a pas de précédent
//   fP - - - - - - ▶ dX    pour chaque précédent P de X
//   fX - - - - - - ▶ f     si aucune tâche n'attend X
//
// Les pointillés sont des tâches fictives de durée nulle : elles indiquent seulement un ordre.
export function construireGrapheNonSimplifie(taches: Iterable<Tache>): GraphePert {
    const liste = [...taches];

    // Crée toutes les étapes, sans prédécesseur pour l'instant
    const precedents = new Map<string, Set<string>>([["d", new Set()]]);
    for (const t of liste) {
        precedents.set("d" + t.nom, new Set());
        precedents.set("f" + t.nom, new Set());
    }
    precedents.set("f", new Set());

    // Ajoute une flèche et note `de` parmi les prédécesseurs de `vers`
    const arcs: Arc[] = [];
    const lier = (de: string, vers: string, tache: Tache | null) => {
        precedents.get(vers)!.add(de);
        arcs.push({ de, vers, tache });
    };

    // Une tâche citée comme précédent a au moins un successeur
    const ontSuccesseur = new Set(liste.flatMap(t => [...t.precedents]));
    for (const t of liste) {
        lier("d" + t.nom, "f" + t.nom, t);
        if (t.precedents.size === 0) lier("d", "d" + t.nom, null);
        for (const p of t.precedents) lier("f" + p, "d" + t.nom, null);
        if (!ontSuccesseur.has(t.nom)) lier("f" + t.nom, "f", null);
    }

    const evenements = [...precedents].map(([nom, precs]) => ({ nom, precedents: precs }));
    return { evenements, arcs };
}
