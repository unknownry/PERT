// Position des étapes à l'écran : méthode de Sugiyama (non vue en cours).
//
// Problème : placées au hasard, les flèches du graphe se croisent beaucoup.
// La méthode range les étapes en colonnes, une par niveau de génération, puis cherche
// dans chaque colonne l'ordre vertical qui donne le moins de croisements :
//   1. créer les colonnes et couper les longues flèches ;
//   2. ordonner chaque colonne pour réduire les croisements ;
//   3. rapprocher chaque étape de ses voisines ;
//   4. convertir le résultat en coordonnées du canvas.
//
// Trouver le minimum exact serait trop long. La méthode donne un bon résultat,
// pas forcément le meilleur possible.
// Ce fichier ne fait aucun calcul PERT : il décide seulement où dessiner.
import type { Noeud } from "../types.js";

export type Position = { x: number; y: number };
export type Disposition = {
    positions: Map<string, Position>;
    hauteur: number;     // hauteur de canvas nécessaire
    chaines: string[][]; // une chaîne par flèche : les points à traverser, du départ à l'arrivée
};

// Voisins de chaque point, dans la colonne d'avant (preds) ou d'après (succs)
type Voisins = Map<string, string[]>;
type Colonnes = { couches: string[][]; preds: Voisins; succs: Voisins; chaines: string[][] };

const MARGE = 40;       // espace vide au bord du canvas
const ECART_Y = 60;     // distance verticale minimale entre deux points d'une colonne
const NB_ESSAIS = 30;   // nombre d'ordres de départ essayés
const NB_BALAYAGES = 24; // passages de tri par essai

export function disposer(niveaux: Iterable<Noeud>[], largeur: number, hauteurMin: number): Disposition {
    const colonnes = creerColonnes(niveaux);
    reduireCroisements(colonnes);
    const y = placerVerticalement(colonnes);
    return { ...ajusterAuCanvas(colonnes.couches, y, largeur, hauteurMin), chaines: colonnes.chaines };
}

// 1. Une colonne par niveau. Une flèche qui saute des niveaux est coupée en morceaux par des
//    points cachés, un par colonne traversée. Ainsi chaque morceau relie deux colonnes
//    voisines, et la flèche contourne les étapes au lieu de passer dessus.
function creerColonnes(niveaux: Iterable<Noeud>[]): Colonnes {
    const couches = niveaux.map(niveau => [...niveau].map(n => n.nom));
    const niveauDe = new Map<string, number>();
    couches.forEach((couche, i) => { for (const nom of couche) niveauDe.set(nom, i); });

    const preds: Voisins = new Map();
    const succs: Voisins = new Map();
    const chaines: string[][] = [];

    for (const niveau of niveaux) for (const n of niveau) for (const p of n.precedents) {
        const debut = niveauDe.get(p);
        if (debut === undefined) continue;
        const fin = niveauDe.get(n.nom)!;

        const chaine = [p];
        for (let k = debut + 1; k < fin; k++) {
            const pointCache = `${p}>${n.nom}@${k}`; // nom unique : flèche + colonne
            couches[k]!.push(pointCache);
            chaine.push(pointCache);
        }
        chaine.push(n.nom);
        chaines.push(chaine);

        for (let k = 0; k < chaine.length - 1; k++) {
            ajouterVoisin(succs, chaine[k]!, chaine[k + 1]!);
            ajouterVoisin(preds, chaine[k + 1]!, chaine[k]!);
        }
    }
    return { couches, preds, succs, chaines };
}

function ajouterVoisin(voisins: Voisins, point: string, voisin: string) {
    const liste = voisins.get(point);
    if (liste) liste.push(voisin);
    else voisins.set(point, [voisin]);
}

