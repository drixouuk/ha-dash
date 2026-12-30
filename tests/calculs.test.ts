import assert from "node:assert/strict";
import test from "node:test";
import { etapeJeune, moyennesHoraires, prolonger, raisonConsigne, repartirGaz, type ContexteConsigne, type JourGaz } from "../src/calculs.ts";

const H = 3_600_000;
const a = (h: number, m = 0, j = 15) => new Date(2027, 0, j, h, m);

test("prolonger : une valeur stable va jusqu'à maintenant", () => {
  const p = prolonger([{ t: 1_000, v: 99, s: "99" }], 5_000);
  assert.deepEqual(p.map((x) => [x.t, x.v]), [[1_000, 99], [5_000, 99]]);
});
test("prolonger : rien d'inventé pour un capteur disparu ou sans historique", () => {
  assert.equal(prolonger([{ t: 1, v: 20, s: "20" }, { t: 2, v: null, s: "unavailable" }], 9).length, 1);
  assert.equal(prolonger(undefined, 9).length, 0);
});

test("moyennesHoraires : une heure sans changement garde la valeur en cours", () => {
  const m = moyennesHoraires([{ t: a(8).getTime(), v: 18, s: "18" }], 168, a(12).getTime());
  assert.deepEqual([...m.keys()].sort(), ["0-10", "0-11", "0-8", "0-9"]);
  assert.equal(m.get("0-10"), 18);
});
test("moyennesHoraires : pondérée par la durée, trou si injoignable", () => {
  const m = moyennesHoraires([
    { t: a(8).getTime(), v: 10, s: "10" }, { t: a(8, 45).getTime(), v: 20, s: "20" },
    { t: a(9).getTime(), v: null, s: "unavailable" }, { t: a(11).getTime(), v: 15, s: "15" },
  ], 168, a(12).getTime());
  assert.equal(m.get("0-8"), 12.5);
  assert.equal(m.has("0-9"), false);
  assert.equal(m.has("0-10"), false);
  assert.equal(m.get("0-11"), 15);
});

/** `n` jours à partir de `debut`, `kwh` par jour, à `temp` degrés. */
const jours = (debut: Date, n: number, kwh: number, temp: number): JourGaz[] =>
  Array.from({ length: n }, (_, i) => ({ t: new Date(debut.getFullYear(), debut.getMonth(), debut.getDate() + i).getTime(), kwh, cout: kwh * 0.1 + 0.4, fixe: 0.4, temp }));

test("repartirGaz : eau chaude de référence retirée pendant la saison", () => {
  const r = repartirGaz([...jours(new Date(2026, 8, 1), 61, 3, 15), ...jours(new Date(2026, 10, 1), 30, 13, 8)], [{ from: "2026-11-01" }]);
  assert.equal(r.reference, 3);
  const nov = r.mois.find((m) => m.cle === "2026-11")!;
  assert.equal(nov.eau, 90);
  assert.equal(nov.chauffage, 300);
  assert.equal(nov.parDju, 1);
  // Les parts et l'abonnement redonnent le coût total.
  assert.ok(Math.abs(nov.coutChauffage! + nov.coutEau! + nov.fixe - nov.cout!) < 1e-9);
  assert.equal(r.mois.find((m) => m.cle === "2026-10")!.chauffage, 0);
});
test("repartirGaz : un jour très sobre n'a jamais plus d'eau chaude que de gaz", () => {
  const r = repartirGaz([...jours(new Date(2026, 8, 1), 61, 3, 15), ...jours(new Date(2026, 10, 1), 1, 2, 14)], [{ from: "2026-11-01" }]);
  assert.deepEqual([r.jours.at(-1)!.eau, r.jours.at(-1)!.chauffage], [2, 0]);
});
test("repartirGaz : sans relevé hors saison, pas de référence inventée", () => {
  assert.equal(repartirGaz(jours(new Date(2026, 10, 1), 30, 13, 8), [{ from: "2026-11-01" }]).reference, null);
});

const base: ContexteConsigne = {
  cible: 17, eco: 17, confort: 20, ete: false, vacances: false, absence: false, manuelJusqua: null,
  enPlage: false, prochain: a(21, 30), occupee: false, presenceAConfirmer: false,
};
test("raisonConsigne : priorités et consigne réelle", () => {
  const dit = (c: Partial<ContexteConsigne>) => raisonConsigne({ ...base, ...c }, a(15));
  assert.equal(dit({ ete: true, absence: true }), "Mode été : hors-gel");
  assert.equal(dit({ absence: true, enPlage: true, cible: 17 }), "Absence : éco");
  assert.equal(dit({ manuelJusqua: a(15, 47), cible: 21 }), "Réglage manuel jusqu'à 15:47");
  assert.equal(dit({}), "Hors plage : éco · confort à 21:30");
  assert.equal(dit({ prochain: a(8, 30, 16) }), "Hors plage : éco · confort demain 08:30");
  assert.equal(dit({ enPlage: true }), "Plage confort, mais pièce vide : éco");
  assert.equal(dit({ enPlage: true, occupee: true, presenceAConfirmer: true }), "Plage confort, présence à confirmer : éco");
  assert.equal(dit({ enPlage: true, cible: 20 }), "Plage confort jusqu'à 21:30");
  assert.equal(dit({ enPlage: true, cible: 20.5 }), "Plage confort jusqu'à 21:30 · correctif +0,5°");
  assert.equal(dit({ occupee: true, cible: 20 }), "Pièce occupée hors plage : confort");
  assert.equal(dit({ cible: 20 }), null, "transition : on ne dit rien plutôt que d'inventer");
  assert.equal(dit({ enPlage: null }), null);
});

test("etapeJeune : imsak la nuit, iftar le jour, imsak du lendemain le soir", () => {
  const imsak = a(6, 5), maghrib = a(17, 30);
  assert.equal(etapeJeune(imsak, maghrib, a(4))?.cle, "imsak");
  assert.deepEqual(etapeJeune(imsak, maghrib, a(12)), { cle: "iftar", a: maghrib });
  const soir = etapeJeune(imsak, maghrib, a(20))!;
  assert.equal(soir.cle, "imsak");
  assert.equal(soir.a.getTime() - imsak.getTime(), 24 * H);
  assert.equal(etapeJeune(null, maghrib, a(12)), null);
});
