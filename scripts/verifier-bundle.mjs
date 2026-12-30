#!/usr/bin/env node
/**
 * Refuse un bundle qui contient des données de la maison.
 *
 * `/config/www` est servi sans authentification : rien de `src/config.local.ts` ne doit
 * s'y trouver (prénom, ville, identifiants d'entités, plan). La configuration est lue
 * dans Home Assistant après la connexion (voir src/config.store.ts).
 *
 *   node scripts/verifier-bundle.mjs [dossier]      (défaut : dist)
 *
 * N'affiche que la nature de la fuite, jamais la valeur entière.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const dossier = process.argv[2] ?? "dist";
const racine = new URL("..", import.meta.url);
const prive = new URL("src/config.local.ts", racine);

const fichiers = readdirSync(dossier, { recursive: true }).map(String).filter((f) => /\.(js|css|html|json|map|txt)$/.test(f));
if (!fichiers.length) { console.error(`Aucun fichier à vérifier dans ${dossier}.`); process.exit(1); }
const textes = fichiers.map((f) => [f, readFileSync(join(dossier, f), "utf8")]);
const fuites = [];
const chercher = (nature, motif) => {
  for (const [f, t] of textes) if (motif instanceof RegExp ? motif.test(t) : t.includes(motif)) fuites.push(`${nature} dans ${f}`);
};

// Les jetons longue durée de Home Assistant sont des JWT.
chercher("jeton", "eyJhbGciOi");

if (existsSync(prive)) {
  const { CONFIG } = await import(prive.href);
  const exemple = JSON.stringify((await import(new URL("src/config.example.ts", racine).href)).CONFIG);
  const mot = (v) => new RegExp(`(?<![\\p{L}\\d])${v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\d])`, "u");
  chercher("prénom", mot(CONFIG.USER_NAME));
  chercher("ville", mot(CONFIG.CITY));
  const entites = new Set(JSON.stringify(CONFIG).match(/\b[a-z_]+\.[a-z0-9_]{3,}\b/g) ?? []);
  for (const id of entites) if (!exemple.includes(id)) chercher(`entité ${id.split(".")[0]}.…`, id);
  // Vite réécrit les nombres et les guillemets : on compare les suites de coordonnées, sans espaces.
  const contour = CONFIG.PLAN?.outline ? JSON.stringify(CONFIG.PLAN.outline) : null;
  if (contour && !exemple.includes(contour)) for (const [f, t] of textes) if (t.replace(/\s/g, "").includes(contour)) fuites.push(`plan de la maison dans ${f}`);
}

if (fuites.length) {
  console.error(`ERREUR : ${dossier}/ contient des données privées. Publication refusée.`);
  for (const f of [...new Set(fuites)].slice(0, 12)) console.error(`  - ${f}`);
  process.exit(1);
}
console.log(`${dossier}/ : aucune donnée de la maison (${fichiers.length} fichiers vérifiés).`);
