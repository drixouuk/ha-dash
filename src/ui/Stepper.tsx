import { useEffect, useState, type ReactNode } from "react";
import { Minus, Plus } from "lucide-react";
import { useCall, useEnt } from "@data";
import { n1 } from "../util";

/** Unité affichée : « ° » pour les températures, sinon l'unité de l'entité. */
const unite = (u: string) => (u === "°C" ? "°" : u ? ` ${u}` : "");

/** Valeur affichée ; une durée en secondes d'une minute ou plus s'écrit « 1 min 30 ». */
function afficher(v: number | null, u: string, decimales: number) {
  if ((u === "s" || u === "seconds") && v != null && v >= 60) {
    const m = Math.floor(v / 60), s = Math.round(v % 60);
    return s ? `${m} min ${String(s).padStart(2, "0")}` : `${m} min`;
  }
  return `${n1(v, decimales)}${unite(u === "seconds" ? "s" : u)}`;
}

/**
 * Réglage d'un `input_number` ou d'un `number` (paramètre d'appareil) par pas :
 * bornes, pas et unité viennent de l'entité (repli : ceux fournis). Chaque appui
 * écrit la valeur dans Home Assistant. Tant que l'entité n'a pas pris la valeur
 * demandée (appareil sur pile endormi), celle-ci s'affiche « en attente ».
 */
export function Stepper({ entity, name, hint, warning, sleepy, min: minD, max: maxD, step: stepD, unit: unitD }: {
  entity: string; name: string; hint?: string; warning?: ReactNode; sleepy?: boolean;
  min?: number; max?: number; step?: number; unit?: string;
}) {
  const e = useEnt(entity);
  const call = useCall();
  const [voulu, setVoulu] = useState<number | null>(null);
  // Valeur reçue : l'attente est terminée (un changement ultérieur venu d'ailleurs s'affichera tel quel).
  useEffect(() => { if (voulu != null && e?.num === voulu) setVoulu(null); }, [e?.num, voulu]);
  if (!e) return null;
  // Le pas de la configuration peut seulement grossir celui de l'entité (ex. 5 s au lieu de 1 s).
  const step = Math.max(Number(e.attrs.step ?? stepD ?? 0.5), stepD ?? 0), min = Number(e.attrs.min ?? minD ?? 5), max = Number(e.attrs.max ?? maxD ?? 30);
  const u = String(e.attrs.unit_of_measurement ?? unitD ?? "");
  const decimales = Number.isInteger(step) ? 0 : 1;
  const attente = voulu != null && e.num !== voulu;
  const v = attente ? voulu : e.num;
  const set = (x: number) => {
    const valeur = Math.round(Math.min(max, Math.max(min, x)) / step) * step;
    setVoulu(valeur);
    call(entity.split(".")[0], "set_value", { value: valeur }, entity);
  };
  return (
    <div className="setting">
      <div className="setting-txt">
        <div className="setting-nom">{name}</div>
        {hint && <div className="sub setting-aide">{hint}</div>}
        {warning && <div className="setting-alerte">{warning}</div>}
        {attente && (
          <div className="setting-attente" role="status">
            {sleepy ? `En attente : appliqué au prochain réveil du détecteur (passer devant). Actuel : ${afficher(e.num, u, decimales)}.` : "Envoi…"}
          </div>
        )}
      </div>
      <div className="row" style={{ gap: 8, flex: "none" }}>
        <button className="icon-btn" style={{ width: 38, height: 38 }} disabled={!e.ok || (v ?? min) <= min} onClick={() => set((v ?? min) - step)} aria-label={`Baisser ${name}`}><Minus /></button>
        <span className={`num${attente ? " attente" : ""}`} style={{ fontSize: 21, minWidth: 74, whiteSpace: "nowrap", textAlign: "center" }}>{e.ok ? afficher(v, u, decimales) : "–"}</span>
        <button className="icon-btn" style={{ width: 38, height: 38 }} disabled={!e.ok || (v ?? max) >= max} onClick={() => set((v ?? max) + step)} aria-label={`Monter ${name}`}><Plus /></button>
      </div>
    </div>
  );
}
