// ════════════════════════════════════════════════════════
//  LOGIQUE DU JEU : symboles, niveaux, lignes gagnantes, quêtes
// ════════════════════════════════════════════════════════

export interface SymbolDef {
  id: string;
  emoji: string; // secours texte si l'image locale ne charge pas
  image: string;
  label: string;
  base: number; // poids de base (plus élevé = plus fréquent)
  payout: number;
  kind?: "wild" | "scatter" | "premium" | "standard";
}

// Les visuels sont locaux (public/symbols) et generes sur le GPU de la machine.
// Les identifiants historiques ne changent pas : seule l'illustration évolue.
export const SYMBOLS: SymbolDef[] = [
  { id: "wild",    emoji: "🃏", image: "symbols/wild.webp",    label: "Joker Wild",     base: 1.5, payout: 100, kind: "wild" },
  { id: "scatter", emoji: "🎁", image: "symbols/scatter.webp", label: "Bonus",          base: 2,   payout: 50,  kind: "scatter" },
  { id: "seven",   emoji: "7️⃣", image: "symbols/seven.webp",   label: "Fer à cheval",   base: 2.5, payout: 80,  kind: "premium" },
  { id: "diamond", emoji: "💎", image: "symbols/diamond.webp", label: "Diamant",        base: 4,   payout: 45,  kind: "premium" },
  { id: "bell",    emoji: "🔔", image: "symbols/bell.webp",    label: "Cloche",         base: 6,   payout: 28,  kind: "premium" },
  { id: "bar",     emoji: "🎰", image: "symbols/bar.webp",     label: "Lingot",         base: 8,   payout: 22,  kind: "premium" },
  { id: "star",    emoji: "⭐", image: "symbols/star.webp",    label: "Étoile",         base: 11,  payout: 16,  kind: "standard" },
  { id: "cherry",  emoji: "🍒", image: "symbols/cherry.webp",  label: "Cerise",         base: 13,  payout: 12,  kind: "standard" },
  { id: "lemon",   emoji: "🍋", image: "symbols/lemon.webp",   label: "Citron",         base: 14,  payout: 9,   kind: "standard" },
  { id: "grape",   emoji: "🍇", image: "symbols/grape.webp",   label: "Raisin",         base: 16,  payout: 7,   kind: "standard" },
  { id: "orange",  emoji: "🍊", image: "symbols/orange.webp",  label: "Orange",         base: 16,  payout: 5,   kind: "standard" },
];

// Construit un sac de symboles pondéré selon la rareté du niveau et les atouts.
export function buildPool(rarity: number, scatterBoost = false): SymbolDef[] {
  const factor = 1 + (rarity - 1) * 0.75;
  const pool: SymbolDef[] = [];
  for (const s of SYMBOLS) {
    let count = s.base;
    if (s.kind === "premium") count = Math.max(1, Math.round(s.base / factor));
    if (s.kind === "scatter" && scatterBoost) count = Math.round(s.base * 2.2);
    if (s.kind === "wild") count = Math.max(1, Math.round(s.base));

    for (let i = 0; i < Math.ceil(count); i++) pool.push(s);
  }
  return pool;
}

export function buildStrip(pool: SymbolDef[], n: number): SymbolDef[] {
  return Array.from({ length: n }, () => pool[Math.floor(Math.random() * pool.length)]);
}

// ════════════════════════════════════════════════════════
//  NIVEAUX : difficulté progressive + atouts (perks)
// ════════════════════════════════════════════════════════
export interface LevelDef {
  id: number;
  name: string;
  subtitle: string;
  emoji: string;
  bet: number;
  start: number; // crédits au démarrage / seuil de base
  gain: number;  // gain de crédits nécessaire pour passer
  rarity: number;
  accent: string;
  perk: string;
}

