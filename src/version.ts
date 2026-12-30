/**
 * Mise à jour automatique. Home Assistant sert `/local` avec un cache de 31 jours,
 * `index.html` compris : sans cela, un déploiement reste invisible des semaines.
 * On relit `index.html` hors cache ; s'il désigne un autre bundle, on recharge avec
 * une adresse nouvelle (`?v=…`), que le cache ne connaît pas.
 */
const BUNDLE = /assets\/(index-[\w-]+)\.js/;
const CLE = "ha-dash.version-tentee";

async function verifier() {
  const actuel = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src.match(BUNDLE)?.[1];
  if (!actuel) return;
  try {
    const r = await fetch(new URL(`./index.html?t=${Date.now()}`, document.baseURI), { cache: "no-store" });
    const publie = r.ok ? (await r.text()).match(BUNDLE)?.[1] : undefined;
    // Une seule tentative par version : jamais de boucle de rechargement.
    if (!publie || publie === actuel || sessionStorage.getItem(CLE) === publie) return;
    sessionStorage.setItem(CLE, publie);
    const url = new URL(window.location.href);
    url.searchParams.set("v", publie.slice(6));
    window.location.replace(url);
  } catch { /* hors ligne : on réessaiera */ }
}

/** Au démarrage, au réveil de l'écran, et toutes les 30 min si personne ne touche l'écran. */
export function surveillerVersion() {
  if (!import.meta.env.PROD) return;
  let touche = 0;
  window.addEventListener("pointerdown", () => { touche = Date.now(); }, { passive: true });
  const siCalme = () => { if (Date.now() - touche > 120_000) void verifier(); };
  void verifier();
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") siCalme(); });
  window.setInterval(siCalme, 30 * 60_000);
}
