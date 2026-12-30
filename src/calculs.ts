/**
 * Calculs purs du dashboard (sans React ni Home Assistant) : testés par
 * `npm test` (tests/calculs.test.ts). N'importer ici que des types.
 */
import type { Point } from "./data/types";

const JOUR = 86_400_000;
const debutJour = (t: number) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };

/* ------------------------------------------------------------- historique */

/**
 * Points numériques prêts à tracer jusqu'à l'instant présent. Home Assistant
 * n'enregistre que les **changements** : une valeur stable n'a qu'un point, et la
 * courbe s'arrêterait au dernier changement. La dernière valeur connue est donc
 * prolongée jusqu'à maintenant, sauf si le capteur a disparu depuis.
 */
export function prolonger(points: Point[] | undefined, maintenant: number): (Point & { v: number })[] {
  const tous = points ?? [];
  const pts = tous.filter((p): p is Point & { v: number } => p.v !== null);
  const dernier = tous[tous.length - 1];
  if (dernier && dernier.v !== null && dernier.t < maintenant) pts.push({ ...dernier, v: dernier.v, t: maintenant });
  return pts;
}

/**
 * Moyenne par heure, **pondérée par la durée** de chaque valeur. Clé : « il y a N
 * jours »-« heure » (heure locale). Une heure sans changement garde la valeur en
 * cours ; une heure où le capteur était injoignable reste absente.
 */
export function moyennesHoraires(points: Point[] | undefined, heures: number, maintenant: number): Map<string, number> {
  const p = points ?? [];
  const debut = maintenant - heures * 3_600_000;
  const auj = debutJour(maintenant);
  const cumul = new Map<string, { s: number; d: number }>();
  for (let i = 0; i < p.length; i++) {
    const v = p[i].v;
    if (v === null) continue;
    let t = Math.max(p[i].t, debut);
    const fin = Math.min(p[i + 1]?.t ?? maintenant, maintenant);
    while (t < fin) {
      const h = new Date(t);
      h.setMinutes(60, 0, 0); // début de l'heure suivante
      const stop = Math.min(fin, h.getTime());
      const cle = `${Math.round((auj - debutJour(t)) / JOUR)}-${new Date(t).getHours()}`;
      const c = cumul.get(cle) ?? { s: 0, d: 0 };
      c.s += v * (stop - t);
      c.d += stop - t;
      cumul.set(cle, c);
      t = stop;
    }
  }
  return new Map([...cumul].map(([k, c]) => [k, c.s / c.d]));
}

/* -------------------------------------------------------------------- gaz */

export type Saison = { from: string; to?: string };
export type JourGaz = {
  t: number;
  kwh: number;
  /** Coût total du jour, abonnement compris (null si inconnu). */
  cout: number | null;
  /** Part fixe du coût (abonnement et taxes fixes). */
  fixe: number;
  /** Température extérieure moyenne. */
  temp: number | null;
};
export type JourReparti = JourGaz & { chauffage: number; eau: number; dju: number | null };
export type MoisGaz = {
  cle: string; t: number; jours: number; kwh: number; chauffage: number; eau: number;
  cout: number | null; fixe: number; coutChauffage: number | null; coutEau: number | null;
  /** kWh de chauffage par degré-jour : la dépense une fois le froid mis de côté. */
  parDju: number | null;
};

const jourISO = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

/**
 * Sépare le chauffage de l'eau chaude quand un seul compteur mesure les deux.
 *
 * Hors saison de chauffe, tout le gaz sert à l'eau chaude : la moyenne des
 * `joursRef` derniers jours hors saison donne la référence. Pendant la saison,
 * on retire cette référence de chaque jour ; le reste est du chauffage. C'est
 * une **estimation** : l'eau arrivant plus froide l'hiver, la vraie part d'eau
 * chaude est plutôt un peu plus haute.
 */
