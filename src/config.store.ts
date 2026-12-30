import type { MaisonConfig } from "./config.example";

/**
 * Configuration de la maison en mode réel. Elle n'est **jamais** dans le bundle :
 * `/config/www` est servi sans authentification, alors qu'elle contient le plan
 * du logement, un prénom et des identifiants d'entités. Elle est rangée dans
 * Home Assistant (`frontend/set_system_data`, clé `CLE_CONFIG`), lue par la
 * connexion authentifiée, puis déposée ici avant que l'application ne se charge.
 */
export const CLE_CONFIG = "ha-dash";

let config: MaisonConfig | null = null;
export const poserConfig = (c: MaisonConfig) => { config = c; };
export function lireConfig(): MaisonConfig {
  if (!config) throw new Error("Configuration lue avant d'être chargée (voir src/main.tsx)");
  return config;
}
