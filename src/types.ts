// Types de données communs à tout le projet.

// Forme minimale d'un élément de graphe : un nom et les noms de ses précédents.
// Les tâches et les étapes ont toutes les deux cette forme, donc calculerNiveaux
// et disposer fonctionnent pour les deux.
export type Noeud = { nom: string; precedents: Set<string> };

// Une ligne du tableau de départ : tâche | durée | tâches précédentes.
// Les champs facultatifs sont vides au départ ; calculerDates les remplit (étape 4).
export type Tache = Noeud & {
    duree: number;
    Ttot?: number;        // T  : début au plus tôt
    Ttard?: number;       // T* : début au plus tard
    margeTotale?: number; // MT = T* - T
    margeLibre?: number;  // ML = t(m) - t(n) - durée, pour une tâche qui va de n à m
};

// Une étape (un cercle du dessin) : toutes les tâches qui y arrivent sont terminées,
// toutes les tâches qui en partent peuvent commencer.
export type Etape = Noeud & {
    ttot?: number;  // t  : date au plus tôt  (remplie par calculerDates)
    ttard?: number; // t* : date au plus tard (remplie par calculerDates)
};

// Une flèche du graphe, de l'étape `de` vers l'étape `vers` :
//   tache = une Tache  →  tâche réelle,  trait plein,  étiquette A(5)
//   tache = null       →  tâche fictive, pointillés,   durée 0
export type Arc = { de: string; vers: string; tache: Tache | null };

// Un graphe complet. Sert au graphe non simplifié comme au graphe PERT.
export type GraphePert = { evenements: Etape[]; arcs: Arc[] };
