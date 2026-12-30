import { useState } from "react";
import { useStats } from "@data";
import { GAS, type Gas } from "@config";
import { repartirGaz, type JourGaz, type JourReparti, type MoisGaz } from "../calculs";
import { n1 } from "../util";

/** Premier jour du mois, il y a 12 mois : de quoi comparer à l'année précédente. */
function debutHistorique() {
  const d = new Date();
  return `${d.getFullYear() - 1}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
}
const euros = (v: number | null) => (v === null ? "–" : `${n1(v, v < 100 ? 2 : 0)} €`);
const jourMois = (t: number) => new Date(t).toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
const nomMois = (t: number, court = false) => new Date(t).toLocaleDateString("fr-FR", court ? { month: "short" } : { month: "long", year: "numeric" });

/** Graduation « ronde » au-dessus du maximum : 1, 2 ou 5 × 10ⁿ. */
function graduations(max: number) {
  const brut = Math.max(max, 1) / 3;
  const p = 10 ** Math.floor(Math.log10(brut));
  const pas = [1, 2, 5, 10].map((k) => k * p).find((k) => k >= brut)!;
  return Array.from({ length: Math.ceil(max / pas) + 1 }, (_, i) => i * pas);
}

type Barre = { cle: string; axe: string; titre: string; chauffage: number; eau: number; detail: string };

/** Barres empilées eau chaude + chauffage ; la lecture se fait au survol, au toucher ou au clavier. */
function Barres({ barres, sousTitre }: { barres: Barre[]; sousTitre: string }) {
  const [sel, setSel] = useState<string | null>(null);
  const ticks = graduations(Math.max(...barres.map((b) => b.chauffage + b.eau)));
  const haut = ticks[ticks.length - 1];
  const b = barres.find((x) => x.cle === sel);
  return (
    <div>
      <div className="gaz-lecture" aria-live="polite">
        {b ? <><b>{b.titre} · {n1(b.chauffage + b.eau)} kWh</b> <span className="sub">chauffage {n1(b.chauffage)} · eau chaude {n1(b.eau)}{b.detail}</span></> : <span className="sub">{sousTitre}</span>}
      </div>
      <div className="gaz-graphe" onPointerLeave={() => setSel(null)}>
        <div className="gaz-axe" aria-hidden="true">{ticks.map((t) => <span key={t} style={{ bottom: `${(t / haut) * 100}%` }}>{t}</span>)}</div>
        <div className="gaz-zone">
          {ticks.map((t) => <i key={t} className="gaz-grille" style={{ bottom: `${(t / haut) * 100}%` }} />)}
          {barres.map((x) => (
            <button
              key={x.cle} className={`gaz-barre${sel === x.cle ? " on" : ""}`} onPointerEnter={() => setSel(x.cle)} onFocus={() => setSel(x.cle)} onClick={() => setSel(x.cle)}
              aria-label={`${x.titre} : ${n1(x.chauffage + x.eau)} kWh, dont chauffage ${n1(x.chauffage)} et eau chaude ${n1(x.eau)}${x.detail}`}
            >
              {x.chauffage > 0 && <i className="chauffage" style={{ height: `${(x.chauffage / haut) * 100}%` }} />}
              {x.eau > 0 && <i className={`eau${x.chauffage > 0 ? "" : " seule"}`} style={{ height: `${(x.eau / haut) * 100}%` }} />}
            </button>
          ))}
        </div>
      </div>
      <div className="gaz-dates sub" aria-hidden="true">{barres.map((x) => <span key={x.cle}>{x.axe}</span>)}</div>
    </div>
  );
}

const detailJour = (j: JourReparti) => `${j.cout === null ? "" : ` · ${euros(j.cout)}`}${j.temp === null ? "" : ` · ${n1(j.temp)}° dehors`}`;

function Contenu({ g }: { g: Gas }) {
  const [vue, setVue] = useState<"jour" | "mois">("jour");
  const ids = [g.energy, g.cost, ...(g.fixedCosts ?? []), g.outdoor].filter((x): x is string => !!x);
  const stats = useStats(ids, debutHistorique());
  if (!stats) return <div className="sub">Lecture des relevés…</div>;

  const parJour = (id: string | undefined, champ: "change" | "mean") => new Map((id ? stats[id] : undefined)?.map((x) => [x.t, x[champ]]) ?? []);
  const cout = parJour(g.cost, "change"), temp = parJour(g.outdoor, "mean");
  const fixes = (g.fixedCosts ?? []).map((id) => parJour(id, "change"));
  const jours: JourGaz[] = (stats[g.energy] ?? []).filter((x) => x.change !== null).map((x) => ({
    t: x.t, kwh: Math.max(0, x.change!), cout: cout.get(x.t) ?? null, temp: temp.get(x.t) ?? null,
    fixe: fixes.reduce((a, m) => a + (m.get(x.t) ?? 0), 0),
  }));
  if (!jours.length) return <div className="sub">Aucun relevé de gaz dans Home Assistant.</div>;

  const r = repartirGaz(jours, g.heatingSeasons);
  const dernier = r.jours[r.jours.length - 1];
  const mois = r.mois[r.mois.length - 1];
  const total = Math.max(mois.kwh, 0.001);
  const recents = r.jours.slice(-30);
  const barres: Barre[] = vue === "jour"
    ? recents.map((j, i) => ({ cle: String(j.t), axe: (recents.length - 1 - i) % 7 === 0 ? String(new Date(j.t).getDate()) : "", titre: jourMois(j.t), chauffage: j.chauffage, eau: j.eau, detail: detailJour(j) }))
    : r.mois.map((m) => ({ cle: m.cle, axe: nomMois(m.t, true).slice(0, 1).toUpperCase(), titre: nomMois(m.t), chauffage: m.chauffage, eau: m.eau, detail: ` · ${euros(m.cout)}` }));

  return (
    <div className="stack" style={{ gap: 18 }}>
      <div className="gaz-chiffres">
        <div className="kv"><span>{nomMois(mois.t).replace(/ \d+$/, "")} · {mois.jours} j</span><b className="num stat">{n1(mois.kwh, 0)} kWh</b><em className="sub">{euros(mois.cout)}</em></div>
        <div className="kv"><span>Dernier relevé · {jourMois(dernier.t)}</span><b className="num stat">{n1(dernier.kwh)} kWh</b><em className="sub">{euros(dernier.cout)}{dernier.temp === null ? "" : ` · ${n1(dernier.temp)}° dehors`}</em></div>
        <div className="kv"><span>Chauffage rapporté au froid</span><b className="num stat">{n1(mois.parDju, 2)}</b><em className="sub">kWh par degré-jour ce mois-ci</em></div>
      </div>

      <div>
        <div className="gaz-part" role="img" aria-label={`Ce mois-ci : chauffage ${Math.round((mois.chauffage / total) * 100)} %, eau chaude ${Math.round((mois.eau / total) * 100)} %`}>
          {mois.chauffage > 0 && <i className="chauffage" style={{ flexGrow: mois.chauffage }} />}
          {mois.eau > 0 && <i className="eau" style={{ flexGrow: mois.eau }} />}
        </div>
        <ul className="gaz-legende">
          <li><i className="chauffage" />Chauffage<b>{n1(mois.chauffage, 0)} kWh · {euros(mois.coutChauffage)}</b></li>
          <li><i className="eau" />Eau chaude<b>≈ {n1(mois.eau, 0)} kWh · {euros(mois.coutEau)}</b></li>
          {mois.fixe > 0 && <li><i className="fixe" />Abonnement<b>{euros(mois.fixe)}</b></li>}
        </ul>
      </div>

      <div>
        <div className="row between wrap" style={{ marginBottom: 8 }}>
          <div className="seg" role="group" aria-label="Période">
            <button className={vue === "jour" ? "on" : ""} aria-pressed={vue === "jour"} onClick={() => setVue("jour")}>30 jours</button>
            <button className={vue === "mois" ? "on" : ""} aria-pressed={vue === "mois"} onClick={() => setVue("mois")}>Par mois</button>
          </div>
        </div>
        <Barres key={vue} barres={barres} sousTitre={`kWh par ${vue}. Touchez une barre pour lire la valeur.`} />
      </div>

      <details className="gaz-details">
        <summary>Tableau par mois</summary>
        <div className="gaz-tableau"><Tableau mois={r.mois} /></div>
      </details>

      <div className="sub" style={{ fontSize: 12.5 }}>
        {r.reference === null
          ? "Pas assez de relevés hors saison de chauffe pour estimer l'eau chaude."
          : `Un seul compteur mesure les deux : l'eau chaude est estimée à ${n1(r.reference)} kWh par jour, la moyenne des ${r.joursReference.length} derniers jours sans chauffage ; le reste est du chauffage. L'eau arrivant plus froide l'hiver, sa vraie part est sans doute un peu plus haute.`}
        {" "}Degré-jour : un jour à 8° dehors en compte 10 (base 18°). Plus le chiffre est bas, moins la maison consomme à froid égal. Les relevés arrivent un à deux jours après.
      </div>
    </div>
  );
}

function Tableau({ mois }: { mois: MoisGaz[] }) {
  return (
    <table>
      <thead><tr><th scope="col">Mois</th><th scope="col">Chauffage</th><th scope="col">Eau chaude</th><th scope="col">Total</th><th scope="col">Coût</th><th scope="col">kWh / degré-jour</th></tr></thead>
      <tbody>
        {[...mois].reverse().map((m) => (
          <tr key={m.cle}>
            <th scope="row">{nomMois(m.t)}</th>
            <td>{n1(m.chauffage, 0)} kWh</td><td>{n1(m.eau, 0)} kWh</td><td>{n1(m.kwh, 0)} kWh</td><td>{euros(m.cout)}</td><td>{n1(m.parDju, 2)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Gaz : chauffage et eau chaude, en kWh et en euros. Absent si la configuration n'a pas de champ `GAS`. */
export function Gaz() {
  if (!GAS) return null;
  return (
    <section className="card section" aria-label="Gaz">
      <div className="row between wrap" style={{ marginBottom: 14 }}><h2 className="h2">Gaz · chauffage et eau chaude</h2></div>
      <Contenu g={GAS} />
    </section>
  );
}
