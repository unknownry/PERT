// Affichage des résultats, sauf les graphes : niveaux, redondances, tableau des dates, chemins critiques.
import { arrondir } from "../methode/arrondi.js";
import type { Tache } from "../types.js";

// Tableau des niveaux de génération, comme au tableau en cours. Une colonne par tour :
//   - les précédents déjà barrés sont rayés ;
//   - la case est colorée au tour où la tâche est placée (tous ses précédents sont barrés) ;
//   - les cases suivantes sont vides, la tâche n'existe plus.
export function afficherNiveaux(taches: Iterable<Tache>, niveaux: Set<Tache>[]) {
    const noms = niveaux.map(niveau => [...niveau].map(t => t.nom));
    document.querySelector("#liste-niveaux")!.textContent =
        noms.map((n, k) => `C${k} = {${n.join(", ")}}`).join("   ");

    const table = document.querySelector<HTMLTableElement>("#table-niveaux")!;
    table.replaceChildren();
    const entete = table.createTHead().insertRow();
    for (const titre of ["Tâche", ...niveaux.map((_, k) => `C${k}`)]) {
        const th = entete.appendChild(document.createElement("th"));
        th.scope = "col";
        th.textContent = titre;
    }

    const corps = table.createTBody();
    for (const t of taches) {
        const ligne = corps.insertRow();
        ligne.insertCell().textContent = t.nom;
        const barres = new Set<string>(); // tâches placées aux tours précédents
        let placee = false;
        niveaux.forEach((niveau, k) => {
            const cellule = ligne.insertCell();
            if (!placee) {
                if (t.precedents.size === 0) cellule.textContent = "—";
                [...t.precedents].forEach((p, i) => {
                    if (i > 0) cellule.append(" ");
                    cellule.appendChild(document.createElement(barres.has(p) ? "s" : "span")).textContent = p;
                });
                if (niveau.has(t)) { cellule.className = "placee"; placee = true; }
            }
            for (const nom of noms[k]!) barres.add(nom);
        });
    }
}

export function afficherRedondances(retires: string[]) {
    document.querySelector("#redondances")!.textContent = retires.length
        ? `Précédents redondants retirés avant la simplification : ${retires.join(", ")}.`
        : "";
}

// Une ligne par tâche : Tâche | Durée | T | T* | ML | MT. Les tâches critiques (MT = 0) sont en rouge.
export function remplirTableau(taches: Iterable<Tache>) {
    const tbody = document.querySelector<HTMLTableSectionElement>("#table-taches tbody")!;
    tbody.replaceChildren();
    for (const t of taches) {
        const ligne = tbody.insertRow();
        if (t.margeTotale === 0) ligne.classList.add("critique");
        for (const valeur of [t.nom, t.duree, t.Ttot, t.Ttard, t.margeLibre, t.margeTotale]) {
            ligne.insertCell().textContent = valeur === undefined ? "—" : String(valeur);
        }
    }
}

export function afficherCheminsCritiques(chemins: Tache[][]) {
    const ul = document.querySelector<HTMLUListElement>("#chemins-critiques")!;
    ul.replaceChildren();
    for (const chemin of chemins) {
        const duree = arrondir(chemin.reduce((s, t) => s + t.duree, 0));
        ul.appendChild(document.createElement("li")).textContent =
            `${chemin.map(t => t.nom).join(" → ")}   (durée ${duree})`;
    }
}
