import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { COVERS, E, GAS, LIGHTS, OUTSIDE, PLAN, ROOMS, SETTINGS, WATCH } from "@config";
import { signaler } from "../messages";
import { JOURS, toEnt, type Call, type Ent, type Liaison, type Plages, type Point, type Prevision, type Semaine, type StatJour } from "./types";

/**
 * Mode démo : mêmes hooks que real.tsx, mais sur des données simulées (sert aux
 * captures d'écran et à la démonstration en ligne).
 *
 * Les **identifiants** d'entités viennent de la configuration active (`@config`),
 * jamais du code : la démo fonctionne donc aussi bien avec la configuration
 * d'exemple qu'avec une configuration locale. Seules les valeurs sont simulées,
 * par rôle (pièce, prière, volet…).
 *
 * Situations rares à montrer, par l'adresse : `?ramadan`, `?panne` (toutes les
 * commandes sont refusées), `?kiosque` (compte non administrateur).
 */
const demande = (cle: string) => new URLSearchParams(window.location.search).has(cle);

type S = { state: string; attrs: Record<string, any> };

/** Heures simulées : [adhan, iqamah] par prière. */
const HEURES: Record<string, [string, string]> = {
  fajr: ["06:14", "06:34"],
  sunrise: ["07:52", "07:52"],
  dhuhr: ["13:03", "13:20"],
  asr: ["16:12", "16:30"],
  maghrib: ["18:44", "18:49"],
  isha: ["20:05", "20:25"],
};

/** Valeurs simulées par pièce, dans l'ordre de `ROOMS`. */
const PIECES = [
  { temp: 19.4, hum: 52, consigne: 20.5, action: "heating", chauffe: "on", jour: 3.2, semaine: 21.4, presence: "on" },
  { temp: 17.8, hum: 58, consigne: 17, action: "idle", chauffe: "off", jour: 1.1, semaine: 9.8, presence: "off" },
  { temp: 18.9, hum: 55, consigne: 19, action: "idle", chauffe: "off", jour: 2.0, semaine: 12.6, presence: "on" },
];

/** Position simulée par volet, dans l'ordre de `COVERS`. */
const VOLETS: (number | "unavailable")[] = [100, 100, 35, "unavailable"];

const CONSIGNES = [17, 7, 17];
const MODES = ["off", "off", "off", "on"];

