interface LeverProps {
  pulling: boolean;
  disabled: boolean;
  onPull: () => void;
}

export function Lever({ pulling, disabled, onPull }: LeverProps) {
  return (
    <div className="lever-wrap">
      <div className="lever-plate" />
      <div className="lever-pivot" />
      <div
        className={`lever-arm ${pulling ? "lever-pulling" : ""}`}
        onClick={disabled ? undefined : onPull}
        style={{ opacity: disabled ? 0.45 : 1, pointerEvents: disabled ? "none" : "auto" }}
      >
        <div className="lever-shaft" />
        <div className="lever-ball" />
      </div>
      <span className="lever-label">TIRER</span>
    </div>
  );
}
