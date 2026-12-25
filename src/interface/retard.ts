// Section « Retard prévisionnel » : effet d'une nouvelle durée sur la suite du projet.
import { arrondir } from "../methode/arrondi.js";
import { calculerRetard, type Retard } from "../methode/retard.js";
import type { Tache } from "../types.js";

let tachesCalculees: Tache[] = []; // tâches du dernier calcul, avec leurs dates et marges
const choixTache = document.querySelector<HTMLSelectElement>("#retard-tache")!;
const champDuree = document.querySelector<HTMLInputElement>("#retard-duree")!;
const sortieRetard = document.querySelector<HTMLElement>("#retard-resultat")!;

// Appelée après chaque calcul : liste les tâches et efface l'ancien résultat
export function preparerRetard(taches: Set<Tache>) {
    tachesCalculees = [...taches];
    choixTache.replaceChildren(...tachesCalculees.map(t => new Option(`${t.nom} (durée ${t.duree})`, t.nom)));
    champDuree.value = "";
    sortieRetard.replaceChildren();
}

// Affiche une phrase de conclusion, puis le détail du calcul : grandeur | formule | valeurs
function afficherRetard(r: Retard) {
    const { tache: t } = r;
    let verdict: string, niveau: string;
    if (r.depassement <= 0) {
        verdict = `Aucun retard : ${t.nom} ne dure pas plus longtemps que prévu.`;
        niveau = "ok";
    } else if (r.retardProjet > 0) {
        verdict = `Le projet finit avec ${r.retardProjet} de retard, à ${arrondir(r.finProjet + r.retardProjet)} au lieu de ${r.finProjet}.`;
        niveau = "projet";
    } else if (r.retardSuivantes > 0) {
        verdict = `Les tâches suivantes sont décalées de ${r.retardSuivantes}, mais la fin du projet ne bouge pas (${r.finProjet}).`;
        niveau = "suivantes";
    } else {
        verdict = `Aucun retard : le dépassement de ${r.depassement} ne décale aucune autre tâche.`;
        niveau = "ok";
    }

    const lignes: [string, string, string][] = [
        ["Dépassement Δ", "d′ − d", `${r.nouvelleDuree} − ${t.duree} = ${r.depassement}`],
        ["Fin prévue de " + t.nom, "T + d′", `${t.Ttot} + ${r.nouvelleDuree} = ${r.finPrevue}`],
        ["Fin au plus tard", "T* + d", `${t.Ttard} + ${t.duree} = ${r.finAuPlusTard}`],
        ["Retard des tâches suivantes", "max(0, T + d′ − min T suivantes)",
            r.debutSuivantes === null ? "aucune tâche suivante" : `max(0, ${r.finPrevue} − ${r.debutSuivantes}) = ${r.retardSuivantes}`],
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
