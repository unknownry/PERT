import { disposer, type Position } from "./disposition.js";

type Tache = {
    nom: string;
    duree: number;
    precedents: Set<string>;
    Ttot?: number;  // T  : début au plus tôt  (indefini avant calculerDates)
    Ttard?: number; // T* : début au plus tard (indefini avant calculerDates)
    margeTotale?: number; // MT = T* - T             (indefini avant calculerDates)
    margeLibre?: number;  // ML = t(v) - t(u) - V(u,v) (indefini avant calculerDates)
};

type Noeud = { nom: string; precedents: Set<string> };

type Etape = Noeud & {
    ttot?: number;  // t  : date au plus tôt  (indefini avant calculerDates)
    ttard?: number; // t* : date au plus tard (indefini avantcalculerDates)
};

function calculerNiveaux<T extends Noeud>(taches: Iterable<T>): Set<T>[] {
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


// Graphe PERT NON SIMPLIFIÉ
// chaque task X has its own events dX (début) and fX (fin):
//   dX ──X(durée)──▶ fX         real task (solid)
//   fP ─ ─ ─ ─ ─ ─ ▶ dX         dummy task (dashed), for each predecessor P
//   d - - ▶ dX  for tasks without predecessors,  fX - - ▶ f  for tasks without successors
type Arc = { de: string; vers: string; tache: Tache | null }; // null = dummy task
type GraphePert = { evenements: Etape[]; arcs: Arc[] };

// Removes redundant predecessors, in place: P is redundant for X when another predecessor Q
// of X already comes after P (A needs C and B, C needs B  →  A only needs C).
// Dates are unchanged, but the graphs need fewer dummy tasks.
// Returns what was removed, e.g. ["B pour A"]. Tasks must not contain a cycle.
function supprimerRedondances(taches: Iterable<Tache>): string[] {
    const liste = [...taches];
    const directs = precedentsDirects(liste); // computed on the original links first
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

function construireGrapheNonSimplifie(taches: Iterable<Tache>): GraphePert {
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

// Graphe PERT (graphe simplifié): only the étapes that are needed, numbered 1 (début) … n (fin).
// Starts from the non-simplified graph and removes dummy tasks whenever
// merging their two events does not change the precedences:
//   - events with exactly the same predecessors are the same étape;
//   - a dummy arc u - -▶ v is removed when it is the only arc leaving u
//     (u merges into v) or the only arc entering v (v merges into u),
//     unless two real tasks would then join the same pair of étapes
//     (that dummy task is necessary and is kept).
function construireGraphePert(taches: Iterable<Tache>): GraphePert {
    const depart = construireGrapheNonSimplifie(taches);
    const noeuds = new Set(depart.evenements.map(e => e.nom));
    let arcs = [...depart.arcs];

    const renommer = (a: Arc, ancien: string, nouveau: string): Arc => ({
        de: a.de === ancien ? nouveau : a.de,
        vers: a.vers === ancien ? nouveau : a.vers,
        tache: a.tache,
    });

    // Merging is refused if it would put two real tasks between the same étapes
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

    // Replace `ancien` by `nouveau` everywhere; drop loops and duplicate arcs (a real task wins over a dummy)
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

    // 1. Events with the same predecessors (reached only through dummy tasks) are one étape
    const parPredecesseurs = new Map<string, string>();
    for (const n of [...noeuds]) {
        const entrants = arcs.filter(a => a.vers === n);
        if (entrants.length === 0 || entrants.some(a => a.tache)) continue;
        const cle = entrants.map(a => a.de).sort().join(",");
        const existant = parPredecesseurs.get(cle);
        if (existant === undefined) parPredecesseurs.set(cle, n);
        else if (fusionPossible(n, existant)) fusionner(n, existant);
    }

    // 2. Remove dummy tasks that are not necessary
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

    // 3. Number the étapes level by level: début = 1, fin = last number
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

const RAYON = 22;
const ECART_X = 90;

// Fills the dates of every étape and every task. V(u,v) = duration of u→v (0 for a dummy task).
// Étapes:
//   t   (au plus tôt):  t(début) = 0,        t(v)  = max over predecessors u of v of  t(u)  + V(u,v)
//   t*  (au plus tard): t*(fin)  = t(fin),   t*(u) = min over successors   v of u of  t*(v) - V(u,v)
// Task X = u→v:
//   T(X)  = t(u)              (début au plus tôt)
//   T*(X) = t*(v) - V(u,v)    (début au plus tard)
//   MT(X) = T*(X) - T(X)               (marge totale)
//   ML(X) = t(v) - t(u) - V(u,v)       (marge libre)
function calculerDates({ evenements, arcs }: GraphePert) {
    const V = (a: Arc) => a.tache?.duree ?? 0;
    const ordre = calculerNiveaux(evenements).flatMap(n => [...n]); // topological order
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

function dessinerGraphe(ctx: CanvasRenderingContext2D, graphe: GraphePert) {
    const { evenements, arcs } = graphe;
    calculerDates(graphe);
    const niveaux = calculerNiveaux(evenements);

    // Widen the canvas so columns are not squeezed
    ctx.canvas.width = Math.max(800, 80 + (niveaux.length - 1) * ECART_X);
    const { width, height } = ctx.canvas;
    const { positions, chaines } = disposer(niveaux, width, height);

    ctx.clearRect(0, 0, width, height);

    const arcDe = new Map(arcs.map(a => [`${a.de}>${a.vers}`, a]));
    for (const chaine of chaines) {
        const arc = arcDe.get(`${chaine[0]}>${chaine[chaine.length - 1]}`)!;
        const points = chaine.map(id => positions.get(id)!);
        dessinerFleche(ctx, points, arc.tache === null);
        // Label: "X(durée)" for a real task, "0" for a dummy task (duration 0)
        const [a, b] = [points[0]!, points[1]!];
        ctx.fillStyle = arc.tache ? "#b3261e" : "#555";
        ctx.textAlign = "center";
        ctx.textBaseline = "bottom";
        ctx.font = arc.tache ? "bold 12px sans-serif" : "12px sans-serif";
        const etiquette = arc.tache ? `${arc.tache.nom}(${arc.tache.duree})` : "0";
        ctx.fillText(etiquette, (a.x + b.x) / 2, (a.y + b.y) / 2 - 4);
    }

    for (const niveau of niveaux) {
        for (const e of niveau) {
            dessinerEtape(ctx, positions.get(e.nom)!, e.nom, e.ttot!, e.ttard!);
        }
    }
}

// Étape circle:   top-left = t   |   top-right = t*
//                 ─────────────────────────────────
//                         bottom = numéro
// A critical étape (t = t*) is drawn in red instead of blue.
function dessinerEtape(ctx: CanvasRenderingContext2D, { x, y }: Position, numero: string, t: number, tEtoile: number) {
    const critique = t === tEtoile;
    ctx.beginPath();
    ctx.arc(x, y, RAYON, 0, Math.PI * 2);
    ctx.fillStyle = critique ? "#fde2e0" : "#e8f0fe";
    ctx.fill();
    ctx.strokeStyle = critique ? "#b3261e" : "#3367d6";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Horizontal diameter + vertical radius splitting the top half
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x - RAYON, y);
    ctx.lineTo(x + RAYON, y);
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - RAYON);
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#111";
    ctx.font = "bold 12px sans-serif";
    ctx.fillText(numero, x, y + RAYON * 0.45);

    ctx.font = "11px sans-serif";
    ctx.fillStyle = "#1a5e20";
    ctx.fillText(String(t), x - RAYON * 0.42, y - RAYON * 0.42);
    ctx.fillStyle = "#b3261e";
    ctx.fillText(String(tEtoile), x + RAYON * 0.42, y - RAYON * 0.42);
}

// Line through the given points with an arrowhead at the end; dashed for dummy tasks
function dessinerFleche(ctx: CanvasRenderingContext2D, points: Position[], fictive: boolean) {
    if (points.length < 2) return;
    const [a, a2] = [points[0]!, points[1]!];
    const [b1, b] = [points[points.length - 2]!, points[points.length - 1]!];
    const angleDebut = Math.atan2(a2.y - a.y, a2.x - a.x);
    const angle = Math.atan2(b.y - b1.y, b.x - b1.x);
    const x2 = b.x - Math.cos(angle) * RAYON;
    const y2 = b.y - Math.sin(angle) * RAYON;

    ctx.strokeStyle = "#555";
    ctx.lineWidth = 1.5;
    ctx.setLineDash(fictive ? [6, 4] : []);
    ctx.beginPath();
    ctx.moveTo(a.x + Math.cos(angleDebut) * RAYON, a.y + Math.sin(angleDebut) * RAYON);
    for (const p of points.slice(1, -1)) ctx.lineTo(p.x, p.y);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.setLineDash([]);

    const taille = 10;
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - taille * Math.cos(angle - 0.4), y2 - taille * Math.sin(angle - 0.4));
    ctx.lineTo(x2 - taille * Math.cos(angle + 0.4), y2 - taille * Math.sin(angle + 0.4));
    ctx.closePath();
    ctx.fillStyle = "#555";
    ctx.fill();
}

const ctxNonSimplifie = document.querySelector<HTMLCanvasElement>("#graphe-non-simplifie")!.getContext("2d")!;
const ctxPert = document.querySelector<HTMLCanvasElement>("#graphe-pert")!.getContext("2d")!;


// ── Formulaire ────────────────────────────────────────────────────────────────
const corpsSaisie = document.querySelector<HTMLTableSectionElement>("#saisie-taches tbody")!;
const erreur = document.querySelector<HTMLParagraphElement>("#erreur")!;
const resultats = document.querySelector<HTMLElement>("#resultats")!;

// One input row: Nom | Durée | Précédents (séparés par des virgules) | supprimer
function ajouterLigne(nom = "", duree = "", precedents = "") {
    const ligne = corpsSaisie.insertRow();
    const champ = (valeur: string, attributs: Record<string, string>) => {
        const input = ligne.insertCell().appendChild(document.createElement("input"));
        input.value = valeur;
        for (const [k, v] of Object.entries(attributs)) input.setAttribute(k, v);
        return input;
    };
    champ(nom, { class: "nom", placeholder: "A", required: "" });
    champ(duree, { class: "duree", type: "number", min: "0", step: "any", placeholder: "5", required: "" });
    champ(precedents, { class: "precedents", placeholder: "ex : A, B" });
    const supprimer = ligne.insertCell().appendChild(document.createElement("button"));
    supprimer.type = "button";
    supprimer.textContent = "✕";
    supprimer.title = "Supprimer la tâche";
    supprimer.addEventListener("click", () => ligne.remove());
}

// Reads the form into tasks; throws an Error with a message for the user if something is wrong
function lireTaches(): Set<Tache> {
    const taches = new Set<Tache>();
    const noms = new Set<string>();
    for (const ligne of corpsSaisie.rows) {
        const valeur = (cls: string) => ligne.querySelector<HTMLInputElement>(`.${cls}`)!.value.trim();
        const nom = valeur("nom");
        const texteDuree = valeur("duree");
        if (!nom && !texteDuree && !valeur("precedents")) continue; // empty row: ignored
        if (!nom) throw new Error("Une tâche n'a pas de nom.");
        if (noms.has(nom)) throw new Error(`La tâche « ${nom} » est en double.`);
        const duree = Number(texteDuree);
        if (texteDuree === "" || !Number.isFinite(duree) || duree < 0)
            throw new Error(`La durée de « ${nom} » doit être un nombre positif.`);
        const precedents = new Set(valeur("precedents").split(/[,;\s]+/).filter(p => p));
        noms.add(nom);
        taches.add({ nom, duree, precedents });
    }
    if (taches.size === 0) throw new Error("Ajoutez au moins une tâche.");
    for (const t of taches) for (const p of t.precedents) {
        if (p === t.nom) throw new Error(`La tâche « ${t.nom} » ne peut pas être son propre précédent.`);
        if (!noms.has(p)) throw new Error(`Le précédent « ${p} » de « ${t.nom} » n'existe pas.`);
    }
    return taches;
}

function calculerEtAfficher(taches: Set<Tache>) {
    calculerNiveaux(taches); // throws "Cycle detected" before anything is changed
    const retires = supprimerRedondances(taches);
    document.querySelector("#redondances")!.textContent = retires.length
        ? `Précédents redondants retirés avant le dessin : ${retires.join(", ")}.`
        : "";
    dessinerGraphe(ctxNonSimplifie, construireGrapheNonSimplifie(taches));
    dessinerGraphe(ctxPert, construireGraphePert(taches));
    // Dates and margins of the PERT graph (in the non-simplified one ML is always 0)
    calculerDates(construireGraphePert(taches));
    remplirTableau(document.querySelector<HTMLTableSectionElement>("#table-taches tbody")!, taches);
    afficherCheminsCritiques(document.querySelector<HTMLUListElement>("#chemins-critiques")!, taches);
    preparerRetard(taches);
}

document.querySelector("#ajouter")!.addEventListener("click", () => ajouterLigne());
document.querySelector<HTMLFormElement>("#formulaire")!.addEventListener("submit", evenement => {
    evenement.preventDefault();
    erreur.textContent = "";
    try {
        const taches = lireTaches();
        resultats.hidden = false;
        calculerEtAfficher(taches);
    } catch (e) {
        resultats.hidden = true;
        const message = e instanceof Error ? e.message : String(e);
        erreur.textContent = message === "Cycle detected"
            ? "Les précédents forment une boucle (cycle) : impossible de construire le graphe."
            : message;
    }
});

for (let i = 0; i < 3; i++) ajouterLigne();

// Données de test : construction d'une maison  [nom, précédents, durée en jours]
const DONNEES_TEST: [string, string, number][] = [
    ["A", "", 4],      // Acceptation des plans
    ["B", "", 2],      // Préparation du terrain
    ["C", "A", 1],     // Commande des matériaux
    ["D", "A, B", 1],  // Creusage des fondations
    ["E", "A", 2],     // Commande des portes et fenêtres
    ["F", "C", 2],     // Livraison des matériaux
    ["G", "D, F", 2],  // Coulage des fondations
    ["H", "E", 10],    // Livraison des portes et fenêtres
    ["I", "G", 4],     // Pose des murs et de la charpente du toit
    ["J", "H, I", 1],  // Mise en place des portes et fenêtres
];

// Données de test 2 : tournage d'un film  [nom, antériorités, durée]
const DONNEES_TEST_2: [string, string, number][] = [
    ["A", "", 30],          // Écriture du scénario
    ["B", "A", 12],         // Choix et recrutement des comédiens
    ["C", "A", 8],          // Choix du lieu du tournage
    ["D", "A, C", 4],       // Découpage technique
    ["E", "C, D", 7],       // Préparation des décors
    ["F", "A, B, C, D", 10],// Tournage des extérieurs
    ["G", "D, E, F", 12],   // Tournage des intérieurs
    ["H", "F, G", 3],       // Synchronisation
    ["I", "H", 14],         // Montage
    ["J", "I, H", 7],       // Accompagnement sonore
    ["K", "I, J", 6],       // Mixage
    ["L", "K", 1],          // Tirage de la copie zéro
];

// Fills the form with a test data set, then runs the calculation
function chargerTest(donnees: [string, string, number][]) {
    corpsSaisie.replaceChildren();
    for (const [nom, precedents, duree] of donnees) ajouterLigne(nom, String(duree), precedents);
    document.querySelector<HTMLFormElement>("#formulaire")!.requestSubmit();
}
document.querySelector("#test")!.addEventListener("click", () => chargerTest(DONNEES_TEST));
document.querySelector("#test-2")!.addEventListener("click", () => chargerTest(DONNEES_TEST_2));

// ── Retard prévisionnel ───────────────────────────────────────────────────────
// A task X takes a new duration d' instead of d; it starts at T (au plus tôt). With Δ = d' - d:
//   Δ ≤ ML        → no other task is affected
//   ML < Δ ≤ MT   → the following tasks start up to Δ - ML later, the project end does not move
//   Δ > MT        → the whole project is late by Δ - MT
type Retard = {
    tache: Tache;
    nouvelleDuree: number;
    depassement: number;      // Δ = d' - d
    finPrevue: number;        // T + d'
    finAuPlusTard: number;    // T* + d
    retardSuivantes: number;  // max(0, Δ - ML)
    retardProjet: number;     // max(0, Δ - MT)
    finProjet: number;        // durée du projet (sans retard)
};

function calculerRetard(taches: Iterable<Tache>, tache: Tache, nouvelleDuree: number): Retard {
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

let tachesCalculees: Tache[] = [];
const choixTache = document.querySelector<HTMLSelectElement>("#retard-tache")!;
const champDuree = document.querySelector<HTMLInputElement>("#retard-duree")!;
const sortieRetard = document.querySelector<HTMLElement>("#retard-resultat")!;

// Called after each calculation: list the tasks and clear the old answer
function preparerRetard(taches: Set<Tache>) {
    tachesCalculees = [...taches];
    choixTache.replaceChildren(...tachesCalculees.map(t => new Option(`${t.nom} (durée ${t.duree})`, t.nom)));
    champDuree.value = "";
    sortieRetard.replaceChildren();
}

function afficherRetard(r: Retard) {
    const { tache: t } = r;
    let verdict: string, niveau: string;
    if (r.depassement <= 0) {
        verdict = `Aucun retard : ${t.nom} ne dure pas plus longtemps que prévu.`;
        niveau = "ok";
    } else if (r.retardProjet > 0) {
        verdict = `Le projet finit avec ${r.retardProjet} de retard, à ${r.finProjet + r.retardProjet} au lieu de ${r.finProjet}.`;
        niveau = "projet";
    } else if (r.retardSuivantes > 0) {
        verdict = `Les tâches suivantes sont décalées de ${r.retardSuivantes}, mais la fin du projet ne bouge pas (${r.finProjet}).`;
        niveau = "suivantes";
    } else {
        verdict = `Aucun retard : le dépassement de ${r.depassement} tient dans la marge libre de ${t.nom}.`;
        niveau = "ok";
    }

    const lignes: [string, string, string][] = [
        ["Dépassement Δ", "d′ − d", `${r.nouvelleDuree} − ${t.duree} = ${r.depassement}`],
        ["Fin prévue de " + t.nom, "T + d′", `${t.Ttot} + ${r.nouvelleDuree} = ${r.finPrevue}`],
        ["Fin au plus tard", "T* + d", `${t.Ttard} + ${t.duree} = ${r.finAuPlusTard}`],
        ["Retard des tâches suivantes", "max(0, Δ − ML)", `max(0, ${r.depassement} − ${t.margeLibre}) = ${r.retardSuivantes}`],
        ["Retard du projet", "max(0, Δ − MT)", `max(0, ${r.depassement} − ${t.margeTotale}) = ${r.retardProjet}`],
    ];

    const message = document.createElement("p");
    message.className = `verdict ${niveau}`;
    message.textContent = verdict;
    const table = document.createElement("table");
    table.className = "calcul-retard";
    for (const cellules of lignes) {
        const ligne = table.insertRow();
        cellules.forEach(c => ligne.insertCell().textContent = c);
    }
    sortieRetard.replaceChildren(message, table);
}

document.querySelector<HTMLFormElement>("#form-retard")!.addEventListener("submit", evenement => {
    evenement.preventDefault();
    const tache = tachesCalculees.find(t => t.nom === choixTache.value);
    const nouvelleDuree = Number(champDuree.value);
    if (!tache || champDuree.value.trim() === "" || !Number.isFinite(nouvelleDuree) || nouvelleDuree < 0) {
        const message = document.createElement("p");
        message.className = "verdict projet";
        message.textContent = "Choisissez une tâche et une nouvelle durée positive.";
        sortieRetard.replaceChildren(message);
        return;
    }
    afficherRetard(calculerRetard(tachesCalculees, tache, nouvelleDuree));
});

// All critical paths, as lists of tasks. Call after calculerDates.
// A path starts at a critical task with no predecessor, and goes X → Y when Y is a
// critical successor of X starting exactly when X ends (T(Y) = T(X) + durée(X)),
// until a task that ends at the end of the project.
function cheminsCritiques(taches: Iterable<Tache>): Tache[][] {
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

function afficherCheminsCritiques(ul: HTMLUListElement, taches: Iterable<Tache>) {
    ul.replaceChildren();
    for (const chemin of cheminsCritiques(taches)) {
        const duree = chemin.reduce((s, t) => s + t.duree, 0);
        ul.appendChild(document.createElement("li")).textContent =
            `${chemin.map(t => t.nom).join(" → ")}   (durée ${duree})`;
    }
}

// One row per task: Tâche | Durée | T | T* | ML | MT  (critical tasks, MT = 0, are highlighted)
function remplirTableau(tbody: HTMLTableSectionElement, taches: Iterable<Tache>) {
    tbody.replaceChildren();
    for (const t of taches) {
        const ligne = tbody.insertRow();
        if (t.margeTotale === 0) ligne.classList.add("critique");
        for (const valeur of [t.nom, t.duree, t.Ttot, t.Ttard, t.margeLibre, t.margeTotale]) {
            ligne.insertCell().textContent = valeur === undefined ? "—" : String(valeur);
        }
    }
}