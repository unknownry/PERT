// Vérification du programme sur des projets tirés au hasard.
// Lancer avec : npx tsx verification.ts
//
// Le programme est comparé à un second calcul, volontairement simple, qui part
// directement du tableau et ne construit aucun graphe.
import { arrondir } from "./src/methode/arrondi.js";
import { construireGraphePert } from "./src/methode/etape3-graphe-pert.js";
import { calculerDates } from "./src/methode/etape4-dates-marges.js";
import { cheminsCritiques } from "./src/methode/etape5-chemins-critiques.js";
import { supprimerRedondances } from "./src/methode/redondances.js";
import { calculerRetard } from "./src/methode/retard.js";
import type { GraphePert, Tache } from "./src/types.js";

const NOMBRE_PROJETS = 4000;
const TACHES_MAX = 11;

// Hasard reproductible (mulberry32) : la même graine redonne toujours les mêmes projets
let graine = 2026;
function hasard(): number {
    graine = (graine + 0x6d2b79f5) | 0;
    let x = Math.imul(graine ^ (graine >>> 15), 1 | graine);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
}
const entier = (max: number) => Math.floor(hasard() * (max + 1)); // de 0 à max inclus

// Projet sans circuit : une tâche ne peut attendre que des tâches tirées avant elle
function projetAuHasard(): Tache[] {
    const decimales = hasard() < 0.5;
    const duree = () => decimales ? entier(100) / 10 : entier(10);
    const taches: Tache[] = [];
    for (let i = 0, n = 1 + entier(TACHES_MAX - 1); i < n; i++) {
        const precedents = new Set(taches.filter(() => hasard() < 0.3).map(t => t.nom));
        taches.push({ nom: `T${i + 1}`, duree: duree(), precedents });
    }
    return taches;
}

// --- Second calcul, à partir du tableau seulement ---

type Ligne = { nom: string; duree: number; precedents: string[] };

// Début au plus tôt : la plus grande fin des précédents, 0 s'il n'y en a pas
function debuts(lignes: Ligne[]): Map<string, number> {
    const debut = new Map<string, number>(), fin = new Map<string, number>();
    for (const l of lignes) {
        const d = Math.max(0, ...l.precedents.map(p => fin.get(p)!));
        debut.set(l.nom, d);
        fin.set(l.nom, arrondir(d + l.duree));
    }
    return debut;
}

const finProjet = (lignes: Ligne[], debut: Map<string, number>) =>
    Math.max(...lignes.map(l => arrondir(debut.get(l.nom)! + l.duree)));

// Paires « P>X » où P doit être finie avant X, directement ou non, d'après le tableau
function anterioritesTableau(lignes: Ligne[]): Set<string> {
    const avant = new Map<string, Set<string>>();
    for (const l of lignes)
        avant.set(l.nom, new Set(l.precedents.flatMap(p => [p, ...avant.get(p)!])));
    return new Set([...avant].flatMap(([x, ps]) => [...ps].map(p => `${p}>${x}`)));
}

// Les mêmes paires, lues sur le graphe PERT : un chemin va de la fin de P au début de X
function anterioritesGraphe({ arcs }: GraphePert): Set<string> {
    const paires = new Set<string>();
    for (const p of arcs) {
        if (!p.tache) continue;
        const atteints = new Set([p.vers]);
        for (const etape of atteints) // le Set grandit pendant le parcours
            for (const a of arcs) if (a.de === etape) atteints.add(a.vers);
        for (const x of arcs) if (x.tache && atteints.has(x.de)) paires.add(`${p.tache.nom}>${x.tache.nom}`);
    }
    return paires;
}

// --- Comparaison ---

const ecarts = {
    "Date au plus tôt de chaque tâche": 0,
    "Durée de chaque chemin critique": 0,
    "Retard de la fin du projet": 0,
    "Décalage des tâches suivantes": 0,
    "Antériorités gardées par la simplification": 0,
};
let nombreTaches = 0;

for (let i = 0; i < NOMBRE_PROJETS; i++) {
    const taches = projetAuHasard();
    // Copie du tableau, car supprimerRedondances modifie les précédents
    const lignes: Ligne[] = taches.map(t => ({ nom: t.nom, duree: t.duree, precedents: [...t.precedents] }));

    // Le programme, dans le même ordre que main.ts
    supprimerRedondances(taches);
    const graphe = construireGraphePert(taches);
    calculerDates(graphe);
    const chemins = cheminsCritiques(taches);

    // Le second calcul
    const debut = debuts(lignes);
    const fin = finProjet(lignes, debut);

    for (const t of taches) if (t.Ttot !== debut.get(t.nom)) ecarts["Date au plus tôt de chaque tâche"]++;

    // Un projet sans aucun chemin critique est aussi une erreur
    if (chemins.length === 0) ecarts["Durée de chaque chemin critique"]++;
    for (const chemin of chemins)
        if (chemin.reduce((somme, t) => arrondir(somme + t.duree), 0) !== fin) ecarts["Durée de chaque chemin critique"]++;

    const attendues = anterioritesTableau(lignes), obtenues = anterioritesGraphe(graphe);
    if (attendues.size !== obtenues.size || [...attendues].some(p => !obtenues.has(p)))
        ecarts["Antériorités gardées par la simplification"]++;

    // Nouvelle durée pour chaque tâche, l'une après l'autre : tout le projet est recalculé
    for (const t of taches) {
        nombreTaches++;
        const nouvelleDuree = entier(200) / 10;
        const prevision = calculerRetard(taches, t, nouvelleDuree);
        const modifiees = lignes.map(l => l.nom === t.nom ? { ...l, duree: nouvelleDuree } : l);
        const nouveauDebut = debuts(modifiees);

        const retard = Math.max(0, arrondir(finProjet(modifiees, nouveauDebut) - fin));
        if (prevision.retardProjet !== retard) ecarts["Retard de la fin du projet"]++;

        const decalage = Math.max(0, ...lignes.map(l => arrondir(nouveauDebut.get(l.nom)! - debut.get(l.nom)!)));
        if (prevision.retardSuivantes !== decalage) ecarts["Décalage des tâches suivantes"]++;
    }
}

console.log(`${NOMBRE_PROJETS} projets, ${nombreTaches} tâches`);
for (const [controle, nombre] of Object.entries(ecarts)) console.log(`${controle} : ${nombre} écart(s)`);
if (Object.values(ecarts).some(nombre => nombre > 0)) throw new Error("Le programme et le second calcul ne concordent pas.");
