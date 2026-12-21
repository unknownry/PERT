// Données de test : construction d'une maison  [nom, précédents, durée en jours]
export const DONNEES_TEST: [string, string, number][] = [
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
export const DONNEES_TEST_2: [string, string, number][] = [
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
