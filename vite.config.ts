import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

/**
 * Configuration de la maison (`@config`).
 *  - Mode réel : `src/config.runtime.ts`, qui la lit dans Home Assistant après la
 *    connexion. Elle n'entre jamais dans le bundle, servi sans authentification.
 *  - Mode démo : `src/config.local.ts` s'il existe (fichier local, ignoré par git,
 *    voir docs/ADAPTER.md), sinon `src/config.example.ts`. `CONFIG_EXEMPLE=1` force
 *    l'exemple : obligatoire pour toute capture destinée à être publiée.
 */
const configLocale = fileURLToPath(new URL("./src/config.local.ts", import.meta.url));
const configDemo = !process.env.CONFIG_EXEMPLE && existsSync(configLocale)
  ? configLocale
  : fileURLToPath(new URL("./src/config.example.ts", import.meta.url));

// `vite --mode mock` / `vite build --mode mock` : données de démonstration, sans Home Assistant.
export default defineConfig(({ mode }) => ({
  base: "./", // le build fonctionne depuis n'importe quel sous-dossier (ex. /config/www/dashboard)
  plugins: [react()],
  resolve: {
    alias: {
      "@config": mode === "mock" ? configDemo : fileURLToPath(new URL("./src/config.runtime.ts", import.meta.url)),
      "@data": fileURLToPath(new URL(mode === "mock" ? "./src/data/mock.tsx" : "./src/data/real.tsx", import.meta.url)),
    },
  },
  build: { chunkSizeWarningLimit: 2000 },
}));