export function repartirGaz(jours: JourGaz[], saisons: readonly Saison[], base = 18, joursRef = 60) {
  const enSaison = (t: number) => { const j = jourISO(t); return saisons.some((s) => j >= s.from && (!s.to || j <= s.to)); };
  const horsSaison = jours.filter((j) => !enSaison(j.t)).slice(-joursRef);
  const reference = horsSaison.length >= 14 ? horsSaison.reduce((a, j) => a + j.kwh, 0) / horsSaison.length : null;
  const repartis: JourReparti[] = jours.map((j) => {
    const chauffe = enSaison(j.t);
    const eau = !chauffe ? j.kwh : Math.min(j.kwh, reference ?? 0);
    return { ...j, eau, chauffage: j.kwh - eau, dju: chauffe && j.temp !== null ? Math.max(0, base - j.temp) : null };
  });
  const parMois = new Map<string, JourReparti[]>();
  for (const j of repartis) { const k = jourISO(j.t).slice(0, 7); parMois.set(k, [...(parMois.get(k) ?? []), j]); }
  const mois: MoisGaz[] = [...parMois].map(([cle, l]) => {
    const somme = (f: (j: JourReparti) => number) => l.reduce((a, j) => a + f(j), 0);
    const kwh = somme((j) => j.kwh), chauffage = somme((j) => j.chauffage), eau = somme((j) => j.eau), fixe = somme((j) => j.fixe);
    const cout = l.every((j) => j.cout === null) ? null : somme((j) => j.cout ?? 0);
    const variable = cout === null ? null : Math.max(0, cout - fixe);
    const mesures = l.filter((j) => j.dju !== null);
    const dju = mesures.reduce((a, j) => a + (j.dju ?? 0), 0);
    return {
      cle, t: l[0].t, jours: l.length, kwh, chauffage, eau, cout, fixe,
      coutChauffage: variable === null || !kwh ? null : (variable * chauffage) / kwh,
      coutEau: variable === null || !kwh ? null : (variable * eau) / kwh,
      parDju: dju >= 20 ? mesures.reduce((a, j) => a + j.chauffage, 0) / dju : null,
    };
  });
  return { jours: repartis, mois, reference, joursReference: horsSaison };
}

/* ---------------------------------------------------- raison d'une consigne */

export type ContexteConsigne = {
  cible: number | null;
  eco: number | null;
  confort: number | null;
  ete: boolean;
  vacances: boolean;
  absence: boolean;
  /** Fin du réglage manuel en cours : null si aucun. */
  manuelJusqua: Date | null;
  /** La plage de confort est-elle active ? null sans plage connue. */
  enPlage: boolean | null;
  /** Prochain changement de plage. */
  prochain: Date | null;
  /** Pièce occupée ? null si on ne sait pas. */
  occupee: boolean | null;
  /** La pièce attend une présence confirmée avant de passer en confort. */
  presenceAConfirmer: boolean;
};

const hhmm = (d: Date) => d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
function quand(d: Date, now: Date) {
  const jours = Math.round((debutJour(d.getTime()) - debutJour(now.getTime())) / JOUR);
  if (jours <= 0) return hhmm(d);
  return jours === 1 ? `demain ${hhmm(d)}` : `${d.toLocaleDateString("fr-FR", { weekday: "long" })} ${hhmm(d)}`;
}

/**
 * Pourquoi la pièce a cette consigne, en une ligne. L'ordre suit les priorités de
 * l'automatisation (été / vacances, absence, réglage manuel, plage et présence),
 * et l'explication part de la consigne **réellement appliquée** : si elle vaut
 * l'éco, on explique l'éco, même si la plage voudrait du confort.
 */
export function raisonConsigne(c: ContexteConsigne, now: Date): string | null {
  if (c.ete) return "Mode été : hors-gel";
  if (c.vacances) return "Vacances : hors-gel";
  if (c.absence) return "Absence : éco";
  if (c.manuelJusqua) return `Réglage manuel jusqu'à ${quand(c.manuelJusqua, now)}`;
  if (c.cible === null || c.eco === null || c.enPlage === null) return null;
  const enEco = c.cible <= c.eco + 0.05;
  if (enEco) {
    if (!c.enPlage) return `Hors plage : éco${c.prochain ? ` · confort ${quand(c.prochain, now).replace(/^(?=\d)/, "à ")}` : ""}`;
    if (c.occupee === false) return "Plage confort, mais pièce vide : éco";
    if (c.occupee && c.presenceAConfirmer) return "Plage confort, présence à confirmer : éco";
    return "Plage confort, consigne égale à l'éco";
  }
  const ecart = c.confort === null ? 0 : Math.round((c.cible - c.confort) * 10) / 10;
  const correctif = ecart ? ` · correctif ${ecart > 0 ? "+" : "−"}${Math.abs(ecart).toFixed(1).replace(".", ",")}°` : "";
  // Hors plage et pièce vide, mais pas encore à l'éco : transition en cours, on n'invente rien.
  if (!c.enPlage && c.occupee !== true) return null;
  if (c.enPlage) return `Plage confort${c.prochain ? ` jusqu'à ${quand(c.prochain, now)}` : ""}${correctif}`;
  return `Pièce occupée hors plage : confort${correctif}`;
}

/* ---------------------------------------------------------------- Ramadan */

/** Prochaine étape du jeûne : l'iftar (Maghrib) pendant la journée, l'imsak sinon. */
export function etapeJeune(imsak: Date | null, maghrib: Date | null, now: Date): { cle: "imsak" | "iftar"; a: Date } | null {
  if (!imsak || !maghrib) return null;
  if (now < imsak) return { cle: "imsak", a: imsak };
  if (now < maghrib) return { cle: "iftar", a: maghrib };
  return { cle: "imsak", a: new Date(imsak.getTime() + JOUR) }; // celui de demain, à une ou deux minutes près
}
