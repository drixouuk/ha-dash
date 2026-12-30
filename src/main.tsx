import { StrictMode, Suspense, lazy } from "react";
import { createRoot } from "react-dom/client";
import { Connection } from "@data";
import { surveillerVersion } from "./version";
import "./styles.css";

// Importée seulement quand `Connection` affiche ses enfants : la configuration
// de la maison est alors chargée (voir src/config.store.ts).
const App = lazy(() => import("./App"));

surveillerVersion();
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Connection>
      <Suspense fallback={<div className="boot">Chargement…</div>}>
        <App />
      </Suspense>
    </Connection>
  </StrictMode>,
);
