#!/usr/bin/env bash
# Optimise les cartes du jeu (data/, ~3-4Mo/PNG) en WebP ~700px (~50-300Ko)
# pour le bundle de l'app Expo. Sortie : app/assets/cards/.
# Necessite : sips (macOS) + cwebp (brew install webp).
set -eo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PERS="$ROOT/data/Cartes/Cartes Personnages"
FACT="$ROOT/data/Cartes/Cartes Factions"
ILL="$ROOT/data/Illustrations"
OUT="$ROOT/app/assets/cards"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

mkdir -p "$OUT/personnages" "$OUT/factions" "$OUT/ui"

# conv <png_in> <webp_out> <maxpx> <quality>
conv() {
  if [ ! -f "$1" ]; then echo "  MANQUANT: $1"; return 0; fi
  sips -Z "$3" "$1" --out "$TMP/r.png" >/dev/null 2>&1
  cwebp -quiet -q "$4" -alpha_q 90 "$TMP/r.png" -o "$2"
  echo "  $(basename "$2") ($(du -h "$2" | cut -f1))"
}

echo "== Personnages =="
# Format : <chemin relatif a PERS>|<characterId>
while IFS='|' read -r src id; do
  [ -z "$id" ] && continue
  conv "$PERS/$src" "$OUT/personnages/$id.webp" 700 80
done <<'LIST'
jour/cannonière.png|canonniere
jour/chazrmeurrr 4.png|charmeur
jour/cuistot.png|cuistot
jour/flibustier 2.png|flibustier
jour/gouverneur.png|gouverneur
jour/medecin 3.png|medecin
nuit/cache sang.png|cache_sang
nuit/oracle.png|oracle
nuit/singe.png|singe
nuit/sirene.png|sirene
nuit/sorciere vaudou.png|sorciere
nuit/voleuse.png|voleuse
passifs/amiral.png|amiral
passifs/ange gardien.png|ange_gardien
passifs/banquier.png|banquier
passifs/cartographe.png|cartographe
passifs/croque mort.png|croque_mort
passifs/demoiselle.png|demoiselle
passifs/gardien de l'ancre.png|gardien_ancre
passifs/maitre de la poudre.png|maitre_poudre
passifs/marchand.png|marchand
passifs/mendiante.png|mendiante
passifs/moine.png|moine
passifs/navigateur.png|navigateur
passifs/pirate vengeur.png|pirate_vengeur
LIST

echo "== Factions =="
conv "$FACT/faction pirate.png" "$OUT/factions/PIRATE.webp" 800 80
conv "$FACT/faction nobles.png" "$OUT/factions/NOBLE.webp" 800 80
conv "$FACT/faction ecume.png" "$OUT/factions/ECUME.webp" 800 80

echo "== UI (dos de carte, accents) =="
conv "$FACT/verso cartes faction.png" "$OUT/ui/back.webp" 700 80
conv "$ILL/Plateaux/piece or.png" "$OUT/ui/coin.webp" 96 90
conv "$ILL/Pictogrammes/ancre détourée.png" "$OUT/ui/anchor.webp" 256 90

echo ""
echo "Total app/assets/cards : $(du -sh "$OUT" | cut -f1)"
ls "$OUT/personnages" | wc -l | xargs echo "Cartes persos generees :"
