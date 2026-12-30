import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Square, WifiOff } from "lucide-react";
import { useCall, useEnt } from "@data";
import { clamp } from "../util";

/** Déplacement minimal, en pixels, avant qu'un toucher de la barre compte comme un réglage. */
const SEUIL = 6;

/**
 * Volet : glisser la barre pour régler la position, ou utiliser les boutons, les
 * préréglages, les flèches du clavier. Au doigt, seule la barre réagit : ailleurs, le
 * geste fait défiler la page. À la souris, un clic dans la fenêtre fonctionne aussi.
 */
export function Shutter({ id, name, compact = false }: { id: string; name: string; compact?: boolean }) {
  const ent = useEnt(id);
  const call = useCall();
  const box = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<number | null>(null);
  const prise = useRef<{ y: number; depart: number; bouge: boolean } | null>(null);
  const attente = useRef(0);
  useEffect(() => () => window.clearTimeout(attente.current), []);

  if (!ent || !ent.ok) {
    return (
      <div className="stack" style={{ gap: 10 }}>
        <div className="row between"><b>{name}</b><span className="badge warn"><WifiOff /> Injoignable</span></div>
        <div className="win off" style={compact ? { aspectRatio: "16 / 7" } : undefined}>Ce volet ne répond plus. Vérifiez son alimentation ou ré-incluez-le dans Zigbee.</div>
      </div>
    );
  }
  const pos = Number(ent.attrs.current_position ?? (ent.state === "open" ? 100 : 0));
  const shown = draft ?? pos;
  const closed = 100 - shown;
  // Home Assistant annonce le mouvement (« opening » / « closing ») : on le dit,
  // sinon la position affichée semble figée pendant la course du volet.
  const mouvement =
    ent.state === "opening" || ent.attrs.is_opening ? "Ouverture…"
      : ent.state === "closing" || ent.attrs.is_closing ? "Fermeture…"
        : null;

  const arrondi = (v: number) => clamp(Math.round(v / 5) * 5, 0, 100);
  const down = (e: React.PointerEvent) => {
    const barre = (e.target as Element).closest(".win-barre") !== null;
    if (!barre && e.pointerType !== "mouse") return;
    window.clearTimeout(attente.current);
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    const r = box.current!.getBoundingClientRect();
    const depart = barre ? shown : 100 - ((e.clientY - r.top) / r.height) * 100;
    prise.current = { y: e.clientY, depart, bouge: !barre };
    setDraft(barre ? shown : arrondi(depart));
  };
  const move = (e: React.PointerEvent) => {
    const p = prise.current;
    if (!p) return;
    const dy = e.clientY - p.y;
    if (!p.bouge && Math.abs(dy) < SEUIL) return;
    p.bouge = true;
    setDraft(arrondi(p.depart - (dy / box.current!.getBoundingClientRect().height) * 100));
  };
  const up = () => {
    if (prise.current?.bouge && draft !== null && draft !== pos) set(draft);
    prise.current = null;
    setDraft(null);
  };
  const clavier = (e: React.KeyboardEvent) => {
    const d = { ArrowUp: 5, ArrowRight: 5, ArrowDown: -5, ArrowLeft: -5, PageUp: 25, PageDown: -25 }[e.key];
    if (d === undefined) return;
    e.preventDefault();
    const v = arrondi(shown + d);
    setDraft(v);
    window.clearTimeout(attente.current);
    attente.current = window.setTimeout(() => { set(v); setDraft(null); }, 600);
  };
  const set = (p: number) => call("cover", "set_cover_position", { position: p }, id);

  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="row between">
        <b>{name}</b>
        <span className={`sub${mouvement ? " pulse" : ""}`} style={{ fontSize: 13, fontWeight: 700 }}>
          {mouvement ?? (shown === 100 ? "Ouvert" : shown === 0 ? "Fermé" : `Ouvert à ${shown} %`)}
        </span>
      </div>
      <div
        ref={box} className={`win${draft !== null ? " drag" : ""}`} style={compact ? { aspectRatio: "16 / 7" } : undefined}
        onPointerDown={down} onPointerMove={move} onPointerUp={up}
        onPointerCancel={() => { prise.current = null; setDraft(null); }}
      >
        <div className="slats" style={{ height: `${closed}%` }} />
        <div
          className="win-barre" style={{ top: `clamp(0px, calc(${closed}% - 26px), calc(100% - 52px))` }}
          role="slider" tabIndex={0} onKeyDown={clavier} aria-orientation="vertical"
          aria-label={`Position ${name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={shown} aria-valuetext={`Ouvert à ${shown} %`}
        />
        {!compact && <div className="pct num">{shown}%</div>}
      </div>
      <div className="row" style={{ gap: 8 }}>
        <button className="icon-btn" style={{ flex: 1, borderRadius: 16 }} onClick={() => call("cover", "open_cover", {}, id)} aria-label={`Ouvrir ${name}`}><ArrowUp /></button>
        <button className="icon-btn" style={{ flex: 1, borderRadius: 16 }} onClick={() => call("cover", "stop_cover", {}, id)} aria-label={`Arrêter ${name}`}><Square style={{ width: 16, height: 16 }} /></button>
        <button className="icon-btn" style={{ flex: 1, borderRadius: 16 }} onClick={() => call("cover", "close_cover", {}, id)} aria-label={`Fermer ${name}`}><ArrowDown /></button>
      </div>
      {!compact && (
        <div className="row" style={{ gap: 6 }}>
          {[25, 50, 75].map((p) => (
            <button key={p} className="chip" style={{ flex: 1, justifyContent: "center", padding: "8px 0" }} onClick={() => set(p)}>{p} %</button>
          ))}
        </div>
      )}
    </div>
  );
}
