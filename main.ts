import { calculerRetard, cheminsCritiques, type Retard } from "./calculs.js";
import { dessinerGraphe } from "./dessin.js";
import { DONNEES_TEST, DONNEES_TEST_2 } from "./donnees-test.js";
import { calculerNiveaux, construireGraphePert, construireGrapheNonSimplifie, supprimerRedondances } from "./graphe.js";
import type { Tache } from "./types.js";

const ctxNonSimplifie = document.querySelector<HTMLCanvasElement>("#graphe-non-simplifie")!.getContext("2d")!;
const ctxPert = document.querySelector<HTMLCanvasElement>("#graphe-pert")!.getContext("2d")!;


// ── Formulaire ────────────────────────────────────────────────────────────────
const corpsSaisie = document.querySelector<HTMLTableSectionElement>("#saisie-taches tbody")!;
const erreur = document.querySelector<HTMLParagraphElement>("#erreur")!;
const resultats = document.querySelector<HTMLElement>("#resultats")!;

// Une ligne de saisie : Nom | Durée | Précédents (séparés par des virgules) | supprimer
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

// Lit le formulaire et renvoie les tâches ; lève une Error avec un message pour l'utilisateur en cas de problème
function lireTaches(): Set<Tache> {
    const taches = new Set<Tache>();
    const noms = new Set<string>();
    for (const ligne of corpsSaisie.rows) {
        const valeur = (cls: string) => ligne.querySelector<HTMLInputElement>(`.${cls}`)!.value.trim();
        const nom = valeur("nom");
        const texteDuree = valeur("duree");
        if (!nom && !texteDuree && !valeur("precedents")) continue; // ligne vide : ignorée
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
    calculerNiveaux(taches); // lève « Cycle detected » avant toute modification
    const retires = supprimerRedondances(taches);
    document.querySelector("#redondances")!.textContent = retires.length
        ? `Précédents redondants retirés avant le dessin : ${retires.join(", ")}.`
        : "";
    dessinerGraphe(ctxNonSimplifie, construireGrapheNonSimplifie(taches), false); // schéma seul, sans dates
    const graphePert = construireGraphePert(taches); // calcule aussi T, T*, ML, MT des tâches
    dessinerGraphe(ctxPert, graphePert);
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

// Remplit le formulaire avec un jeu de test, puis lance le calcul
function chargerTest(donnees: [string, string, number][]) {
    corpsSaisie.replaceChildren();
    for (const [nom, precedents, duree] of donnees) ajouterLigne(nom, String(duree), precedents);
    document.querySelector<HTMLFormElement>("#formulaire")!.requestSubmit();
}
document.querySelector("#test")!.addEventListener("click", () => chargerTest(DONNEES_TEST));
document.querySelector("#test-2")!.addEventListener("click", () => chargerTest(DONNEES_TEST_2));

// ── Retard prévisionnel ───────────────────────────────────────────────────────
let tachesCalculees: Tache[] = [];
const choixTache = document.querySelector<HTMLSelectElement>("#retard-tache")!;
const champDuree = document.querySelector<HTMLInputElement>("#retard-duree")!;
const sortieRetard = document.querySelector<HTMLElement>("#retard-resultat")!;

// Appelée après chaque calcul : liste les tâches et efface l'ancien résultat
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

function afficherCheminsCritiques(ul: HTMLUListElement, taches: Iterable<Tache>) {
    ul.replaceChildren();
    for (const chemin of cheminsCritiques(taches)) {
        const duree = chemin.reduce((s, t) => s + t.duree, 0);
        ul.appendChild(document.createElement("li")).textContent =
            `${chemin.map(t => t.nom).join(" → ")}   (durée ${duree})`;
    }
}

// Une ligne par tâche : Tâche | Durée | T | T* | ML | MT  (les tâches critiques, MT = 0, sont mises en évidence)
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
