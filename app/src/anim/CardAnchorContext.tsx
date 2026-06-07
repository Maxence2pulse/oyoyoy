// CardAnchorContext.tsx — Registre des positions écran des cartes.
//
// La narration anime les conséquences DIRECTEMENT sur la carte concernée. Pour
// ça il faut connaître le rectangle écran de chaque carte (adversaire ou joueur)
// à l'instant où l'effet démarre. Chaque carte s'enregistre ici par playerId et
// expose une fonction measure() basée sur measureInWindow — qui renvoie des
// coordonnées écran incluant DÉJÀ le défilement horizontal du ScrollView.

import React, { createContext, useContext, useMemo, useRef } from 'react';

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CardAnchor {
  /** Rectangle écran courant de la carte (post-scroll). */
  measure: () => Promise<Rect | null>;
  /**
   * Offset x de la carte dans le contenu du ScrollView horizontal (pour
   * auto-scroller une carte hors champ). null pour la carte du joueur (bas).
   */
  contentOffsetX: number | null;
}

export interface CardAnchorRegistry {
  register: (playerId: string, anchor: CardAnchor) => void;
  unregister: (playerId: string) => void;
  get: (playerId: string) => CardAnchor | undefined;
}

const CardAnchorContext = createContext<CardAnchorRegistry | null>(null);

export function CardAnchorProvider({ children }: { children: React.ReactNode }): React.JSX.Element {
  const map = useRef<Map<string, CardAnchor>>(new Map());

  const registry = useMemo<CardAnchorRegistry>(
    () => ({
      register: (playerId, anchor) => {
        map.current.set(playerId, anchor);
      },
      unregister: (playerId) => {
        map.current.delete(playerId);
      },
      get: (playerId) => map.current.get(playerId),
    }),
    [],
  );

  return <CardAnchorContext.Provider value={registry}>{children}</CardAnchorContext.Provider>;
}

/** Accès au registre. Retourne null hors provider (les cartes ne s'enregistrent pas). */
export function useCardAnchorRegistry(): CardAnchorRegistry | null {
  return useContext(CardAnchorContext);
}
