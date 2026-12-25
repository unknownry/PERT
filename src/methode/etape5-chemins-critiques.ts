import type { Tache } from "../types.js";
import { arrondir } from "./arrondi.js";

// ÉTAPE 5 : chemins critiques (à appeler après calculerDates)
//
// Une tâche est critique quand MT = 0 : tout retard sur elle retarde le projet.
// Un chemin critique est une suite de tâches critiques qui s'enchaînent sans attente,
// du début à la fin du projet. Il peut y en avoir plusieurs : on les renvoie tous.
export function cheminsCritiques(taches: Iterable<Tache>): Tache[][] {
    const liste = [...taches];
    const critiques = liste.filter(t => t.margeTotale === 0);
    const chemins: Tache[][] = [];

    // Prolonge le chemin avec chaque tâche critique qui suit la dernière, notée x,
    // et qui commence exactement quand x finit. Si plusieurs tâches conviennent,
    // chaque appel récursif continue sur sa propre copie du chemin.
    // Si aucune ne convient, x termine le projet : le chemin est complet.
    const suivre = (chemin: Tache[]) => {
        const x = chemin[chemin.length - 1]!;
        const suivantes = critiques.filter(y => y.precedents.has(x.nom) && y.Ttot === arrondir(x.Ttot! + x.duree));
        if (suivantes.length === 0) chemins.push(chemin);
        for (const y of suivantes) suivre([...chemin, y]);
    };

    for (const t of critiques) if (t.precedents.size === 0) suivre([t]);
    return chemins;
}
