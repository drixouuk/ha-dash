/**
 * Configuration d'exemple, **neutre** : elle sert de modèle et de référence de
 * typage. Pour l'adapter à votre maison, ne modifiez pas ce fichier : copiez-le
 * en `src/config.local.ts` (ignoré par git, voir docs/ADAPTER.md).
 *
 * En démo, l'alias `@config` (vite.config.ts) résout vers `src/config.local.ts`
 * s'il existe, sinon vers ce fichier. En mode réel, la configuration est lue dans
 * Home Assistant après la connexion (voir src/config.store.ts) : elle n'est jamais
 * dans le bundle. `config.local.ts` déclare ses valeurs avec le type `MaisonConfig`
 * exporté ici : `npm run build` (qui lance `tsc`) échoue donc si un champ manque ou
 * change de nature. Elle voyage en JSON : ni fonction ni date dans les valeurs.
 */

export type RoomIcon = "sofa" | "bed" | "desk";

export type Room = {
  id: string;
  name: string;
  icon: RoomIcon;
  color: string; // couleur de donnée (validée sur fond sombre)
  climate: string;
  temp: string;
  hum: string;
  covers: string[];
  heating: string; // binary_sensor : la pièce est en chauffe
  /** Capteur d'occupation de la pièce (facultatif) : affiché sur les cartes, il explique une consigne éco. */
  presence?: string;
  statDay: string;
  statWeek: string;
  setpoint: string;
  /** Plages de confort de la pièce (`schedule.*`, facultatif) : éditées dans la page Réglages. */
  schedule?: string;
  /**
   * Identifiant de stockage de cette plage, s'il diffère de l'entité (c'est
   * l'`unique_id` du registre d'entités). Sans lui, le dashboard le retrouve seul.
   */
  scheduleId?: string;
  /** La pièce ne passe en confort qu'après une présence confirmée (délai dans l'automatisation) : sert à l'expliquer. */
  confirmPresence?: boolean;
  /** Minuteur de réglage manuel de la pièce (`timer.*`, facultatif) : actif = dérogation en cours. */
  derogation?: string;
};

/**
 * Un réglage de la page Réglages : un `input_number` / `number`, un
 * `input_boolean` / `switch`, un `input_datetime` (heure seule) ou un
 * `input_select` / `select` de Home Assistant. Les bornes de l'entité priment ;
 * celles d'ici servent de repli et au mode démo.
 * - `warning` : avertissement affiché sous le réglage (réglage sensible).
 * - `options` : libellés des choix d'un `select` (valeur Home Assistant → texte).
 * - `sleepy` : appareil sur pile, qui ne reçoit le réglage qu'à son prochain réveil.
 */
export type Setting = {
  entity: string;
  name: string;
  hint?: string;
  warning?: string;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  options?: Readonly<Record<string, string>>;
  sleepy?: boolean;
};

/**
 * Un groupe de réglages, affiché comme une carte repliable.
 * - `section` : famille sous laquelle le groupe est rangé (« Chauffage », « Lumières »…) ;
 *   sans `section`, le groupe reste dans celle du groupe précédent.
 * - `open` : déplié à la première visite (ensuite, la page retient le choix de l'appareil).
 * - `schedules: true` y place l'éditeur de plages des pièces.
 * - `sunWindow` : affiche la plage « sombre » du jour, de (coucher − marge) à
 *   (lever + marge), `margin` étant un `input_number` en minutes.
 * - `advanced` : réglages sensibles, repliés sous « Avancé » en bas du groupe.
 */
export type SettingsGroup = {
  title: string;
  hint?: string;
  section?: string;
  open?: boolean;
  items?: readonly Setting[];
  schedules?: boolean;
  sunWindow?: { sun: string; margin: string; label: string };
  advanced?: { hint?: string; items: readonly Setting[] };
};

export type PrayerSlot = {
  key: string;
  label: string;
  adhan: string;
  iqamah?: string;
};

/** Point du plan, en centimètres : x vers la droite, y vers le bas du plan 2D. */
export type PlanPoint = readonly [number, number];

