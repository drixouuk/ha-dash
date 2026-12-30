import { MoonStar } from "lucide-react";
import { useEnt } from "@data";
import { E } from "@config";
import { etapeJeune } from "../calculs";
import { clock, fmtDuration, parseClock } from "../util";
import { useHijri, type PrayerRow } from "./prayer";

/** Pendant le Ramadan : compte à rebours de l'imsak ou de l'iftar (Maghrib). Rien le reste de l'année. */
export function Ramadan({ rows, now }: { rows: PrayerRow[]; now: Date }) {
  const hijri = useHijri();
  const e = useEnt(E.imsak ?? "");
  if (!hijri.ramadan) return null;
  // Le capteur peut déjà donner l'imsak de demain : seule son heure compte ici.
  const brut = e?.ok ? parseClock(e.state, now) : null;
  const imsak = brut && new Date(new Date(now).setHours(brut.getHours(), brut.getMinutes(), 0, 0));
  const maghrib = rows.find((r) => r.key === "maghrib")?.time ?? null;
  const etape = etapeJeune(imsak, maghrib, now);
  return (
    <div className="ramadan" role="status">
      <MoonStar aria-hidden="true" />
      <div>
        <b>{etape ? `${etape.cle === "iftar" ? "Iftar" : "Imsak"} dans ${fmtDuration(etape.a.getTime() - now.getTime())}` : "Ramadan"}</b>
        <span className="sub">{hijri.jour ? `${hijri.jour}ᵉ jour · ` : ""}Imsak {clock(imsak)} · Iftar {clock(maghrib)}</span>
      </div>
    </div>
  );
}
