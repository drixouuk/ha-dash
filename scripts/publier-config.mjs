#!/usr/bin/env node
/**
 * Publie `src/config.local.ts` dans Home Assistant (stockage du frontend, clé « ha-dash »),
 * où seul un compte connecté peut la lire. Elle ne passe jamais par `/config/www`.
 *
 *   HA_URL=http://192.0.2.10:8123 HA_TOKEN=… node scripts/publier-config.mjs
 *       HA_TOKEN : jeton longue durée d'un compte administrateur, dans l'environnement
 *       seulement (jamais dans un fichier versionné, jamais dans une variable VITE_*).
 *   HA_CONFIG_CMD="…" node scripts/publier-config.mjs
 *       Variante sans jeton : la commande reçoit le JSON sur son entrée et l'écrit elle-même.
 *   node scripts/publier-config.mjs --json          affiche le JSON (pour un collage manuel)
 */
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

const CLE = "ha-dash"; // identique à CLE_CONFIG (src/config.store.ts)
const fichier = new URL("../src/config.local.ts", import.meta.url);
if (!existsSync(fichier)) { console.error("ERREUR : src/config.local.ts est absent (voir docs/ADAPTER.md)."); process.exit(1); }
const { CONFIG } = await import(fichier.href);
const json = JSON.stringify(CONFIG);

if (process.argv.includes("--json")) { console.log(json); process.exit(0); }

const { HA_URL, HA_TOKEN, HA_CONFIG_CMD } = process.env;
if (HA_CONFIG_CMD) {
  const r = spawnSync("bash", ["-c", HA_CONFIG_CMD], { input: json, stdio: ["pipe", "inherit", "inherit"] });
  process.exit(r.status ?? 1);
}
if (!HA_URL || !HA_TOKEN) {
  console.error("ERREUR : définir HA_URL et HA_TOKEN (compte administrateur), ou HA_CONFIG_CMD.");
  process.exit(1);
}

const ws = new WebSocket(`${HA_URL.replace(/\/$/, "").replace(/^http/, "ws")}/api/websocket`);
const finir = (code, texte) => { (code ? console.error : console.log)(texte); ws.close(); process.exit(code); };
setTimeout(() => finir(1, "ERREUR : Home Assistant ne répond pas."), 15_000);
ws.onerror = () => finir(1, "ERREUR : connexion à Home Assistant impossible.");
ws.onmessage = ({ data }) => {
  const m = JSON.parse(data);
  if (m.type === "auth_required") ws.send(JSON.stringify({ type: "auth", access_token: HA_TOKEN }));
  else if (m.type === "auth_invalid") finir(1, "ERREUR : jeton refusé.");
  else if (m.type === "auth_ok") ws.send(JSON.stringify({ id: 1, type: "frontend/set_system_data", key: CLE, value: CONFIG }));
  else if (m.id === 1) finir(m.success ? 0 : 1, m.success ? `Configuration publiée (${json.length} octets).` : `ERREUR : ${m.error?.message} (compte administrateur requis).`);
};
