// Icon.tsx — Wrapper centralisé sur MaterialCommunityIcons.
//
// Toute l'iconographie de l'app passe par ici : glyphes vectoriels monochromes
// teintés (par défaut en or, pour coller à la DA). AUCUN emoji nulle part.

import React from 'react';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { COLORS } from '../theme';

/** Nom d'icône valide MaterialCommunityIcons (typage strict). */
export type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

export interface IconProps {
  name: IconName;
  size?: number;
  /** Couleur du glyphe (défaut : or antique). */
  color?: string;
  style?: React.ComponentProps<typeof MaterialCommunityIcons>['style'];
}

/** Icône vectorielle teintée. Défaut : or, taille 18. */
export function Icon({ name, size = 18, color = COLORS.gold, style }: IconProps): React.JSX.Element {
  return <MaterialCommunityIcons name={name} size={size} color={color} style={style} />;
}
