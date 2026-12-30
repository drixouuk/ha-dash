import {
  ERR_CANNOT_CONNECT,
  ERR_CONNECTION_LOST,
  ERR_INVALID_AUTH,
  callService as appelerService,
  createConnection,
  createLongLivedTokenAuth,
  getAuth,
  subscribeEntities,
  type AuthData,
  type Connection as ConnexionHA,
  type HassEntities,
  type UnsubscribeFunc,
} from "home-assistant-js-websocket";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type { MaisonConfig } from "../config.example";
import { CLE_CONFIG, poserConfig } from "../config.store";
import { signaler } from "../messages";
import { JOURS, toEnt, type Call, type Creneau, type Ent, type Liaison, type Plages, type Point, type Prevision, type Semaine, type StatJour } from "./types";

/* ------------------------------------------------------------------ réglages */

const HA_URL = (import.meta.env.VITE_HA_URL as string | undefined) || window.location.origin;
const HA_TOKEN = (import.meta.env.VITE_HA_TOKEN as string | undefined) || undefined;

/** Clé de stockage local des jetons. Le jeton fourni au build reste hors du bundle. */
const CLE_JETONS = "ha-dash:tokens";

const chargerJetons = async (): Promise<AuthData | null | undefined> => {
  try {
    const brut = window.localStorage.getItem(CLE_JETONS);
    return brut ? (JSON.parse(brut) as AuthData) : undefined;
  } catch {
    return undefined;
  }
};

const enregistrerJetons = (donnees: AuthData | null): void => {
  try {
    if (donnees) window.localStorage.setItem(CLE_JETONS, JSON.stringify(donnees));
    else window.localStorage.removeItem(CLE_JETONS);
  } catch {
    // Stockage refusé (navigation privée) : la session ne survivra pas au rechargement.
  }
};

/* -------------------------------------------------------- authentification */

/**
 * Connexion déjà ouverte par l'interface Home Assistant.
 *
 * Le dashboard est encadré par une iframe **de même origine** (voir
 * `public/panel.js`) : `window.top.hassConnection` donne alors la connexion
 * authentifiée du frontend, donc aucun jeton à saisir et aucune reconnexion.
 * C'est le cas normal depuis la barre latérale de Home Assistant.
 */
async function connexionHeritee(): Promise<ConnexionHA | null> {
  try {
    const haut = window.top as (Window & { hassConnection?: Promise<{ conn?: ConnexionHA }> }) | null;
    if (!haut || haut === window || !haut.hassConnection) return null;
    const { conn } = await haut.hassConnection;
    return conn ?? null;
  } catch {
    return null; // iframe d'une autre origine : pas d'héritage possible
  }
}

/**
 * Ouvre la connexion, dans cet ordre :
 *  1. connexion héritée de l'interface Home Assistant (iframe) ;
 *  2. jeton d'accès longue durée fourni au build (`VITE_HA_TOKEN`) ;
 *  3. jetons enregistrés dans le navigateur, sinon formulaire de connexion de
 *     Home Assistant (que `getAuth` affiche en redirigeant vers la page de login).
 *
 * `propre` distingue une connexion créée ici (que l'on peut fermer) d'une
 * connexion héritée, qui appartient au frontend de Home Assistant.
 */
async function ouvrirConnexion(): Promise<{ conn: ConnexionHA; propre: boolean }> {
  const heritee = await connexionHeritee();
  if (heritee) return { conn: heritee, propre: false };

  const auth = HA_TOKEN
    ? await createLongLivedTokenAuth(HA_URL, HA_TOKEN)
    : await getAuth({ hassUrl: HA_URL, saveTokens: enregistrerJetons, loadTokens: chargerJetons });

  return { conn: await createConnection({ auth }), propre: true };
}

/**
 * La librairie rejette avec des **codes numériques** (`throw ERR_CANNOT_CONNECT`,
 * soit `1`), Home Assistant avec `{ code, message }` : sans traduction, l'écran
 * afficherait « 1 ».
 */
function messageErreur(e: unknown): string {
  if (e === ERR_CANNOT_CONNECT) return "Home Assistant est injoignable.";
  if (e === ERR_INVALID_AUTH) return "Connexion refusée par Home Assistant.";
  if (e === ERR_CONNECTION_LOST) return "Connexion perdue avec Home Assistant.";
  if (e && typeof e === "object" && "message" in e) return String((e as { message: unknown }).message);
  return typeof e === "number" ? `Erreur de connexion ${e}.` : String(e);
}

