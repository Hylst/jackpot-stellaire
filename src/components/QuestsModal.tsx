import type { Quest } from "../game";
import { useDialogFocus } from "../useDialogFocus";

interface QuestsModalProps {
  quests: Quest[];
  progress: Record<string, number>;
  onClose: () => void;
  onReset: () => void;
}

export function QuestsModal({ quests, progress, onClose, onReset }: QuestsModalProps) {
  const dialogRef = useDialogFocus<HTMLDivElement>(onClose);

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/80 backdrop-blur-md px-4 pointer-events-auto">
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="glass-panel max-w-md w-full flex flex-col p-6 outline-none border-2 border-purple-400/50 shadow-2xl shadow-purple-500/20 animate-levelupPop"
        role="dialog"
        aria-modal="true"
        aria-label="Quêtes et missions"
      >
        <div className="flex items-center justify-between border-b border-purple-500/30 pb-4 mb-4">
          <div className="flex items-center gap-3">
            <span className="text-3xl">📜</span>
            <div>
              <h2 className="font-black text-xl tracking-wider text-white bg-clip-text bg-gradient-to-r from-purple-200 to-purple-400 text-transparent leading-none">
                QUÊTES ET MISSIONS
              </h2>
              <span className="text-xs text-purple-300 font-medium tracking-wide">
                Gagnez de la gloire et des crédits bonus !
              </span>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Fermer les quêtes"
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center font-bold text-white transition active:scale-90"
          >
            ✕
          </button>
        </div>

        {/* Quests list */}
        <div className="flex flex-col gap-3 max-h-[60vh] overflow-y-auto pr-1">
          {quests.map((q) => {
            const curr = progress[q.id] || 0;
            const complete = curr >= q.target;
            const pct = Math.min(100, Math.round((curr / q.target) * 100));

            return (
              <div
                key={q.id}
                className={`quest-card p-4 flex items-center gap-4 ${
                  complete ? "border-green-400/60 bg-green-950/20" : ""
                }`}
              >
                <span className="text-3xl p-2 rounded-xl bg-purple-950/60 border border-purple-500/30 shrink-0 select-none">
                  {q.icon}
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between">
                    <h3
                      className={`font-black text-sm tracking-wide ${
                        complete ? "text-green-300" : "text-white"
                      }`}
                    >
                      {q.title}
                    </h3>
                    <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-300 font-bold text-xs">
                      +{q.reward} 🪙
                    </span>
                  </div>

                  <p className="text-xs text-purple-200/80 mt-0.5 leading-snug">
                    {q.desc}
                  </p>

                  <div className="flex items-center gap-2 mt-2">
                    <div className="progress-track flex-1" style={{ height: 10 }}>
                      <div
                        className="progress-fill"
                        style={{
                          width: `${pct}%`,
                          background: complete ? "#34d399" : "#ffd86b",
                          boxShadow: complete ? "0 0 10px #34d399" : "0 0 10px #ffd86b",
                        }}
                      />
                    </div>
                    <span
                      className={`text-xs font-black tracking-wider shrink-0 ${
                        complete ? "text-green-400" : "text-purple-300"
                      }`}
                    >
                      {complete ? "ACCOMPLI ✔" : `${curr} / ${q.target}`}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-6">
          <button
            onClick={onClose}
            className="w-full py-3 rounded-xl font-black text-sm tracking-widest text-white bg-gradient-to-r from-purple-600 to-indigo-600 hover:scale-[1.02] active:scale-98 transition shadow-lg shadow-purple-500/25 border border-purple-400/40"
          >
            RETOURNER AU JEU 🎰
          </button>
        </div>

        <button
          type="button"
          onClick={onReset}
          className="mt-4 w-full rounded-xl border border-red-500/40 bg-red-950/50 px-4 py-2 text-xs font-bold text-red-200 transition hover:bg-red-900/60 active:scale-95"
        >
          Réinitialiser la partie
        </button>
      </div>
    </div>
  );
}
