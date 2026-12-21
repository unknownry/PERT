import { calculerNiveaux } from "./graphe.js";
import type { Arc, GraphePert, Tache } from "./types.js";

// Calcule les dates de chaque étape et de chaque tâche. V(u,v) = durée de u→v (0 pour une tâche fictive).
// Étapes :
//   t   (au plus tôt) :  t(début) = 0,        t(v)  = max sur les prédécesseurs u de v de  t(u)  + V(u,v)
//   t*  (au plus tard) : t*(fin)  = t(fin),   t*(u) = min sur les successeurs v de u de  t*(v) - V(u,v)
// Tâche X = u→v :
//   T(X)  = t(u)              (début au plus tôt)
//   T*(X) = t*(v) - V(u,v)    (début au plus tard)
//   MT(X) = T*(X) - T(X)               (marge totale)
//   ML(X) = t(v) - t(u) - V(u,v)       (marge libre)
export function calculerDates({ evenements, arcs }: GraphePert) {
    const V = (a: Arc) => a.tache?.duree ?? 0;
    const ordre = calculerNiveaux(evenements).flatMap(n => [...n]); // ordre topologique
    const etape = new Map(evenements.map(e => [e.nom, e]));

    for (const v of ordre) {
        const entrants = arcs.filter(a => a.vers === v.nom);
        v.ttot = entrants.length ? Math.max(...entrants.map(a => etape.get(a.de)!.ttot! + V(a))) : 0;
    }
    const tFinal = Math.max(...evenements.map(e => e.ttot!));
    for (const u of [...ordre].reverse()) {
        const sortants = arcs.filter(a => a.de === u.nom);
        u.ttard = sortants.length ? Math.min(...sortants.map(a => etape.get(a.vers)!.ttard! - V(a))) : tFinal;
    }

    for (const a of arcs) {
        if (!a.tache) continue;
        const u = etape.get(a.de)!, v = etape.get(a.vers)!;
        a.tache.Ttot = u.ttot!;
        a.tache.Ttard = v.ttard! - a.tache.duree;
        a.tache.margeTotale = a.tache.Ttard - a.tache.Ttot;
        a.tache.margeLibre = v.ttot! - u.ttot! - a.tache.duree;
    }
}

// Tous les chemins critiques, sous forme de listes de tâches. À appeler après calculerDates.
// Un chemin part d'une tâche critique sans précédent, et va de X à Y quand Y est un
// successeur critique de X qui commence exactement à la fin de X (T(Y) = T(X) + durée(X)),
// jusqu'à une tâche qui se termine à la fin du projet.
export function cheminsCritiques(taches: Iterable<Tache>): Tache[][] {
    const liste = [...taches];
    const critiques = liste.filter(t => t.margeTotale === 0);
    const fin = Math.max(...liste.map(t => t.Ttot! + t.duree));
    const chemins: Tache[][] = [];

    const suivre = (chemin: Tache[]) => {
        const x = chemin[chemin.length - 1]!;
        if (x.Ttot! + x.duree === fin) chemins.push(chemin);
        for (const y of critiques)
            if (y.precedents.has(x.nom) && y.Ttot === x.Ttot! + x.duree) suivre([...chemin, y]);
    };
    for (const t of critiques) if (t.precedents.size === 0) suivre([t]);
    return chemins;
}

// Une tâche X prend une nouvelle durée d' au lieu de d ; elle commence à T (au plus tôt). Avec Δ = d' - d :
//   Δ ≤ ML        → aucune autre tâche n'est touchée
//   ML < Δ ≤ MT   → les tâches suivantes commencent jusqu'à Δ - ML plus tard, la fin du projet ne bouge pas
//   Δ > MT        → tout le projet est en retard de Δ - MT
export type Retard = {
    tache: Tache;
    nouvelleDuree: number;
    depassement: number;      // Δ = d' - d
    finPrevue: number;        // T + d'
    finAuPlusTard: number;    // T* + d
    retardSuivantes: number;  // max(0, Δ - ML)
    retardProjet: number;     // max(0, Δ - MT)
    finProjet: number;        // durée du projet (sans retard)
};

export function calculerRetard(taches: Iterable<Tache>, tache: Tache, nouvelleDuree: number): Retard {
    const depassement = nouvelleDuree - tache.duree;
    return {
        tache,
        nouvelleDuree,
        depassement,
        finPrevue: tache.Ttot! + nouvelleDuree,
        finAuPlusTard: tache.Ttard! + tache.duree,
        retardSuivantes: Math.max(0, depassement - tache.margeLibre!),
        retardProjet: Math.max(0, depassement - tache.margeTotale!),
        finProjet: Math.max(...[...taches].map(t => t.Ttot! + t.duree)),
    };
}