/** Configuration de la maison, rangée dans Home Assistant (voir src/config.store.ts). */
async function chargerConfig(conn: ConnexionHA): Promise<boolean> {
  const r = await conn.sendMessagePromise<{ value: MaisonConfig | null }>({ type: "frontend/get_system_data", key: CLE_CONFIG });
  if (!r?.value) return false;
  poserConfig(r.value);
  return true;
}

/** Délais entre deux essais au démarrage : Home Assistant met une à deux minutes à redémarrer. */
const ATTENTES = [3, 5, 10, 20, 30];

/* ------------------------------------------------------------------ entités */

let entites: HassEntities = {};
const abonnes = new Set<() => void>();
let arreterEntites: UnsubscribeFunc | null = null;

const prevenir = () => {
  abonnes.forEach((abonne) => abonne());
};

/**
 * Une **seule** souscription d'entités pour toute l'application : la librairie
 * envoie l'état complet puis les changements, et se réabonne d'elle-même après
 * une reconnexion. Chaque composant lit ensuite ce store via `useEnt`.
 */
function demarrerEntites(conn: ConnexionHA): void {
  arreterEntites?.();
  arreterEntites = subscribeEntities(conn, (suivantes) => {
    entites = suivantes;
    prevenir();
  });
}

function souscrireEntites(abonne: () => void): UnsubscribeFunc {
  abonnes.add(abonne);
  return () => {
    abonnes.delete(abonne);
  };
}

/* ----------------------------------------------------------------- contexte */

type Statut = "connexion" | "connecte" | "reconnexion" | "erreur";

interface EtatConnexion {
  conn: ConnexionHA | null;
  statut: Statut;
  erreur: string | null;
}

const ContexteConnexion = createContext<EtatConnexion>({ conn: null, statut: "connexion", erreur: null });

/** Connexion et état de connexion, pour les hooks de ce module. */
const useConnexion = () => useContext(ContexteConnexion);

/**
 * État de la liaison, pour l'indicateur de l'interface. La reconnexion est gérée
 * par la librairie : on se contente de la rendre visible, puisque les valeurs
 * affichées pendant une coupure sont celles d'avant.
 */
export function useLiaison(): Liaison {
  const { statut } = useConnexion();
  return statut === "connecte" ? "connecte" : statut === "erreur" ? "erreur" : "reconnexion";
}

/**
 * Ouvre la connexion et n'affiche les enfants qu'une fois celle-ci établie
 * (même écran d'attente qu'auparavant). Une fois connecté, l'application reste
 * affichée même si la liaison tombe : la librairie retente en arrière-plan.
 */
export function Connection({ children }: { children: ReactNode }) {
  const [etat, setEtat] = useState<EtatConnexion>({ conn: null, statut: "connexion", erreur: null });

  useEffect(() => {
    let vivant = true;
    let connexionPropre: ConnexionHA | null = null;

    const poserStatut = (statut: Statut, erreur: string | null = null) => {
      if (vivant) setEtat((precedent) => ({ ...precedent, statut, erreur }));
    };

    let minuterie: number | undefined;
    const demarrer = async (essai: number) => {
      let ouverte: ConnexionHA | null = null;
      try {
        const { conn, propre } = await ouvrirConnexion();
        if (propre) ouverte = conn;
        if (vivant && !(await chargerConfig(conn))) {
          if (propre) conn.close();
          poserStatut("erreur", "Configuration absente de Home Assistant. Publiez-la avec « npm run deploy ».");
          return;
        }
        if (!vivant) {
          // Déconnecté pendant l'ouverture (StrictMode en développement) : on ne
          // laisse pas traîner de socket derrière soi.
          if (propre) conn.close();
          return;
        }
        if (propre) connexionPropre = conn;

        demarrerEntites(conn);
        setEtat({ conn, statut: "connecte", erreur: null });

        // La reconnexion est gérée par la librairie, et `subscribeEntities` se
        // réabonne seul après un retour : on ne fait ici que suivre l'état.
        conn.addEventListener("ready", () => poserStatut("connecte"));
        conn.addEventListener("disconnected", () => poserStatut("reconnexion"));
        conn.addEventListener("reconnect-error", () => poserStatut("erreur", "Reconnexion impossible."));
      } catch (e) {
        if (!connexionPropre) ouverte?.close();
        if (e === ERR_INVALID_AUTH) {
          // Jeton révoqué ou expiré : réessayer compterait comme des tentatives de connexion
          // (bannissement d'IP). On l'oublie, et c'est à la personne de se reconnecter.
          enregistrerJetons(null);
          poserStatut("erreur", messageErreur(e));
          return;
        }
        const s = ATTENTES[Math.min(essai, ATTENTES.length - 1)];
        poserStatut("connexion", `${messageErreur(e)} Nouvel essai dans ${s} s…`);
        if (vivant) minuterie = window.setTimeout(() => void demarrer(essai + 1), s * 1_000);
      }
    };
    void demarrer(0);

    return () => {
      vivant = false;
      window.clearTimeout(minuterie);
      arreterEntites?.();
      arreterEntites = null;
      // Une connexion héritée appartient au frontend de Home Assistant : on ne la ferme jamais.
      connexionPropre?.close();
      connexionPropre = null;
    };
  }, []);

  if (!etat.conn) {
    return (
      <div className="boot" role="status">
        <div>
          <div>{etat.erreur ?? "Connexion à Home Assistant…"}</div>
          {etat.statut === "erreur" && <button className="chip" style={{ marginTop: 16 }} onClick={() => window.location.reload()}>Réessayer</button>}
        </div>
      </div>
    );
  }

  return <ContexteConnexion.Provider value={etat}>{children}</ContexteConnexion.Provider>;
}

