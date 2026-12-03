import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { Reel } from "./components/Reel";
import { Lever } from "./components/Lever";
import { BonusWheel, type WheelPrize } from "./components/BonusWheel";
import { QuestsModal } from "./components/QuestsModal";
import { SymbolIcon } from "./components/SymbolIcon";
import { audio } from "./audio";
import {
  SYMBOLS,
  WIN_LINES,
  LEVELS,
  INITIAL_QUESTS,
  levelTarget,
  buildPool,
  buildStrip,
  checkCombination,
  type SymbolDef,
  type WinResult,
  type LevelDef,
  type Quest,
} from "./game";

const NUM_REELS = 3;
const STRIP_LEN = 30;
const BETS = [5, 10, 25, 50, 100, 200];
const SAVE_KEY = 'hylst-jackpot-v1';
const SAVE_VERSION = 2;

interface SaveData {
  version: number;
  level: number;
  credits: number;
  betIndex: number;
  questProgress: Record<string, number>;
  musicOn: boolean;
  sfxOn: boolean;
  freeSpins: number;
  freeSpinsMult: number;
}

function loadSave(): SaveData {
  const fallback: SaveData = {
    version: SAVE_VERSION,
    level: 0,
    credits: LEVELS[0].start,
    betIndex: 0,
    questProgress: {},
    musicOn: true,
    sfxOn: true,
    freeSpins: 0,
    freeSpinsMult: 1,
  };
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    // Les sauvegardes anterieures n'ont pas de version : elles valent v1.
    const version = Number.isFinite(parsed.version) ? Number(parsed.version) : 1;
    if (version > SAVE_VERSION) return fallback;
    const level = Number.isFinite(parsed.level) ? Math.max(0, Math.min(LEVELS.length - 1, Number(parsed.level))) : 0;
    const credits = Number.isFinite(parsed.credits) ? Math.max(0, Number(parsed.credits)) : fallback.credits;
    const betIndex = Number.isFinite(parsed.betIndex) ? Math.max(0, Math.min(BETS.length - 1, Number(parsed.betIndex))) : 0;
    const questProgress: Record<string, number> = {};
    if (parsed.questProgress && typeof parsed.questProgress === 'object') {
      for (const [key, value] of Object.entries(parsed.questProgress)) {
        if (Number.isFinite(value)) questProgress[key] = Math.max(0, Number(value));
      }
    }
    const freeSpins = Number.isFinite(parsed.freeSpins) ? Math.max(0, Math.floor(Number(parsed.freeSpins))) : 0;
    const freeSpinsMult = parsed.freeSpinsMult === 3 ? 3 : parsed.freeSpinsMult === 2 ? 2 : 1;
    return {
      version: SAVE_VERSION,
      level,
      credits,
      betIndex,
      questProgress,
      musicOn: parsed.musicOn !== false,
      sfxOn: parsed.sfxOn !== false,
      freeSpins,
      freeSpinsMult: freeSpins > 0 ? freeSpinsMult : 1,
    };
  } catch {
    return fallback;
  }
}

/* ── particules ── */
interface Coin { id: number; x: number; y: number; vx: string; vy: string; rot: string; }
interface Confetti { id: number; x: number; color: string; cs: string; dur: string; delay: string; }
const CONF_COLORS = ["#ffd86b", "#ff5c5c", "#5cff9d", "#5cb8ff", "#ff5ce0", "#fff", "#ff9d3c", "#f59e0b"];

function makeStrips(rarity: number, scatterBoost = false): SymbolDef[][] {
  const pool = buildPool(rarity, scatterBoost);
  return Array.from({ length: NUM_REELS }, () => buildStrip(pool, STRIP_LEN));
}

