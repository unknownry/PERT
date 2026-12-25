// Les nombres décimaux sont stockés de façon approchée : 0.1 + 0.2 donne 0.30000000000000004.
// Sans arrondi, une marge nulle peut valoir 0.00000000000000008 et la tâche n'est plus
// reconnue comme critique. On arrondit donc chaque somme ou différence à 9 décimales.
export function arrondir(valeur: number): number {
    return Math.round(valeur * 1e9) / 1e9;
}