/** Sorte d'appareil : choisit l'icône et les libellés du repère sur le plan. */
export type PlanDeviceKind =
  | "thermostat" | "trv" | "sensor" | "presence" | "cover" | "contact" | "light" | "media" | "hub" | "plant";

export type PlanZone = {
  name: string;
  /** Contour intérieur de la pièce (murs exclus), en cm. */
  poly: readonly PlanPoint[];
  /** Pièce de `ROOMS` correspondante : sol teinté, température affichée, fiche au toucher. */
  room?: string;
  /** Balcon, terrasse… : sol hachuré et garde-corps bas au lieu des murs. */
  outdoor?: boolean;
  /** Revêtement en 3D (parquet par défaut, `exterieur` pour une zone `outdoor`). */
  floor?: "parquet" | "carrelage" | "exterieur";
  /** Zone `outdoor` : hauteur (cm) du muret côté extérieur, 100 par défaut. Les murs côté logement restent pleins. */
  parapet?: number;
};

/**
 * Ouverture dans un mur, pour la vue 3D : son centre `at` se place n'importe où
 * dans l'épaisseur du mur (à 40 cm près), `w` est sa largeur en cm. Une fenêtre
 * peut porter le volet qui la ferme, une porte le capteur d'ouverture qui la surveille.
 */
export type PlanOpening =
  /** `sill` : hauteur d'allège en cm (90 par défaut, 0 pour une porte-fenêtre) ; `curtain` : voilage de lin. */
  | { kind: "window"; at: PlanPoint; w: number; cover?: string; sill?: number; curtain?: boolean }
  | { kind: "door"; at: PlanPoint; w: number; contact?: string; sliding?: boolean }
  | { kind: "passage"; at: PlanPoint; w: number };

/** Module d'une cuisine, de gauche à droite vu de face ; `upper` : meuble haut au-dessus. */
export type PlanKitchenModule = { type: "base" | "dishwasher" | "oven" | "washer" | "sink"; w: number; upper?: boolean };

/**
 * Meuble de la vue 3D. `at` est son centre, `w` sa largeur et `d` sa profondeur
 * (cm) ; `rot` tourne sa façade : 0 = vers le bas du plan, 90 = vers la droite,
 * 180 = vers le haut, 270 = vers la gauche.
 */
export type PlanFurniture = {
  /** `duct` : gaine technique (coffrage plein du sol au plafond, couleur des murs). */
  kind: "sofa" | "table" | "coffee-table" | "bed" | "nightstand" | "wardrobe" | "fridge" | "kitchen" | "duct" | "bathtub" | "toilet";
  at: PlanPoint;
  w: number;
  d: number;
  h?: number;
  rot?: number;
  color?: string;
  /** `wardrobe` : nombre de portes (une par 50 cm de largeur par défaut). */
  doors?: number;
  /** `kitchen` : les modules, dont la somme des largeurs fait `w`. */
  modules?: readonly PlanKitchenModule[];
};

export type PlanDevice = {
  /** Identifiant stable du repère (sert au mode édition). */
  id: string;
  entity: string;
  kind: PlanDeviceKind;
  name: string;
  at: PlanPoint;
  /** Hauteur au-dessus du sol en cm (facultatif) : sépare deux appareils superposés, une télé au-dessus d'une barre de son… */
  z?: number;
  /** Forme de l'objet en 3D pour un appareil multimédia (enceinte par défaut). */
  model?: "tv" | "soundbar" | "speaker";
};

export type Plan = {
  /** Emprise extérieure du logement (murs compris), en cm. */
  outline: readonly PlanPoint[];
  zones: readonly PlanZone[];
  devices: readonly PlanDevice[];
  /** Fenêtres, portes et passages de la vue 3D (facultatif : sans eux, les murs sont pleins). */
  openings?: readonly PlanOpening[];
  /** Mobilier de la vue 3D (facultatif). */
  furniture?: readonly PlanFurniture[];
  /**
   * Azimut (°, 0 = nord, 90 = est) vers lequel regarde le haut du plan 2D. Avec
   * `sun`, le soleil de la vue 3D est à sa position réelle et n'entre que par les fenêtres.
   */
  orientation?: number;
  /** Entité du soleil (attributs `azimuth` et `elevation`), en général `sun.sun`. */
  sun?: string;
};

