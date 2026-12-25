// Dessin des graphes sur un canvas. Les positions viennent de disposition.ts.
import { calculerNiveaux } from "../methode/etape1-niveaux.js";
import type { GraphePert } from "../types.js";
import { disposer, type Position } from "./disposition.js";

const LARGEUR_MIN = 800;
const HAUTEUR_MIN = 400;
const RAYON = 22;   // rayon du cercle d'une étape
const ECART_X = 90; // distance horizontale minimale entre deux colonnes

// avecDates = true  : graphe PERT, avec t, t* et le rouge pour les étapes critiques.
//                     calculerDates doit avoir été appelée avant.
// avecDates = false : graphe non simplifié, en noir, avec seulement le nom des étapes.
export function dessinerGraphe(ctx: CanvasRenderingContext2D, graphe: GraphePert, avecDates = true) {
    const { evenements, arcs } = graphe;
    const niveaux = calculerNiveaux(evenements);

    // Le canvas s'agrandit avec le graphe : en largeur selon le nombre de niveaux,
    // en hauteur selon la disposition. Changer sa taille efface aussi l'ancien dessin.
    const largeur = Math.max(LARGEUR_MIN, 80 + (niveaux.length - 1) * ECART_X);
    const { positions, chaines, hauteur } = disposer(niveaux, largeur, HAUTEUR_MIN);
    ctx.canvas.width = largeur;
    ctx.canvas.height = hauteur;

    // Les flèches d'abord, les étapes ensuite, pour que les cercles restent au-dessus.
    // Chaque chaîne commence et finit par une vraie étape : ces deux noms retrouvent l'arc.
    const arcDe = new Map(arcs.map(a => [`${a.de}>${a.vers}`, a]));
    for (const chaine of chaines) {
        const arc = arcDe.get(`${chaine[0]}>${chaine[chaine.length - 1]}`)!;
        const points = chaine.map(id => positions.get(id)!);
        dessinerFleche(ctx, points, arc.tache === null, avecDates ? "#555" : "#000");
        // Étiquette au milieu du premier morceau de la flèche : A(5) pour une tâche réelle, 0 pour une fictive
        const [a, b] = [points[0]!, points[1]!];
        ctx.fillStyle = !avecDates ? "#000" : arc.tache ? "#b3261e" : "#555";
        ctx.textAlign = "center";
        ctx.textBaseline = "bottom";
        ctx.font = avecDates && arc.tache ? "bold 12px sans-serif" : "12px sans-serif";
        const etiquette = arc.tache ? `${arc.tache.nom}(${arc.tache.duree})` : "0";
        ctx.fillText(etiquette, (a.x + b.x) / 2, (a.y + b.y) / 2 - 4);
    }

    for (const niveau of niveaux) {
        for (const e of niveau) {
            if (avecDates) dessinerEtape(ctx, positions.get(e.nom)!, e.nom, e.ttot!, e.ttard!);
            else dessinerEtapeSimple(ctx, positions.get(e.nom)!, e.nom);
        }
    }
}

// Étape du graphe PERT :   t  |  t*
//                         ─────────
//                           numéro
// Une étape critique (t = t*) est dessinée en rouge au lieu de bleu.
function dessinerEtape(ctx: CanvasRenderingContext2D, { x, y }: Position, numero: string, t: number, tEtoile: number) {
    const critique = t === tEtoile;
    ctx.beginPath();
    ctx.arc(x, y, RAYON, 0, Math.PI * 2);
    ctx.fillStyle = critique ? "#fde2e0" : "#e8f0fe";
    ctx.fill();
    ctx.strokeStyle = critique ? "#b3261e" : "#3367d6";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Diamètre horizontal + rayon vertical qui coupe la moitié haute en deux
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x - RAYON, y);
    ctx.lineTo(x + RAYON, y);
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - RAYON);
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#111";
    ctx.font = "bold 12px sans-serif";
    ctx.fillText(numero, x, y + RAYON * 0.45);

    ctx.font = "11px sans-serif";
    ctx.fillStyle = "#1a5e20";
    ctx.fillText(String(t), x - RAYON * 0.42, y - RAYON * 0.42);
    ctx.fillStyle = "#b3261e";
    ctx.fillText(String(tEtoile), x + RAYON * 0.42, y - RAYON * 0.42);
}

// Étape simple : cercle noir avec son nom, sans dates
function dessinerEtapeSimple(ctx: CanvasRenderingContext2D, { x, y }: Position, nom: string) {
    ctx.beginPath();
    ctx.arc(x, y, RAYON, 0, Math.PI * 2);
    ctx.fillStyle = "#fff";
    ctx.fill();
    ctx.strokeStyle = "#000";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#000";
    ctx.font = "12px sans-serif";
    ctx.fillText(nom, x, y);
}

// Flèche qui passe par les points donnés ; en pointillés pour une tâche fictive.
// Elle part du bord du premier cercle et s'arrête au bord du dernier, pas à leur centre.
function dessinerFleche(ctx: CanvasRenderingContext2D, points: Position[], fictive: boolean, couleur = "#555") {
    if (points.length < 2) return;
    const [a, a2] = [points[0]!, points[1]!];
    const [b1, b] = [points[points.length - 2]!, points[points.length - 1]!];
    const angleDebut = Math.atan2(a2.y - a.y, a2.x - a.x);
    const angle = Math.atan2(b.y - b1.y, b.x - b1.x);
    const x2 = b.x - Math.cos(angle) * RAYON;
    const y2 = b.y - Math.sin(angle) * RAYON;

    ctx.strokeStyle = couleur;
    ctx.lineWidth = 1.5;
    ctx.setLineDash(fictive ? [6, 4] : []);
    ctx.beginPath();
    ctx.moveTo(a.x + Math.cos(angleDebut) * RAYON, a.y + Math.sin(angleDebut) * RAYON);
    for (const p of points.slice(1, -1)) ctx.lineTo(p.x, p.y);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Pointe : un triangle, de 0,4 radian de chaque côté de la direction d'arrivée
    const taille = 10;
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - taille * Math.cos(angle - 0.4), y2 - taille * Math.sin(angle - 0.4));
    ctx.lineTo(x2 - taille * Math.cos(angle + 0.4), y2 - taille * Math.sin(angle + 0.4));
    ctx.closePath();
    ctx.fillStyle = couleur;
    ctx.fill();
}
