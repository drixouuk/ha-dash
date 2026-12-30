import { Lightbulb, WifiOff } from "lucide-react";
import { useCall, useEnt } from "@data";
import type { Light } from "@config";
import { useEnvoi } from "./useEnvoi";

/** Une lampe : interrupteur, et variateur si elle en a un (`light` avec une luminosité). */
export function Lampe({ lampe }: { lampe: Light }) {
  const e = useEnt(lampe.entity);
  const call = useCall();
  const domaine = lampe.entity.split(".")[0];
  const modes = e?.attrs.supported_color_modes as string[] | undefined;
  const variable = domaine === "light" && !(modes?.length && modes.every((m) => m === "onoff"));
  const { valeur, demander } = useEnvoi(Number(e?.attrs.brightness ?? 0), (v) => call("light", "turn_on", { brightness: v }, lampe.entity), 300);
  const ok = e?.ok === true;
  return (
    <div className="lampe" style={ok ? undefined : { opacity: 0.55 }}>
      <Lightbulb className="lampe-icone" style={{ color: e?.on ? "var(--brass)" : "var(--faint)" }} aria-hidden="true" />
      <div className="lampe-nom"><b>{lampe.name}</b>{lampe.hint && <span className="sub">{lampe.hint}</span>}</div>
      {ok ? (
        <button className={`switch${e.on ? " on" : ""}`} onClick={() => call(domaine, "toggle", {}, lampe.entity)} aria-label={`Allumer ou éteindre : ${lampe.name}`} aria-pressed={e.on} />
      ) : (
        <span className="badge warn"><WifiOff /> Indisponible</span>
      )}
      {variable && ok && e.on && (
        <input
          type="range" min={1} max={255} value={valeur || 1} aria-label={`Luminosité : ${lampe.name}`} aria-valuetext={`${Math.round((valeur / 255) * 100)} %`}
          onChange={(ev) => demander(Number(ev.target.value))}
        />
      )}
    </div>
  );
}
