// Saisie du tableau de départ : tâche | durée | tâches précédentes.
import type { LigneExemple } from "../donnees/exemples.js";
import type { Tache } from "../types.js";

const formulaire = document.querySelector<HTMLFormElement>("#formulaire")!;
const corpsSaisie = document.querySelector<HTMLTableSectionElement>("#saisie-taches tbody")!;

// Ajoute une ligne de saisie : nom | durée | précédents séparés par des virgules | bouton ✕
export function ajouterLigne(nom = "", duree = "", precedents = "") {
    const ligne = corpsSaisie.insertRow();
    const champ = (valeur: string, attributs: Record<string, string>) => {
        const input = ligne.insertCell().appendChild(document.createElement("input"));
        input.value = valeur;
        for (const [k, v] of Object.entries(attributs)) input.setAttribute(k, v);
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

// Lit et vérifie le tableau. Lève une Error dont le message est affiché tel quel à l'utilisateur.
export function lireTaches(): Set<Tache> {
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
        // Accepte « A, B », « A;B » ou « A B »
        const precedents = new Set(valeur("precedents").split(/[,;\s]+/).filter(p => p));
        noms.add(nom);
        taches.add({ nom, duree, precedents });
    }
    if (taches.size === 0) throw new Error("Ajoutez au moins une tâche.");

    // Après la boucle, car une tâche peut citer un précédent saisi plus bas dans le tableau
    for (const t of taches) for (const p of t.precedents) {
        if (p === t.nom) throw new Error(`La tâche « ${t.nom} » ne peut pas être son propre précédent.`);
        if (!noms.has(p)) throw new Error(`Le précédent « ${p} » de « ${t.nom} » n'existe pas.`);
    }
    return taches;
}

// Remplace le contenu du tableau par un exemple, puis lance le calcul
export function chargerExemple(lignes: LigneExemple[]) {
    corpsSaisie.replaceChildren();
    for (const [nom, precedents, duree] of lignes) ajouterLigne(nom, String(duree), precedents);
    formulaire.requestSubmit();
}
