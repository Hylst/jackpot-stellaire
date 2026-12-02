import { useRef, useEffect } from "react";
import type { SymbolDef } from "../game";

const CELL_H = 96;

interface ReelProps {
  strip: SymbolDef[];
  spinning: boolean;
  stopping: boolean;
  finalRow: number;
  winCells: boolean[]; // 3 entrées : chaque ligne visible gagnante ?
}

export function Reel({ strip, spinning, stopping, finalRow, winCells }: ReelProps) {
  const ref = useRef<HTMLDivElement>(null);
  const doubled = [...strip, ...strip];
  const totalH = strip.length * CELL_H;

  // Position d'arrêt : finalRow centré sur la ligne du milieu
  let topY = ((finalRow - 1) * CELL_H) % totalH;
  if (topY < 0) topY += totalH;
  const endTranslate = -topY;

  const visibleIdx = [
    (finalRow - 1 + strip.length) % strip.length,
    finalRow % strip.length,
    (finalRow + 1) % strip.length,
  ];

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (spinning && !stopping) {
      el.classList.remove("reel-stopping");
      el.classList.add("reel-spin");
    } else if (stopping) {
      el.classList.remove("reel-spin");
      let currentY = 0;
      const computed = window.getComputedStyle(el).transform;
      if (computed && computed !== "none") {
        try {
          currentY = new DOMMatrix(computed).m42;
        } catch {
          currentY = 0;
        }
      }
      const loops = 3;
      const target = endTranslate - loops * totalH;
      el.style.setProperty("--start-y", `${currentY}px`);
      el.style.setProperty("--end-y", `${target}px`);
      el.classList.add("reel-stopping");

      const done = () => {
        el.classList.remove("reel-stopping");
        el.style.transform = `translateY(${endTranslate}px)`;
      };
      el.addEventListener("animationend", done, { once: true });
      return () => el.removeEventListener("animationend", done);
    } else {
      el.classList.remove("reel-spin", "reel-stopping");
      el.style.transform = `translateY(${endTranslate}px)`;
    }
  }, [spinning, stopping, endTranslate, totalH]);

  return (
    <div className="reel-window-outer">
      <div
        ref={ref}
        className={`reel-strip ${spinning && !stopping ? "blurred" : ""}`}
        style={{ position: "absolute", top: 0, left: 0, width: "100%" }}
      >
        {doubled.map((sym, i) => {
          const r = i % strip.length;
          const vr = visibleIdx.indexOf(r);
          const win = !spinning && !stopping && vr >= 0 && winCells[vr];
          return (
            <div key={i} className={`reel-cell ${win ? "win-cell" : ""}`}>
              <span className={`symbol-frame ${win ? "symbol-win" : ""}`}>
                <img
                  src={sym.image}
                  alt=""
                  className="symbol-img"
                  draggable={false}
                  onError={(event) => {
                    const frame = event.currentTarget.parentElement;
                    event.currentTarget.style.display = "none";
                    frame?.setAttribute("data-fallback", sym.emoji);
                  }}
                />
              </span>
            </div>
          );
        })}
      </div>
      <div className="reel-shade" />
      <div className="reel-glass" />
    </div>
  );
}
