import { Cloud, CloudFog, CloudHail, CloudLightning, CloudRain, CloudSnow, CloudSun, Moon, Snowflake, Sun, TriangleAlert, Wind } from "lucide-react";

/** États d'une entité `weather` de Home Assistant : libellé et icône. */
const WEATHER: Record<string, [string, typeof Sun]> = {
  sunny: ["Ensoleillé", Sun], "clear-night": ["Nuit claire", Moon], partlycloudy: ["Éclaircies", CloudSun], cloudy: ["Nuageux", Cloud],
  rainy: ["Pluie", CloudRain], pouring: ["Fortes pluies", CloudRain], snowy: ["Neige", Snowflake], "snowy-rainy": ["Neige fondue", CloudSnow],
  hail: ["Grêle", CloudHail], fog: ["Brouillard", CloudFog], windy: ["Venteux", Wind], "windy-variant": ["Venteux", Wind],
  lightning: ["Orage", CloudLightning], "lightning-rainy": ["Orage", CloudLightning], exceptional: ["Alerte météo", TriangleAlert],
};

export const meteo = (etat: string) => WEATHER[etat] ?? [etat, Cloud];
