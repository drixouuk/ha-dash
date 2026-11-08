import { useState } from "react";
import { ChevronDown, Moon, TriangleAlert } from "lucide-react";
import { useCall, useEnt } from "@data";
import { SETTINGS, type Setting, type SettingsGroup } from "@config";
import { EditeurPlages } from "../ui/Plages";
import { Stepper } from "../ui/Stepper";
import { clock, useNow } from "../util";

/**
 * Réglages exposés par les automatisations de Home Assistant, rangés par
 * famille (chauffage, volets, lumières) en cartes repliables. Le dashboard ne
 * fait que lire et écrire ces entités : la logique reste dans Home Assistant,
 * qui relit les valeurs à chaque exécution.
 */

/** Nom, aide et avertissement d'un réglage. */
function Texte({ r }: { r: Setting }) {
  return (
    <div className="setting-txt">
      <div className="setting-nom">{r.name}</div>
      {r.hint && <div className="sub setting-aide">{r.hint}</div>}
      {r.warning && <div className="setting-alerte">{r.warning}</div>}
    </div>
  );
}

/** `input_boolean` ou `switch` (paramètre d'appareil). */
function Interrupteur({ r }: { r: Setting }) {
  const e = useEnt(r.entity);
  const call = useCall();
  if (!e) return null;
  return (
    <div className="setting">
      <Texte r={r} />
      <button
        className={`switch${e.on ? " on" : ""}`} disabled={!e.ok} aria-label={r.name} aria-pressed={e.on}
        onClick={() => call(r.entity.split(".")[0], e.on ? "turn_off" : "turn_on", {}, r.entity)}
      />
    </div>
  );
}

/** Heure seule (`input_datetime` sans date) : écrite en « HH:MM:SS ». */
function Heure({ r }: { r: Setting }) {
  const e = useEnt(r.entity);
  const call = useCall();
  if (!e) return null;
  const valeur = e.ok ? e.state.slice(0, 5) : "";
  return (
    <div className="setting">
      <Texte r={r} />
      <input
        type="time" className="champ-heure" value={valeur} disabled={!e.ok} aria-label={r.name}
        onChange={(ev) => ev.target.value && call("input_datetime", "set_datetime", { time: `${ev.target.value}:00` }, r.entity)}
      />
    </div>
  );
}

/** `select` ou `input_select` : liste des options de l'entité, libellées par la configuration. */
function Choix({ r }: { r: Setting }) {
  const e = useEnt(r.entity);
  const call = useCall();
  if (!e) return null;
  const options: string[] = Array.isArray(e.attrs.options) ? e.attrs.options : Object.keys(r.options ?? {});
  return (
    <div className="setting">
      <Texte r={r} />
      <select
        className="champ-heure" value={e.state} disabled={!e.ok} aria-label={r.name}
        onChange={(ev) => call(r.entity.split(".")[0], "select_option", { option: ev.target.value }, r.entity)}
      >
        {options.map((o) => <option key={o} value={o}>{r.options?.[o] ?? o}</option>)}
      </select>
    </div>
  );
}

function Reglage({ r }: { r: Setting }) {
  const domaine = r.entity.split(".")[0];
  if (domaine === "input_boolean" || domaine === "switch") return <Interrupteur r={r} />;
  if (domaine === "input_datetime") return <Heure r={r} />;
  if (domaine === "select" || domaine === "input_select") return <Choix r={r} />;
  return <Stepper entity={r.entity} name={r.name} hint={r.hint} warning={r.warning} sleepy={r.sleepy} min={r.min} max={r.max} step={r.step} unit={r.unit} />;
}

const JOUR_MS = 86_400_000;

/**
 * Plage « sombre » du jour, calculée comme l'automatisation : de (coucher − marge)
 * à (lever + marge), d'après `next_setting` / `next_rising` de l'entité soleil.
 */
function FenetreSoleil({ w }: { w: NonNullable<SettingsGroup["sunWindow"]> }) {
  const sun = useEnt(w.sun);
  const m = useEnt(w.margin);
  const now = useNow(60_000).getTime();
  const coucher = Date.parse(sun?.attrs.next_setting ?? ""), lever = Date.parse(sun?.attrs.next_rising ?? "");
  if (!sun?.ok || !m?.ok || Number.isNaN(coucher) || Number.isNaN(lever)) return null;
  const marge = (m.num ?? 0) * 60_000;
  const nuit = sun.state === "below_horizon";
  const leverPrecedent = lever - JOUR_MS;
  const matin = !nuit && now >= leverPrecedent && now - leverPrecedent <= marge;
  const enCours = nuit || matin || coucher - now <= marge;
  const fin = new Date(matin ? leverPrecedent + marge : lever + marge);
  const demain = fin.toDateString() !== new Date(now).toDateString() ? " demain" : "";
  const texte = enCours
    ? <>Plage sombre <b>en cours</b> : {w.label.toLowerCase()} jusqu'à <b>{clock(fin)}</b>{demain}.</>
    : <>{w.label} de <b>{clock(new Date(coucher - marge))}</b> à <b>{clock(fin)}</b>{demain} <span className="sub">(coucher {clock(new Date(coucher))}, lever {clock(new Date(lever))})</span>.</>;
  return <div className={`reglages-info${enCours ? " on" : ""}`}><Moon aria-hidden="true" /><div>{texte}</div></div>;
}

