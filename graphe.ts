import { calculerDates } from "./calculs.js";
import type { Arc, GraphePert, Noeud, Tache } from "./types.js";

export function calculerNiveaux<T extends Noeud>(taches: Iterable<T>): Set<T>[] {
    const niveaux: Set<T>[] = [];
    const placees = new Set<string>();
    const restantes = new Set(taches);

    while (restantes.size > 0) {
        const niveau = new Set<T>();
        for (const t of restantes) {
            if ([...t.precedents].every(p => placees.has(p))) {
                niveau.add(t);
            }
        }
        if (niveau.size === 0) throw new Error("Cycle detected");

        niveaux.push(niveau);
        for (const t of niveau) {
            placees.add(t.nom);
            restantes.delete(t);
        }
    }
    return niveaux;
}

// Retire les précédents redondants, sur place : P est redondant pour X quand un autre précédent Q
// de X vient déjà après P (A dépend de C et B, C dépend de B  →  A ne dépend que de C).
// Les dates ne changent pas, mais les graphes ont besoin de moins de tâches fictives.
// Renvoie ce qui a été retiré, par ex. ["B pour A"]. Les tâches ne doivent pas former de cycle.
export function supprimerRedondances(taches: Iterable<Tache>): string[] {
    const liste = [...taches];

    // Tous les ancêtres de chaque tâche. Dans l'ordre des niveaux, ceux des précédents sont déjà connus.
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

export function construireGrapheNonSimplifie(taches: Iterable<Tache>): GraphePert {
    const liste = [...taches];
    const precedents = new Map<string, Set<string>>([["d", new Set()]]);
    for (const t of liste) {
        precedents.set("d" + t.nom, new Set());
        precedents.set("f" + t.nom, new Set());
    }
    precedents.set("f", new Set());

    const arcs: Arc[] = [];
    const lier = (de: string, vers: string, tache: Tache | null) => {
        precedents.get(vers)!.add(de);
        arcs.push({ de, vers, tache });
    };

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

// Graphe PERT (graphe simplifié) : seulement les étapes nécessaires, numérotées de 1 (début) à n (fin).
// Part du graphe non simplifié et retire les tâches fictives chaque fois que
// fusionner leurs deux événements ne change pas les antériorités :
//   - des événements qui ont exactement les mêmes prédécesseurs forment une seule étape ;
//   - un arc fictif u - -▶ v est retiré quand c'est le seul arc qui sort de u
//     (u fusionne dans v) ou le seul arc qui entre dans v (v fusionne dans u),
//     sauf si deux tâches réelles relieraient alors la même paire d'étapes
//     (cette tâche fictive est nécessaire et elle est gardée).
// Calcule aussi les dates et les marges : t, t* des étapes ; T, T*, MT, ML des tâches (modifiées sur place).
export function construireGraphePert(taches: Iterable<Tache>): GraphePert {
    const depart = construireGrapheNonSimplifie(taches);
    const noeuds = new Set(depart.evenements.map(e => e.nom));
    let arcs = [...depart.arcs];

    // Remplace `ancien` par `nouveau` partout, sans les boucles ni les arcs en double (une tâche réelle l'emporte sur une fictive).
    // Renvoie false sans rien changer si deux tâches réelles relieraient les mêmes étapes, ou si une tâche réelle formerait une boucle.
    const fusionner = (ancien: string, nouveau: string): boolean => {
        const renommer = (nom: string) => nom === ancien ? nouveau : nom;
        const resultat = new Map<string, Arc>();
        for (const a of arcs) {
            const b: Arc = { de: renommer(a.de), vers: renommer(a.vers), tache: a.tache };
            const cle = `${b.de}>${b.vers}`;
            const boucle = b.de === b.vers;
            if (b.tache && (boucle || resultat.get(cle)?.tache)) return false;
            if (!boucle && (b.tache || !resultat.has(cle))) resultat.set(cle, b);
        }
        arcs = [...resultat.values()];
        noeuds.delete(ancien);
        return true;
    };

    // 1. Les événements qui ont les mêmes prédécesseurs (atteints seulement par des tâches fictives) forment une seule étape
    const parPredecesseurs = new Map<string, string>();
    for (const n of [...noeuds]) {
        const entrants = arcs.filter(a => a.vers === n);
        if (entrants.length === 0 || entrants.some(a => a.tache)) continue;
        const cle = entrants.map(a => a.de).sort().join(",");
        const existant = parPredecesseurs.get(cle);
        if (existant === undefined) parPredecesseurs.set(cle, n);
        else fusionner(n, existant);
    }

    // 2. Retire les tâches fictives qui ne sont pas nécessaires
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

    // 3. Numérote les étapes niveau par niveau : début = 1, fin = dernier numéro
    const etapes = [...noeuds].map(nom => ({
        nom,
        precedents: new Set(arcs.filter(a => a.vers === nom).map(a => a.de)),
    }));
    const numeros = new Map<string, string>();
    for (const niveau of calculerNiveaux(etapes)) for (const e of niveau) numeros.set(e.nom, String(numeros.size + 1));

    const numero = (nom: string) => numeros.get(nom)!;
    const evenements = etapes.map(e => ({ nom: numero(e.nom), precedents: new Set([...e.precedents].map(numero)) }));
    const arcsNumerotes = arcs.map(a => ({ de: numero(a.de), vers: numero(a.vers), tache: a.tache }));

    // 4. Dates et marges des étapes et des tâches
    const graphe: GraphePert = { evenements, arcs: arcsNumerotes };
    calculerDates(graphe);
    return graphe;
}
