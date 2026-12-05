#!/bin/zsh
# Tukar semua gambar (HEIC/JPG/PNG) kepada JPG 1600px untuk paparan laju
SRC="../Gambar"; OUT="public/media/photos"
setopt null_glob
for d in "$SRC"/*/; do
  name=$(basename "$d" | sed -E 's/^[0-9]+\. //' | tr 'A-Z' 'a-z' | sed -E 's/[^a-z0-9]+/-/g; s/^-|-$//g' | cut -c1-30)
  mkdir -p "$OUT/$name"; i=0
  for f in "$d"*; do
    case "${f:l}" in *.jpg|*.jpeg|*.heic|*.png) ;; *) continue;; esac
    i=$((i+1)); o="$OUT/$name/$(printf %03d $i).jpg"
    [ -f "$o" ] || sips -s format jpeg -s formatOptions 78 -Z 1600 "$f" --out "$o" >/dev/null 2>&1
  done
  echo "$name $i"
done
echo DONE
