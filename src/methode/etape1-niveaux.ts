import type { Noeud } from "../types.js";

// ÉTAPE 1 : niveaux de génération
//
// C0 = tâches sans précédent. On les barre dans la colonne « Précédents » du tableau.
// C1 = tâches dont tous les précédents sont barrés. On les barre à leur tour, etc.,
// jusqu'à ce que toutes les tâches soient placées.
//
// Exemple (entrepôt du cours) : C0={A,B}  C1={C,D,E}  C2={F,H}  C3={G}  C4={I}  C5={J}
//
// Lire les niveaux dans l'ordre garantit que chaque nœud vient après ses précédents.
// La fonction sert donc aussi à numéroter les étapes, à calculer les dates
// et à placer les colonnes du dessin.
export function calculerNiveaux<T extends Noeud>(noeuds: Iterable<T>): Set<T>[] {
    const niveaux: Set<T>[] = [];
    const barres = new Set<string>();  // noms déjà barrés dans la colonne « Précédents »
    const restants = new Set(noeuds);  // nœuds qui n'ont pas encore de niveau

    while (restants.size > 0) {
        // Le niveau contient chaque nœud restant dont tous les précédents sont barrés.
        // Sans précédent, la condition est toujours vraie : c'est ce qui donne C0.
        const niveau = new Set<T>();
        for (const n of restants) {
            if ([...n.precedents].every(p => barres.has(p))) niveau.add(n);
        }

        // Il reste des nœuds mais aucun ne peut avancer : ils s'attendent les uns les autres.
        if (niveau.size === 0)
            throw new Error("Les précédents forment une boucle (cycle) : impossible de construire le graphe.");

        // On barre seulement une fois le niveau complet. Sinon une tâche et son précédent
        // pourraient se retrouver dans le même niveau.
        niveaux.push(niveau);
        for (const n of niveau) {
            barres.add(n.nom);
            restants.delete(n);
        }
    }
    return niveaux;
}
