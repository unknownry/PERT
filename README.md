# Planification PERT

Application (page web ou programme Windows) qui applique la méthode PERT à un projet : graphe non simplifié, graphe PERT, dates au plus tôt et au plus tard, marges et chemins critiques.

## Lancer le projet

Il faut [Node.js](https://nodejs.org).

```
npm install
```

### Dans le navigateur

```
npm run build
```

Ouvrir ensuite le dossier avec un serveur local, par exemple l'extension **Live Server** de VS Code, ou :

```
python -m http.server
```

puis aller sur `http://localhost:8000`. Ouvrir `index.html` par un double-clic ne marche pas : le navigateur bloque les modules JavaScript sans serveur.

Pendant le développement, `npm run watch` recompile à chaque modification.

### En application de bureau

```
npm run app
```

compile le projet et l'ouvre dans une fenêtre Electron, sans serveur local.

### Dans le terminal

```
npm run cli -- projet.txt
```

affiche les niveaux, les étapes, les flèches, les dates, les marges et les chemins critiques. Le fichier contient une tâche par ligne, `nom | durée | précédents` :

```
A | 6 |
B | 5 |
F | 6 | A, B
```

`npm run cli -- --test 1` (ou `2`) lance un des deux exemples.

### Créer l'exécutable Windows

```
npm run exe
```

produit `release/PERT.exe`, un exécutable portable (64 bits) qui se lance sans installation ni Node.js.

### Vérifier les calculs

```
npx tsx verification.ts
```

compare le programme à un second calcul indépendant sur 4 000 projets tirés au hasard.

## Structure

```
index.html, style.css        la page
electron-main.js             fenêtre de l'application de bureau
build/icon.png               icône de l'exécutable
cli.ts                       version terminal
verification.ts              tests sur des projets au hasard
src/
  main.ts                    enchaîne les étapes
  types.ts                   Tache, Etape, Arc, GraphePert
  methode/                   la méthode PERT, sans affichage
    etape1-niveaux.ts
    etape2-graphe-non-simplifie.ts
    etape3-graphe-pert.ts
    etape4-dates-marges.ts
    etape5-chemins-critiques.ts
    redondances.ts           retire les précédents inutiles
    retard.ts                retard prévisionnel
    arrondi.ts               évite les erreurs des nombres décimaux
  dessin/                    disposition.ts (Sugiyama), dessin.ts (canvas)
  interface/                 formulaire.ts, resultats.ts, retard.ts
  donnees/exemples.ts        les deux jeux de test
```

## Fichiers générés

Ces dossiers sont créés automatiquement. Ils ne font pas partie du code écrit pour le projet, ne sont pas sur GitHub, et peuvent être supprimés sans risque :

| Dossier | Contenu | Pour le recréer |
|---|---|---|
| `node_modules/` | outils téléchargés (TypeScript, Electron...) | `npm install` |
| `dist/` | JavaScript compilé à partir de `src/` | `npm run build` |
| `release/` | exécutable Windows | `npm run exe` |

`package-lock.json` est aussi généré, mais il faut le garder : il fixe les versions exactes des outils.