const store: Record<string, S> = {
  [E.weather]: { state: "partlycloudy", attrs: { temperature: 14, humidity: 71, wind_speed: 18, apparent_temperature: 12 } },
  [E.islamicMonth]: { state: demande("ramadan") ? "Ramadan" : "Rabi' al-Thani", attrs: { jour: 12, mois: demande("ramadan") ? 9 : 4, annee: 1448 } },
  [E.nextPrayer]: { state: "Maghrib", attrs: {} },
  [E.nest]: {
    state: "heat",
    attrs: { current_temperature: 19.4, temperature: 21, hvac_action: "heating", hvac_modes: ["off", "heat"], min_temp: 9, max_temp: 32, target_temp_step: 0.5 },
  },
  [E.heatDemand]: { state: "on", attrs: {} },
  [E.heatRooms]: { state: "1", attrs: {} },
  [E.solar]: { state: "off", attrs: {} },
  ...(E.imsak ? { [E.imsak]: { state: "06:04", attrs: {} } } : {}),
  ...Object.fromEntries(LIGHTS.map((l, i) => [l.entity, l.entity.startsWith("light.") ? { state: i === 0 ? "on" : "off", attrs: { brightness: 180, supported_color_modes: ["color_temp"] } } : { state: "off", attrs: {} }])),
  ...Object.fromEntries([E.awayMode, E.holidayMode, E.summerMode].filter((x): x is string => !!x).map((id) => [id, { state: "off", attrs: {} }])),
  ...(E.ecoSetpoint ? { [E.ecoSetpoint]: { state: "17", attrs: { min: 5, max: 26, step: 0.5 } } } : {}),
  [E.plant.lux]: { state: "320", attrs: { unit_of_measurement: "lx" } },
  [E.plant.soil]: { state: "34", attrs: { unit_of_measurement: "%" } },
  [OUTSIDE.temp]: { state: "11.8", attrs: { unit_of_measurement: "°C" } },
  [OUTSIDE.hum]: { state: "78", attrs: { unit_of_measurement: "%" } },
  ...Object.fromEntries(E.prayers.map((p) => [p.adhan, { state: (HEURES[p.key] ?? ["", ""])[0], attrs: {} }])),
  ...Object.fromEntries(
    E.prayers.filter((p) => p.iqamah).map((p) => [p.iqamah as string, { state: (HEURES[p.key] ?? ["", ""])[1], attrs: {} }]),
  ),
  ...Object.fromEntries(E.setpoints.map((s, i) => [s.entity, { state: String(CONSIGNES[i] ?? 16), attrs: { min: 5, max: 26, step: 0.5 } }])),
  ...Object.fromEntries(E.modes.map((m, i) => [m.entity, { state: MODES[i] ?? "off", attrs: {} }])),
  ...Object.fromEntries(
    ROOMS.flatMap((piece, i) => {
      const v = PIECES[i] ?? PIECES[0];
      return [
        [piece.climate, {
          state: "heat",
          attrs: {
            current_temperature: v.temp, temperature: v.consigne, hvac_action: v.action,
            hvac_modes: ["off", "heat", "auto"], min_temp: 5, max_temp: 28, target_temp_step: 0.5,
          },
        }],
        [piece.temp, { state: String(v.temp), attrs: { unit_of_measurement: "°C" } }],
        [piece.hum, { state: String(v.hum), attrs: { unit_of_measurement: "%" } }],
        [piece.heating, { state: v.chauffe, attrs: {} }],
        ...(piece.presence ? [[piece.presence, { state: v.presence, attrs: {} }]] : []),
        [piece.statDay, { state: String(v.jour), attrs: { unit_of_measurement: "h" } }],
        [piece.statWeek, { state: String(v.semaine), attrs: { unit_of_measurement: "h" } }],
        [piece.setpoint, { state: String(v.consigne), attrs: { min: 5, max: 26, step: 0.5 } }],
      ];
    }),
  ),
  ...Object.fromEntries(
    COVERS.map((volet, i) => {
      const position = VOLETS[i] ?? 100;
      return [volet.id, position === "unavailable" ? { state: "unavailable", attrs: {} } : { state: "open", attrs: { current_position: position } }];
    }),
  ),
};

/** Appareils du plan sans valeur simulée ci-dessus (têtes, multimédia, porte…) : valeur type par sorte. */
const PAR_SORTE: Record<string, S> = {
  thermostat: { state: "heat", attrs: { current_temperature: 19.2, temperature: 19, hvac_action: "idle" } },
  trv: { state: "heat", attrs: { current_temperature: 19.6, temperature: 20, hvac_action: "idle" } },
  sensor: { state: "19.6", attrs: { unit_of_measurement: "°C" } },
  presence: { state: "on", attrs: {} },
  cover: { state: "open", attrs: { current_position: 100 } },
  contact: { state: "off", attrs: {} },
  light: { state: "off", attrs: {} },
  media: { state: "idle", attrs: {} },
  hub: { state: "on", attrs: {} },
  plant: { state: "41", attrs: { unit_of_measurement: "%" } },
};
for (const d of PLAN?.devices ?? []) if (!store[d.entity]) store[d.entity] = PAR_SORTE[d.kind];
// Soleil du milieu de matinée, pour que la démo 3D montre la lumière entrer par les fenêtres.
if (PLAN?.sun && !store[PLAN.sun]) store[PLAN.sun] = { state: "above_horizon", attrs: { azimuth: 112, elevation: 24 } };

// Ligne « À savoir » : tout va bien, sauf une pile faible.
for (const c of WATCH?.contacts ?? []) store[c.entity] ??= { state: "off", attrs: {} };
(WATCH?.batteries ?? []).forEach((b, i) => { store[b.entity] ??= { state: i === 1 ? "12" : "87", attrs: { unit_of_measurement: "%" } }; });
for (const d of WATCH?.devices ?? []) store[d.entity] ??= { state: "on", attrs: {} };

/**
 * Réglages de la page Réglages : une valeur plausible par entité, au milieu de
 * ses bornes (arrondie au pas) pour un nombre, heures typiques pour une heure.
 */
