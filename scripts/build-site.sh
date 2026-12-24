#!/usr/bin/env bash
# Yayınlanacak siteyi _site klasörüne hazırlar (.github/workflows/pages.yml çağırır).
# Kod, içeriğinden üretilen sürüm adıyla kendi klasörüne konur: tarayıcıda eski ve yeni dosyalar karışmaz,
# değişmeyen sürüm de cihazdaki önbellekten açılır (canlı veri yayınları kodu yeniden indirtmez).
set -euo pipefail
cd "$(dirname "$0")/.."
OUT="${1:-_site}"
V=$(cat index.html styles.css sw.js js/*.js | sha256sum | cut -c1-10)

rm -rf "$OUT"
mkdir -p "$OUT/data"
cp -r manifest.webmanifest assets "$OUT/"
cp -r js "$OUT/js-$V"
cp styles.css "$OUT/styles-$V.css"
for f in index.html sw.js; do
  sed -E "s#js/([a-z-]+\.js)\?v=__V__#js-$V/\1#g; s#styles\.css\?v=__V__#styles-$V.css#g; s#__V__#$V#g" "$f" > "$OUT/$f"
done
# Yalnızca tarayıcının okuduğu veriler yayınlanır
for p in now.bin now.json places.json ukmo.bin radar; do
  if [ -e "data/$p" ]; then cp -r "data/$p" "$OUT/data/"; fi
done
touch "$OUT/.nojekyll"
echo "Site hazır: sürüm $V, $(du -sh "$OUT" | cut -f1)"