/* -------------------------------------------------------------------- hooks */

export function useEnt(id: string): Ent | null {
  // La librairie garde la référence des entités inchangées : seul le composant
  // concerné se redessine, et non toute la page à chaque état reçu.
  const brute = useSyncExternalStore(souscrireEntites, () => entites[id]);
  return useMemo(
    () =>
      brute ? toEnt(id, String(brute.state), (brute.attributes ?? {}) as Record<string, any>) : null,
    [brute, id],
  );
}

export function useCall(): Call {
  const { conn, statut } = useConnexion();
  return useCallback<Call>(
    (domain, service, data, entityId) => {
      const premier = Array.isArray(entityId) ? entityId[0] : entityId;
      const nom = premier ? (entites[premier]?.attributes?.friendly_name ?? premier) : `${domain}.${service}`;
      if (!conn || statut !== "connecte") {
        signaler(`${nom} : commande non envoyée, Home Assistant ne répond pas.`);
        return;
      }
      void appelerService(
        conn,
        domain,
        service,
        data ?? {},
        entityId ? { entity_id: entityId } : undefined,
      ).catch((e: unknown) => {
        console.warn("[HA_DASH] service en échec :", domain, service, e);
        signaler(`${nom} : commande refusée. ${messageErreur(e)}`);
      });
    },
    [conn, statut],
  );
}

/* --------------------------------------------------- statistiques et météo */

const statsRecues = new Map<string, { a: number; data: Promise<Record<string, StatJour[]>> }>();

/**
 * Statistiques longue durée, un point par jour depuis `depuis` (« AAAA-MM-JJ »).
 * `null` pendant la lecture. Gardées une heure : elles ne bougent qu'une fois par jour.
 */
