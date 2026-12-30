import { lireConfig } from "./config.store";

/**
 * `@config` en mode réel : mêmes exports que `config.example.ts`, mais lus depuis
 * Home Assistant. Ce module n'est évalué qu'avec l'application, que `main.tsx`
 * importe **après** la connexion ; ne pas l'importer depuis `src/data/real.tsx`.
 */
export type * from "./config.example";
export const { USER_NAME, CITY, ROOMS, OUTSIDE, COVERS, LIGHTS, QUICK, WATCH, GAS, PLAN, SETTINGS, E } = lireConfig();
