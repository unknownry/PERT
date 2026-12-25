// Point d'entrée : relie la page aux étapes de la méthode PERT.
import { dessinerGraphe } from "./dessin/dessin.js";
import { DONNEES_TEST, DONNEES_TEST_2 } from "./donnees/exemples.js";
import { ajouterLigne, chargerExemple, lireTaches } from "./interface/formulaire.js";
import { afficherCheminsCritiques, afficherNiveaux, afficherRedondances, remplirTableau } from "./interface/resultats.js";
import { preparerRetard } from "./interface/retard.js";
import { calculerNiveaux } from "./methode/etape1-niveaux.js";
import { construireGrapheNonSimplifie } from "./methode/etape2-graphe-non-simplifie.js";
import { construireGraphePert } from "./methode/etape3-graphe-pert.js";
import { calculerDates } from "./methode/etape4-dates-marges.js";
import { cheminsCritiques } from "./methode/etape5-chemins-critiques.js";
import { supprimerRedondances } from "./methode/redondances.js";
import type { Tache } from "./types.js";

const ctxNonSimplifie = document.querySelector<HTMLCanvasElement>("#graphe-non-simplifie")!.getContext("2d")!;
const ctxPert = document.querySelector<HTMLCanvasElement>("#graphe-pert")!.getContext("2d")!;
const erreur = document.querySelector<HTMLParagraphElement>("#erreur")!;
const resultats = document.querySelector<HTMLElement>("#resultats")!;

// Toute la méthode PERT, dans l'ordre
function calculerEtAfficher(taches: Set<Tache>) {
    // Étape 1 : niveaux de génération. Lève une erreur s'il y a un cycle.
    afficherNiveaux(taches, calculerNiveaux(taches));

    // Étape 2 : graphe non simplifié, avec tous les précédents saisis (dessiné sans dates)
    dessinerGraphe(ctxNonSimplifie, construireGrapheNonSimplifie(taches), false);

    // Étape 3 : simplification et numérotation, une fois les précédents redondants retirés
    afficherRedondances(supprimerRedondances(taches));
    const graphePert = construireGraphePert(taches);

    // Étape 4 : t, t* des étapes et T, T*, ML, MT des tâches
    calculerDates(graphePert);
    dessinerGraphe(ctxPert, graphePert);
    remplirTableau(taches);

    // Étape 5 : chemins critiques
    afficherCheminsCritiques(cheminsCritiques(taches));

    preparerRetard(taches);
}

document.querySelector<HTMLFormElement>("#formulaire")!.addEventListener("submit", evenement => {
    evenement.preventDefault(); // pas de rechargement de la page
    erreur.textContent = "";
    try {
        const taches = lireTaches();
        resultats.hidden = false;
        calculerEtAfficher(taches);
    } catch (e) {
        // Saisie incorrecte ou cycle : on cache les anciens résultats et on affiche le message
        resultats.hidden = true;
        erreur.textContent = e instanceof Error ? e.message : String(e);
    }
});

document.querySelector("#ajouter")!.addEventListener("click", () => ajouterLigne());
document.querySelector("#test")!.addEventListener("click", () => chargerExemple(DONNEES_TEST));
document.querySelector("#test-2")!.addEventListener("click", () => chargerExemple(DONNEES_TEST_2));

for (let i = 0; i < 3; i++) ajouterLigne(); // trois lignes vides à l'ouverture
