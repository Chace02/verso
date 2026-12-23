#!/bin/bash
# Puts the website together for Firebase Hosting: the front page at /, the app at /app/
set -e
cd "$(dirname "$0")/.."
rm -rf public && mkdir -p public/app
cp site/index.html site/home.css site/404.html site/*.png public/
cp *.js *.css *.html *.png *.woff2 *.webmanifest *.wasm *.ics public/app/
echo "Built public/ with $(find public -type f | wc -l) files"