const HEURES_DEMO = ["08:30:00", "22:30:00", "09:00:00", "21:00:00"];
let heure = 0;
for (const r of SETTINGS?.groups.flatMap((g) => [...(g.items ?? []), ...(g.advanced?.items ?? [])]) ?? []) {
  if (store[r.entity]) continue;
  const domaine = r.entity.split(".")[0];
  if (domaine === "select" || domaine === "input_select") {
    const options = Object.keys(r.options ?? { a: "", b: "" });
    store[r.entity] = { state: options[0], attrs: { options } };
  }
  else if (domaine === "switch") store[r.entity] = { state: "off", attrs: {} };
  else if (domaine === "input_boolean") store[r.entity] = { state: r.entity.includes("pilotage") || r.entity.includes("preserver") ? "on" : "off", attrs: {} };
  else if (domaine === "input_datetime") store[r.entity] = { state: HEURES_DEMO[heure++ % HEURES_DEMO.length], attrs: { has_date: false, has_time: true } };
  else {
    const min = r.min ?? 0, max = r.max ?? 100, pas = r.step ?? 1;
    const milieu = Math.round((min + max) / 2 / pas) * pas;
    store[r.entity] = { state: String(milieu), attrs: { min, max, step: pas, unit_of_measurement: r.unit } };
  }
}

// Soleil des plages « sombres » de la page Réglages : coucher à 17:20, lever à 07:50.
for (const g of SETTINGS?.groups ?? []) {
  if (!g.sunWindow) continue;
  const maintenant = new Date(), coucher = new Date(maintenant), lever = new Date(maintenant);
  coucher.setHours(17, 20, 0, 0); lever.setHours(7, 50, 0, 0);
  if (coucher <= maintenant) coucher.setDate(coucher.getDate() + 1);
  if (lever <= maintenant) lever.setDate(lever.getDate() + 1);
  const nuit = coucher > lever;
  const prec = store[g.sunWindow.sun];
  store[g.sunWindow.sun] = {
    state: prec?.state ?? (nuit ? "below_horizon" : "above_horizon"),
    attrs: { ...prec?.attrs, next_setting: coucher.toISOString(), next_rising: lever.toISOString() },
  };
}

/** Dérogations : la première pièce est en réglage manuel encore 47 minutes, les autres non. */
const enDerogation = (minutes: number): S => ({
  state: "active",
  attrs: { duration: "1:00:00", finishes_at: new Date(Date.now() + minutes * 60_000).toISOString() },
});
ROOMS.forEach((r, i) => {
  if (r.derogation && !store[r.derogation]) store[r.derogation] = i === 0 ? enDerogation(47) : { state: "idle", attrs: { duration: "1:00:00" } };
  if (r.schedule && !store[r.schedule]) store[r.schedule] = { state: i === 0 ? "on" : "off", attrs: { next_event: new Date(new Date().setHours(22, 30, 0, 0)).toISOString() } };
});

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => (listeners.add(l), () => void listeners.delete(l));
const cacheE = new Map<string, { src: S; ent: Ent }>();

function get(id: string): Ent | null {
  const s = store[id];
  if (!s) return null;
  const c = cacheE.get(id);
  if (c && c.src === s) return c.ent;
  const ent = toEnt(id, s.state, s.attrs);
  cacheE.set(id, { src: s, ent });
  return ent;
}
const patch = (id: string, state?: string, attrs?: Record<string, any>) => {
  const s = store[id];
  if (!s) return;
  store[id] = { state: state ?? s.state, attrs: { ...s.attrs, ...attrs } };
  emit();
};

