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
    const directs = precedentsDirects(liste); // calculé d'abord sur les liens d'origine
    const retires: string[] = [];
    for (const t of liste) {
        const garder = directs.get(t.nom)!;
        for (const p of t.precedents) if (!garder.has(p)) retires.push(`${p} pour ${t.nom}`);
        t.precedents = garder;
    }
    return retires;
}

function precedentsDirects(taches: Iterable<Tache>): Map<string, Set<string>> {
    const parNom = new Map([...taches].map(t => [t.nom, t]));
    const ancetres = new Map<string, Set<string>>();
    const ancetresDe = (nom: string): Set<string> => {
        let res = ancetres.get(nom);
        if (res) return res;
        res = new Set();
        ancetres.set(nom, res);
        for (const p of parNom.get(nom)?.precedents ?? []) {
            res.add(p);
            for (const a of ancetresDe(p)) res.add(a);
        }
        return res;
    };
    const directs = new Map<string, Set<string>>();
    for (const t of parNom.values()) {
        const precs = [...t.precedents];
        directs.set(t.nom, new Set(precs.filter(p => !precs.some(q => q !== p && ancetresDe(q).has(p)))));
    }
    return directs;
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
export function construireGraphePert(taches: Iterable<Tache>): GraphePert {
    const depart = construireGrapheNonSimplifie(taches);
    const noeuds = new Set(depart.evenements.map(e => e.nom));
    let arcs = [...depart.arcs];

    const renommer = (a: Arc, ancien: string, nouveau: string): Arc => ({
        de: a.de === ancien ? nouveau : a.de,
        vers: a.vers === ancien ? nouveau : a.vers,
        tache: a.tache,
    });

    // La fusion est refusée si elle mettait deux tâches réelles entre les mêmes étapes
    const fusionPossible = (ancien: string, nouveau: string): boolean => {
        const vues = new Set<string>();
        for (const a of arcs) {
            if (!a.tache) continue;
            const b = renommer(a, ancien, nouveau);
            const cle = `${b.de}>${b.vers}`;
            if (b.de === b.vers || vues.has(cle)) return false;
            vues.add(cle);
        }
        return true;
    };

    // Remplace `ancien` par `nouveau` partout ; supprime les boucles et les arcs en double (une tâche réelle l'emporte sur une fictive)
    const fusionner = (ancien: string, nouveau: string) => {
        const resultat: Arc[] = [];
        const index = new Map<string, number>();
        for (const a of arcs) {
            const b = renommer(a, ancien, nouveau);
            if (b.de === b.vers) continue;
            const cle = `${b.de}>${b.vers}`;
            const i = index.get(cle);
            if (i === undefined) { index.set(cle, resultat.length); resultat.push(b); }
            else if (b.tache) resultat[i] = b;
        }
        arcs = resultat;
        noeuds.delete(ancien);
    };

    // 1. Les événements qui ont les mêmes prédécesseurs (atteints seulement par des tâches fictives) forment une seule étape
    const parPredecesseurs = new Map<string, string>();
    for (const n of [...noeuds]) {
        const entrants = arcs.filter(a => a.vers === n);
        if (entrants.length === 0 || entrants.some(a => a.tache)) continue;
        const cle = entrants.map(a => a.de).sort().join(",");
        const existant = parPredecesseurs.get(cle);
        if (existant === undefined) parPredecesseurs.set(cle, n);
        else if (fusionPossible(n, existant)) fusionner(n, existant);
    }

    // 2. Retire les tâches fictives qui ne sont pas nécessaires
    let change = true;
    while (change) {
        change = false;
        for (const a of arcs) {
            if (a.tache) continue;
            const sortants = arcs.filter(b => b.de === a.de).length;
            const entrants = arcs.filter(b => b.vers === a.vers).length;
            if (sortants === 1 && fusionPossible(a.de, a.vers)) { fusionner(a.de, a.vers); change = true; break; }
            if (entrants === 1 && fusionPossible(a.vers, a.de)) { fusionner(a.vers, a.de); change = true; break; }
        }
    }

    // 3. Numérote les étapes niveau par niveau : début = 1, fin = dernier numéro
    const precedents = new Map<string, Set<string>>([...noeuds].map(n => [n, new Set<string>()]));
    for (const a of arcs) precedents.get(a.vers)!.add(a.de);
    const niveaux = calculerNiveaux([...precedents].map(([nom, precs]) => ({ nom, precedents: precs })));
    const numero = new Map<string, string>();
    for (const niveau of niveaux) for (const e of niveau) numero.set(e.nom, String(numero.size + 1));

    const arcsNumerotes = arcs.map(a => ({ de: numero.get(a.de)!, vers: numero.get(a.vers)!, tache: a.tache }));
    const evenements = [...precedents].map(([nom, precs]) => ({
        nom: numero.get(nom)!,
        precedents: new Set([...precs].map(p => numero.get(p)!)),
    }));
    return { evenements, arcs: arcsNumerotes };
}
