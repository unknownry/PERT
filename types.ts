import type { Noeud } from "./disposition.js";

export type { Noeud };

export type Tache = {
    nom: string;
    duree: number;
    precedents: Set<string>;
    Ttot?: number;  // T  : début au plus tôt  (indéfini avant calculerDates)
    Ttard?: number; // T* : début au plus tard (indéfini avant calculerDates)
    margeTotale?: number; // MT = T* - T             (indéfini avant calculerDates)
    margeLibre?: number;  // ML = t(v) - t(u) - V(u,v) (indéfini avant calculerDates)
};

export type Etape = Noeud & {
    ttot?: number;  // t  : date au plus tôt  (indéfini avant calculerDates)
    ttard?: number; // t* : date au plus tard (indéfini avant calculerDates)
};

// Graphe PERT NON SIMPLIFIÉ
// chaque tâche X a ses propres événements dX (début) et fX (fin) :
//   dX ──X(durée)──▶ fX         tâche réelle (trait plein)
//   fP ─ ─ ─ ─ ─ ─ ▶ dX         tâche fictive (pointillés), pour chaque précédent P
//   d - - ▶ dX  pour les tâches sans précédent,  fX - - ▶ f  pour les tâches sans successeur
export type Arc = { de: string; vers: string; tache: Tache | null }; // null = tâche fictive
export type GraphePert = { evenements: Etape[]; arcs: Arc[] };
