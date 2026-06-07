// botFaces.ts — Visages (générés par IA, aucune personne réelle) attribués aux
// bots pour homogénéiser la table : un bot affiche un vrai visage, comme un
// joueur humain. Attribution DÉTERMINISTE par id de siège ('botN') → même bot =
// même visage sur tous les téléphones (cohérence présentielle, sans réseau).

import type { ImageSourcePropType } from 'react-native';

const BOT_FACES: ImageSourcePropType[] = [
  require('../../assets/avatars/face_0.jpg'),
  require('../../assets/avatars/face_1.jpg'),
  require('../../assets/avatars/face_2.jpg'),
  require('../../assets/avatars/face_3.jpg'),
  require('../../assets/avatars/face_4.jpg'),
  require('../../assets/avatars/face_5.jpg'),
  require('../../assets/avatars/face_6.jpg'),
  require('../../assets/avatars/face_7.jpg'),
  require('../../assets/avatars/face_8.jpg'),
  require('../../assets/avatars/face_9.jpg'),
  require('../../assets/avatars/face_10.jpg'),
  require('../../assets/avatars/face_11.jpg'),
  require('../../assets/avatars/face_12.jpg'),
  require('../../assets/avatars/face_13.jpg'),
  require('../../assets/avatars/face_14.jpg'),
  require('../../assets/avatars/face_15.jpg'),
];

/** Hash stable d'une chaîne (pour les ids non 'botN'). */
function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

/** Visage attribué à un bot d'après son id ('bot3' → index 3), déterministe. */
export function botFaceFor(id: string): ImageSourcePropType {
  const m = /^bot(\d+)$/.exec(id);
  const n = m ? Number(m[1]) : hash(id);
  return BOT_FACES[n % BOT_FACES.length]!;
}