export const LEVELS: LevelDef[] = [
  { id: 0, name: "Novice",      subtitle: "Premiers pas au casino",   emoji: "🌱", bet: 5,   start: 100,  gain: 150,  rarity: 1, accent: "#7CFFB2", perk: "Accès aux symboles classiques et premium" },
  { id: 1, name: "Apprenti",    subtitle: "La chance s'éveille",      emoji: "🍀", bet: 10,  start: 250,  gain: 400,  rarity: 2, accent: "#7CD4FF", perk: "🔓 Option Figer (Hold) un rouleau débloquée" },
  { id: 2, name: "Aventurier",  subtitle: "Le frisson du jeu",        emoji: "⚡", bet: 25,  start: 650,  gain: 1000, rarity: 3, accent: "#C77CFF", perk: "⚡ Mode Turbo 2x plus rapide débloqué" },
  { id: 3, name: "Expert",      subtitle: "Maître des rouleaux",      emoji: "🔥", bet: 50,  start: 1650, gain: 2500, rarity: 4, accent: "#FF9D5C", perk: "🎡 Chances de Roue Bonus & Tours Gratuits doublées" },
  { id: 4, name: "Baron",       subtitle: "Haute voltige",             emoji: "💎", bet: 100, start: 4150, gain: 6000, rarity: 5, accent: "#FFD86B", perk: "🃏 Les Jokers Wild appliquent un Multiplicateur x2" },
  { id: 5, name: "Légende",     subtitle: "Roi du casino",             emoji: "👑", bet: 200, start: 10150, gain: Infinity, rarity: 6, accent: "#FF5CE0", perk: "👑 Tous les Tours Gratuits appliquent un Multiplicateur x3" },
];

export function levelTarget(level: LevelDef): number {
  return level.gain === Infinity ? Infinity : level.start + level.gain;
}

// ════════════════════════════════════════════════════════
//  QUÊTES DES JOUEURS
// ════════════════════════════════════════════════════════
export interface Quest {
  id: string;
  title: string;
  desc: string;
  target: number;
  reward: number; // crédits bonus
  icon: string;
}

export const INITIAL_QUESTS: Quest[] = [
  { id: "spins_10", title: "L'échauffement", desc: "Faire 10 tours de rouleaux", target: 10, reward: 50, icon: "🎰" },
  { id: "wild_wins_3", title: "Joker en folie", desc: "Gagner avec 3 fois l'aide d'un Joker Wild", target: 3, reward: 120, icon: "🃏" },
  { id: "wheel_trigger", title: "La Roue d'Or", desc: "Déclencher la Roue de la Fortune (2+ Bonus 🎁)", target: 1, reward: 200, icon: "🎡" },
  { id: "big_win_2", title: "Coup d'Éclat", desc: "Obtenir 2 Gros Gains ou Jackpots", target: 2, reward: 300, icon: "💰" },
];

// ════════════════════════════════════════════════════════
//  LIGNES GAGNANTES
// ════════════════════════════════════════════════════════
export interface WinLine {
  id: string;
  cells: [number, number, number];
  label: string;
  multiplier: number;
  kind: "h" | "d";
}

export const WIN_LINES: WinLine[] = [
  { id: "top",   cells: [0, 0, 0], label: "Ligne haute",    multiplier: 1,   kind: "h" },
  { id: "mid",   cells: [1, 1, 1], label: "Ligne centrale", multiplier: 1.5, kind: "h" },
  { id: "bot",   cells: [2, 2, 2], label: "Ligne basse",    multiplier: 1,   kind: "h" },
  { id: "diag1", cells: [0, 1, 2], label: "Diagonale ↘",    multiplier: 2,   kind: "d" },
  { id: "diag2", cells: [2, 1, 0], label: "Diagonale ↗",    multiplier: 2,   kind: "d" },
];

export interface WinResult {
  line: WinLine;
  symbol: SymbolDef;
  payout: number;
  wildMultiplier: number;
}

// Calcule les gains d'une combinaison en tenant compte des Wilds et des multiplicateurs de bonus/niveau
export function checkCombination(
  syms: [SymbolDef, SymbolDef, SymbolDef],
  line: WinLine,
  bet: number,
  wildMultEnabled: boolean,
  freeSpinsMult: number
): WinResult | null {
  // Scatters (🎁) payent différemment ou déclenchent les bonus, ne se font pas remplacer par Wild
  if (syms.some((s) => s.id === "scatter")) return null;

  // Remplace Wild par le meilleur symbole ou vérifie si tout match
  const nonWilds = syms.filter((s) => s.id !== "wild");
  let wonSym: SymbolDef;

  if (nonWilds.length === 0) {
    // 3 Wilds !
    wonSym = SYMBOLS.find((s) => s.id === "wild")!;
  } else {
    // Est-ce que tous les symboles non-wild sont identiques ?
    const allSame = nonWilds.every((s) => s.id === nonWilds[0].id);
    if (!allSame) return null;
    wonSym = nonWilds[0];
  }

  const hasWild = syms.some((s) => s.id === "wild");
  const wildMult = hasWild && wildMultEnabled ? 2 : 1;
  const rawPay = Math.round((wonSym.payout * line.multiplier * bet) / 5);
  const finalPayout = rawPay * wildMult * freeSpinsMult;

  return {
    line,
    symbol: wonSym,
    payout: finalPayout,
    wildMultiplier: wildMult,
  };
}
