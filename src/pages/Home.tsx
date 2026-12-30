import { useState } from "react";
import { ArrowDown, ArrowUp, BedDouble, Droplets, Flame, Lightbulb, Minus, Monitor, PlaneTakeoff, Plus, Sofa, Square, WifiOff } from "lucide-react";
import { useCall, useEnt } from "@data";
import { CITY, COVERS, E, LIGHTS, OUTSIDE, QUICK, ROOMS, USER_NAME, type Room } from "@config";
import { clamp, clock, fmtDuration, greeting, n1, useNow } from "../util";
import { useHijri, usePrayers } from "../ui/prayer";
import { meteo } from "../ui/meteo";
import { useEnvoi } from "../ui/useEnvoi";
import { ASavoir } from "../ui/ASavoir";
import { Lampe } from "../ui/Lumieres";
import { Previsions } from "../ui/Previsions";
import { Raison } from "../ui/Raison";
import { Ramadan } from "../ui/Ramadan";
import { SunArc } from "../ui/SunArc";
import { PresenceBadge } from "../ui/Presence";
import { RoomSheet } from "../ui/RoomSheet";

const ROOM_ICON = { sofa: Sofa, bed: BedDouble, desk: Monitor };
function Weather() {
  const w = useEnt(E.weather);
  if (!w) return null;
  const [label, Icon] = meteo(w.state);
  return (
    <div className="row" style={{ gap: 12 }}>
      <Icon style={{ width: 34, height: 34, color: "var(--brass)", strokeWidth: 1.6 }} />
      <div>
        <div className="num" style={{ fontSize: 30, lineHeight: 1 }}>{n1(Number(w.attrs.temperature), 0)}°</div>
        <div className="sub" style={{ fontSize: 12.5, fontWeight: 600 }}>{label} · {n1(Number(w.attrs.humidity), 0)} %</div>
      </div>
    </div>
  );
}

function CoverSummary({ ids }: { ids: string[] }) {
  const ents = ids.map((id) => useEnt(id)); // eslint-disable-line react-hooks/rules-of-hooks
  const ok = ents.filter((e) => e?.ok);
  if (!ok.length) return <b>Injoignable</b>;
  const avg = Math.round(ok.reduce((a, e) => a + Number(e!.attrs.current_position ?? (e!.on ? 100 : 0)), 0) / ok.length);
  return <b>{avg === 100 ? "Ouverts" : avg === 0 ? "Fermés" : `${avg} %`}</b>;
}

/** Consigne d'une pièce, réglable d'un doigt sans ouvrir la fiche : c'est le geste le plus fréquent. */
function Consigne({ room }: { room: Room }) {
  const clim = useEnt(room.climate);
  const call = useCall();
  const a = clim?.attrs ?? {};
  const recue = Number(a.temperature);
  const { valeur, demander, derniere } = useEnvoi(recue, (v) => call("climate", "set_temperature", { temperature: v }, room.climate));
  const inerte = !clim?.ok || clim.state === "off" || !Number.isFinite(recue);
  const pas = Number(a.target_temp_step ?? 0.5);
  const regler = (d: number) => demander(clamp(Math.round((derniere() + d) / pas) * pas, Number(a.min_temp ?? 5), Number(a.max_temp ?? 28)));
  return (
    <div className="room-consigne" role="group" aria-label={`Consigne ${room.name}`}>
      <button className="icon-btn" disabled={inerte} onClick={() => regler(-pas)} aria-label={`Baisser la consigne : ${room.name}`}><Minus /></button>
      <div className="kv"><span>Consigne</span><b className="num" aria-live="polite">{n1(valeur)}°</b></div>
      <button className="icon-btn" disabled={inerte} onClick={() => regler(pas)} aria-label={`Monter la consigne : ${room.name}`}><Plus /></button>
    </div>
  );
}

