import { BatteryLow, DoorOpen, WifiOff } from "lucide-react";
import { useEnt } from "@data";
import { COVERS, WATCH } from "@config";
import { n1 } from "../util";

/* eslint-disable react-hooks/rules-of-hooks -- listes fixes de la configuration */

const enListe = (noms: string[]) => (noms.length < 2 ? noms.join("") : `${noms.slice(0, -1).join(", ")} et ${noms[noms.length - 1]}`);

/** Ligne « À savoir » : porte ouverte, piles faibles, appareils muets. Rien quand tout va bien. */
export function ASavoir() {
  const reglage = WATCH?.batteryThreshold;
  const seuilHA = useEnt(typeof reglage === "string" ? reglage : "");
  const seuil = typeof reglage === "number" ? reglage : (seuilHA?.num ?? 20);
  const ouverts = (WATCH?.contacts ?? []).map((c) => ({ ...c, e: useEnt(c.entity) })).filter((c) => c.e?.on);
  const piles = (WATCH?.batteries ?? []).map((b) => ({ ...b, e: useEnt(b.entity) }))
    .filter((b) => b.e?.ok && (b.e.num !== null ? b.e.num <= seuil : b.e.state === "low" || b.e.on));
  const muets = [
    ...COVERS.map((c) => ({ name: `Volet ${c.name}`, e: useEnt(c.id) })),
    ...(WATCH?.devices ?? []).map((d) => ({ name: d.name, e: useEnt(d.entity) })),
  ].filter((d) => !d.e?.ok);
  if (!ouverts.length && !piles.length && !muets.length) return null;
  return (
    <div className="alert a-savoir" role="status" aria-label="À savoir">
      {ouverts.map((c) => <div key={c.entity}><DoorOpen aria-hidden="true" /><span>{c.name} : ouverte</span></div>)}
      {piles.length > 0 && (
        <div><BatteryLow aria-hidden="true" /><span>{piles.length > 1 ? "Piles faibles" : "Pile faible"} : {enListe(piles.map((p) => (p.e?.num != null ? `${p.name} (${n1(p.e.num, 0)} %)` : p.name)))}</span></div>
      )}
      {muets.length > 0 && (
        <div><WifiOff aria-hidden="true" /><span>{muets.length > 1 ? "Ne répondent plus" : "Ne répond plus"} : {enListe(muets.map((m) => m.name))}</span></div>
      )}
    </div>
  );
}