export function useStats(ids: readonly string[], depuis: string): Record<string, StatJour[]> | null {
  const { conn } = useConnexion();
  const cle = `${depuis}|${ids.join(",")}`;
  const [data, setData] = useState<Record<string, StatJour[]> | null>(null);
  useEffect(() => {
    if (!conn || !ids.length) return;
    let vivant = true;
    const lire = () => {
      let r = statsRecues.get(cle);
      if (!r || Date.now() - r.a > 3_600_000) {
        type Ligne = { start: number; change?: number | null; mean?: number | null };
        r = {
          a: Date.now(),
          data: conn
            .sendMessagePromise<Record<string, Ligne[]>>({
              type: "recorder/statistics_during_period", start_time: new Date(`${depuis}T00:00:00`).toISOString(),
              statistic_ids: ids, period: "day", types: ["change", "mean"],
            })
            .then((brut) => Object.fromEntries(Object.entries(brut).map(([id, l]) => [id, l.map((x) => ({ t: x.start, change: x.change ?? null, mean: x.mean ?? null }))]))),
        };
        statsRecues.set(cle, r);
      }
      r.data.then((d) => vivant && setData(d)).catch((e: unknown) => {
        statsRecues.delete(cle);
        console.warn("[HA_DASH] statistiques indisponibles :", e);
        if (vivant) setData({});
      });
    };
    lire();
    const t = window.setInterval(lire, 3_600_000);
    return () => { vivant = false; window.clearInterval(t); };
    // `cle` reprend `ids` et `depuis` (voir useHist).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conn, cle]);
  return data;
}

/** Prévisions météo d'une entité `weather`, tenues à jour par Home Assistant. */
export function usePrevisions(entity: string, type: "hourly" | "daily"): Prevision[] | null {
  const { conn } = useConnexion();
  const [data, setData] = useState<Prevision[] | null>(null);
  useEffect(() => {
    if (!conn || !entity) return;
    let vivant = true;
    let desabonner: (() => void) | undefined;
    type Brut = { datetime: string; condition?: string; temperature: number; templow?: number; precipitation?: number };
    conn
      .subscribeMessage<{ forecast: Brut[] | null }>(
        (m) => vivant && setData((m.forecast ?? []).map((f) => ({
          t: Date.parse(f.datetime), etat: f.condition ?? "", temp: f.temperature, min: f.templow ?? null, pluie: f.precipitation ?? null,
        }))),
        { type: "weather/subscribe_forecast", entity_id: entity, forecast_type: type },
      )
      .then((f) => { if (vivant) desabonner = f; else f(); })
      .catch((e: unknown) => console.warn("[HA_DASH] prévisions indisponibles :", e));
    return () => { vivant = false; desabonner?.(); };
  }, [conn, entity, type]);
  return data;
}

/* ------------------------------------------------------------ compte et plages */

let admin: Promise<boolean> | null = null;

/**
 * Le compte connecté est-il administrateur ? Les plages (`schedule/update`)
 * l'exigent : un compte de kiosque les voit en lecture seule. `null` tant que
 * la réponse n'est pas arrivée.
 */
export function useAdmin(): boolean | null {
  const { conn } = useConnexion();
  const [valeur, setValeur] = useState<boolean | null>(null);
  useEffect(() => {
    if (!conn) return;
    let vivant = true;
    admin ??= conn
      .sendMessagePromise<{ is_admin?: boolean }>({ type: "auth/current_user" })
      .then((u) => Boolean(u?.is_admin))
      .catch(() => false);
    void admin.then((v) => vivant && setValeur(v));
    return () => {
      vivant = false;
    };
  }, [conn]);
  return valeur;
}

type ElementPlage = { id: string; name: string; icon?: string } & Partial<Record<(typeof JOURS)[number], (Creneau & Record<string, unknown>)[]>>;

/**
 * Retrouve l'élément de stockage d'une entité `schedule` : identifiant fourni par
 * la configuration, sinon `unique_id` du registre (compte administrateur), sinon
 * le nom affiché de l'entité.
 */
async function retrouverPlage(conn: ConnexionHA, entity: string, id?: string): Promise<ElementPlage> {
  const liste = await conn.sendMessagePromise<ElementPlage[]>({ type: "schedule/list" });
  if (id) {
    const trouve = liste.find((e) => e.id === id);
    if (trouve) return trouve;
  }
  try {
    const reg = await conn.sendMessagePromise<{ unique_id?: string }>({ type: "config/entity_registry/get", entity_id: entity });
    const trouve = liste.find((e) => e.id === reg?.unique_id);
    if (trouve) return trouve;
  } catch {
    // registre réservé aux administrateurs : on passe au nom affiché
  }
  const nom = entites[entity]?.attributes?.friendly_name;
  const trouve = liste.find((e) => e.id === entity.split(".")[1] || (nom && e.name === nom));
  if (!trouve) throw new Error(`Plage introuvable pour ${entity}`);
  return trouve;
}

const semaineDe = (e: ElementPlage): Semaine =>
  Object.fromEntries(JOURS.map((j) => [j, (e[j] ?? []).map(({ from, to }) => ({ from, to }))])) as Semaine;

/**
 * Plage hebdomadaire d'une entité `schedule`, lue par `schedule/list` (permis à
 * tout compte) et réécrite d'un bloc par `schedule/update` (administrateur).
 */
export function usePlages(entity: string, id?: string): Plages {
  const { conn } = useConnexion();
  const [element, setElement] = useState<ElementPlage | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    if (!conn || !entity) return;
    let vivant = true;
    setElement(null);
    setErreur(null);
    retrouverPlage(conn, entity, id)
      .then((e) => vivant && setElement(e))
      .catch((e: unknown) => vivant && setErreur(messageErreur(e)));
    return () => {
      vivant = false;
    };
  }, [conn, entity, id]);

  const enregistrer = useCallback(
    async (semaine: Semaine) => {
      if (!conn || !element) throw new Error("Plage non chargée");
      const { id: schedule_id, name, icon } = element;
      const maj = await conn.sendMessagePromise<ElementPlage>({ type: "schedule/update", schedule_id, name, icon, ...semaine });
      setElement(maj ?? { ...element, ...semaine });
    },
    [conn, element],
  );

  return { semaine: element ? semaineDe(element) : null, erreur, enregistrer };
}

