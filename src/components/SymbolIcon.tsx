import { useState } from "react";
import { SYMBOLS } from "../game";

interface SymbolIconProps {
  id: string;
  size?: number;
  className?: string;
}

/**
 * Petite icone de symbole pour les legender et les tableaux de gains.
 * Si le WebP local manque, on retombe sur l'emoji historique : jamais de
 * carre casse dans l'interface.
 */
export function SymbolIcon({ id, size = 24, className = "" }: SymbolIconProps) {
  const [failed, setFailed] = useState(false);
  const symbol = SYMBOLS.find((entry) => entry.id === id);
  if (!symbol) return null;

  if (failed) {
    return (
      <span
        aria-hidden="true"
        className={`inline-flex items-center justify-center ${className}`}
        style={{ width: size, height: size, fontSize: size * 0.85, lineHeight: 1 }}
      >
        {symbol.emoji}
      </span>
    );
  }

  return (
    <img
      src={symbol.image}
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      className={`object-contain rounded ${className}`}
      draggable={false}
      onError={() => setFailed(true)}
    />
  );
}
