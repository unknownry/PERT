# Rapport : planification PERT

Ce rapport présente les **types de données essentiels** du projet et les **trois fonctions centrales** qui construisent les graphes :
`calculerNiveaux`, `construireGrapheNonSimplifie` et `construireGraphePert`.
Il présente aussi trois **fonctions secondaires** qui exploitent le graphe PERT : `calculerDates`, `cheminsCritiques` et `calculerRetard`.

Les exemples d'exécution utilisent le jeu de test « maison » (`donnees-test.ts`, bouton **Test 1**).

---

## 1. Organisation des fichiers

| Fichier | Rôle |
|---|---|
| `types.ts` | Types de données : `Tache`, `Noeud`, `Etape`, `Arc`, `GraphePert` |
| `graphe.ts` | Construction des graphes : `calculerNiveaux`, `supprimerRedondances`, `construireGrapheNonSimplifie`, `construireGraphePert` |
| `calculs.ts` | Dates et marges (`calculerDates`), chemins critiques, retard prévisionnel |
| `disposition.ts` | Position des étapes à l'écran (méthode de Sugiyama) |
| `dessin.ts` | Dessin des graphes sur le canvas |
| `donnees-test.ts` | Jeux de test « maison » et « film » |
| `main.ts` | Page web : formulaire, tableaux, retard |

Le bouton **Calculer** enchaîne les étapes dans `calculerEtAfficher` (`main.ts`) :

```
lireTaches  →  calculerNiveaux (détection de cycle)  →  supprimerRedondances
            →  construireGrapheNonSimplifie  →  dessin (schéma seul)
            →  construireGraphePert (appelle calculerDates)  →  dessin + tableau + chemins critiques
```

---

## 2. Types de données essentiels

### `Noeud`

```ts
type Noeud = { nom: string; precedents: Set<string> };
```

C'est la forme la plus simple d'un élément du graphe : un **nom** et les **noms de ses précédents**.
Toutes les fonctions générales (`calculerNiveaux`, `disposer`) travaillent sur des `Noeud`. Elles marchent donc aussi bien pour des tâches que pour des étapes.

### `Tache`

```ts
type Tache = {
    nom: string;              // ex. "A"
    duree: number;            // ex. 4
    precedents: Set<string>;  // tâches qui doivent être finies avant, ex. {"A", "B"}
    Ttot?: number;            // T  : début au plus tôt
    Ttard?: number;           // T* : début au plus tard
    margeTotale?: number;     // MT = T* − T
    margeLibre?: number;      // ML = t(v) − t(u) − durée
};
```

C'est une ligne saisie dans le formulaire. Une `Tache` est un `Noeud` qui porte en plus une durée.
Les quatre derniers champs sont **vides au départ**. `calculerDates` les remplit à partir du graphe PERT.

### `Etape`

```ts
type Etape = Noeud & {
    ttot?: number;   // t  : date au plus tôt
    ttard?: number;  // t* : date au plus tard
};
```

C'est un **événement** du graphe (un cercle du dessin). Ses `precedents` sont les étapes d'où partent les arcs qui arrivent sur elle.
Dans le graphe non simplifié, les noms sont `d`, `dA`, `fA`, …, `f`. Dans le graphe PERT, ce sont des numéros `"1"`, `"2"`, … .

### `Arc`

```ts
type Arc = { de: string; vers: string; tache: Tache | null };
```

C'est une **flèche** de l'étape `de` vers l'étape `vers`.
- `tache` renvoie à une `Tache` : c'est une **tâche réelle** (trait plein, durée = durée de la tâche).
- `tache` vaut `null` : c'est une **tâche fictive** (pointillés, durée 0). Elle n'exprime qu'une antériorité.

### `GraphePert`

```ts
type GraphePert = { evenements: Etape[]; arcs: Arc[] };
```

Un graphe complet : la liste des étapes et la liste des arcs.
`construireGrapheNonSimplifie` et `construireGraphePert` renvoient tous les deux ce type. Le dessin et le calcul des dates acceptent donc l'un ou l'autre.

### Autres types

