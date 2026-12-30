import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Commande « valeur voulue » : la nouvelle valeur s'affiche tout de suite, mais
 * n'est envoyée qu'une fois les appuis terminés. Trois appuis rapides sur + font
 * donc +1,5 et un seul ordre, au lieu de trois ordres calculés sur l'ancienne valeur.
 *
 * La valeur voulue s'efface quand Home Assistant la confirme, ou au bout de 10 s :
 * l'affichage revient alors à la valeur réelle (ordre refusé ou perdu).
 */
export function useEnvoi(recue: number, envoyer: (v: number) => void, delai = 450) {
  const [voulu, setVoulu] = useState<number | null>(null);
  const etat = useRef({ recue, envoyer, aEnvoyer: null as number | null, envoye: null as number | null, tEnvoi: 0, tOubli: 0 });
  etat.current.recue = recue;
  etat.current.envoyer = envoyer;

  const vider = useCallback(() => {
    const s = etat.current;
    window.clearTimeout(s.tEnvoi);
    const v = s.aEnvoyer;
    s.aEnvoyer = null;
    // Retour à la valeur de départ sans ordre en route : rien à envoyer.
    if (v === null || (v === s.recue && s.envoye === null)) { setVoulu(null); return; }
    s.envoye = v;
    s.envoyer(v);
    window.clearTimeout(s.tOubli);
    s.tOubli = window.setTimeout(() => { s.envoye = null; if (s.aEnvoyer === null) setVoulu(null); }, 10_000);
  }, []);

  /** `immediat` : fin d'un glissé, il n'y a pas d'autre appui à attendre. */
  const demander = useCallback((v: number, immediat = false) => {
    const s = etat.current;
    window.clearTimeout(s.tEnvoi);
    s.aEnvoyer = v;
    setVoulu(v);
    if (immediat) vider();
    else s.tEnvoi = window.setTimeout(vider, delai);
  }, [delai, vider]);

  useEffect(() => {
    const s = etat.current;
    if (s.envoye !== null && Math.abs(s.envoye - recue) < 0.01) {
      window.clearTimeout(s.tOubli);
      s.envoye = null;
      if (s.aEnvoyer === null) setVoulu(null);
    }
  }, [recue]);

  // Fermer la page ou la fiche juste après un appui n'annule pas l'ordre.
  useEffect(() => () => { if (etat.current.aEnvoyer !== null) vider(); window.clearTimeout(etat.current.tOubli); }, [vider]);

  /** Dernière valeur demandée, même si l'écran ne l'a pas encore redessinée : base des boutons − et +. */
  const derniere = useCallback(() => { const s = etat.current; return s.aEnvoyer ?? s.envoye ?? s.recue; }, []);

  return { valeur: voulu ?? recue, demander, derniere };
}
