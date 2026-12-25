import type { Tache } from "../types.js";
import { arrondir } from "./arrondi.js";

// Retard prévisionnel : utilise les marges une fois la méthode PERT terminée.
//
// La tâche X commence à T mais dure d' au lieu de d. Avec Δ = d' - d :
//   Tâches suivantes : elles sont décalées si X finit après leur début au plus tôt,
//                      c'est-à-dire si T + d' dépasse le plus petit T des suivantes.
//   Projet           : il est en retard de Δ - MT si Δ > MT.
//
// Pourquoi ne pas utiliser Δ - ML ? ML se mesure jusqu'à l'étape où X arrive. Quand seules des
// tâches fictives partent de cette étape, les tâches suivantes peuvent commencer plus tard
// qu'elle : Δ - ML annoncerait alors un décalage qui n'existe pas.
export type Retard = {
    tache: Tache;
    nouvelleDuree: number;   // d'
    depassement: number;     // Δ = d' - d
    finPrevue: number;       // T + d'
    finAuPlusTard: number;   // T* + d
    debutSuivantes: number | null; // plus petit T des tâches suivantes, null s'il n'y en a pas
    retardSuivantes: number; // max(0, T + d' - debutSuivantes)
    retardProjet: number;    // max(0, Δ - MT)
    finProjet: number;       // durée du projet sans retard
};

export function calculerRetard(taches: Iterable<Tache>, tache: Tache, nouvelleDuree: number): Retard {
    const liste = [...taches];
    const depassement = arrondir(nouvelleDuree - tache.duree);
    const finPrevue = arrondir(tache.Ttot! + nouvelleDuree);
    const suivantes = liste.filter(t => t.precedents.has(tache.nom));
    const debutSuivantes = suivantes.length ? Math.min(...suivantes.map(t => t.Ttot!)) : null;
    return {
        tache,
        nouvelleDuree,
        depassement,
        finPrevue,
        finAuPlusTard: arrondir(tache.Ttard! + tache.duree),
        debutSuivantes,
        retardSuivantes: debutSuivantes === null ? 0 : Math.max(0, arrondir(finPrevue - debutSuivantes)),
        retardProjet: Math.max(0, arrondir(depassement - tache.margeTotale!)),
        finProjet: Math.max(...liste.map(t => arrondir(t.Ttot! + t.duree))),
    };
}