function RoomCard({ room, onOpen }: { room: Room; onOpen: () => void }) {
  const temp = useEnt(room.temp);
  const hum = useEnt(room.hum);
  const clim = useEnt(room.climate);
  const Icon = ROOM_ICON[room.icon];
  // « En chauffe » = la tête ouvre sa vanne (room.heating, d'après le TRV), pas
  // l'hvac_action de Better Thermostat, qui reste à « heating » tant qu'il
  // réclame de la chaleur, même tête fermée (jusqu'à 22 h/jour au bureau).
  const heating = useEnt(room.heating)?.on === true;
  // La pièce reste consultable même si son thermostat ne répond pas : on le dit
  // plutôt que d'afficher des tirets sans explication.
  const indisponible = !clim || !clim.ok;
  return (
    <div className="card room tap" style={{ ["--c" as string]: room.color, opacity: indisponible ? 0.55 : 1 }}>
      <div className="row between">
        {/* Le bouton couvre toute la carte (::after) ; − et + restent au-dessus. */}
        <button className="room-ouvrir row" onClick={onOpen} aria-label={`Ouvrir ${room.name}`}><Icon style={{ width: 20, height: 20 }} /><b style={{ fontSize: 16 }}>{room.name}</b></button>
        <div className="row wrap" style={{ gap: 6, justifyContent: "flex-end" }}>
          {indisponible ? <span className="badge warn"><WifiOff /> Indisponible</span> : heating ? <span className="badge heat"><Flame /> Chauffe</span> : <span className="badge">Au repos</span>}
          <PresenceBadge entity={room.presence} />
        </div>
      </div>
      <div className="row between wrap" style={{ margin: "14px 0 12px", gap: "10px 6px" }}>
        <span className="num big">{n1(temp?.num)}°</span>
        <Consigne room={room} />
      </div>
      <div className="row" style={{ gap: 20 }}>
        <div className="kv"><span>Humidité</span><b>{n1(hum?.num, 0)} %</b></div>
        <div className="kv"><span>Volets</span><CoverSummary ids={room.covers} /></div>
      </div>
      <Raison room={room} />
    </div>
  );
}

/**
 * Bandeau d'un mode de maison actif (absence, vacances…). Les modes concernés
 * sont marqués `banner: true` dans la configuration, ce qui évite de deviner
 * lesquels méritent d'être visibles sur l'accueil.
 */
function ModeBanner({ entity, name, hint }: { entity: string; name: string; hint: string }) {
  const e = useEnt(entity);
  if (!e?.on) return null;
  return (
    <div className="alert" role="status">
      <PlaneTakeoff />
      <span><b>{name}</b> — {hint}</span>
    </div>
  );
}

/** Bascule d'une entité : la flèche dit l'effet du bouton pour un volet, la couleur dit l'état pour le reste. */
function Bascule({ entity, name }: { entity: string; name: string }) {
  const e = useEnt(entity);
  const call = useCall();
  const domaine = entity.split(".")[0];
  if (domaine === "cover") {
    const bouge = e?.state === "opening" || e?.state === "closing";
    const ferme = e?.state === "closed";
    return (
      <button
        className="chip" disabled={!e?.ok} aria-label={`${name} : ${bouge ? "arrêter" : ferme ? "ouvrir" : "fermer"}`}
        onClick={() => call("cover", bouge ? "stop_cover" : ferme ? "open_cover" : "close_cover", {}, entity)}
      >
        {bouge ? <Square /> : ferme ? <ArrowUp /> : <ArrowDown />} {name}
      </button>
    );
  }
  const Icone = domaine === "input_boolean" ? PlaneTakeoff : Lightbulb;
  return <button className={`chip${e?.on ? " on" : ""}`} disabled={!e?.ok} aria-pressed={e?.on === true} onClick={() => call(domaine, "toggle", {}, entity)}><Icone /> {name}</button>;
}

function Quick() {
  const call = useCall();
  if (!QUICK?.length) return null;
  const ids = COVERS.map((c) => c.id);
  return (
    <div className="scroll-x" role="group" aria-label="Actions rapides">
      {QUICK.map((q) => ("covers" in q
        ? <button key={q.covers} className="chip" onClick={() => call("cover", `${q.covers}_cover`, {}, ids)}>{q.covers === "open" ? <ArrowUp /> : <ArrowDown />} {q.name}</button>
        : <Bascule key={q.entity} {...q} />))}
    </div>
  );
}