/** Une lampe : `light.*` (variateur si l'entité a une luminosité) ou `switch.*`. */
export type Light = { entity: string; name: string; hint?: string };

/**
 * Bouton d'action rapide de l'accueil, dans l'ordre d'affichage : bascule d'une
 * entité (`cover`, `light`, `switch`, `input_boolean`), ou ordre à tous les volets.
 */
export type QuickAction = { entity: string; name: string } | { covers: "open" | "close"; name: string };

/** Ce que la ligne « À savoir » de l'accueil surveille, en plus des volets. */
export type Watch = {
  /** Portes et fenêtres (`binary_sensor`, « on » = ouvert). */
  contacts?: readonly { entity: string; name: string }[];
  /** Niveaux de pile (%), états `low`/`middle`/`high`, ou `binary_sensor` de pile faible. */
  batteries?: readonly { entity: string; name: string }[];
  /** Seuil de pile faible : un nombre, ou l'`input_number` qui le porte (20 par défaut). */
  batteryThreshold?: number | string;
  /** Appareils à signaler quand ils sont injoignables. */
  devices?: readonly { entity: string; name: string }[];
};

/**
 * Suivi du gaz, d'après des statistiques longue durée. Un seul compteur mesure le
 * chauffage **et** l'eau chaude (sans cuisson au gaz) : hors des saisons de chauffe,
 * tout est de l'eau chaude, ce qui donne la référence retirée pendant l'hiver.
 */
export type Gas = {
  /** Statistique cumulée en kWh. */
  energy: string;
  /** Statistique cumulée du coût total, et celles de sa part fixe (abonnement, taxes fixes). */
  cost?: string;
  fixedCosts?: readonly string[];
  /** Température extérieure (statistique avec moyenne), pour les degrés-jours. */
  outdoor?: string;
  /** Saisons de chauffe, « AAAA-MM-JJ » ; sans `to`, la saison est en cours. */
  heatingSeasons: readonly { from: string; to?: string }[];
};

export type MaisonConfig = {
  /** Prénom affiché dans la salutation de l'accueil. */
  USER_NAME: string;
  /** Ville affichée sur l'accueil et la page des prières. */
  CITY: string;
  ROOMS: readonly Room[];
  OUTSIDE: { name: string; color: string; temp: string; hum: string };
  COVERS: readonly { id: string; name: string; room: string }[];
  LIGHTS: readonly Light[];
  /** Actions rapides de l'accueil (facultatif : sans ce champ, la rangée disparaît). */
  QUICK?: readonly QuickAction[];
  /** Ligne « À savoir » de l'accueil (facultatif ; les volets muets y sont toujours). */
  WATCH?: Watch;
  /** Suivi du gaz (facultatif). */
  GAS?: Gas;
  /**
   * Page Réglages (facultatif) : les réglages exposés par vos automatisations,
   * par groupe. `constants` liste, en lecture seule dans une section repliée,
   * les valeurs techniques volontairement non modifiables depuis le dashboard.
   */
  SETTINGS?: { groups: readonly SettingsGroup[]; constants?: readonly { label: string; value: string }[] };
  /**
   * Plan isométrique du logement avec ses appareils (facultatif) : sans ce
   * champ, la page « Plan » n'apparaît pas.
   */
  PLAN?: Plan;
  E: {
    weather: string;
    /** Mois hijri. Avec les attributs `jour`, `mois` (1 à 12) et `annee`, la date complète s'affiche. */
    islamicMonth: string;
    /** Heure de l'imsak (facultatif) : pendant le Ramadan, compte à rebours imsak / iftar. */
    imsak?: string;
    nextPrayer: string;
    prayers: readonly PrayerSlot[];
    /** Thermostat de la chaudière (orchestration), distinct des thermostats de pièce. */
    nest: string;
    /**
     * Interrupteur (`input_boolean`) qui indique que Home Assistant pilote la
     * production : quand il est actif, la consigne du thermostat principal est
     * réécrite à chaque cycle, donc son cadran est grisé dans le dashboard.
     * Facultatif : sans ce champ, le cadran reste toujours actif.
     */
    boilerControl?: string;
    /**
     * Interrupteur (`input_boolean`) du « mode été » : chaudière éteinte, pièces
     * en hors-gel, orchestration de la production suspendue. Quand il est actif,
     * le cadran du thermostat principal redevient libre et l'alerte « la
     * chaudière ne suit pas » se tait. Facultatif.
     */
    summerMode?: string;
    /**
     * L'orchestration remet d'elle-même les thermostats de pièce en chauffe :
     * le bouton « Arrêt » des pièces est alors masqué (on coupe une pièce par le
     * mode été ou vacances). Facultatif, `false` par défaut.
     */
    keepRoomsOn?: boolean;
    /**
     * Pour expliquer la consigne d'une pièce (« Hors plage : éco ») : consigne éco,
     * et interrupteurs d'absence et de vacances. Facultatif.
     */
    ecoSetpoint?: string;
    awayMode?: string;
    holidayMode?: string;
    setpoints: readonly { entity: string; name: string }[];
    /**
     * Interrupteurs de mode de la maison. `banner: true` les fait apparaître en
     * bandeau sur l'accueil quand ils sont actifs (absence, vacances…), ce qui
     * évite de deviner lesquels méritent d'être visibles.
     */
    modes: readonly { entity: string; name: string; hint: string; banner?: boolean }[];
    heatDemand: string;
    heatRooms: string;
    solar: string;
    plant: { lux: string; soil: string };
  };
};

