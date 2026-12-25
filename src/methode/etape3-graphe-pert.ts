import type { Arc, GraphePert, Tache } from "../types.js";
import { calculerNiveaux } from "./etape1-niveaux.js";
import { construireGrapheNonSimplifie } from "./etape2-graphe-non-simplifie.js";

// ÉTAPE 3 : graphe PERT (graphe simplifié)
//
// Part du graphe non simplifié, fusionne les étapes reliées par une tâche fictive quand
// c'est possible, puis numérote les étapes restantes de 1 (début) à n (fin).
// Une fusion n'est permise que si elle ne change aucune antériorité.
//
// Les dates ne sont pas calculées ici : c'est le rôle de calculerDates (étape 4).
export function construireGraphePert(taches: Iterable<Tache>): GraphePert {
    const depart = construireGrapheNonSimplifie(taches);
    const noeuds = new Set(depart.evenements.map(e => e.nom));
    let arcs = [...depart.arcs];

    // Remplace l'étape `ancien` par `nouveau` dans tous les arcs.
    // Renvoie false, sans rien changer, si la fusion est interdite.
    const fusionner = (ancien: string, nouveau: string): boolean => {
        const renommer = (nom: string) => nom === ancien ? nouveau : nom;
        const resultat = new Map<string, Arc>(); // clé « de>vers » : un seul arc par paire d'étapes
        for (const a of arcs) {
            const b: Arc = { de: renommer(a.de), vers: renommer(a.vers), tache: a.tache };
            const cle = `${b.de}>${b.vers}`;
            const boucle = b.de === b.vers;

            // Interdit : une tâche réelle qui revient sur elle-même, ou deux tâches réelles
            // avec la même origine et la même extrémité (remarque 2 du cours).
            if (b.tache && (boucle || resultat.get(cle)?.tache)) return false;

            // Une tâche fictive devenue une boucle disparaît. Si une tâche réelle et une
            // fictive relient la même paire, on garde la réelle.
            if (!boucle && (b.tache || !resultat.has(cle))) resultat.set(cle, b);
        }
        arcs = [...resultat.values()];
        noeuds.delete(ancien);
        return true;
    };

    // 3a. Regroupe les étapes qui attendent exactement les mêmes choses.
    //     Exemple : si C et E dépendent seulement de A, dC et dE deviennent une seule étape.
    const parPredecesseurs = new Map<string, string>();
    for (const n of [...noeuds]) {
        const entrants = arcs.filter(a => a.vers === n);
        if (entrants.length === 0 || entrants.some(a => a.tache)) continue; // d, ou étape fX
        const cle = entrants.map(a => a.de).sort().join(",");
        const existant = parPredecesseurs.get(cle);
        if (existant === undefined) parPredecesseurs.set(cle, n);
        else fusionner(n, existant);
    }

    // 3b. Supprime les tâches fictives inutiles. Une tâche fictive u - -▶ v est inutile si :
    //       - c'est la seule flèche qui sort de u : personne d'autre n'attend u seul ;
    //       - ou la seule qui entre dans v : v n'attend rien d'autre que u.
    //     Chaque fusion change la liste des arcs, donc on reprend le parcours au début.
    let change = true;
    while (change) {
        change = false;
        for (const a of arcs) {
            if (a.tache) continue;
            const sortants = arcs.filter(b => b.de === a.de).length;
            const entrants = arcs.filter(b => b.vers === a.vers).length;
            if (sortants === 1 && fusionner(a.de, a.vers)) { change = true; break; }
            if (entrants === 1 && fusionner(a.vers, a.de)) { change = true; break; }
        }
    }

    // 3c. Numérote les étapes niveau par niveau : début = 1, fin = n
    const etapes = [...noeuds].map(nom => ({
        nom,
        precedents: new Set(arcs.filter(a => a.vers === nom).map(a => a.de)),
    }));
    const numeros = new Map<string, string>();
    for (const niveau of calculerNiveaux(etapes))
        for (const e of niveau) numeros.set(e.nom, String(numeros.size + 1));

    // Remplace les noms provisoires (dA, fB...) par les numéros
    const numero = (nom: string) => numeros.get(nom)!;
    return {
        evenements: etapes.map(e => ({ nom: numero(e.nom), precedents: new Set([...e.precedents].map(numero)) })),
        arcs: arcs.map(a => ({ de: numero(a.de), vers: numero(a.vers), tache: a.tache })),
    };
}