export default function Home() {
  const now = useNow(15_000);
  const { rows, next, nextAt } = usePrayers(now);
  const hijri = useHijri();
  const out = { t: useEnt(OUTSIDE.temp), h: useEnt(OUTSIDE.hum) };
  const demand = useEnt(E.heatDemand);
  const rooms = useEnt(E.heatRooms);
  const solar = useEnt(E.solar);
  const [open, setOpen] = useState<Room | null>(null);

  return (
    <>
      <header className="head-page">
        <div>
          <div className="eyebrow">{now.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}</div>
          <h1 className="h1">{greeting(now)}, {USER_NAME}</h1>
        </div>
        <Weather />
      </header>

      <section className="card hero" aria-label="Prochaine prière">
        <div className="hero-grid">
          <div>
            <div className="eyebrow">Prochaine prière · {CITY}</div>
            <div className="row" style={{ gap: 12, alignItems: "baseline", marginTop: 4 }}>
              <span className="h1" style={{ fontSize: "clamp(34px,7vw,54px)" }}>{next?.label ?? "–"}</span>
              <span className="num" style={{ fontSize: 26, color: "var(--brass)" }}>{clock(nextAt)}</span>
            </div>
            <div className="sub" style={{ fontWeight: 600 }}>{nextAt ? `dans ${fmtDuration(nextAt.getTime() - now.getTime())}` : ""}{hijri.texte ? ` · ${hijri.texte}` : ""}</div>
          </div>
          <div><SunArc rows={rows} now={now} nextKey={next?.key} /></div>
        </div>
        <Ramadan rows={rows} now={now} />
        <div className="grid" style={{ gridTemplateColumns: "repeat(6, 1fr)", gap: 4, textAlign: "center", marginTop: 6 }}>
          {rows.map((r) => (
            <div key={r.key} style={{ padding: "7px 0", borderRadius: 14, background: r.key === next?.key ? "rgba(242,180,65,.16)" : "transparent" }}>
              <div style={{ fontSize: 10.5, fontWeight: 700, color: r.key === next?.key ? "var(--brass)" : "var(--faint)", letterSpacing: ".04em", textTransform: "uppercase" }}>{r.key === "sunrise" ? "Lever" : r.label}</div>
              <div className="num" style={{ fontSize: 16 }}>{clock(r.time)}</div>
            </div>
          ))}
        </div>
      </section>

      <div className="stack" style={{ marginTop: 16 }}>
        <Quick />
        <ASavoir />
        {E.modes.filter((m) => m.banner).map((m) => (
          <ModeBanner key={m.entity} entity={m.entity} name={m.name} hint={m.hint} />
        ))}
      </div>

      <section className="section" aria-label="Pièces">
        <div className="head"><h2 className="h2">Pièces</h2><span className="sub" style={{ fontSize: 13 }}>Touchez une pièce pour le détail</span></div>
        <div className="grid cols-3">
          {ROOMS.map((r) => <RoomCard key={r.id} room={r} onOpen={() => setOpen(r)} />)}
        </div>
      </section>

      <section className="section" aria-label="Maison">
        <div className="grid cols-3">
          <div className="card">
            <div className="eyebrow">Extérieur</div>
            <div className="row" style={{ alignItems: "flex-end", margin: "8px 0 4px", gap: 4 }}>
              <span className="num stat">{n1(out.t?.num)}°</span>
              <span className="row sub" style={{ gap: 4, paddingBottom: 5, marginLeft: 8, fontWeight: 700 }}><Droplets style={{ width: 15, height: 15 }} />{n1(out.h?.num, 0)} %</span>
            </div>
          </div>
          <div className="card">
            <div className="row between"><div className="eyebrow">Chaudière</div>{demand?.on ? <span className="badge heat"><Flame /> Demande</span> : <span className="badge">Au repos</span>}</div>
            <div className="row" style={{ gap: 22, marginTop: 10 }}>
              <div className="kv"><span>Pièces</span><b>{rooms?.state ?? "–"}</b></div>
              <div className="kv"><span>Apport solaire</span><b>{solar?.on ? "Possible" : "Non"}</b></div>
            </div>
          </div>
          {LIGHTS.length > 0 && (
            <div className="card">
              <div className="eyebrow">Éclairage</div>
              {LIGHTS.map((l) => <Lampe key={l.entity} lampe={l} />)}
            </div>
          )}
        </div>
      </section>

      <Previsions />

      <RoomSheet room={open} onClose={() => setOpen(null)} />
    </>
  );
}