export const CONFIG: MaisonConfig = {
  USER_NAME: "Alex",
  CITY: "Ma ville",

  ROOMS: [
    {
      id: "salon", name: "Salon", icon: "sofa", color: "#c98500",
      climate: "climate.salon_radiateur",
      temp: "sensor.salon_temperature", hum: "sensor.salon_humidite",
      covers: ["cover.salon_droite", "cover.salon_gauche"],
      heating: "binary_sensor.salon_chauffe",
      presence: "binary_sensor.salon_presence",
      statDay: "sensor.salon_chauffe_aujourd_hui", statWeek: "sensor.salon_chauffe_7_jours",
      setpoint: "input_number.consigne_salon",
      schedule: "schedule.chauffage_salon", derogation: "timer.derogation_salon",
    },
    {
      id: "chambre", name: "Chambre", icon: "bed", color: "#3987e5",
      climate: "climate.chambre_radiateur",
      temp: "sensor.chambre_temperature", hum: "sensor.chambre_humidite",
      covers: ["cover.chambre"],
      heating: "binary_sensor.chambre_chauffe",
      presence: "binary_sensor.chambre_presence",
      statDay: "sensor.chambre_chauffe_aujourd_hui", statWeek: "sensor.chambre_chauffe_7_jours",
      setpoint: "input_number.consigne_chambre",
      schedule: "schedule.chauffage_chambre", derogation: "timer.derogation_chambre",
    },
    {
      id: "bureau", name: "Bureau", icon: "desk", color: "#199e70",
      climate: "climate.bureau_radiateur",
      temp: "sensor.bureau_temperature", hum: "sensor.bureau_humidite",
      covers: ["cover.bureau"],
      heating: "binary_sensor.bureau_chauffe",
      presence: "binary_sensor.bureau_presence",
      statDay: "sensor.bureau_chauffe_aujourd_hui", statWeek: "sensor.bureau_chauffe_7_jours",
      setpoint: "input_number.consigne_bureau",
      schedule: "schedule.chauffage_bureau", derogation: "timer.derogation_bureau",
    },
  ],

  OUTSIDE: {
    name: "Extérieur", color: "#9085e9",
    temp: "sensor.exterieur_temperature", hum: "sensor.exterieur_humidite",
  },

  COVERS: [
    { id: "cover.salon_droite", name: "Salon droite", room: "salon" },
    { id: "cover.salon_gauche", name: "Salon gauche", room: "salon" },
    { id: "cover.chambre", name: "Chambre", room: "chambre" },
    { id: "cover.bureau", name: "Bureau", room: "bureau" },
  ],

  LIGHTS: [
    { entity: "light.chambre", name: "Lampe chambre" },
    { entity: "switch.cuisine", name: "Cuisine", hint: "Automatique, au mouvement" },
  ],

  QUICK: [
    { entity: "cover.chambre", name: "Volet chambre" },
    { entity: "light.chambre", name: "Lampe chambre" },
    { entity: "switch.cuisine", name: "Cuisine" },
    { entity: "input_boolean.chauffage_absence", name: "Absence" },
    { covers: "open", name: "Tout ouvrir" },
    { covers: "close", name: "Tout fermer" },
  ],

  WATCH: {
    contacts: [{ entity: "binary_sensor.porte_entree", name: "Porte d'entrée" }],
    batteries: [
      { entity: "sensor.salon_radiateur_batterie", name: "Tête du salon" },
      { entity: "sensor.porte_batterie", name: "Capteur de la porte" },
    ],
    batteryThreshold: 20,
    devices: [{ entity: "climate.chambre_radiateur", name: "Tête de la chambre" }],
  },

  GAS: {
    energy: "sensor.gaz_energie", cost: "sensor.gaz_cout_total", fixedCosts: ["sensor.gaz_abonnement"],
    outdoor: "sensor.exterieur_temperature", heatingSeasons: [{ from: "2025-10-20", to: "2026-04-20" }, { from: "2026-10-20" }],
  },

  SETTINGS: {
    groups: [
      {
        title: "Modes", section: "Chauffage", open: true,
        items: [
          { entity: "input_boolean.chauffage_ete", name: "Mode été", hint: "Chaudière éteinte, pièces en hors-gel." },
          { entity: "input_boolean.chauffage_vacances", name: "Vacances", hint: "Hors-gel partout." },
          { entity: "input_boolean.chauffage_absence", name: "Absence", hint: "Éco partout." },
        ],
      },
      { title: "Plages", hint: "Hors plage, la pièce passe en éco.", schedules: true },
      {
        title: "Consignes",
        items: [
          { entity: "input_number.consigne_salon", name: "Confort salon", min: 15, max: 24, step: 0.5, unit: "°C" },
          { entity: "input_number.consigne_chambre", name: "Confort chambre", min: 15, max: 24, step: 0.5, unit: "°C" },
          { entity: "input_number.consigne_bureau", name: "Confort bureau", min: 15, max: 24, step: 0.5, unit: "°C" },
          { entity: "input_number.consigne_eco", name: "Éco", hint: "Hors plage, pièce vide, absence.", min: 10, max: 20, step: 0.5, unit: "°C" },
          { entity: "input_number.consigne_hors_gel", name: "Hors-gel", min: 5, max: 12, step: 0.5, unit: "°C" },
        ],
      },
      {
        title: "Présence",
        items: [
          { entity: "input_number.delai_piece_vide", name: "Pièce vide → éco", hint: "Délai sans présence pendant une plage.", min: 5, max: 120, step: 5, unit: "min" },
          { entity: "input_datetime.teletravail_debut", name: "Télétravail : début" },
          { entity: "input_datetime.teletravail_fin", name: "Télétravail : fin" },
        ],
      },
      {
        title: "Lumière cuisine", section: "Lumières", hint: "Allumage au mouvement, extinction après le départ.",
        sunWindow: { sun: "sun.sun", margin: "input_number.cuisine_lumiere_marge_soleil", label: "Les passages allument" },
        items: [
          { entity: "number.detecteur_cuisine_motion_timeout", name: "Détecteur : fin de mouvement après", hint: "Annonce « plus personne » ce délai après le dernier mouvement.", warning: "Trop court, la lumière s'éteint quand on ne bouge plus.", min: 5, max: 60, step: 5, unit: "s", sleepy: true },
          { entity: "input_number.cuisine_lumiere_delai_passage", name: "Après un passage", hint: "Délai ajouté avant d'éteindre, après un simple passage.", min: 0, max: 300, step: 15, unit: "s" },
          { entity: "input_number.cuisine_lumiere_marge_soleil", name: "Marge coucher / lever", hint: "Plage où un simple passage allume.", min: 0, max: 180, step: 15, unit: "min" },
          { entity: "input_number.cuisine_lumiere_prolongation", name: "Prolongation", hint: "Après une présence longue, délai avant d'éteindre.", min: 1, max: 15, step: 1, unit: "min" },
          { entity: "input_number.cuisine_lumiere_securite", name: "Extinction de sécurité", hint: "Sans aucune détection.", min: 10, max: 120, step: 5, unit: "min" },
        ],
        advanced: {
          hint: "Paramètres du module de la lumière.",
          items: [
            { entity: "select.lumiere_cuisine_power_on_behavior", name: "Après une coupure de courant", warning: "Garder « Éteinte ».", options: { off: "Éteinte", on: "Allumée", previous: "Comme avant" } },
          ],
        },
      },
    ],
    constants: [
      { label: "Anti-cyclage chaudière", value: "5 min de marche, 5 min d'arrêt minimum" },
    ],
  },

  // Plan fictif : contours en cm, murs de 10 cm entre les pièces.
  PLAN: {
    outline: [[0, 0], [920, 0], [920, 620], [0, 620]],
    zones: [
      { name: "Salon", room: "salon", poly: [[10, 10], [430, 10], [430, 380], [10, 380]] },
      { name: "Cuisine", floor: "carrelage", poly: [[440, 10], [620, 10], [620, 250], [440, 250]] },
      { name: "Chambre", room: "chambre", poly: [[630, 10], [910, 10], [910, 300], [630, 300]] },
      { name: "Bureau", room: "bureau", poly: [[630, 310], [910, 310], [910, 610], [630, 610]] },
      { name: "Entrée", poly: [[440, 260], [620, 260], [620, 610], [440, 610]] },
      { name: "Salle de bain", floor: "carrelage", poly: [[10, 390], [430, 390], [430, 610], [10, 610]] },
    ],
    devices: [
      { id: "thermostat", entity: "climate.thermostat_principal", kind: "thermostat", name: "Thermostat principal", at: [415, 200] },
      { id: "tete_salon", entity: "climate.salon_radiateur", kind: "trv", name: "Tête salon", at: [120, 40] },
      { id: "volet_salon_g", entity: "cover.salon_gauche", kind: "cover", name: "Volet gauche", at: [120, 12] },
      { id: "volet_salon_d", entity: "cover.salon_droite", kind: "cover", name: "Volet droit", at: [320, 12] },
      { id: "presence_salon", entity: "binary_sensor.salon_presence", kind: "presence", name: "Présence salon", at: [30, 360] },
      { id: "tete_chambre", entity: "climate.chambre_radiateur", kind: "trv", name: "Tête chambre", at: [770, 40] },
      { id: "volet_chambre", entity: "cover.chambre", kind: "cover", name: "Volet chambre", at: [770, 12] },
      { id: "sonde_chambre", entity: "sensor.chambre_temperature", kind: "sensor", name: "Sonde chambre", at: [890, 200] },
      { id: "presence_chambre", entity: "binary_sensor.chambre_presence", kind: "presence", name: "Présence chambre", at: [650, 280] },
      { id: "tete_bureau", entity: "climate.bureau_radiateur", kind: "trv", name: "Tête bureau", at: [880, 460] },
      { id: "volet_bureau", entity: "cover.bureau", kind: "cover", name: "Volet bureau", at: [908, 460] },
      { id: "sonde_bureau", entity: "sensor.bureau_temperature", kind: "sensor", name: "Sonde bureau", at: [660, 560] },
      { id: "presence_bureau", entity: "binary_sensor.bureau_presence", kind: "presence", name: "Présence bureau", at: [890, 590] },
      { id: "lumiere", entity: "light.salon", kind: "light", name: "Lumière", at: [220, 200] },
    ],
    furniture: [
      { kind: "sofa", at: [60, 200], w: 220, d: 92, rot: 90, color: "#8d9096" },
      { kind: "coffee-table", at: [190, 200], w: 110, d: 55, rot: 90 },
      { kind: "bed", at: [810, 170], w: 160, d: 200, rot: 270 },
      { kind: "nightstand", at: [889, 65], w: 45, d: 40, rot: 270 },
      { kind: "nightstand", at: [889, 275], w: 45, d: 40, rot: 270 },
    ],
    orientation: 160,
    sun: "sun.sun",
    openings: [
      { kind: "window", at: [120, 5], w: 120, cover: "cover.salon_gauche" },
      { kind: "window", at: [320, 5], w: 120, cover: "cover.salon_droite" },
      { kind: "window", at: [770, 5], w: 110, cover: "cover.chambre" },
      { kind: "window", at: [915, 460], w: 110, cover: "cover.bureau" },
      { kind: "window", at: [530, 5], w: 90 },
      { kind: "door", at: [530, 615], w: 90 },
      { kind: "passage", at: [435, 200], w: 120 },
      { kind: "passage", at: [530, 255], w: 80 },
      { kind: "door", at: [625, 150], w: 80 },
      { kind: "door", at: [625, 450], w: 80 },
      { kind: "door", at: [435, 500], w: 80 },
    ],
  },

  E: {
    weather: "weather.home",
    islamicMonth: "sensor.islamic_month",
    imsak: "sensor.imsak",
    nextPrayer: "sensor.next_prayer",
    prayers: [
      { key: "fajr", label: "Fajr", adhan: "sensor.fajr_prayer", iqamah: "sensor.iqamah_fajr" },
      { key: "sunrise", label: "Lever du soleil", adhan: "sensor.sunrise" },
      { key: "dhuhr", label: "Dhuhr", adhan: "sensor.dhuhr_prayer", iqamah: "sensor.iqamah_dhuhr" },
      { key: "asr", label: "Asr", adhan: "sensor.asr_prayer", iqamah: "sensor.iqamah_asr" },
      { key: "maghrib", label: "Maghrib", adhan: "sensor.maghrib_prayer", iqamah: "sensor.iqamah_maghrib" },
      { key: "isha", label: "Isha", adhan: "sensor.isha_prayer", iqamah: "sensor.iqamah_isha" },
    ],
    nest: "climate.thermostat_principal",
    boilerControl: "input_boolean.pilotage_chaudiere",
    summerMode: "input_boolean.chauffage_ete",
    keepRoomsOn: true,
    ecoSetpoint: "input_number.consigne_eco",
    awayMode: "input_boolean.chauffage_absence",
    holidayMode: "input_boolean.chauffage_vacances",
    setpoints: [
      { entity: "input_number.consigne_eco", name: "Éco" },
      { entity: "input_number.consigne_hors_gel", name: "Hors-gel" },
      { entity: "input_number.seuil_rallumage", name: "Seuil « rallumer » (été)" },
    ],
    modes: [
      { entity: "input_boolean.chauffage_absence", name: "Absence", hint: "Passe en éco", banner: true },
      { entity: "input_boolean.chauffage_vacances", name: "Vacances", hint: "Hors-gel · chaudière au minimum", banner: true },
      { entity: "input_boolean.chauffage_ete", name: "Mode été", hint: "Chaudière éteinte · pièces en hors-gel", banner: true },
      { entity: "input_boolean.pilotage_chaudiere", name: "Pilotage chaudière", hint: "Home Assistant commande la chaudière" },
    ],
    heatDemand: "binary_sensor.demande_chauffe",
    heatRooms: "sensor.pieces_en_demande",
    solar: "binary_sensor.apport_solaire_possible",
    plant: { lux: "sensor.plante_illuminance", soil: "sensor.plante_soil_moisture" },
  },
};

export const { USER_NAME, CITY, ROOMS, OUTSIDE, COVERS, LIGHTS, QUICK, WATCH, GAS, PLAN, SETTINGS, E } = CONFIG;
