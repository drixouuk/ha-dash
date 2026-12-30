import { Info } from "lucide-react";
import { useEnt } from "@data";
import { E, type Room } from "@config";
import { raisonConsigne } from "../calculs";
import { useNow } from "../util";

/**
 * « Pourquoi cette consigne ? » : une ligne par pièce, d'après les mêmes entités que
 * l'automatisation (voir `raisonConsigne`). Rien n'est affiché si la configuration ne
 * donne pas la consigne éco, ou si la consigne réelle ne s'explique pas.
 * `sansManuel` : le bandeau de réglage manuel, juste à côté, le dit déjà.
 */
export function Raison({ room, sansManuel = false }: { room: Room; sansManuel?: boolean }) {
  const now = useNow(30_000);
  const clim = useEnt(room.climate);
  const eco = useEnt(E.ecoSetpoint ?? "");
  const confort = useEnt(room.setpoint);
  const ete = useEnt(E.summerMode ?? "");
  const vacances = useEnt(E.holidayMode ?? "");
  const absence = useEnt(E.awayMode ?? "");
  const manuel = useEnt(room.derogation ?? "");
  const plage = useEnt(room.schedule ?? "");
  const presence = useEnt(room.presence ?? "");
  if (!E.ecoSetpoint || !clim?.ok || clim.state === "off") return null;

  const enManuel = manuel?.state === "active" && manuel.attrs.finishes_at;
  if (enManuel && sansManuel) return null;
  const date = (v: unknown) => (v ? new Date(String(v)) : null);
  const texte = raisonConsigne({
    cible: clim.attrs.temperature == null ? null : Number(clim.attrs.temperature),
    eco: eco?.num ?? null,
    confort: confort?.num ?? null,
    ete: ete?.on === true,
    vacances: vacances?.on === true,
    absence: absence?.on === true,
    manuelJusqua: enManuel ? date(manuel.attrs.finishes_at) : null,
    enPlage: plage?.ok ? plage.on : null,
    prochain: date(plage?.attrs.next_event),
    occupee: presence?.ok ? presence.on : null,
    presenceAConfirmer: room.confirmPresence === true,
  }, now);
  if (!texte) return null;
  return <div className="raison"><Info aria-hidden="true" /><span>{texte}</span></div>;
}