// 2. Cherche l'ordre de chaque colonne qui donne le moins de croisements.
//    Modifie `couches` sur place.
function reduireCroisements({ couches, preds, succs }: Colonnes) {
    const rang = new Map<string, number>(); // place de chaque point dans sa colonne (0 = en haut)
    const majRangs = () => couches.forEach(c => c.forEach((id, i) => rang.set(id, i)));
    majRangs();

    // Deux flèches entre les mêmes colonnes se croisent si l'une part plus haut
    // mais arrive plus bas que l'autre : les deux écarts ont alors des signes opposés.
    const compterCroisements = (): number => {
        let total = 0;
        for (const couche of couches) {
            const fleches: [number, number][] = [];
            for (const u of couche)
                for (const v of succs.get(u) ?? []) fleches.push([rang.get(u)!, rang.get(v)!]);
            for (let a = 0; a < fleches.length; a++)
                for (let b = a + 1; b < fleches.length; b++) {
                    const [u1, v1] = fleches[a]!;
                    const [u2, v2] = fleches[b]!;
                    if ((u1 - u2) * (v1 - v2) < 0) total++;
                }
        }
        return total;
    };

    // Tri par barycentre : chaque point prend le rang moyen de ses voisins,
    // ce qui le met à peu près en face d'eux.
    const trierParBarycentre = (couche: string[], voisins: Voisins) => {
        const cle = new Map<string, number>();
        for (const id of couche) {
            const vs = voisins.get(id) ?? [];
            cle.set(id, vs.length ? vs.reduce((s, v) => s + rang.get(v)!, 0) / vs.length : rang.get(id)!);
        }
        couche.sort((a, b) => cle.get(a)! - cle.get(b)!);
        couche.forEach((id, i) => rang.set(id, i));
    };

    // Échange deux points voisins d'une colonne et garde l'échange seulement s'il supprime
    // des croisements. Recommence tant qu'il y a un progrès. Renvoie le nombre restant.
    const echangerVoisins = (actuel: number): number => {
        let ameliore = true;
        while (ameliore) {
            ameliore = false;
            for (const couche of couches) {
                for (let k = 0; k < couche.length - 1; k++) {
                    permuter(couche, k, k + 1);
                    majRangs();
                    const nouveau = compterCroisements();
                    if (nouveau < actuel) { actuel = nouveau; ameliore = true; }
                    else { permuter(couche, k, k + 1); majRangs(); } // pas mieux : on annule
                }
            }
        }
        return actuel;
    };

    // Hasard à graine fixe : le même graphe donne toujours le même dessin
    let graine = 12345;
    const aleatoire = () => (graine = (graine * 1103515245 + 12345) % 2147483648) / 2147483648;
    const melanger = (couche: string[]) => {
        for (let k = couche.length - 1; k > 0; k--) permuter(couche, k, Math.floor(aleatoire() * (k + 1)));
    };

    // Un seul départ peut rester bloqué sur un ordre moyen. On essaie donc plusieurs
    // ordres de départ et on garde le meilleur. On s'arrête dès qu'il n'y a plus de croisement.
    let meilleur = couches.map(c => [...c]);
    let min = Infinity;
    const retenirSiMieux = (nombre: number) => {
        if (nombre < min) { min = nombre; meilleur = couches.map(c => [...c]); }
    };

    for (let essai = 0; essai < NB_ESSAIS && min > 0; essai++) {
        if (essai > 0) { couches.forEach(melanger); majRangs(); } // le 1er essai garde l'ordre d'origine
        let nombre = echangerVoisins(compterCroisements());
        for (let iter = 0; iter < NB_BALAYAGES && nombre > 0; iter++) {
            // Alterne : de gauche à droite avec les prédécesseurs, puis l'inverse avec les successeurs
            if (iter % 2 === 0) for (let i = 1; i < couches.length; i++) trierParBarycentre(couches[i]!, preds);
            else for (let i = couches.length - 2; i >= 0; i--) trierParBarycentre(couches[i]!, succs);
            nombre = echangerVoisins(compterCroisements());
            retenirSiMieux(nombre);
        }
        retenirSiMieux(nombre);
    }
    couches.splice(0, couches.length, ...meilleur);
}

function permuter(liste: string[], i: number, j: number) {
    [liste[i], liste[j]] = [liste[j]!, liste[i]!];
}

// 3. Donne une hauteur à chaque point : à la moyenne de ses voisins, pour des flèches presque
//    droites, mais sans changer l'ordre de l'étape 2 et avec au moins ECART_Y entre deux points.
function placerVerticalement({ couches, preds, succs }: Colonnes): Map<string, number> {
    // Départ : points régulièrement espacés, colonne centrée sur 0
    const y = new Map<string, number>();
    couches.forEach(c => c.forEach((id, i) => y.set(id, (i - (c.length - 1) / 2) * ECART_Y)));
    const voisins = (id: string) => [...(preds.get(id) ?? []), ...(succs.get(id) ?? [])];

    const placer = (couche: string[]) => {
        const voulu = couche.map(id => {
            const vs = voisins(id);
            return vs.length ? vs.reduce((s, v) => s + y.get(v)!, 0) / vs.length : y.get(id)!;
        });
        // Les hauteurs voulues peuvent être trop proches. On écarte les points une fois vers le bas,
        // une fois vers le haut, et la moyenne des deux garde la colonne centrée.
        const bas = [...voulu];
        for (let k = 1; k < bas.length; k++) bas[k] = Math.max(bas[k]!, bas[k - 1]! + ECART_Y);
        const haut = [...voulu];
        for (let k = haut.length - 2; k >= 0; k--) haut[k] = Math.min(haut[k]!, haut[k + 1]! - ECART_Y);
        couche.forEach((id, k) => y.set(id, (bas[k]! + haut[k]!) / 2));
    };

    // Déplacer une colonne change la moyenne des autres : quelques allers-retours stabilisent tout
    for (let iter = 0; iter < 12; iter++) {
        for (const c of couches) placer(c);
        for (let i = couches.length - 1; i >= 0; i--) placer(couches[i]!);
    }
    return y;
}

// 4. Répartit les colonnes sur la largeur et centre le dessin en hauteur. S'il ne tient pas
//    dans hauteurMin, on agrandit le canvas : réduire l'écart ferait se chevaucher les cercles.
function ajusterAuCanvas(couches: string[][], y: Map<string, number>, largeur: number, hauteurMin: number) {
    const ys = [...y.values()];
    const yMin = Math.min(...ys), yMax = Math.max(...ys);
    const hauteur = Math.max(hauteurMin, Math.ceil(yMax - yMin) + 2 * MARGE);
    const decalage = (hauteur - (yMax - yMin)) / 2;
    const ecartX = (largeur - 2 * MARGE) / Math.max(1, couches.length - 1);

    const positions = new Map<string, Position>();
    couches.forEach((c, i) => c.forEach(id =>
        positions.set(id, { x: MARGE + i * ecartX, y: decalage + y.get(id)! - yMin })));
    return { positions, hauteur };
}