export default function App() {
  /* ── Game Progression State ── */
  const saved = useMemo(loadSave, []);
  const [level, setLevel] = useState(saved.level);
  const levelRef = useRef(saved.level);
  const lvl: LevelDef = LEVELS[level];

  const [credits, setCredits] = useState(saved.credits);
  const creditsRef = useRef(saved.credits);
  const [creditKey, setCreditKey] = useState(0);
  const [betIndex, setBetIndex] = useState(saved.betIndex);
  const bet = BETS[betIndex];

  /* ── Reel Setup State ── */
  const [strips, setStrips] = useState<SymbolDef[][]>(() => makeStrips(LEVELS[0].rarity));
  const [finalRows, setFinalRows] = useState<number[]>([7, 14, 21]);
  const [heldReels, setHeldReels] = useState<boolean[]>([false, false, false]);

  /* ── Active Features State ── */
  const [freeSpins, setFreeSpins] = useState(saved.freeSpins);
  const [freeSpinsMult, setFreeSpinsMult] = useState(saved.freeSpinsMult);
  const [turbo, setTurbo] = useState(false);
  const [showWheel, setShowWheel] = useState(false);
  const [showQuestsModal, setShowQuestsModal] = useState(false);

  /* ── Quests Progress ── */
  const [quests] = useState<Quest[]>(INITIAL_QUESTS);
  const [questProgress, setQuestProgress] = useState<Record<string, number>>(saved.questProgress);
  const [activeToast, setActiveToast] = useState<{ title: string; reward: number; icon: string } | null>(null);

  /* ── Spin State ── */
  const [spinning, setSpinning] = useState(false);
  const [stopping, setStopping] = useState<boolean[]>([false, false, false]);
  const [leverPulling, setLeverPulling] = useState(false);

  /* ── Wins State ── */
  const [results, setResults] = useState<WinResult[]>([]);
  const [winAmount, setWinAmount] = useState(0);
  const [winKind, setWinKind] = useState<"jackpot" | "big" | "small" | null>(null);

  /* ── Messages & Visual Displays ── */
  const [message, setMessage] = useState(
    saved.freeSpins > 0
      ? `🔥 TOURS GRATUITS EN COURS (${saved.freeSpins} restants) 🔥`
      : "Tirez le levier ou lancez les rouleaux ! 🎰"
  );
  const [msgColor, setMsgColor] = useState(saved.freeSpins > 0 ? "#f87171" : "#ffd86b");
  const [coins, setCoins] = useState<Coin[]>([]);
  const [confetti, setConfetti] = useState<Confetti[]>([]);
  const [flash, setFlash] = useState(false);
  const [levelUp, setLevelUp] = useState<LevelDef | null>(null);

  /* ── System Toggles ── */
  const [musicOn, setMusicOn] = useState(saved.musicOn);
  const [sfxOn, setSfxOn] = useState(saved.sfxOn);
  const [auto, setAuto] = useState(false);
  const autoRef = useRef(false);
  const spinRef = useRef<() => void>(() => {});
  const [isFs, setIsFs] = useState(false);

  const coinId = useRef(0);
  const confId = useRef(0);
  const cabinetRef = useRef<HTMLDivElement>(null);

  /* ── Credits sync ref callback ── */
  const applyCredits = useCallback((u: number | ((p: number) => number)) => {
    const prev = creditsRef.current;
    const v = typeof u === "function" ? (u as (p: number) => number)(prev) : u;
    creditsRef.current = v;
    setCredits(v);
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(SAVE_KEY, JSON.stringify({
        version: SAVE_VERSION,
        level, credits, betIndex, questProgress, musicOn, sfxOn, freeSpins, freeSpinsMult,
      }));
    } catch {
      // Le jeu reste jouable sans sauvegarde.
    }
  }, [level, credits, betIndex, questProgress, musicOn, sfxOn, freeSpins, freeSpinsMult]);

  useEffect(() => {
    if (!saved.musicOn && audio.musicEnabled) audio.toggleMusic();
    if (!saved.sfxOn && audio.sfxEnabled) audio.toggleSfx();
    // La synchronisation audio ne vaut qu'au montage.
  }, [saved.musicOn, saved.sfxOn]);

  /* ── Le jackpot ne doit jamais condamner l'écran ── */
  useEffect(() => {
    if (winKind !== "jackpot") return;
    const timer = window.setTimeout(() => setWinKind(null), 3200);
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === "Escape" || event.key === "Enter" || event.key === " ") setWinKind(null);
    };
    window.addEventListener("keydown", dismiss);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", dismiss);
    };
  }, [winKind]);

  /* ── Quests Increment Helper ── */
  const addQuestProgress = useCallback((questId: string, amount = 1) => {
    setQuestProgress((prev) => {
      const curr = prev[questId] || 0;
      const target = INITIAL_QUESTS.find((q) => q.id === questId)?.target || 1;
      if (curr >= target) return prev; // Already done

      const nxt = curr + amount;
      if (nxt >= target) {
        // Just accomplished!
        const qDef = INITIAL_QUESTS.find((q) => q.id === questId);
        if (qDef) {
          audio.questComplete();
          applyCredits((c) => c + qDef.reward);
          setActiveToast({ title: qDef.title, reward: qDef.reward, icon: qDef.icon });
          setTimeout(() => setActiveToast(null), 4000);
        }
      }
      return { ...prev, [questId]: nxt };
    });
  }, [applyCredits]);

  /* ── Fullscreen Monitor ── */
  useEffect(() => {
    const h = () => setIsFs(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", h);
    return () => document.removeEventListener("fullscreenchange", h);
  }, []);

  const toggleFullscreen = useCallback(() => {
    audio.resume();
    audio.click();
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.();
    }
  }, []);

  /* ── Particles Helpers ── */
  const fireCoins = useCallback((n: number) => {
    const rect = cabinetRef.current?.getBoundingClientRect();
    const cx = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
    const cy = rect ? rect.top + rect.height * 0.8 : window.innerHeight * 0.7;
    const batch: Coin[] = Array.from({ length: n }, (_, i) => {
      const angle = Math.PI + (Math.PI / n) * i + (Math.random() - 0.5) * 0.4;
      const speed = 80 + Math.random() * 160;
      return {
        id: coinId.current++,
        x: cx,
        y: cy,
        vx: `${Math.cos(angle) * speed}px`,
        vy: `${Math.sin(angle) * speed - 90}px`,
        rot: `${-260 + Math.random() * 520}deg`,
      };
    });
    setCoins((p) => [...p, ...batch]);
    const ids = new Set(batch.map((c) => c.id));
    setTimeout(() => setCoins((p) => p.filter((c) => !ids.has(c.id))), 1400);
  }, []);

  const fireConfetti = useCallback((amount = 100) => {
    const batch: Confetti[] = Array.from({ length: amount }, () => ({
      id: confId.current++,
      x: Math.random() * 100,
      color: CONF_COLORS[Math.floor(Math.random() * CONF_COLORS.length)],
      cs: `${8 + Math.random() * 14}px`,
      dur: `${2 + Math.random() * 2.2}s`,
      delay: `${Math.random() * 0.8}s`,
    }));
    setConfetti(batch);
    setTimeout(() => setConfetti([]), 4600);
  }, []);

  /* ── Level Up Check ── */
  const tryLevelUp = useCallback(() => {
    let nl = levelRef.current;
    while (nl < LEVELS.length - 1 && creditsRef.current >= levelTarget(LEVELS[nl])) nl++;
    if (nl !== levelRef.current) {
      levelRef.current = nl;
      setLevel(nl);
      setBetIndex(BETS.indexOf(LEVELS[nl].bet) >= 0 ? BETS.indexOf(LEVELS[nl].bet) : 0);
      setLevelUp(LEVELS[nl]);
      audio.levelUp();
      fireConfetti(130);
      setMessage(`🌟 Niveau débloqué : ${LEVELS[nl].name} ! Atout déverrouillé 🎁`);
      setMsgColor(LEVELS[nl].accent);
      setTimeout(() => setLevelUp(null), 3200);
      return true;
    }
    return false;
  }, [fireConfetti]);

  /* ── Bonus Wheel Win Handler ── */
  const handleWheelPrize = useCallback((prize: WheelPrize) => {
    setShowQuestsModal(false);
    setShowWheel(false);
    if (prize.type === "credits") {
      applyCredits((c) => c + prize.amount);
      setCreditKey((k) => k + 1);
      setMessage(`🎉 Bonus de Fortune : +${prize.amount} crédits ajoutés !`);
      setMsgColor("#34d399");
      fireCoins(24);
      fireConfetti(80);
    } else if (prize.type === "freeSpins") {
      setFreeSpins((f) => f + prize.amount);
      const mult = levelRef.current >= 5 ? 3 : 2;
      setFreeSpinsMult(mult);
      setMessage(`🔥 INCROYABLE ! ${prize.amount} Tours Gratuits (Gains x${mult}) activés !`);
      setMsgColor("#ef4444");
      audio.freeSpinsStart();
      fireConfetti(100);
    } else if (prize.type === "boost") {
      applyCredits((c) => c + 400);
      setMessage(`⚡ Boost de Puissance : +400 Crédits offerts pour progresser !`);
      setMsgColor("#c084fc");
      fireConfetti(70);
    }
    tryLevelUp();
    // La roue interrompt la boucle auto : on la relance apres le prix.
    if (autoRef.current) {
      window.setTimeout(() => spinRef.current(), 800);
    }
  }, [applyCredits, fireCoins, fireConfetti, tryLevelUp]);

  /* ── Toggle Reel Hold ── */
  const toggleHold = useCallback((idx: number) => {
    if (spinning || level < 1) return; // Unlocked at Level 1
    audio.click();
    setHeldReels((prev) => {
      const n = [...prev];
      n[idx] = !n[idx];
      audio.holdToggle(n[idx]);
      return n;
    });
  }, [spinning, level]);

  /* ── MAIN SPIN LOGIC ── */
  const spin = useCallback(() => {
    if (spinning) return;

    // Is it a Free Spin?
    const isFree = freeSpins > 0;
    const betCost = isFree ? 0 : bet;

    if (creditsRef.current < betCost) {
      audio.resume();
      audio.noCredits();
      setMessage("Crédits insuffisants : relancez votre cagnotte !");
      setMsgColor("#ef4444");
      setAuto(false);
      autoRef.current = false;
      return;
    }

    // Quests progress: Spin + 1
    addQuestProgress("spins_10", 1);

    // Audio setup
    audio.resume();
    if (audio.musicEnabled) audio.startMusic();

    // Generate brand new strips or reuse if Held
    const perkScatterBoost = levelRef.current >= 3;
    const nextStrips = makeStrips(lvl.rarity, perkScatterBoost);
    setStrips((prevStrips) =>
      prevStrips.map((st, ri) => (heldReels[ri] ? st : nextStrips[ri]))
    );

    // Bet deduction
    applyCredits((c) => c - betCost);
    setCreditKey((k) => k + 1);
    if (isFree) setFreeSpins((f) => f - 1);

    // Reset UI win state
    setResults([]);
    setWinAmount(0);
    setWinKind(null);
    setMessage(isFree ? `🔥 TOURS GRATUITS EN COURS (${freeSpins - 1} restants) 🔥` : "Les rouleaux sont en mouvement... 🌀");
    setMsgColor(isFree ? "#f87171" : "#7dd3fc");

    // Lever animation
    audio.click();
    audio.lever();
    setLeverPulling(true);
    setTimeout(() => setLeverPulling(false), turbo ? 500 : 900);

    // Start reels
    audio.spinStart();
    setSpinning(true);
    setStopping([false, false, false]);

    // Choose final positions
    const newFinals = Array.from({ length: NUM_REELS }, () => Math.floor(Math.random() * STRIP_LEN));
    setFinalRows((prevFinals) =>
      prevFinals.map((f, ri) => (heldReels[ri] ? f : newFinals[ri]))
    );

    // Staggered Reel stops
    const baseStopDelays = turbo ? [350, 650, 950] : [700, 1350, 2000];
    let leveledUp = false;

    baseStopDelays.forEach((delay, ri) => {
      window.setTimeout(() => {
        // If reel was Held, stop immediately
        if (heldReels[ri]) {
          setStopping((prev) => { const n = [...prev]; n[ri] = false; return n; });
        } else {
          setStopping((prev) => { const n = [...prev]; n[ri] = true; return n; });
          audio.reelStop(ri);
          window.setTimeout(() => {
            setStopping((prev) => { const n = [...prev]; n[ri] = false; return n; });
          }, turbo ? 380 : 660);
        }

        // Is this the very last reel?
        if (ri !== NUM_REELS - 1) return;

        // ── COMPLETION OF SPIN ──
        window.setTimeout(() => {
          setSpinning(false);
          // Auto unhold reels after spin
          setHeldReels([false, false, false]);

          // Compute exactly what is visible on screen
          const effectiveFinals = finalRows.map((f, i) => (heldReels[i] ? f : newFinals[i]));
          const effectiveStrips = strips.map((st, i) => (heldReels[i] ? st : nextStrips[i]));

          const visibleGrid = effectiveStrips.map((st, c) => {
            const ctr = effectiveFinals[c];
            return [
              st[(ctr - 1 + STRIP_LEN) % STRIP_LEN],
              st[ctr % STRIP_LEN],
              st[(ctr + 1) % STRIP_LEN],
            ];
          });

          // 1. Check for Scatter / Bonus Trigger (🎁)
          let scatterCount = 0;
          visibleGrid.forEach((col) => {
            col.forEach((sym) => { if (sym.id === "scatter") scatterCount++; });
          });

          // 2. Check for paying win lines
          const wonCombinations: WinResult[] = [];
          let spinTotalGain = 0;
          let hasJackpot = false;
          let wildWinCount = 0;

          const activeWildMult = levelRef.current >= 4;
          const activeFreeSpinsMult = isFree ? freeSpinsMult : 1;

          for (const line of WIN_LINES) {
            const rowSyms: [SymbolDef, SymbolDef, SymbolDef] = [
              visibleGrid[0][line.cells[0]],
              visibleGrid[1][line.cells[1]],
              visibleGrid[2][line.cells[2]],
            ];

            const match = checkCombination(rowSyms, line, bet, activeWildMult, activeFreeSpinsMult);
            if (match && match.payout > 0) {
              wonCombinations.push(match);
              spinTotalGain += match.payout;
              if (match.symbol.id === "seven") hasJackpot = true;
              if (rowSyms.some((s) => s.id === "wild")) wildWinCount++;
            }
          }

          if (wonCombinations.length > 0) {
            if (wildWinCount > 0) addQuestProgress("wild_wins_3", wildWinCount);

            const isBigWin = spinTotalGain >= bet * 14 || hasJackpot;
            if (isBigWin) addQuestProgress("big_win_2", 1);

            setResults(wonCombinations);
            setWinAmount(spinTotalGain);

            // Win rollup
            applyCredits((c) => c + spinTotalGain);
            setCreditKey((k) => k + 1);

            if (hasJackpot) {
              setWinKind("jackpot");
              audio.jackpot();
              setMessage(`🏆 JACKPOT MAGISTRAL ! +${spinTotalGain} crédits ! 🏆`);
              setMsgColor("#ffd86b");
              setFlash(true);
              fireConfetti(140);
              fireCoins(30);
              setTimeout(() => setFlash(false), 1800);
            } else if (isBigWin) {
              setWinKind("big");
              audio.bigWin();
              setMessage(`💰 GAIN SPECTACULAIRE ! +${spinTotalGain} crédits ! 💰`);
              setMsgColor("#ffd86b");
              setFlash(true);
              fireConfetti(80);
              fireCoins(20);
              setTimeout(() => setFlash(false), 1200);
            } else {
              setWinKind("small");
              audio.win();
              audio.coin();
              setMessage(`✨ Superbe victoire ! +${spinTotalGain} crédits`);
              setMsgColor("#8fff9d");
              fireCoins(Math.min(Math.ceil(spinTotalGain / 5), 12));
            }

            // Check level up
            leveledUp = tryLevelUp();
          } else {
            setMessage(
              isFree
                ? `🔥 Tours Gratuits : Encore ${freeSpins - 1} chance(s)... 🔥`
                : creditsRef.current < bet
                ? "Cagnotte vide ! Cliquez sur Relancer."
                : "Pas de combinaison ce coup-ci... Retentez ! 🎲"
            );
            setMsgColor(isFree ? "#fca5a5" : creditsRef.current < bet ? "#f87171" : "#c084fc");
          }

          // La roue bonus se declenche apres l'affichage des gains.
          if (scatterCount >= 2) {
            addQuestProgress("wheel_trigger", 1);
            // La roue passe devant : on retire la celebration de jackpot pour
            // eviter deux calques empiles et un ecran qui semble fige.
            window.setTimeout(() => {
              setWinKind(null);
              setShowWheel(true);
            }, 1200);
            return;
          }

          // Continue Auto-spin if configured
          if (autoRef.current && (creditsRef.current >= bet || isFree) && !leveledUp) {
            window.setTimeout(() => spinRef.current(), turbo ? 700 : 1200);
          }
        }, turbo ? 400 : 700);
      }, delay);
    });
  }, [spinning, freeSpins, lvl, bet, addQuestProgress, heldReels, applyCredits, turbo, strips, finalRows, freeSpinsMult, tryLevelUp]);

  spinRef.current = spin;

  /* ── Lignes gagnantes visibles ── */
  const winCellsForReel = useCallback((col: number): boolean[] => {
    if (winKind === null) return [false, false, false];
    const out = [false, false, false];
    for (const r of results) out[r.line.cells[col]] = true;
    return out;
  }, [results, winKind]);

  /* ── System Toggle Operations ── */
  const toggleQuestsModal = () => { audio.click(); setShowQuestsModal(true); };
  const toggleMusic = () => {
    audio.resume();
    audio.click();
    setMusicOn(audio.toggleMusic());
    if (audio.musicEnabled) audio.startMusic();
  };
  const toggleSfx = () => { audio.resume(); setSfxOn(audio.toggleSfx()); audio.click(); };
  const toggleTurbo = () => {
    audio.resume();
    audio.click();
    if (level < 2) {
      setMessage("⚡ Atout Mode Turbo débloqué au Niveau 3 (Aventurier) !");
      setMsgColor("#f87171");
      return;
    }
    setTurbo((t) => !t);
  };
  const toggleAuto = () => {
    audio.resume();
    audio.click();
    setAuto((a) => { autoRef.current = !a; return !a; });
  };
  const restartGame = () => {
    if (!window.confirm("Recommencer la partie ? La progression et les quêtes seront perdues.")) return;
    audio.resume();
    audio.click();
    levelRef.current = 0;
    setLevel(0);
    setBetIndex(0);
    applyCredits(LEVELS[0].start);
    setCreditKey((k) => k + 1);
    setQuestProgress({});
    setFreeSpins(0);
    setFreeSpinsMult(1);
    setTurbo(false);
    setAuto(false);
    autoRef.current = false;
    setShowWheel(false);
    setShowQuestsModal(false);
    setResults([]);
    setWinAmount(0);
    setWinKind(null);
    setHeldReels([false, false, false]);
    setMessage("Nouvelle partie. Tirez le levier ! 🎰");
    setMsgColor("#ffd86b");
    try { window.localStorage.removeItem(SAVE_KEY); } catch { /* rien a effacer */ }
  };

  /* ── Background Floating Trophies ── */
  const bgParticles = useMemo(() => Array.from({ length: 30 }, () => ({
    left: Math.random() * 100,
    size: 2 + Math.random() * 5,
    delay: Math.random() * 8,
    dur: 9 + Math.random() * 12,
    op: 0.15 + Math.random() * 0.5,
  })), []);

  const isMaxLevel = lvl.gain === Infinity;
  const targetCredit = levelTarget(lvl);
  const progPct = isMaxLevel ? 100 : Math.max(0, Math.min(100, ((credits - lvl.start) / (targetCredit - lvl.start)) * 100));
  const canSpin = !spinning && (credits >= bet || freeSpins > 0);
  const accent = lvl.accent;

  return (
    <div className={`min-h-screen w-full flex flex-col items-center px-3 py-5 transition-colors duration-1000 select-none ${freeSpins > 0 ? "bg-[#18020b]" : "bg-[#06000f]"}`}>
      {/* ── ARRIÈRE-PLAN ANIMÉ ── */}
      <div className={`bg-layer ${freeSpins > 0 ? "free-spins" : ""}`} />
      <div className="bg-blob" style={{ width: 360, height: 360, left: "-5%", top: "8%", background: freeSpins > 0 ? "#b91c1c" : "#7a1fd0" }} />
      <div className="bg-blob" style={{ width: 340, height: 340, right: "-4%", top: "42%", background: freeSpins > 0 ? "#9f1239" : "#c0205a", animationDelay: "3s" }} />
      <div className="bg-blob" style={{ width: 420, height: 420, left: "28%", bottom: "-10%", background: freeSpins > 0 ? "#7f1d1d" : "#1a4fb0", animationDelay: "6s" }} />
      <div className="bg-vignette" />
      {bgParticles.map((p, i) => (
        <div
          key={i}
          className="particle"
          style={{
            left: `${p.left}%`,
            width: p.size,
            height: p.size,
            animationDelay: `${p.delay}s`,
            animationDuration: `${p.dur}s`,
            ["--op" as string]: p.op,
          }}
        />
      ))}

      {/* ── BARRE DE CONTRÔLES SUPÉRIEURE ── */}
      <div className="w-full" style={{ maxWidth: 630 }}>
        <div className="glass-panel flex flex-wrap items-center justify-between gap-3 px-3 py-3 shadow-xl sm:px-4" style={{ borderRadius: 20 }}>
          {/* Section Trophée & Niveau */}
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="flex items-center justify-center rounded-2xl shrink-0 shadow-lg"
              style={{
                width: 50, height: 50, fontSize: "1.65rem",
                background: `radial-gradient(circle at 35% 30%, ${accent}44, ${accent}11)`,
                border: `2px solid ${accent}`,
                boxShadow: `0 0 16px ${accent}66`,
              }}
            >
              {lvl.emoji}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 leading-none">
                <span className="text-[0.62rem] font-extrabold tracking-widest uppercase" style={{ color: accent }}>
                  NIVEAU {level + 1} / {LEVELS.length}
                </span>
                <span className="text-[0.65rem] py-0.5 px-2 rounded-md font-bold text-purple-200 bg-purple-900/50 border border-purple-400/30">
                  {lvl.name}
                </span>
              </div>
              {/* Jauge */}
              <div className="progress-track mt-1.5" style={{ width: 160, height: 10 }}>
                <div className="progress-fill" style={{ width: `${progPct}%`, ["--accent" as string]: accent }} />
              </div>
              <div className="text-[0.55rem] mt-1 tracking-wide" style={{ color: "#c0b2e6" }}>
                {isMaxLevel ? "Niveau Suprême Atteint 👑" : `Progression : ${credits} / ${targetCredit} PTS`}
              </div>
            </div>
          </div>

          {/* Boutons système rapides */}
          <div className="flex items-center gap-1.5 shrink-0">
            <CtrlBtn label="Missions" active={false} onClick={toggleQuestsModal}>
              📜
            </CtrlBtn>
            <CtrlBtn label="Turbo" active={turbo} onClick={toggleTurbo}>
              ⚡
            </CtrlBtn>
            <CtrlBtn label="Musique" active={musicOn} onClick={toggleMusic}>
              {musicOn ? "🔊" : "🔇"}
            </CtrlBtn>
            <CtrlBtn label="Sons" active={sfxOn} onClick={toggleSfx}>
              {sfxOn ? "🔔" : "🔕"}
            </CtrlBtn>
            <CtrlBtn label="Auto" active={auto} onClick={toggleAuto}>
              {auto ? "⏸" : "🔁"}
            </CtrlBtn>
            <CtrlBtn label="Écran" active={isFs} onClick={toggleFullscreen}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 9V5a1 1 0 0 1 1-1h4M20 9V5a1 1 0 0 0-1-1h-4M4 15v4a1 1 0 0 0 1 1h4M20 15v4a1 1 0 0 1-1 1h-4" />
              </svg>
            </CtrlBtn>
          </div>
        </div>
      </div>

      {/* ── TOAST NOTIFICATION DE QUÊTE ACCOMPLIE ── */}
      {activeToast && (
        <div className="fixed top-5 z-[250] quest-toast pointer-events-none">
          <div className="flex items-center gap-3 px-6 py-3 rounded-2xl bg-gradient-to-r from-amber-500 via-purple-600 to-indigo-600 border-2 border-amber-300 shadow-2xl shadow-amber-500/40 text-white font-black tracking-wide">
            <span className="text-2xl animate-bounce">{activeToast.icon}</span>
            <div>
              <div className="text-xs text-amber-200 uppercase tracking-widest block">🎉 Mission Accomplie ! 🎉</div>
              <div className="text-base">{activeToast.title} <span className="text-amber-300 ml-1">(+{activeToast.reward} 🪙)</span></div>
            </div>
          </div>
        </div>
      )}

      {/* ── CORPS DE LA MACHINE À SOUS ── */}
      <div className={`machine mt-5 transition-all duration-700 ${freeSpins > 0 ? "free-spins" : ""}`} style={{ width: "min(610px, 96vw)" }}>
        <div className="screw" style={{ top: 14, left: 14 }} />
        <div className="screw" style={{ top: 14, right: 14 }} />
        <div className="screw" style={{ bottom: 14, left: 14 }} />
        <div className="screw" style={{ bottom: 14, right: 14 }} />

        {/* EN-TÊTE / MARQUEE CASINO */}
        <div className="machine-top pt-5 pb-4 px-3 text-center sm:px-6">
          {/* Ampoules de casino */}
          <div className="flex justify-center gap-2 mb-3 flex-wrap">
            {Array.from({ length: 16 }).map((_, i) => (
              <span
                key={i}
                className="bulb"
                style={{
                  color: freeSpins > 0 ? "#f87171" : i % 3 === 0 ? "#ffd86b" : i % 3 === 1 ? "#ff5c5c" : "#5cb8ff",
                  animationDelay: `${i * 0.12}s`,
                  animationDuration: "1.4s",
                }}
              />
            ))}
          </div>

          <h1 className="neon-title font-black" style={{ fontSize: "clamp(1.8rem, 6.5vw, 2.6rem)", color: freeSpins > 0 ? "#f87171" : "#ffd86b", letterSpacing: "0.1em" }}>
            JACKPOT STELLAIRE
          </h1>
          <p className="font-bold uppercase mt-1 tracking-[0.3em] transition-all" style={{ color: freeSpins > 0 ? "#fca5a5" : accent, fontSize: "0.75rem", textShadow: `0 0 12px ${freeSpins > 0 ? "#f87171" : accent}` }}>
            {freeSpins > 0 ? `✦ TOURS GRATUITS SPÉCIAUX (GAINS x${freeSpinsMult}) ✦` : "✦ ÉDITION PRESTIGE ✦"}
          </p>

          {/* Atout Actif du niveau */}
          <div className="mt-3 inline-block px-3 py-1 rounded-xl bg-purple-950/80 border border-purple-500/40 text-[0.68rem] text-purple-200 tracking-wider font-bold shadow-inner">
            <span className="text-amber-300 mr-1.5">⚡ Atout Actif :</span> {lvl.perk}
          </div>
        </div>

        {/* ZONE REELS + BOUTONS FIGER + LEVIER */}
        <div className="flex items-stretch justify-center gap-2 px-3 mt-5 sm:gap-3 sm:px-6">
          <div ref={cabinetRef} className="reel-cabinet flex-1 flex flex-col justify-between">
            {/* Ticker Jackpots & Scatters */}
            <div className="flex items-center justify-between mb-3 px-2 py-1 rounded-lg bg-black/60 border border-amber-400/20 text-[0.68rem] tracking-wider font-bold">
              <span className="text-amber-300 flex items-center gap-1">
                <SymbolIcon id="scatter" size={20} />
                <span>2+ Bonus = Roue</span>
              </span>
              <span className="text-white flex items-center gap-1">
                <SymbolIcon id="wild" size={20} />
                <span>Joker Wild (×{SYMBOLS.find((s) => s.id === "wild")?.payout})</span>
              </span>
            </div>

            {/* Cabinet principal des rouleaux */}
            <div className="relative flex gap-2 justify-center py-1">
              {/* Lignes gagnantes SVG */}
              {[0, 1, 2].map((row) => {
                const active = winKind !== null && results.some((r) => r.line.kind === "h" && r.line.cells.every((c) => c === row));
                return (
                  <div
                    key={row}
                    className="absolute pointer-events-none"
                    style={{
                      left: 0, right: 0,
                      top: row * 96 + 48 - 2,
                      height: 4, borderRadius: 2,
                      background: active ? "#ffd86b" : "transparent",
                      boxShadow: active ? "0 0 14px 4px #ffd86b" : "none",
                      opacity: active ? 0.9 : 0,
                      transition: "opacity 0.3s",
                      zIndex: 8,
                    }}
                  />
                );
              })}
              {winKind !== null &&
                results.filter((r) => r.line.kind === "d").map((r) => (
                  <svg key={r.line.id} className="absolute pointer-events-none" style={{ left: 0, top: 0, width: "100%", height: 288, zIndex: 8 }} viewBox="0 0 316 288" preserveAspectRatio="none">
                    <line
                      x1="50" y1={r.line.cells[0] * 96 + 48}
                      x2="266" y2={r.line.cells[2] * 96 + 48}
                      stroke="#ffd86b" strokeWidth="4" strokeLinecap="round" opacity="0.9"
                      style={{ filter: "drop-shadow(0 0 10px #ffd86b)" }}
                    />
                  </svg>
                ))}

              {strips.map((st, ri) => (
                <Reel
                  key={ri}
                  strip={st}
                  spinning={spinning && !heldReels[ri]}
                  stopping={stopping[ri]}
                  finalRow={finalRows[ri]}
                  winCells={winCellsForReel(ri)}
                />
              ))}
            </div>

            {/* Boutons stratégiques FIGER (Reel Hold) */}
            <div className="grid grid-cols-3 gap-2 mt-3 pt-2 border-t border-purple-500/30">
              {[0, 1, 2].map((ri) => (
                <button
                  key={ri}
                  type="button"
                  onClick={() => toggleHold(ri)}
                  disabled={spinning || level < 1}
                  aria-label={`Rouleau ${ri + 1} : ${heldReels[ri] ? "figé" : "figer"}`}
                  aria-pressed={heldReels[ri]}
                  title={`Rouleau ${ri + 1}`}
                  className={`btn-hold ${heldReels[ri] ? "active" : ""}`}
                >
                  {heldReels[ri] ? "🔒 FIGÉ" : "🔓 FIGER"}
                </button>
              ))}
            </div>
          </div>

          {/* LEVIER CASINO MECANIQUE */}
          <div className="flex flex-col justify-center">
            <Lever pulling={leverPulling} disabled={!canSpin} onPull={spin} />
          </div>
        </div>

        {/* AFFICHAGE DES RÉSULTATS ET GAINS */}
        <div
          className="mx-3 mt-4 rounded-2xl flex items-center justify-center overflow-hidden shadow-inner sm:mx-6"
          style={{
            height: 58,
            background: "linear-gradient(90deg,#07001a,#180b3d,#07001a)",
            border: `2px solid ${winKind ? accent : "#4c268f"}`,
            boxShadow: winKind ? `inset 0 0 26px ${accent}66` : "inset 0 0 20px rgba(0,0,0,0.8)",
          }}
        >
          {winKind === "jackpot" ? (
            <div className="jackpot-text flex items-center gap-3">
              <span className="text-2xl">🏆</span>
              <span className="font-black tracking-wider neon-text text-xl" style={{ color: "#ffd86b" }}>
                JACKPOT LÉGENDAIRE ! +{winAmount}
              </span>
              <span className="text-2xl">🏆</span>
            </div>
          ) : winKind === "big" ? (
            <div className="levelup-text flex items-center gap-3 animate-pulse">
              <span className="text-2xl">💰</span>
              <span className="font-black text-lg tracking-wide" style={{ color: "#ffd86b", textShadow: "0 0 14px #ffd86b" }}>
                GAIN FANTASTIQUE ! +{winAmount}
              </span>
              <span className="text-2xl">💰</span>
            </div>
          ) : winKind === "small" ? (
            <div className="flex items-center gap-2">
              <span className="text-xl">🎉</span>
              <span className="font-extrabold text-base tracking-wide" style={{ color: "#8fff9d", textShadow: "0 0 12px #8fff9d" }}>
                Vous emportez +{winAmount} crédits !
              </span>
              <span className="text-xl">🎉</span>
            </div>
          ) : (
            <div className="flex gap-4 items-center overflow-x-auto px-2 max-w-full">
              {SYMBOLS.filter((s) => s.kind === "premium" || s.kind === "wild").map((s) => (
                <span key={s.id} className="text-center flex flex-col items-center select-none" style={{ color: "#a288d6", fontSize: "0.62rem" }} title={s.label}>
                  <SymbolIcon id={s.id} size={28} />
                  <div className="font-bold">×{s.payout}</div>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* MESSAGE CENTRAL */}
        <p className="text-center font-bold text-sm mt-3 px-6 transition-colors duration-300" style={{ color: msgColor, textShadow: `0 0 12px ${msgColor}88` }} role="status" aria-live="polite">
          {message}
        </p>

        {/* BOUTONS ET JAUGE DU BAS */}
        <div className="px-3 mt-4 grid grid-cols-2 gap-2 sm:flex sm:items-stretch sm:gap-3 sm:px-6">
          {/* Bloc Crédits */}
          <div className="glass-panel px-4 py-2.5 flex flex-col justify-center items-start border border-purple-400/30" style={{ minWidth: 110 }}>
            <span className="text-[0.62rem] font-extrabold tracking-widest text-purple-300 block">CAGNOTTE</span>
            <div className="overflow-hidden" style={{ height: 34 }}>
              <span key={creditKey} className="credit-roll block font-black text-3xl" style={{ color: "#ffd86b", textShadow: "0 0 14px #ffd86b" }}>
                {credits}
              </span>
            </div>
          </div>

          {/* BOUTON TOURNER CENTRAL */}
          <button
            onClick={spin}
            disabled={!canSpin}
            className={`col-span-2 order-first rounded-2xl font-black tracking-widest text-white transition-all duration-200 select-none shadow-xl sm:order-none sm:flex-1 ${
              canSpin
                ? freeSpins > 0
                  ? "bg-gradient-to-r from-red-600 via-pink-600 to-red-600 animate-pulse hover:scale-[1.03] active:scale-95 border-2 border-pink-300 shadow-pink-600/40"
                  : "btn-spin hover:scale-[1.03] active:scale-95 border-2 border-red-300 shadow-red-600/40"
                : "opacity-40 cursor-not-allowed bg-gradient-to-r from-slate-800 to-slate-900 border-2 border-slate-700"
            }`}
            style={{
              flex: 1, height: 66,
              fontSize: "clamp(1rem, 2.6vw, 1.3rem)",
              background: canSpin ? freeSpins > 0 ? undefined : "linear-gradient(135deg, #ef4444 0%, #b91c1c 50%, #991b1b 100%)" : undefined,
            }}
          >
            {spinning ? "🌀 ROTATION..." : freeSpins > 0 ? `🔥 TOUR GRATUIT ! 🔥` : "🎰 TOURNER 🎰"}
          </button>

          {/* Bloc Mise + Options ou Relancer */}
          <div className="flex flex-col justify-between gap-2 shrink-0">
            <div className="glass-panel px-3 py-1.5 text-center border border-purple-400/30 flex flex-col justify-center" style={{ minWidth: 96 }}>
              <span className="text-[0.6rem] font-extrabold tracking-widest text-purple-300 block mb-0.5">MISE</span>
              <div className="flex items-center justify-center gap-1.5">
                <button
                  onClick={() => { audio.click(); setBetIndex((i) => Math.max(0, i - 1)); }}
                  disabled={freeSpins > 0 || betIndex === 0}
                  aria-label="Diminuer la mise"
                  className="w-8 h-8 rounded bg-purple-900/60 hover:bg-purple-800 text-white font-black text-xs flex items-center justify-center transition disabled:opacity-30 active:scale-90"
                  title="Diminuer la mise"
                >
                  -
                </button>
                <span className="font-black text-lg" style={{ color: accent, textShadow: `0 0 10px ${accent}` }}>
                  {freeSpins > 0 ? "0 🎁" : `${bet} 🪙`}
                </span>
                <button
                  onClick={() => { audio.click(); setBetIndex((i) => Math.min(BETS.length - 1, i + 1)); }}
                  disabled={freeSpins > 0 || betIndex === BETS.length - 1 || credits < BETS[betIndex + 1]}
                  aria-label="Augmenter la mise"
                  className="w-8 h-8 rounded bg-purple-900/60 hover:bg-purple-800 text-white font-black text-xs flex items-center justify-center transition disabled:opacity-30 active:scale-90"
                  title="Augmenter la mise"
                >
                  +
                </button>
              </div>
            </div>
            {credits < bet && freeSpins === 0 && (
              <button
                onClick={restartGame}
                className="rounded-xl px-3 py-1.5 text-xs font-black tracking-wider transition hover:scale-105 active:scale-95 shadow-lg animate-bounce"
                style={{ background: "linear-gradient(135deg,#10b981,#047857)", border: "2px solid #34d399", color: "#ecfdf5" }}
              >
                🔁 Relancer
              </button>
            )}
          </div>
        </div>

        {/* LIGNES GAGNANTES LÉGENDE RAPIDE */}
        <div className="glass-panel mx-3 mt-4 px-3 py-3 border border-purple-400/20 sm:mx-6 sm:px-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[0.62rem] font-black tracking-widest text-purple-300 uppercase">
              RAPPEL DES MULTIPLICATEURS DES 5 LIGNES
            </span>
            <span className="text-[0.65rem] px-2 py-0.5 rounded font-bold text-amber-200 bg-amber-900/40 border border-amber-500/40 flex items-center gap-1">
              🎡 Roue : 2+ Bonus
            </span>
          </div>
          <div className="flex flex-wrap justify-between gap-2">
            {WIN_LINES.map((line) => {
              const active = results.some((r) => r.line.id === line.id);
              return (
                <div
                  key={line.id}
                  className={`px-2.5 py-1 rounded-xl text-[0.68rem] font-bold flex items-center gap-1.5 transition-all ${
                    active ? "bg-amber-500/30 text-amber-300 border border-amber-400 shadow-[0_0_12px_rgba(255,216,107,0.5)]" : "bg-purple-950/50 text-purple-300 border border-purple-800/40"
                  }`}
                >
                  <span>{line.label} :</span>
                  <span className="text-white font-black">×{line.multiplier}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* LED LIGHTS CASINO TRAY */}
        <div className="tray mx-3 mt-4 border-t border-purple-500/20 sm:mx-6">
          {Array.from({ length: 11 }).map((_, i) => (
            <span
              key={i}
              className="bulb"
              style={{
                width: 8, height: 8,
                color: freeSpins > 0 ? "#f87171" : i % 3 === 0 ? "#ffd86b" : i % 3 === 1 ? "#ff5c5c" : "#38bdf8",
                animationDelay: `${i * 0.1}s`,
                animationDuration: spinning ? "0.3s" : "1.5s",
              }}
            />
          ))}
        </div>
      </div>

      {/* PIED DE PAGE CRÉDITS */}
      <footer className="mt-6 text-center tracking-wider z-10 pb-6">
        <p className="text-[0.65rem] text-purple-400 font-medium">
          🎰 Conçu par <span className="font-bold text-amber-300">Geoffroy Streit (Hylst)</span> avec l'assistance d'une IA ✦ Graphismes générés par IA
        </p>
        <p className="mt-1 text-[0.6rem] text-purple-500/70">
          Musique et effets générés par IA, lus localement ✦ Jouez avec modération • 18+
        </p>
      </footer>

      {/* ── OVERLAYS ET POPUPS SPÉCIAUX ── */}
      {flash && <div className="screen-flash" />}

      {coins.map((c) => (
        <div
          key={c.id}
          className="coin-particle"
          style={{ left: c.x, top: c.y, ["--vx" as string]: c.vx, ["--vy" as string]: c.vy, ["--rot" as string]: c.rot }}
        >
          🪙
        </div>
      ))}

      {confetti.map((c) => (
        <div
          key={c.id}
          className="confetti-piece"
          style={{ left: `${c.x}%`, backgroundColor: c.color, ["--cs" as string]: c.cs, ["--dur" as string]: c.dur, ["--delay" as string]: c.delay }}
        />
      ))}

      {/* POPUP ROUE BONUS */}
      {showWheel && (
        <BonusWheel onComplete={handleWheelPrize} />
      )}

      {/* POPUP MISSIONS & QUÊTES */}
      {showQuestsModal && (
        <QuestsModal
          quests={quests}
          progress={questProgress}
          onClose={() => setShowQuestsModal(false)}
          onReset={restartGame}
        />
      )}

      {/* TOAST JACKPOT CELEBRATION */}
      {winKind === "jackpot" && (
        <div
          className="fixed inset-0 z-[180] flex items-center justify-center pointer-events-none bg-black/60 backdrop-blur-sm animate-levelupPop"
          role="status"
          aria-live="assertive"
        >
          <div className="jackpot-text text-center p-8 glass-panel border-4 border-amber-400 shadow-[0_0_60px_#ffd86b]">
            <div className="text-4xl mb-2 animate-bounce">🎉 🏆 🎉</div>
            <div className="neon-title font-black" style={{ fontSize: "clamp(3.5rem, 15vw, 7.5rem)", color: "#ffd86b", letterSpacing: "0.05em" }}>
              JACKPOT
            </div>
            <div className="font-black mt-2 text-3xl tracking-wide" style={{ color: "#fff", textShadow: "0 0 20px #ffd86b" }}>
              +{winAmount} crédits magistraux !
            </div>
          </div>
        </div>
      )}

      {/* TOAST NOUVEAU NIVEAU */}
      {levelUp && (
        <div className="fixed inset-0 z-[180] flex items-center justify-center pointer-events-none bg-black/70 backdrop-blur-md">
          <div className="levelup-text glass-panel text-center px-10 py-8 max-w-lg border-4 shadow-2xl" style={{ borderColor: levelUp.accent, boxShadow: `0 0 60px ${levelUp.accent}99` }}>
            <div style={{ fontSize: "4rem" }} className="animate-bounce">{levelDefEmoji(levelUp)}</div>
            <div className="font-black text-4xl mt-2 tracking-wider uppercase" style={{ color: levelUp.accent, textShadow: `0 0 20px ${levelUp.accent}` }}>
              NIVEAU {levelUp.id + 1}
            </div>
            <div className="font-black text-2xl mt-1 text-white">{levelUp.name}</div>
            <div className="text-sm mt-1 text-purple-200 font-medium">{levelUp.subtitle}</div>
            <div className="mt-4 pt-3 border-t border-purple-500/40 text-xs font-black tracking-widest text-amber-300">
              ⚡ NOUVEL ATOUT DÉVERROUILLÉ :
            </div>
            <div className="text-sm font-bold text-white mt-1 bg-purple-950/80 py-2 px-4 rounded-xl border border-purple-500/40">
              {levelUp.perk}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function levelDefEmoji(lvl: LevelDef) { return lvl.emoji; }

function CtrlBtn({
  children,
  label,
  active,
  onClick,
}: {
  children: React.ReactNode;
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      aria-pressed={active}
      className={`ctrl-btn flex-col ${active ? "on shadow-[0_0_14px_rgba(255,216,107,0.8)]" : ""}`}
      style={{ width: 48, height: 48, fontSize: "1.1rem", gap: 2 }}
    >
      <span className="leading-none">{children}</span>
      <span className="text-[0.52rem] leading-none opacity-80 uppercase font-black tracking-wider">{label.split(" ")[0]}</span>
    </button>
  );
}
