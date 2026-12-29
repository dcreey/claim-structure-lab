#!/bin/sh
# Builds the website into dist/ (Cloudflare build command: sh build.sh, output directory: dist).
# Copies static assets and vendored lab kit scripts, then tools/build-site.mjs generates all pages,
# open data downloads, sitemap.xml and llms.txt from data/claims/.
set -e
rm -rf dist
mkdir -p dist/vendor
cp site/app.js site/compare.js site/analyze.js site/claim-page.js site/prompt-builder.js site/style.css robots.txt _headers dist/
cp site/vendor/ai-copy.js site/vendor/url-state.js dist/vendor/
node tools/build-site.mjs dist
