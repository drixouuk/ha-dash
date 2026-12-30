import { Droplets } from "lucide-react";
import { usePrevisions } from "@data";
import { E } from "@config";
import { n1 } from "../util";
import { meteo } from "./meteo";

/** Pluie annoncée, à partir de 0,1 mm. */
function Pluie({ mm }: { mm: number | null }) {
  return <span className="prev-pluie">{mm !== null && mm >= 0.1 ? <><Droplets aria-hidden="true" />{n1(mm, mm < 10 ? 1 : 0)} mm</> : ""}</span>;
}

/** Prévisions : les 12 prochaines heures, puis les 5 prochains jours. */
export function Previsions() {
  const heures = usePrevisions(E.weather, "hourly");
  const jours = usePrevisions(E.weather, "daily");
  const maintenant = Date.now();
  const h = (heures ?? []).filter((p) => p.t > maintenant - 3_600_000).slice(0, 12);
  const minuit = new Date().setHours(0, 0, 0, 0);
  const j = (jours ?? []).filter((p) => p.t >= minuit).slice(0, 5);
  if (!h.length && !j.length) return null;
  return (
    <section className="section" aria-label="Prévisions météo">
      <div className="head"><h2 className="h2">Prévisions</h2></div>
      <div className="grid cols-2">
        {h.length > 0 && (
          <div className="card">
            <div className="eyebrow">Prochaines heures</div>
            <ul className="prev-heures">
              {h.map((p) => {
                const [nom, Icone] = meteo(p.etat);
                return (
                  <li key={p.t}>
                    <span className="sub">{new Date(p.t).getHours()} h</span>
                    <Icone role="img" aria-label={nom} />
                    <b className="num">{n1(p.temp, 0)}°</b>
                    <Pluie mm={p.pluie} />
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        {j.length > 0 && (
          <div className="card">
            <div className="eyebrow">Prochains jours</div>
            <ul className="prev-jours">
              {j.map((p, i) => {
                const [nom, Icone] = meteo(p.etat);
                const jour = new Date(p.t).toDateString() === new Date().toDateString() ? "Aujourd'hui" : new Date(p.t).toLocaleDateString("fr-FR", { weekday: "long" });
                return (
                  <li key={i}>
                    <b>{jour}</b>
                    <Icone role="img" aria-label={nom} />
                    <Pluie mm={p.pluie} />
                    <span className="num">{p.min !== null && <span className="sub">{n1(p.min, 0)}° · </span>}{n1(p.temp, 0)}°</span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
