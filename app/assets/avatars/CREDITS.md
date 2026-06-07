# Visages de bots — provenance

`face_0.jpg` … `face_15.jpg` sont des visages **générés par IA** (StyleGAN, via
thispersondoesnotexist.com). Ils ne représentent **aucune personne réelle** :
libres d'usage, sans droit à l'image ni attribution.

Traitement : recadrés carré + réduits à 240×240, ré-encodés JPEG.

Usage : attribués aux **bots** de façon déterministe par id de siège (`botN` →
`face_(N % 16)`), via `app/src/assets/botFaces.ts`, pour que chaque bot ait un
visage cohérent sur tous les téléphones autour de la table.