/* ----------------------------------------------------------------- historique */

const cache = new Map<string, { at: number; data: Record<string, Point[]> }>();

/** Forme compacte renvoyée par l'API d'historique (`minimal_response`). */
type EtatHistorique = { s?: string; state?: string; lu?: number; lc?: number };

/**
 * Historique par l'API **WebSocket** de Home Assistant (`history/stream`).
 *
 * Ne jamais repasser par `/api/history/period` : une requête REST non
 * authentifiée est comptée comme une tentative de connexion par Home Assistant
 * et cinq d'entre elles suffisent à bannir l'IP de l'appareil.
 *
 * Le flux envoie d'abord tout l'historique demandé, puis **une seule** nouvelle
 * mesure par message : les points sont donc accumulés par entité (fenêtre
 * glissante), et non remplacés. Après une reconnexion le flux repart de zéro : les
 * points déjà reçus sont ignorés (voir plus bas).
 */
export function useHist(ids: string[], hours = 24): Record<string, Point[]> {
  const { conn } = useConnexion();
  const cle = `${hours}|${ids.join(",")}`;
  const [data, setData] = useState<Record<string, Point[]>>(() => cache.get(cle)?.data ?? {});

  useEffect(() => {
    if (!conn) return;

    let vivant = true;
    let desabonner: (() => void) | undefined;
    const debut = new Date(Date.now() - hours * 3600_000).toISOString();
    const cumul = new Map<string, Point[]>();

    conn
      .subscribeMessage<{ states?: Record<string, EtatHistorique[]> }>(
        (message) => {
          if (!vivant) return;
          const limite = Date.now() - hours * 3600_000;
          for (const [id, etats] of Object.entries(message?.states ?? {})) {
            const liste = cumul.get(id) ?? [];
            for (const etat of etats ?? []) {
              const t = (etat.lc ?? etat.lu ?? 0) * 1000;
              // Après une reconnexion, la librairie se réabonne et le serveur renvoie tout
              // l'historique : on ignore les points déjà connus (ordre chronologique strict),
              // et l'on garde ceux qui comblent la coupure.
              if (liste.length && t <= liste[liste.length - 1].t) continue;
              const valeur = Number(etat.s ?? etat.state);
              liste.push({
                t,
                v: Number.isFinite(valeur) ? valeur : null,
                s: String(etat.s ?? etat.state ?? ""),
              });
            }
            // fenêtre glissante : on garde un point avant la limite (valeur de départ)
            let premier = 0;
            while (premier + 1 < liste.length && liste[premier + 1].t < limite) premier++;
            cumul.set(id, premier ? liste.slice(premier) : liste);
          }
          const points = Object.fromEntries(cumul);
          cache.set(cle, { at: Date.now(), data: points });
          setData(points);
        },
        {
          type: "history/stream",
          entity_ids: ids,
          start_time: debut,
          minimal_response: true,
          significant_changes_only: true,
          no_attributes: true,
        },
      )
      .then((f) => {
        // Démonté avant la réponse du serveur : on ferme l'abonnement tout de suite,
        // sinon il resterait ouvert (et recevrait des mesures) jusqu'au rechargement.
        if (vivant) desabonner = f;
        else f();
      })
      .catch((e) => {
        console.warn("[HA_DASH] historique indisponible :", e);
      });

    return () => {
      vivant = false;
      desabonner?.();
    };
    // `cle` reprend hours et ids : inutile de dépendre du tableau `ids`, qui est
    // recréé à chaque rendu et relancerait l'abonnement sans arrêt.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conn, cle, hours]);

  return data;
}
