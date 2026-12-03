import { useState, useRef, useEffect } from "react";
import { audio } from "../audio";
import { useDialogFocus } from "../useDialogFocus";

export interface WheelPrize {
  label: string;
  type: "credits" | "freeSpins" | "boost";
  amount: number;
  color: string;
  subColor: string;
}

export const WHEEL_PRIZES: WheelPrize[] = [
  { label: "15 TOURS GRATUITS", type: "freeSpins", amount: 15,   color: "#ef4444", subColor: "#7f1d1d" },
  { label: "+250 CRÉDITS",     type: "credits",   amount: 250,  color: "#3b82f6", subColor: "#1e3a8a" },
  { label: "NIVEAU BOOST",     type: "boost",     amount: 1,    color: "#8b5cf6", subColor: "#4c1d95" },
  { label: "+500 CRÉDITS",     type: "credits",   amount: 500,  color: "#f59e0b", subColor: "#78350f" },
  { label: "10 TOURS GRATUITS", type: "freeSpins", amount: 10,   color: "#10b981", subColor: "#064e3b" },
  { label: "+1000 CRÉDITS",    type: "credits",   amount: 1000, color: "#ec4899", subColor: "#831843" },
];

interface BonusWheelProps {
  onComplete: (prize: WheelPrize) => void;
}

export function BonusWheel({ onComplete }: BonusWheelProps) {
  const dialogRef = useDialogFocus<HTMLDivElement>();
  const [spinning, setSpinning] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [finishedPrize, setFinishedPrize] = useState<WheelPrize | null>(null);
  const audioInterval = useRef<number | null>(null);
  const spinTimer = useRef<number | null>(null);
  const completeTimer = useRef<number | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (audioInterval.current) clearInterval(audioInterval.current);
      if (spinTimer.current) clearTimeout(spinTimer.current);
      if (completeTimer.current) clearTimeout(completeTimer.current);
    };
  }, []);

  const spin = () => {
    if (spinning) return;
    setSpinning(true);
    audio.click();

    // Decide prize
    const selectedIdx = Math.floor(Math.random() * WHEEL_PRIZES.length);
    const prize = WHEEL_PRIZES[selectedIdx];

    // Math for wheel sectors
    const sectorAngle = 360 / WHEEL_PRIZES.length;
    // We want the pointer (top = 0 deg / 360 deg) to land exactly on selectedIdx.
    // Sector i spans from i*sectorAngle to (i+1)*sectorAngle. Center is (i + 0.5)*sectorAngle.
    // To bring sector i to the top, we rotate by 360 - (i + 0.5)*sectorAngle.
    const targetOffset = 360 - (selectedIdx + 0.5) * sectorAngle;
    const extraLoops = 5 * 360; // 5 full revolutions
    const finalRot = rotation + extraLoops + targetOffset - (rotation % 360);

    setRotation(finalRot);

    // Audio clicks while spinning
    audioInterval.current = window.setInterval(() => {
      audio.wheelTick();
    }, 180);

    // End spinning
    spinTimer.current = window.setTimeout(() => {
      if (!mounted.current) return;
      if (audioInterval.current) clearInterval(audioInterval.current);
      setSpinning(false);
      setFinishedPrize(prize);
      audio.wheelWin();

      completeTimer.current = window.setTimeout(() => {
        if (mounted.current) onComplete(prize);
      }, 2500);
    }, 4500);
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/80 backdrop-blur-md px-4 pointer-events-auto">
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="glass-panel max-w-lg w-full flex flex-col items-center p-8 outline-none border-2 border-amber-400/60 shadow-2xl shadow-amber-500/20 text-center animate-levelupPop"
        role="dialog"
        aria-modal="true"
        aria-label="Roue de la fortune"
      >
        <div className="flex items-center gap-3 mb-2">
          <span className="text-3xl animate-spin">🎡</span>
          <h2 className="font-black text-2xl tracking-widest text-transparent bg-clip-text bg-gradient-to-r from-amber-200 via-amber-400 to-amber-500">
            ROUE DE LA FORTUNE
          </h2>
          <span className="text-3xl animate-spin">🎡</span>
        </div>
        <p className="text-sm text-purple-200 mb-6 tracking-wide">
          Lancez la Roue d'Or pour débloquer un trésor légendaire !
        </p>

        {/* The Wheel */}
        <div className="wheel-container">
          <div className="wheel-pointer" />

          {/* Slices container */}
          <div
            className="w-full h-full rounded-full relative overflow-hidden"
            style={{
              transform: `rotate(${rotation}deg)`,
              transition: spinning ? "transform 4.5s cubic-bezier(0.12, 0.85, 0.25, 1)" : "none",
            }}
          >
            {WHEEL_PRIZES.map((prize, i) => {
              const angle = (360 / WHEEL_PRIZES.length) * i;
              return (
                <div
                  key={i}
                  className="absolute top-0 left-0 w-full h-full flex items-start justify-center pt-3 font-black text-xs text-white tracking-wider"
                  style={{
                    transform: `rotate(${angle}deg)`,
                    transformOrigin: "50% 50%",
                    background: i % 2 === 0 ? prize.color : prize.subColor,
                    clipPath: "polygon(50% 50%, 0% 0%, 100% 0%)",
                    textShadow: "0 2px 4px rgba(0,0,0,0.8)",
                  }}
                >
                  <span
                    className="block max-w-[90px] leading-tight select-none"
                    style={{ transform: "rotate(30deg) translateY(6px)" }}
                  >
                    {prize.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Controls / Display */}
        <div className="mt-8 w-full">
          {finishedPrize ? (
            <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-500/30 via-amber-400/40 to-amber-500/30 border border-amber-300 animate-pulse" aria-live="polite">
              <span className="text-xs uppercase tracking-widest font-bold text-amber-200 block mb-1">
                🎉 RÉSULTAT DU TIRAGE 🎉
              </span>
              <span className="text-xl font-black text-white tracking-wider">
                {finishedPrize.label}
              </span>
            </div>
          ) : (
            <button
              onClick={spin}
              disabled={spinning}
              className={`w-full py-4 rounded-2xl font-black text-lg tracking-wider text-white shadow-lg transition-all ${
                spinning
                  ? "bg-slate-700 opacity-50 cursor-not-allowed"
                  : "bg-gradient-to-r from-red-600 via-amber-500 to-red-600 hover:scale-105 active:scale-95 shadow-red-500/40 border-2 border-amber-300"
              }`}
            >
              {spinning ? "🎡 ROTATION EN COURS..." : "✨ LANCER LA ROUE ! ✨"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