export function Connection({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

export function useEnt(id: string): Ent | null {
  return useSyncExternalStore(subscribe, () => get(id));
}

/** Le mode démonstration ne se déconnecte jamais : l'indicateur de liaison reste muet. */
export function useLiaison(): Liaison {
  return "connecte";
}

const timers = new Map<string, number>();
function moveCover(id: string, to: number) {
  clearInterval(timers.get(id));
  const step = () => {
    const cur = Number(store[id].attrs.current_position ?? 0);
    const next = cur + Math.sign(to - cur) * Math.min(5, Math.abs(to - cur));
    // Pendant le mouvement, l'état reflète ce que Home Assistant annonce
    // (« opening » / « closing ») : le dashboard peut ainsi l'afficher.
    const bouge = next !== to;
    patch(id, bouge ? (to > cur ? "opening" : "closing") : next === 0 ? "closed" : "open", { current_position: next });
    if (next === to) clearInterval(timers.get(id));
  };
  timers.set(id, window.setInterval(step, 60));
}

export function useCall(): Call {
  return (domain, service, data = {}, entityId) => {
    const ids = entityId === undefined ? [] : Array.isArray(entityId) ? entityId : [entityId];
    if (demande("panne")) { signaler(`${ids[0] ?? `${domain}.${service}`} : commande refusée. Panne simulée.`); return; }
    for (const id of ids) {
      if (!store[id]) continue;
      if (service === "set_cover_position") moveCover(id, Number(data.position));
      else if (service === "open_cover") moveCover(id, 100);
      else if (service === "close_cover") moveCover(id, 0);
      else if (service === "stop_cover") clearInterval(timers.get(id));
      else if (service === "set_temperature") {
        patch(id, undefined, { temperature: data.temperature });
        // Comme l'automatisation réelle : un réglage manuel d'une pièce ouvre une dérogation.
        const piece = ROOMS.find((r) => r.climate === id);
        if (piece?.derogation && store[piece.derogation]) {
          store[piece.derogation] = enDerogation(60);
          emit();
        }
      }
      else if (service === "cancel" || service === "finish") patch(id, "idle", { finishes_at: undefined });
      else if (service === "set_datetime") patch(id, String(data.time));
      else if (service === "set_hvac_mode") patch(id, String(data.hvac_mode));
      else if (service === "set_value") patch(id, String(data.value));
      else if (service === "select_option") patch(id, String(data.option));
      else if (service === "toggle") patch(id, store[id].state === "on" ? "off" : "on");
      else if (service === "turn_on") patch(id, "on", data.brightness ? { brightness: data.brightness } : undefined);
      else if (service === "turn_off") patch(id, "off");
    }
    void domain;
  };
}

/** Mode démo : administrateur, sauf avec `?kiosque` dans l'adresse (lecture seule des plages). */
export function useAdmin(): boolean | null {
  return !demande("kiosque");
}

/** Plages typiques : semaine tôt le matin et le soir, week-end en continu. */
const plagesDemo = new Map<string, Semaine>();
function semaineType(i: number): Semaine {
  const ouvre = i === 0 ? [{ from: "06:00:00", to: "08:30:00" }, { from: "17:30:00", to: "22:30:00" }]
    : i === 1 ? [{ from: "06:30:00", to: "07:30:00" }, { from: "21:00:00", to: "23:00:00" }]
      : [{ from: "08:30:00", to: "12:30:00" }, { from: "13:30:00", to: "18:30:00" }];
  const repos = i === 1 ? [{ from: "08:30:00", to: "10:00:00" }, { from: "21:00:00", to: "23:30:00" }] : [{ from: "08:00:00", to: "23:00:00" }];
  return Object.fromEntries(JOURS.map((j, n) => [j, n < 5 ? ouvre : repos])) as Semaine;
}

export function usePlages(entity: string): Plages {
  const [semaine, setSemaine] = useState<Semaine | null>(null);
  useEffect(() => {
    if (!plagesDemo.has(entity)) plagesDemo.set(entity, semaineType(Math.max(0, ROOMS.findIndex((r) => r.schedule === entity))));
    const t = window.setTimeout(() => setSemaine(plagesDemo.get(entity) ?? null), 150); // latence d'un aller-retour
    return () => window.clearTimeout(t);
  }, [entity]);
  const enregistrer = useCallback(async (s: Semaine) => {
    await new Promise((r) => window.setTimeout(r, 250));
    plagesDemo.set(entity, s);
    setSemaine(s);
  }, [entity]);
  return { semaine, erreur: null, enregistrer };
}

/** Prévisions types : un épisode de pluie, puis un radoucissement. */
const CIELS = ["partlycloudy", "cloudy", "rainy", "rainy", "cloudy", "sunny"];
export function usePrevisions(_entity: string, type: "hourly" | "daily"): Prevision[] {
  return useMemo(() => Array.from({ length: type === "hourly" ? 24 : 7 }, (_, i) => {
    const d = new Date();
    if (type === "hourly") d.setHours(d.getHours() + i, 0, 0, 0);
    else { d.setDate(d.getDate() + i); d.setHours(12, 0, 0, 0); }
    const etat = CIELS[Math.floor(i / (type === "hourly" ? 3 : 1)) % CIELS.length];
    const temp = type === "hourly" ? 12 + 4 * Math.sin(((d.getHours() - 9) / 24) * Math.PI * 2) : 11 + ((i * 5) % 4);
    return { t: d.getTime(), etat, temp, min: type === "daily" ? temp - 5 : null, pluie: etat === "rainy" ? 0.4 + (i % 3) : 0 };
  }), [type]);
}

/** Statistiques de gaz simulées : eau chaude toute l'année, chauffage selon le froid pendant les saisons. */
export function useStats(ids: readonly string[], depuis: string): Record<string, StatJour[]> {
  const cle = ids.join(",");
  return useMemo(() => {
    const out: Record<string, StatJour[]> = Object.fromEntries(ids.map((id) => [id, []]));
    if (!GAS) return out;
    const r = rnd(20260614);
    const avantHier = Date.now() - 2 * 86_400_000;
    for (const d = new Date(`${depuis}T00:00:00`); d.getTime() < avantHier; d.setDate(d.getDate() + 1)) {
      const t = d.getTime();
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const rang = (t - new Date(d.getFullYear(), 0, 20).getTime()) / 86_400_000;
      const temp = 12 - 8 * Math.cos((rang / 365) * Math.PI * 2) + (r() - 0.5) * 5;
      const chauffe = GAS.heatingSeasons.some((s) => iso >= s.from && (!s.to || iso <= s.to));
      const kwh = 2.6 + r() * 1.6 + (chauffe ? Math.max(0, 18 - temp) * (0.9 + r() * 0.3) : 0);
      const poser = (id: string | undefined, change: number | null, mean: number | null = null) => { if (id) out[id]?.push({ t, change, mean }); };
      poser(GAS.energy, kwh);
      poser(GAS.cost, kwh * 0.12 + 0.4);
      GAS.fixedCosts?.forEach((id, i) => poser(id, i === 0 ? 0.4 : 0));
      poser(GAS.outdoor, null, temp);
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `cle` reprend `ids`
  }, [cle, depuis]);
}

// --- historique simulé, déterministe ---
function rnd(seed: number) {
  let x = seed;
  return () => ((x = (x * 16807) % 2147483647) / 2147483647);
}
export function useHist(ids: string[], hours = 24): Record<string, Point[]> {
  const ref = useRef<Record<string, Point[]>>({});
  const key = `${hours}|${ids.join(",")}`;
  const last = useRef("");
  if (last.current !== key) {
    last.current = key;
    const out: Record<string, Point[]> = {};
    for (const id of ids) {
      const s = store[id];
      if (!s) continue;
      const r = rnd([...id].reduce((a, c) => a + c.charCodeAt(0), 7));
      const pts: Point[] = [];
      const end = Date.now();
      if (id.startsWith("binary_sensor")) {
        let t = end - hours * 3600_000;
        let on = false;
        while (t < end) {
          pts.push({ t, v: null, s: on ? "on" : "off" });
          t += (on ? 40 + r() * 70 : 90 + r() * 240) * 60_000;
          on = !on;
        }
      } else {
        const base = Number(s.state);
        const n = Math.min(hours * 4, 400);
        const amp = id.includes("humid") ? 8 : id.includes("illum") ? base * 0.9 : id.includes("soil") ? 3 : id.includes("plante_temp") ? 4 : 1.1;
        for (let i = 0; i < n; i++) {
          const t = end - ((n - 1 - i) / (n - 1)) * hours * 3600_000;
          const h = new Date(t).getHours() + new Date(t).getMinutes() / 60;
          const day = Math.sin(((h - 9) / 24) * Math.PI * 2);
          let v = base + (day * amp) / 1.6 + (r() - 0.5) * amp * 0.25;
          if (id.includes("illum")) v = Math.max(0, base * 1.4 * Math.max(0, -Math.cos((h / 24) * Math.PI * 2 + 0.2)) + r() * 5);
          if (id.includes("soil")) v = base + 14 - (i / n) * 14 + r();
          pts.push({ t, v: Math.round(v * 10) / 10, s: String(v) });
        }
      }
      out[id] = pts;
    }
    ref.current = out;
  }
  useEffect(() => undefined, []);
  return ref.current;
}