| Type | Fichier | Rôle |
|---|---|---|
| `Position` | `disposition.ts` | Coordonnées `{ x, y }` d'une étape sur le canvas |
| `Disposition` | `disposition.ts` | Positions de toutes les étapes, et points de passage de chaque flèche |
| `Retard` | `calculs.ts` | Résultat du calcul de retard prévisionnel (Δ, retard des suivantes, retard du projet) |

---

## 3. Fonctions essentielles

### 3.1 `calculerNiveaux` (`graphe.ts`)

```ts
function calculerNiveaux<T extends Noeud>(taches: Iterable<T>): Set<T>[]
```

**But.** Range les nœuds en **niveaux** (colonnes). Un nœud est placé dès que tous ses précédents sont déjà placés.
Le résultat donne aussi un **ordre topologique** : en lisant les niveaux de gauche à droite, chaque nœud vient après ses précédents.

**Exécution pas à pas.**

1. `restantes` contient tous les nœuds, `placees` est vide.
2. Tant qu'il reste des nœuds :
   1. Former un nouveau `niveau` avec chaque nœud restant dont **tous** les précédents sont dans `placees`.
   2. Si ce niveau est vide, aucun nœud ne peut avancer : les précédents forment une boucle. La fonction lève `Error("Cycle detected")`.
   3. Ajouter le niveau au résultat, mettre ses nœuds dans `placees` et les retirer de `restantes`.
3. Renvoyer la liste des niveaux.

Les nœuds d'un même niveau sont ajoutés à `placees` **après** la formation du niveau. Deux nœuds liés entre eux ne peuvent donc pas se retrouver dans le même niveau.

**Exemple (maison).**

| Tour | Niveau formé | Raison |
|---|---|---|
| 1 | A, B | aucun précédent |
| 2 | C, D, E | C et E dépendent de A, D de A et B |
| 3 | F, H | F dépend de C, H de E |
| 4 | G | dépend de D et F |
| 5 | I | dépend de G |
| 6 | J | dépend de H et I |

**Où elle sert.**
- Dans `calculerEtAfficher` : vérifier l'**absence de cycle** avant toute modification.
- Dans `construireGraphePert` : **numéroter** les étapes niveau par niveau.
- Dans `calculerDates` : parcourir les étapes dans l'**ordre topologique** (puis dans l'ordre inverse pour t\*).
- Dans `dessinerGraphe` : donner les **colonnes** du dessin.

Grâce au paramètre générique `T extends Noeud`, la même fonction sert pour les `Tache` et pour les `Etape`.

---

### 3.2 `construireGrapheNonSimplifie` (`graphe.ts`)

```ts
function construireGrapheNonSimplifie(taches: Iterable<Tache>): GraphePert
```

**But.** Construire le graphe PERT **brut**. Chaque tâche a ses deux propres étapes, et toutes les antériorités passent par des tâches fictives. C'est la traduction directe du tableau des tâches, sans aucune optimisation.

```
d - - ▶ dX                pour une tâche X sans précédent
dX ──X(durée)──▶ fX       la tâche X elle-même
fP - - ▶ dX               pour chaque précédent P de X
fX - - ▶ f                pour une tâche X sans successeur
```

**Exécution pas à pas.**

1. **Créer les étapes.** Une `Map` `precedents` associe à chaque étape l'ensemble de ses prédécesseurs (vide au départ) :
   l'étape de début `d`, puis `dX` et `fX` pour chaque tâche X, puis l'étape de fin `f`.
2. **Définir `lier(de, vers, tache)`.** Cette fonction ajoute `de` aux prédécesseurs de `vers` et ajoute l'arc à la liste `arcs`.
3. **Repérer les tâches qui ont un successeur.** `ontSuccesseur` réunit tous les noms qui apparaissent comme précédent d'une autre tâche.
4. **Pour chaque tâche X :**
   - `lier("dX", "fX", X)` : l'arc réel de la tâche ;
   - si X n'a pas de précédent : `lier("d", "dX", null)` ;
   - pour chaque précédent P : `lier("fP", "dX", null)` ;
   - si X n'a pas de successeur : `lier("fX", "f", null)`.
5. **Renvoyer** `{ evenements, arcs }`, où chaque étape porte l'ensemble de ses prédécesseurs.

**Exemple (maison).** 10 tâches donnent **22 étapes** (d, f et 2 × 10) et **24 arcs** : 10 réels et 14 fictifs.

