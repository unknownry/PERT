/// <reference types="node" />
// Méthode PERT dans le terminal, sans page web.
//
//   npm run cli -- projet.txt     lit les tâches dans un fichier
//   npm run cli -- --test 1       exemple de l'entrepôt (--test 2 : tournage d'un film)
//
// Une tâche par ligne : nom | durée | précédents. Les lignes vides ou qui commencent par # sont ignorées.
//   A | 6 |
//   B | 5 |
//   F | 6 | A, B
import { readFileSync } from "node:fs";
import { DONNEES_TEST, DONNEES_TEST_2 } from "./src/donnees/exemples.js";
import { arrondir } from "./src/methode/arrondi.js";
import { calculerNiveaux } from "./src/methode/etape1-niveaux.js";
import { construireGraphePert } from "./src/methode/etape3-graphe-pert.js";
import { calculerDates } from "./src/methode/etape4-dates-marges.js";
import { cheminsCritiques } from "./src/methode/etape5-chemins-critiques.js";
import { supprimerRedondances } from "./src/methode/redondances.js";
import type { Tache } from "./src/types.js";

const AIDE = `Utilisation :
  npm run cli -- <fichier>      une tâche par ligne : nom | durée | précédents
  npm run cli -- --test <1|2>   un des deux exemples`;

// Lit et vérifie les tâches. Mêmes règles que lireTaches (src/interface/formulaire.ts), qui lit la page.
function lireTexte(texte: string): Set<Tache> {
    const taches = new Set<Tache>();
    const noms = new Set<string>();
    texte.replace(/^\uFEFF/, "").split(/\r?\n/).forEach((ligne, i) => {
        if (!ligne.trim() || ligne.trim().startsWith("#")) return;
        const champs = ligne.split("|").map(c => c.trim());
        const [nom = "", texteDuree = "", precedents = ""] = champs;
        const erreur = (message: string) => new Error(`Ligne ${i + 1} : ${message}`);
        if (champs.length < 2 || champs.length > 3) throw erreur("format attendu « nom | durée | précédents ».");
        if (!nom) throw erreur("la tâche n'a pas de nom.");
        if (noms.has(nom)) throw erreur(`la tâche « ${nom} » est en double.`);
        const duree = Number(texteDuree);
        if (texteDuree === "" || !Number.isFinite(duree) || duree < 0)
            throw erreur(`la durée de « ${nom} » doit être un nombre positif.`);
        noms.add(nom);
        taches.add({ nom, duree, precedents: new Set(precedents.split(/[,;\s]+/).filter(p => p)) });
    });
    if (taches.size === 0) throw new Error("Le fichier ne contient aucune tâche.");

    // Après la boucle, car une tâche peut citer un précédent écrit plus bas
    for (const t of taches) for (const p of t.precedents) {
        if (p === t.nom) throw new Error(`La tâche « ${t.nom} » ne peut pas être son propre précédent.`);
        if (!noms.has(p)) throw new Error(`Le précédent « ${p} » de « ${t.nom} » n'existe pas.`);
    }
    return taches;
}

function lireArguments(args: string[]): Set<Tache> {
    if (args[0] === "--test" && args.length === 2) {
        const exemple = { "1": DONNEES_TEST, "2": DONNEES_TEST_2 }[args[1]!];
        if (!exemple) throw new Error("Exemple inconnu : choisir 1 ou 2.");
        return lireTexte(exemple.map(([nom, precedents, duree]) => `${nom} | ${duree} | ${precedents}`).join("\n"));
    }
    if (args.length !== 1 || args[0]!.startsWith("-")) throw new Error(AIDE);
    try {
        return lireTexte(readFileSync(args[0]!, "utf8"));
    } catch (e) {
        if (e instanceof Error && "code" in e) throw new Error(`Impossible de lire « ${args[0]} » (${e.code}).`);
        throw e;
    }
}

// Affiche un tableau aux colonnes alignées
function afficherTableau(titre: string, entete: string[], lignes: unknown[][]) {
    const tout = [entete, ...lignes.map(l => l.map(String))];
    const largeurs = entete.map((_, k) => Math.max(...tout.map(l => l[k]!.length)));
    const [premiere, ...suite] = tout.map(l => "  " + l.map((c, k) => c.padEnd(largeurs[k]!)).join("  ").trimEnd());
    const trait = "  " + largeurs.map(n => "-".repeat(n)).join("  ");
    console.log(`\n${titre}\n${[premiere, trait, ...suite].join("\n")}`);
}

// Toute la méthode PERT, dans le même ordre que src/main.ts
function calculerEtAfficher(taches: Set<Tache>) {
    console.log("Niveaux");
    calculerNiveaux(taches).forEach((niveau, k) =>
        console.log(`  C${k} = {${[...niveau].map(t => t.nom).join(", ")}}`));

    const retires = supprimerRedondances(taches);
    if (retires.length) console.log(`\nPrécédents redondants retirés : ${retires.join(", ")}`);

    const graphe = construireGraphePert(taches);
    calculerDates(graphe);

    const etapes = [...graphe.evenements].sort((a, b) => Number(a.nom) - Number(b.nom));
    afficherTableau("Étapes", ["Étape", "t", "t*"], etapes.map(e => [e.nom, e.ttot, e.ttard]));
    afficherTableau("Flèches", ["De", "Vers", "Tâche"],
        graphe.arcs.map(a => [a.de, a.vers, a.tache ? `${a.tache.nom}(${a.tache.duree})` : "fictive"]));
    afficherTableau("Tâches", ["Tâche", "Durée", "T", "T*", "ML", "MT", "Critique"],
        [...taches].map(t => [t.nom, t.duree, t.Ttot, t.Ttard, t.margeLibre, t.margeTotale, t.margeTotale === 0 ? "oui" : ""]));

    console.log("\nChemins critiques");
    for (const chemin of cheminsCritiques(taches)) {
        const duree = arrondir(chemin.reduce((s, t) => s + t.duree, 0));
        console.log(`  ${chemin.map(t => t.nom).join(" → ")}   (durée ${duree})`);
    }
}

const args = process.argv.slice(2);
if (args[0] === "--help" || args[0] === "-h") {
    console.log(AIDE);
} else {
    try {
        calculerEtAfficher(lireArguments(args));
    } catch (e) {
        console.error(e instanceof Error ? e.message : String(e));
        process.exitCode = 1;
    }
}
