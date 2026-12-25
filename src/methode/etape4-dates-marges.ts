import type { Arc, GraphePert } from "../types.js";
import { arrondir } from "./arrondi.js";
import { calculerNiveaux } from "./etape1-niveaux.js";

// ÉTAPE 4 : dates et marges
//
// V(n,m) = durée de la tâche qui va de l'étape n à l'étape m (0 pour une tâche fictive).
//
// Étapes :
//   t(m)  = max [ t(n)  + V(n,m) ]  sur les précédents n de m,   t(début) = 0
//   t*(n) = min [ t*(m) - V(n,m) ]  sur les suivants m de n,     t*(fin)  = t(fin)
//
// Tâche X qui va de n à m :
//   T(X)  = t(n)                     début au plus tôt
//   T*(X) = t*(m) - V(n,m)           début au plus tard
//   MT(X) = T*(X) - T(X)             marge totale : retard possible sans retarder le projet
//   ML(X) = t(m) - t(n) - V(n,m)     marge libre  : retard possible sans décaler l'étape m
//
// Ne renvoie rien : remplit les étapes et les tâches du graphe sur place.
export function calculerDates({ evenements, arcs }: GraphePert): void {
    const V = (a: Arc) => a.tache?.duree ?? 0;
    const etape = new Map(evenements.map(e => [e.nom, e]));
    const ordre = calculerNiveaux(evenements).flatMap(niveau => [...niveau]);

    // Aller : t, du début vers la fin. Une étape attend la dernière tâche qui y arrive (max).
    for (const m of ordre) {
        const entrants = arcs.filter(a => a.vers === m.nom);
        m.ttot = entrants.length ? Math.max(...entrants.map(a => arrondir(etape.get(a.de)!.ttot! + V(a)))) : 0;
    }

    // Retour : t*, de la fin vers le début. Aucune tâche suivante ne doit être en retard (min).
    const finProjet = Math.max(...evenements.map(e => e.ttot!));
    for (const n of [...ordre].reverse()) {
        const sortants = arcs.filter(a => a.de === n.nom);
        n.ttard = sortants.length ? Math.min(...sortants.map(a => arrondir(etape.get(a.vers)!.ttard! - V(a)))) : finProjet;
    }

    // Dates et marges des tâches réelles, à partir de leurs deux étapes
    for (const a of arcs) {
        if (!a.tache) continue;
        const n = etape.get(a.de)!, m = etape.get(a.vers)!;
        a.tache.Ttot = n.ttot!;
        a.tache.Ttard = arrondir(m.ttard! - a.tache.duree);
        a.tache.margeTotale = arrondir(a.tache.Ttard - a.tache.Ttot);
        a.tache.margeLibre = arrondir(m.ttot! - n.ttot! - a.tache.duree);
    }
}