Niveaux obtenus :

```
d | dA,dB | fA,fB | dC,dD,dE | fC,fD,fE | dF,dH | fF,fH | dG | fG | dI | fI | dJ | fJ | f
```

**Affichage.** Ce graphe sert seulement à montrer le schéma. `dessinerGraphe(…, false)` l'affiche sans calculer de dates : de simples cercles noirs avec le nom de l'étape. Il sert aussi de **point de départ** à `construireGraphePert`.

---

### 3.3 `construireGraphePert` (`graphe.ts`)

```ts
function construireGraphePert(taches: Iterable<Tache>): GraphePert
```

**But.** Obtenir le **graphe PERT simplifié** : seulement les étapes nécessaires, numérotées de `1` (début) à `n` (fin), avec le moins possible de tâches fictives. Elle calcule aussi les **dates et les marges**.
La fonction part du graphe non simplifié et **fusionne** des étapes chaque fois que cela ne change pas les antériorités.

**Outil interne.**

| Fonction | Rôle |
|---|---|
| `fusionner(ancien, nouveau)` | Renomme `ancien` en `nouveau` partout, supprime les boucles et les arcs en double (un arc réel l'emporte sur un arc fictif), retire `ancien` et renvoie `true`. **Refuse** la fusion (renvoie `false` sans rien changer) si deux tâches réelles relieraient la même paire d'étapes, ou si une tâche réelle formerait une boucle |

**Exécution pas à pas.**

1. **Départ.** Construire le graphe non simplifié et copier ses étapes (`noeuds`) et ses arcs.
2. **Regrouper les étapes équivalentes.** Pour chaque étape atteinte **uniquement** par des arcs fictifs, former une clé avec la liste triée de ses prédécesseurs. Deux étapes qui ont la même clé ont exactement les mêmes antériorités : on les fusionne si `fusionner` l'accepte.
3. **Retirer les tâches fictives inutiles.** Répéter jusqu'à ce que rien ne change. Pour chaque arc fictif `u - - ▶ v` :
   - si c'est le **seul arc qui sort de u**, fusionner u dans v ;
   - sinon, si c'est le **seul arc qui entre dans v**, fusionner v dans u ;
   - après chaque fusion, recommencer le parcours, car la liste des arcs a changé.

   Un arc fictif qui ne remplit aucune des deux conditions, ou dont la fusion est refusée, est **nécessaire** : il reste dans le graphe.
4. **Numéroter.** Reconstruire les prédécesseurs de chaque étape restante, appeler `calculerNiveaux`, puis donner les numéros dans l'ordre des niveaux (début = 1, fin = dernier numéro).
5. **Calculer les dates et les marges.** Appliquer `calculerDates` au graphe numéroté.
6. **Renvoyer** les étapes (avec t et t\*) et les arcs **renommés avec les numéros**.

**Exemple (maison).** Les 22 étapes et 14 tâches fictives du graphe non simplifié deviennent **9 étapes** et **11 arcs**, dont **une seule tâche fictive** :

| Arc | Tâche | Arc | Tâche |
|---|---|---|---|
| 1 → 2 | A (4) | 4 → 6 | F (2) |
| 1 → 3 | B (2) | 6 → 7 | G (2) |
| 2 → 4 | C (1) | 5 → 8 | H (10) |
| 3 → 6 | D (1) | 7 → 8 | I (4) |
| 2 → 5 | E (2) | 8 → 9 | J (1) |
| 2 → 3 | **fictive** | | |

La tâche fictive 2 → 3 est nécessaire : D doit attendre **A et B**, alors que C et E n'attendent que A.
L'étape 3 représente « A et B sont finies ». Elle ne peut pas être confondue avec l'étape 2, qui représente « A est finie ».

**Dates et marges.** Avant de renvoyer le graphe, `construireGraphePert` lui applique `calculerDates`, qui remplit t et t\* de chaque étape, puis T, T\*, ML et MT de chaque tâche :

| Étape | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
|---|---|---|---|---|---|---|---|---|---|
| t | 0 | 4 | 4 | 5 | 6 | 7 | 9 | 16 | 17 |
| t\* | 0 | 4 | 9 | 8 | 6 | 10 | 12 | 16 | 17 |

Les étapes critiques (t = t\*) sont 1, 2, 5, 8 et 9. Elles forment le chemin critique **A → E → H → J**, d'une durée de **17 jours**.

---

## 4. Fonctions secondaires

Ces fonctions se trouvent dans `calculs.ts`. Elles ne construisent pas de graphe : elles **exploitent** le graphe PERT produit par `construireGraphePert`.

### 4.1 `calculerDates`

```ts
function calculerDates({ evenements, arcs }: GraphePert): void
```

**But.** Remplir les dates de chaque étape (t, t\*) et, à partir d'elles, les dates et les marges de chaque tâche (T, T\*, MT, ML).
La fonction ne renvoie rien : elle **modifie** les objets `Etape` et `Tache` sur place.

`V(a)` est la durée d'un arc : la durée de la tâche pour un arc réel, 0 pour un arc fictif.

**Exécution pas à pas.**

1. **Ordre de parcours.** `calculerNiveaux(evenements)` donne l'ordre topologique : chaque étape vient après ses prédécesseurs.
2. **Dates au plus tôt t (aller).** Dans cet ordre, pour chaque étape v :
   - sans arc entrant (début) : `t = 0` ;
   - sinon : `t(v) = max( t(u) + V(u,v) )` sur les arcs entrants u → v. On attend que **toutes** les tâches qui arrivent soient finies.
3. **Fin du projet.** `tFinal` = la plus grande date t.
4. **Dates au plus tard t\* (retour).** Dans l'ordre **inverse**, pour chaque étape u :
   - sans arc sortant (fin) : `t* = tFinal` ;
   - sinon : `t*(u) = min( t*(v) − V(u,v) )` sur les arcs sortants u → v. On part au plus tard de façon qu'**aucune** tâche suivante ne soit en retard.
5. **Dates et marges des tâches.** Pour chaque arc réel X = u → v :

| Valeur | Formule | Sens |
|---|---|---|
| T | t(u) | début au plus tôt |
| T\* | t\*(v) − durée | début au plus tard |
| MT | T\* − T | marge totale : retard possible sans retarder le projet |
| ML | t(v) − t(u) − durée | marge libre : retard possible sans retarder la tâche suivante |

**Exemple (maison).**

| Tâche | Durée | T | T\* | ML | MT |
|---|---|---|---|---|---|
| A | 4 | 0 | 0 | 0 | 0 |
| B | 2 | 0 | 7 | 2 | 7 |
| C | 1 | 4 | 7 | 0 | 3 |
| D | 1 | 4 | 9 | 2 | 5 |
| E | 2 | 4 | 4 | 0 | 0 |
| F | 2 | 5 | 8 | 0 | 3 |
| G | 2 | 7 | 10 | 0 | 3 |
| H | 10 | 6 | 6 | 0 | 0 |
| I | 4 | 9 | 12 | 3 | 3 |
| J | 1 | 16 | 16 | 0 | 0 |

Par exemple, pour D = 3 → 6 : T = t(3) = 4, T\* = t\*(6) − 1 = 10 − 1 = 9, MT = 9 − 4 = 5, ML = t(6) − t(3) − 1 = 7 − 4 − 1 = 2.

### 4.2 `cheminsCritiques`

```ts
function cheminsCritiques(taches: Iterable<Tache>): Tache[][]
```

**But.** Trouver **tous** les chemins critiques. Chaque chemin est une liste de tâches. À appeler après `calculerDates`.

Un chemin critique est une suite de tâches critiques (MT = 0) qui part du début du projet. Chaque tâche commence exactement quand la précédente finit, et la dernière finit à la fin du projet.

**Exécution pas à pas.**

1. `critiques` = les tâches avec MT = 0.
2. `fin` = la fin du projet, la plus grande valeur de `T + durée`.
3. La fonction récursive `suivre(chemin)` regarde la dernière tâche X du chemin :
   - si X finit à `fin`, le chemin est complet : il est ajouté à `chemins` ;
   - pour **chaque** tâche critique Y qui a X comme précédent et qui commence à la fin de X (`T(Y) = T(X) + durée(X)`), elle appelle `suivre([...chemin, Y])`.
4. `suivre([t])` est lancée pour chaque tâche critique **sans précédent**.

Le chemin **accumule** les tâches à chaque appel. Quand plusieurs successeurs conviennent, le chemin est copié et chaque copie continue de son côté. La fonction peut donc renvoyer **plusieurs chemins**, qui ont tous la durée du projet.

**Exemple (maison).**

| Chemin en cours | Fin de la dernière tâche | Suite |
|---|---|---|
| A | 4 | E commence à 4 |
| A → E | 6 | H commence à 6 |
| A → E → H | 16 | J commence à 16 |
| A → E → H → J | 17 = fin | **chemin enregistré** |

Résultat : **A → E → H → J** (durée 17).

Avec le jeu « film », le chemin se divise après A, car B et C commencent toutes les deux à 30. On obtient deux chemins :
A → B → F → G → H → I → J → K → L et A → C → D → F → G → H → I → J → K → L (durée 95).

### 4.3 `calculerRetard`

```ts
function calculerRetard(taches: Iterable<Tache>, tache: Tache, nouvelleDuree: number): Retard
```

**But.** Prévoir l'effet d'un allongement de la durée d'une tâche (section « Retard prévisionnel » de la page).
La tâche commence à sa date au plus tôt T. Elle dure maintenant d′ au lieu de d.

**Calcul.**

| Champ de `Retard` | Formule | Sens |
|---|---|---|
| `depassement` | Δ = d′ − d | allongement de la tâche |
| `finPrevue` | T + d′ | nouvelle fin de la tâche |
| `finAuPlusTard` | T\* + d | fin à ne pas dépasser pour ne pas retarder le projet |
| `retardSuivantes` | max(0, Δ − ML) | décalage des tâches suivantes |
| `retardProjet` | max(0, Δ − MT) | retard de la fin du projet |
| `finProjet` | max(T + d) | fin du projet sans retard |

Trois cas possibles :
- **Δ ≤ ML** : la marge libre absorbe le retard, aucune autre tâche n'est touchée ;
- **ML < Δ ≤ MT** : les tâches suivantes sont décalées de Δ − ML, mais la fin du projet ne bouge pas ;
- **Δ > MT** : tout le projet est en retard de Δ − MT.

**Exemples (maison, fin du projet = 17).**

| Tâche | d → d′ | Δ | ML | MT | Retard des suivantes | Retard du projet | Cas |
|---|---|---|---|---|---|---|---|
| I | 4 → 6 | 2 | 3 | 3 | 0 | 0 | absorbé par la marge libre |
| D | 1 → 5 | 4 | 2 | 5 | 2 | 0 | les suivantes sont décalées, le projet finit à 17 |
| H | 10 → 12 | 2 | 0 | 0 | 2 | 2 | H est critique : le projet finit à 19 |

---

## 5. Résumé

| Élément | Ce qu'il représente | Où il est produit |
|---|---|---|
| `Tache` | Une ligne du formulaire, puis ses dates T, T\*, ML, MT | `lireTaches`, puis `calculerDates` |
| `Noeud` | Forme commune « nom + précédents » | — (type de base) |
| `Etape` | Un événement (cercle), avec t et t\* | `construireGrapheNonSimplifie`, `construireGraphePert` |
| `Arc` | Une flèche, réelle ou fictive | idem |
| `GraphePert` | Étapes + arcs | idem |
| `calculerNiveaux` | Niveaux, ordre topologique, détection de cycle | utilisée partout |
| `construireGrapheNonSimplifie` | Graphe brut : 2 étapes par tâche, antériorités par des tâches fictives | schéma affiché, point de départ du graphe PERT |
| `construireGraphePert` | Graphe simplifié et numéroté, minimum de tâches fictives | dates, marges, chemin critique |
| `calculerDates` *(secondaire)* | t, t\* des étapes ; T, T\*, ML, MT des tâches | appelée par `construireGraphePert` |
| `cheminsCritiques` *(secondaire)* | Tous les chemins de tâches critiques | après `calculerDates` |
| `calculerRetard` *(secondaire)* | Effet d'un allongement sur les tâches suivantes et sur le projet | formulaire « Retard prévisionnel » |
