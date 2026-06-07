// selfie.ts — Capture d'un avatar (selfie caméra ou photo de la galerie),
// réduit + compressé en data URI JPEG pour pouvoir être transmis aux autres
// téléphones sans alourdir le réseau (≈ quelques Ko).
//
// Jeu en présentiel : voir le visage de chacun sur sa carte aide à savoir qui
// est qui autour de la table. L'image est volontairement petite (carré ~240 px).

import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

const TARGET = 240; // côté du carré (px)
const QUALITY = 0.5; // compression JPEG

/** Réduit/compresse l'image et renvoie un data URI JPEG (ou null si échec). */
async function toDataUri(uri: string): Promise<string | null> {
  try {
    const ctx = ImageManipulator.manipulate(uri);
    ctx.resize({ width: TARGET, height: TARGET });
    const ref = await ctx.renderAsync();
    const out = await ref.saveAsync({ compress: QUALITY, format: SaveFormat.JPEG, base64: true });
    return out.base64 ? `data:image/jpeg;base64,${out.base64}` : (out.uri ?? null);
  } catch {
    return null;
  }
}

/**
 * Ouvre la caméra (selfie, façade avant) et renvoie l'avatar en data URI, ou
 * null (refus de permission / annulation). Recadrage carré activé.
 */
export async function captureSelfie(): Promise<string | null> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) return null;
  const res = await ImagePicker.launchCameraAsync({
    cameraType: ImagePicker.CameraType.front,
    allowsEditing: true,
    aspect: [1, 1],
    quality: 1,
  });
  if (res.canceled || !res.assets?.[0]) return null;
  return toDataUri(res.assets[0].uri);
}

/** Variante galerie (repli si pas de caméra / l'utilisateur préfère une photo). */
export async function pickSelfie(): Promise<string | null> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) return null;
  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 1,
  });
  if (res.canceled || !res.assets?.[0]) return null;
  return toDataUri(res.assets[0].uri);
}
