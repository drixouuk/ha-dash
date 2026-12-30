import { useRef, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { clamp, n1 } from "../util";
import { useEnvoi } from "./useEnvoi";

const START = 135;
const SWEEP = 270;
const C = 110;
const R = 90;
const pt = (deg: number, r = R) => {
  const a = (deg * Math.PI) / 180;
  return [C + r * Math.cos(a), C + r * Math.sin(a)] as const;
};
const arc = (a0: number, a1: number) => {
  const [x0, y0] = pt(a0);
  const [x1, y1] = pt(a1);
  return `M ${x0} ${y0} A ${R} ${R} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1} ${y1}`;
};

type Props = {
  value: number; // consigne
  current?: number | null; // température mesurée
  min?: number;
  max?: number;
  step?: number;
  heating?: boolean;
  disabled?: boolean;
  /** Pourquoi le cadran est inerte : affiché en infobulle (entité indisponible, thermostat éteint, piloté par HA…). */
  disabledReason?: string;
  color: string;
  label?: string;
  onCommit: (v: number) => void;
};

/** Prise au doigt de la poignée, en unités du dessin (rayon). */
const PRISE = 27;

/**
 * Cadran de consigne : glisser la poignée, ou utiliser − / + (ou les flèches du
 * clavier). Au doigt, seule la poignée réagit : toucher ailleurs fait défiler la
 * page, sans changer la consigne. À la souris, un clic sur l'anneau fonctionne aussi.
 * Le point blanc marque la température actuelle.
 */
export function Dial({ value, current, min = 5, max = 28, step = 0.5, heating, disabled, disabledReason, color, label, onCommit }: Props) {
  const [draft, setDraft] = useState<number | null>(null);
  const { valeur, demander, derniere } = useEnvoi(value, onCommit);
  const ref = useRef<SVGSVGElement>(null);
  const prise = useRef({ decalage: 0, dernier: 0 });
  const shown = draft ?? valeur;
  const toDeg = (v: number) => START + ((clamp(v, min, max) - min) / (max - min)) * SWEEP;
  const snap = (v: number) => clamp(Math.round(v / step) * step, min, max);

  /** Position du pointeur : valeur correspondante et distance au centre (unités du dessin). */
  const lire = (e: React.PointerEvent) => {
    const box = ref.current!.getBoundingClientRect();
    const k = 220 / box.width;
    const dx = (e.clientX - box.left) * k - C;
    const dy = (e.clientY - box.top) * k - C;
    let rel = (((Math.atan2(dy, dx) * 180) / Math.PI - START) % 360 + 360) % 360;
    if (rel > SWEEP) rel = rel > SWEEP + (360 - SWEEP) / 2 ? 0 : SWEEP;
    return { v: min + (rel / SWEEP) * (max - min), d: Math.hypot(dx, dy) };
  };
  const down = (e: React.PointerEvent) => {
    if (disabled) return;
    const { v, d } = lire(e);
    const poignee = (e.target as Element).closest(".dial-poignee") !== null;
    if (!poignee && (e.pointerType !== "mouse" || Math.abs(d - R) > 20)) return;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    // Prise de la poignée un peu à côté de son centre : la consigne ne doit pas sauter.
    prise.current = { decalage: poignee ? shown - v : 0, dernier: poignee ? shown : v };
    setDraft(snap(prise.current.dernier));
  };
  const move = (e: React.PointerEvent) => {
    if (draft === null) return;
    const v = lire(e).v + prise.current.decalage;
    // Passer par le bas du cadran ne fait pas sauter du maximum au minimum.
    if (Math.abs(v - prise.current.dernier) > (max - min) / 2) return;
    prise.current.dernier = v;
    setDraft(snap(v));
  };
  const up = () => {
    if (draft !== null && draft !== valeur) demander(draft, true);
    setDraft(null);
  };
  const bump = (d: number) => !disabled && demander(snap(derniere() + d));
  const clavier = (e: React.KeyboardEvent) => {
    const d = { ArrowUp: step, ArrowRight: step, ArrowDown: -step, ArrowLeft: -step, PageUp: 1, PageDown: -1 }[e.key];
    if (d === undefined) return;
    e.preventDefault();
    bump(d);
  };

  const [tx, ty] = pt(toDeg(shown));
  const hot = heating && !disabled;
  const stroke = hot ? "url(#heatGrad)" : color;

  return (
    <div className="dial" style={{ opacity: disabled ? 0.45 : 1 }} title={disabled ? disabledReason : undefined}>
      <div className="dial-cadran" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => setDraft(null)}>
        <svg ref={ref} viewBox="0 0 220 200" aria-hidden="true">
          <defs>
            <linearGradient id="heatGrad" x1="0" y1="1" x2="1" y2="0">
              <stop offset="0" stopColor="#f2b441" />
              <stop offset="1" stopColor="#ff6a3a" />
            </linearGradient>
          </defs>
          {hot && <circle className="glow" cx={C} cy={C} r={R - 22} fill="#ff7a45" fillOpacity=".09" />}
          <path d={arc(START, START + SWEEP)} stroke="rgba(255,255,255,.1)" strokeWidth="14" strokeLinecap="round" fill="none" />
          <path d={arc(START, Math.max(START + 0.01, toDeg(shown)))} stroke={stroke} strokeWidth="14" strokeLinecap="round" fill="none" />
          {current != null && (
            <circle cx={pt(toDeg(current))[0]} cy={pt(toDeg(current))[1]} r="3.4" fill="#fff" opacity=".95" />
          )}
          <circle cx={tx} cy={ty} r="13" fill="#f4efe6" stroke="rgba(0,0,0,.25)" strokeWidth="1" />
          <circle cx={tx} cy={ty} r="4.5" fill={hot ? "#ff6a3a" : color} />
        </svg>
        <div
          className={`dial-poignee${disabled ? " off" : ""}`}
          style={{ left: `${(tx / 220) * 100}%`, top: `${(ty / 200) * 100}%`, width: `${((PRISE * 2) / 220) * 100}%` }}
          role="slider" tabIndex={disabled ? -1 : 0} onKeyDown={clavier} aria-label={label ?? "Consigne"}
          aria-valuemin={min} aria-valuemax={max} aria-valuenow={shown} aria-valuetext={`${n1(shown)} degrés`} aria-disabled={disabled || undefined}
        />
      </div>
      <div className="mid">
        <div className="eyebrow">Consigne</div>
        <div className="num">{n1(shown)}°</div>
        <div className="sub" style={{ fontSize: 13, marginTop: 2 }}>
          {current != null ? `Actuel ${n1(current)}°` : "—"}
        </div>
      </div>
      <div className="row" style={{ justifyContent: "center", gap: 18, marginTop: -26, position: "relative" }}>
        <button className="icon-btn" onClick={() => bump(-step)} aria-label="Baisser la consigne" disabled={disabled}><Minus /></button>
        <button className="icon-btn" onClick={() => bump(step)} aria-label="Monter la consigne" disabled={disabled}><Plus /></button>
      </div>
    </div>
  );
}