function Groupe({ g, ouvert, basculer }: { g: SettingsGroup; ouvert: boolean; basculer: (o: boolean) => void }) {
  const nb = g.items?.length ?? 0;
  return (
    <details
      className={`card reglages-groupe${g.schedules ? " large" : ""}`} open={ouvert}
      onToggle={(ev) => ev.currentTarget.open !== ouvert && basculer(ev.currentTarget.open)}
    >
      <summary className="reglages-tete">
        <div className="reglages-titre">
          <h2 className="h2">{g.title}</h2>
          {g.hint && <div className="sub reglages-resume">{g.hint}</div>}
        </div>
        {nb > 0 && <span className="badge">{nb}</span>}
        <ChevronDown className="reglages-chevron" aria-hidden="true" />
      </summary>
      {ouvert && (
        <div className="reglages-corps">
          {g.sunWindow && <FenetreSoleil w={g.sunWindow} />}
          {g.schedules ? <EditeurPlages /> : g.items?.map((r) => <Reglage key={r.entity} r={r} />)}
          {g.advanced && (
            <details className="reglages-avance-groupe">
              <summary><TriangleAlert aria-hidden="true" /><b>Avancé</b><span className="sub">· {g.advanced.items.length} réglage{g.advanced.items.length > 1 ? "s" : ""} sensible{g.advanced.items.length > 1 ? "s" : ""}</span></summary>
              {g.advanced.hint && <div className="sub setting-aide" style={{ margin: "0 0 6px" }}>{g.advanced.hint}</div>}
              {g.advanced.items.map((r) => <Reglage key={r.entity} r={r} />)}
            </details>
          )}
        </div>
      )}
    </details>
  );
}

/** Groupes dépliés, retenus par appareil (simple confort : la page marche sans). */
const CLE = "ha-dash.reglages-ouverts";
function lireOuverts(groupes: readonly SettingsGroup[]): Set<string> {
  try {
    const brut = localStorage.getItem(CLE);
    if (brut) return new Set(JSON.parse(brut) as string[]);
  } catch { /* stockage indisponible */ }
  return new Set(groupes.filter((g) => g.open).map((g) => g.title));
}
function ecrireOuverts(s: Set<string>) {
  try { localStorage.setItem(CLE, JSON.stringify([...s])); } catch { /* stockage indisponible */ }
}

export default function Settings() {
  const groupes = SETTINGS?.groups ?? [];
  const [ouverts, setOuverts] = useState(() => lireOuverts(groupes));
  if (!SETTINGS) return <div className="sub">Aucun réglage dans la configuration (champ SETTINGS).</div>;

  const changer = (s: Set<string>) => { setOuverts(s); ecrireOuverts(s); };
  const basculer = (titre: string, o: boolean) => {
    const s = new Set(ouverts);
    if (o) s.add(titre); else s.delete(titre);
    changer(s);
  };
  const toutOuvert = groupes.every((g) => ouverts.has(g.title));

  // Familles : un groupe sans `section` reste dans celle du groupe précédent.
  const familles: { titre?: string; groupes: SettingsGroup[] }[] = [];
  for (const g of groupes) {
    const derniere = familles[familles.length - 1];
    if (!derniere || (g.section && g.section !== derniere.titre)) familles.push({ titre: g.section, groupes: [g] });
    else derniere.groupes.push(g);
  }
  const titres = familles.map((f) => f.titre).filter(Boolean).join(", ").toLowerCase();

  return (
    <>
      <header className="head-page">
        <div><div className="eyebrow">{titres ? `${titres[0].toUpperCase()}${titres.slice(1)} · ` : ""}enregistrés dans Home Assistant</div><h1 className="h1">Réglages</h1></div>
        <button className="chip" onClick={() => changer(toutOuvert ? new Set() : new Set(groupes.map((g) => g.title)))} aria-expanded={toutOuvert}>
          <ChevronDown style={{ transform: toutOuvert ? "rotate(180deg)" : undefined }} aria-hidden="true" />
          {toutOuvert ? "Tout replier" : "Tout déplier"}
        </button>
      </header>
      {familles.map((f, i) => (
        <section key={f.titre ?? i} className="section" aria-label={f.titre}>
          {f.titre && <div className="head"><h2 className="eyebrow" style={{ margin: 0 }}>{f.titre}</h2></div>}
          <div className="reglages">
            {f.groupes.map((g) => <Groupe key={g.title} g={g} ouvert={ouverts.has(g.title)} basculer={(o) => basculer(g.title, o)} />)}
          </div>
        </section>
      ))}
      {SETTINGS.constants?.length ? (
        <details className="card section reglages-avance">
          <summary><b>Avancé</b> <span className="sub">· constantes techniques, en lecture seule</span></summary>
          <div className="sub" style={{ fontSize: 13, margin: "10px 0 6px" }}>
            Les modifier peut dégrader la régulation ou user la chaudière : elles ne se changent que dans Home Assistant.
          </div>
          {SETTINGS.constants.map((c) => (
            <div key={c.label} className="setting"><div className="setting-nom">{c.label}</div><div className="sub" style={{ textAlign: "right" }}>{c.value}</div></div>
          ))}
        </details>
      ) : null}
    </>
  );
}
