import { useSyncExternalStore } from "react";

/** Messages passagers (commande refusée, liaison perdue…), affichés par `Layout`. */
export type Message = { id: number; texte: string };
let messages: Message[] = [];
let suivant = 1;
const abonnes = new Set<() => void>();
const poser = (m: Message[]) => { messages = m; abonnes.forEach((a) => a()); };

export const fermerMessage = (id: number) => poser(messages.filter((m) => m.id !== id));

export function signaler(texte: string, duree = 8_000) {
  if (messages.some((m) => m.texte === texte)) return; // déjà à l'écran
  const id = suivant++;
  poser([...messages.slice(-2), { id, texte }]);
  window.setTimeout(() => fermerMessage(id), duree);
}

export const useMessages = () => useSyncExternalStore((a) => (abonnes.add(a), () => void abonnes.delete(a)), () => messages);
