// Disposition du graphe par niveaux (méthode de Sugiyama), indépendante du code de dessin.
// Entrée : les niveaux donnés par calculerNiveaux. Sortie : une position pour chaque nœud
// et, pour chaque flèche, la liste des points par lesquels elle doit passer.

export type Noeud = { nom: string; precedents: Set<string> };
export type Position = { x: number; y: number };
const MARGE = 40;
const ECART_Y = 60;

export type Disposition = {
    positions: Map<string, Position>;
    chaines: string[][]; // chaque flèche = liste de points (nœuds réels + points de passage cachés)
};

function ajouter(m: Map<string, string[]>, cle: string, val: string) {
    const liste = m.get(cle);
    if (liste) liste.push(val);
    else m.set(cle, [val]);
}

// Disposition par niveaux (Sugiyama) : points de passage pour les longs arcs, tri par barycentre
// pour réduire les croisements, puis alignement vertical avec les voisins.
export function disposer(niveaux: Iterable<Noeud>[], largeur: number, hauteur: number): Disposition {
    const niveauDe = new Map<string, number>();
    niveaux.forEach((niveau, i) => { for (const t of niveau) niveauDe.set(t.nom, i); });

    const couches: string[][] = niveaux.map(n => [...n].map(t => t.nom));
    const preds = new Map<string, string[]>();
    const succs = new Map<string, string[]>();
    const chaines: string[][] = [];

    // 1. Découpe chaque arc qui saute des niveaux en une chaîne passant par des points cachés
    for (const niveau of niveaux) {
        for (const t of niveau) {
            for (const p of t.precedents) {
                const debut = niveauDe.get(p);
                if (debut === undefined) continue;
                const fin = niveauDe.get(t.nom)!;
                const chaine = [p];
                for (let k = debut + 1; k < fin; k++) {
                    const relais = `${p}>${t.nom}@${k}`;
                    couches[k]!.push(relais);
                    chaine.push(relais);
                }
                chaine.push(t.nom);
                for (let k = 0; k < chaine.length - 1; k++) {
                    ajouter(succs, chaine[k]!, chaine[k + 1]!);
                    ajouter(preds, chaine[k + 1]!, chaine[k]!);
                }
                chaines.push(chaine);
            }
        }
    }

    // 2. Ordonne les nœuds de chaque colonne pour réduire les croisements
    const rang = new Map<string, number>();
    const majRangs = () => couches.forEach(c => c.forEach((id, i) => rang.set(id, i)));
    majRangs();

    const croisements = (): number => {
        let total = 0;
        for (let i = 0; i < couches.length - 1; i++) {
            const aretes: [number, number][] = [];
            for (const u of couches[i]!)
                for (const v of succs.get(u) ?? []) aretes.push([rang.get(u)!, rang.get(v)!]);
            for (let a = 0; a < aretes.length; a++)
                for (let b = a + 1; b < aretes.length; b++) {
                    const [u1, v1] = aretes[a]!;
                    const [u2, v2] = aretes[b]!;
                    if ((u1 - u2) * (v1 - v2) < 0) total++;
                }
        }
        return total;
    };

    const trier = (couche: string[], voisins: Map<string, string[]>) => {
        const cle = new Map<string, number>();
        for (const id of couche) {
            const vs = voisins.get(id) ?? [];
            cle.set(id, vs.length ? vs.reduce((s, v) => s + rang.get(v)!, 0) / vs.length : rang.get(id)!);
        }
        couche.sort((a, b) => cle.get(a)! - cle.get(b)!);
        couche.forEach((id, i) => rang.set(id, i));
    };

    // Échange deux voisins d'une colonne chaque fois que cela supprime des croisements
    const transposer = (actuel: number): number => {
        let ameliore = true;
        while (ameliore) {
            ameliore = false;
            for (const couche of couches) {
                for (let k = 0; k < couche.length - 1; k++) {
                    [couche[k], couche[k + 1]] = [couche[k + 1]!, couche[k]!];
                    majRangs();
                    const c = croisements();
                    if (c < actuel) { actuel = c; ameliore = true; }
                    else { [couche[k], couche[k + 1]] = [couche[k + 1]!, couche[k]!]; majRangs(); }
                }
            }
        }
        return actuel;
    };

    // Les heuristiques peuvent se bloquer : on repart de plusieurs ordres mélangés et on garde le meilleur
    let graine = 12345;
    const aleatoire = () => (graine = (graine * 1103515245 + 12345) % 2147483648) / 2147483648;
    const melanger = (c: string[]) => {
        for (let k = c.length - 1; k > 0; k--) {
            const j = Math.floor(aleatoire() * (k + 1));
            [c[k], c[j]] = [c[j]!, c[k]!];
        }
    };

    let meilleur = couches.map(c => [...c]);
    let min = Infinity;
    for (let essai = 0; essai < 30 && min > 0; essai++) {
        if (essai > 0) { couches.forEach(melanger); majRangs(); }
        let local = transposer(croisements());
        for (let iter = 0; iter < 24 && local > 0; iter++) {
            if (iter % 2 === 0) for (let i = 1; i < couches.length; i++) trier(couches[i]!, preds);
            else for (let i = couches.length - 2; i >= 0; i--) trier(couches[i]!, succs);
            local = transposer(croisements());
            if (local < min) { min = local; meilleur = couches.map(c => [...c]); }
        }
        if (local < min) { min = local; meilleur = couches.map(c => [...c]); }
    }
    couches.splice(0, couches.length, ...meilleur);
    majRangs();

    // 3. Positions verticales : rapproche chaque nœud de ses voisins, en gardant l'ordre et l'espacement
    const y = new Map<string, number>();
    couches.forEach(c => c.forEach((id, i) => y.set(id, (i - (c.length - 1) / 2) * ECART_Y)));
    const voisins = (id: string) => [...(preds.get(id) ?? []), ...(succs.get(id) ?? [])];

    const placer = (couche: string[]) => {
        const voulu = couche.map(id => {
            const vs = voisins(id);
            return vs.length ? vs.reduce((s, v) => s + y.get(v)!, 0) / vs.length : y.get(id)!;
        });
        const bas = [...voulu];
        for (let k = 1; k < bas.length; k++) bas[k] = Math.max(bas[k]!, bas[k - 1]! + ECART_Y);
        const haut = [...voulu];
        for (let k = haut.length - 2; k >= 0; k--) haut[k] = Math.min(haut[k]!, haut[k + 1]! - ECART_Y);
        couche.forEach((id, k) => y.set(id, (bas[k]! + haut[k]!) / 2));
    };
    for (let iter = 0; iter < 12; iter++) {
        for (const c of couches) placer(c);
        for (let i = couches.length - 1; i >= 0; i--) placer(couches[i]!);
    }

    // 4. Ajuste au canvas
    const ys = [...y.values()];
    const yMin = Math.min(...ys), yMax = Math.max(...ys);
    const dispo = hauteur - 2 * MARGE;
    const echelle = yMax - yMin > dispo ? dispo / (yMax - yMin) : 1;
    const decalage = MARGE + (dispo - (yMax - yMin) * echelle) / 2;
    const ecartX = (largeur - 2 * MARGE) / Math.max(1, couches.length - 1);

    const positions = new Map<string, Position>();
    couches.forEach((c, i) => c.forEach(id =>
        positions.set(id, { x: MARGE + i * ecartX, y: decalage + (y.get(id)! - yMin) * echelle })));

    return { positions, chaines };
}
