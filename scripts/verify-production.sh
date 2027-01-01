#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DIST_DIR="$ROOT_DIR/dist"

fail() {
  printf 'VERIFY FAILED: %s\n' "$1" >&2
  exit 1
}

[[ -f "$DIST_DIR/index.html" ]] || fail "dist/index.html is missing"
[[ -f "$DIST_DIR/app.html" ]] || fail "dist/app.html is missing"
[[ -f "$DIST_DIR/ads.txt" ]] || fail "dist/ads.txt is missing"
[[ -f "$DIST_DIR/robots.txt" ]] || fail "dist/robots.txt is missing"

for forbidden in dev docs scripts supabase .github; do
  [[ ! -e "$DIST_DIR/$forbidden" ]] || fail "internal path leaked into dist: $forbidden"
done

for forbidden in qa-login.html qa-login.js qa-login.css README.md README.txt UPLOAD_README.txt; do
  [[ ! -e "$DIST_DIR/$forbidden" ]] || fail "internal file leaked into dist: $forbidden"
done

for forbidden in node_modules tests playwright-report test-results package.json package-lock.json playwright.config.js; do
  [[ ! -e "$DIST_DIR/$forbidden" ]] || fail "test/tooling material leaked into dist: $forbidden"
done

if find "$DIST_DIR" -type f -name '*.sql' -print -quit | grep -q .; then
  fail "SQL file leaked into production artifact"
fi

if find "$DIST_DIR" -maxdepth 1 -type f -name '*.txt' ! -name 'ads.txt' ! -name 'robots.txt' ! -name '7120f6a25b31c2fcf1ac50c27bca9f20.txt' -print -quit | grep -q .; then
  fail "internal root .txt file leaked into production artifact"
fi

# IndexNow key file must ship at the site root with the exact key inside.
[[ -f "$DIST_DIR/7120f6a25b31c2fcf1ac50c27bca9f20.txt" ]] || fail "IndexNow key file is missing"
grep -qx '7120f6a25b31c2fcf1ac50c27bca9f20' "$DIST_DIR/7120f6a25b31c2fcf1ac50c27bca9f20.txt" || fail "IndexNow key file content does not match the key"

# robots.txt must ship as a crawler directive file, never as the landing HTML fallback.
if grep -q '<html' "$DIST_DIR/robots.txt"; then
  fail "dist/robots.txt is HTML, not a robots directive file"
fi
grep -q '^Sitemap: https://todayforest.pages.dev/sitemap.xml' "$DIST_DIR/robots.txt" || fail "robots.txt Sitemap directive is missing"

# Public content pages (2026-12-30) and the custom 404 page must ship in production.
for page in faq.html daily-note-guide.html trees-and-world.html; do
  [[ -f "$DIST_DIR/$page" ]] || fail "public content page is missing: $page"
done
[[ -f "$DIST_DIR/404.html" ]] || fail "custom 404.html is missing"
[[ -f "$DIST_DIR/sitemap.xml" ]] || fail "sitemap.xml is missing"

grep -q 'name="robots" content="noindex' "$DIST_DIR/404.html" || fail "404.html must carry a noindex robots meta"

# Sitemap must list every indexable public URL with a canonical match and must exclude noindex pages.
while read -r page url; do
  grep -q "<loc>${url}</loc>" "$DIST_DIR/sitemap.xml" || fail "sitemap.xml is missing ${url}"
  grep -q "rel=\"canonical\" href=\"${url}\"" "$DIST_DIR/$page" || fail "${page} canonical does not match ${url}"
done <<'EOF'
index.html https://todayforest.pages.dev/
guide.html https://todayforest.pages.dev/guide
whitepaper.html https://todayforest.pages.dev/whitepaper
daily-note-guide.html https://todayforest.pages.dev/daily-note-guide
trees-and-world.html https://todayforest.pages.dev/trees-and-world
faq.html https://todayforest.pages.dev/faq
one-of-ten-guide.html https://todayforest.pages.dev/one-of-ten-guide
updates.html https://todayforest.pages.dev/updates
privacy.html https://todayforest.pages.dev/privacy
EOF
if grep -q '/app' "$DIST_DIR/sitemap.xml"; then
  fail "noindex /app must not be listed in sitemap.xml"
fi

# ?parkPreview=1 미니파크 미리보기(2027-01-01): 별도 체험 페이지 — noindex · sitemap 미포함 · GA4/Supabase 없음.
for parkAsset in park-preview.html park-preview.css park-preview.js assets/park-preview/park-avatar-girl-v7.webp assets/park-preview/park-avatar-boy-v7.webp assets/park-preview/park-avatar-girl-v7-back.webp assets/park-preview/park-avatar-girl-v7-side.webp assets/park-preview/park-avatar-girl-v7-side-walk-a.webp assets/park-preview/park-avatar-girl-v7-side-walk-b.webp assets/park-preview/park-avatar-girl-v7-front-walk-a.webp assets/park-preview/park-avatar-girl-v7-front-walk-b.webp assets/park-preview/park-avatar-girl-v7-back-walk-a.webp assets/park-preview/park-avatar-girl-v7-back-walk-b.webp assets/park-preview/park-avatar-boy-v7-back.webp assets/park-preview/park-avatar-boy-v7-side.webp assets/park-preview/park-avatar-boy-v7-side-walk-a.webp assets/park-preview/park-avatar-boy-v7-side-walk-b.webp assets/park-preview/park-avatar-boy-v7-front-walk-a.webp assets/park-preview/park-avatar-boy-v7-front-walk-b.webp assets/park-preview/park-avatar-boy-v7-back-walk-a.webp assets/park-preview/park-avatar-boy-v7-back-walk-b.webp assets/park-preview/park-avatar-girl-v7-sit.webp assets/park-preview/park-avatar-boy-v7-sit.webp assets/park-preview/swing-branch.webp assets/park-preview/swing-seat.webp assets/park-preview/park-pet-puppy-v2.webp assets/world3d/v1/character_traveler.webp assets/world3d/v1/three.min.js; do
  [[ -f "$DIST_DIR/$parkAsset" ]] || fail "park preview asset is missing: $parkAsset"
done
grep -q 'name="robots" content="noindex, nofollow, noarchive"' "$DIST_DIR/park-preview.html" || fail "park-preview.html must carry a noindex robots meta"
if grep -q '/park-preview' "$DIST_DIR/sitemap.xml"; then
  fail "noindex park-preview must not be listed in sitemap.xml"
fi
grep -q 'park-preview.html' "$DIST_DIR/app.html" || fail "app.html must route ?parkPreview=1 to park-preview.html"
if grep -q 'googletagmanager\|supabase' "$DIST_DIR/park-preview.html"; then
  fail "park-preview.html must not load GA4 or Supabase"
fi
if grep -q 'supabase' "$DIST_DIR/park-preview.js"; then
  fail "park-preview.js must not call Supabase"
fi
python3 - "$DIST_DIR/sitemap.xml" <<'PY'
import sys, xml.etree.ElementTree as ET
ns = {'s': 'http://www.sitemaps.org/schemas/sitemap/0.9'}
root = ET.parse(sys.argv[1]).getroot()
urls = root.findall('s:url', ns)
if not urls:
    raise SystemExit('sitemap.xml has no <url> entries')
for entry in urls:
    loc = entry.findtext('s:loc', namespaces=ns)
    lastmod = entry.findtext('s:lastmod', namespaces=ns)
    if not loc or not loc.startswith('https://todayforest.pages.dev/'):
        raise SystemExit(f'bad sitemap loc: {loc!r}')
    if not lastmod or len(lastmod) != 10:
        raise SystemExit(f'bad sitemap lastmod for {loc}: {lastmod!r}')
PY

if grep -RIl --exclude='*.map' 'forest2026' "$DIST_DIR" | grep -q .; then
  fail "legacy DEV password leaked into production artifact"
fi

# The admin statistics page must not expose the legacy Google Apps Script endpoint/key.
if grep -q 'script.google.com' "$DIST_DIR/admin.js"; then
  fail "legacy admin stats endpoint leaked into admin.js"
fi
if grep -q 'TODAYFOREST_STATS_KEY' "$DIST_DIR/admin.js"; then
  fail "legacy admin stats key leaked into admin.js"
fi

# Syntax-check every shipped JavaScript file.
while IFS= read -r -d '' file; do
  node --check "$file" >/dev/null
 done < <(find "$DIST_DIR" -type f -name '*.js' -print0)

# Validate local src/href references in shipped HTML.
python3 - "$DIST_DIR" <<'PY'
from pathlib import Path
from urllib.parse import urlsplit, unquote
import re, sys

root = Path(sys.argv[1]).resolve()
attr_re = re.compile(r'''(?:src|href)\s*=\s*["']([^"']+)["']''', re.I)
missing = []
for html in root.rglob('*.html'):
    text = html.read_text(encoding='utf-8', errors='ignore')
    for raw in attr_re.findall(text):
        value = raw.strip()
        if not value or value.startswith(('#', 'data:', 'mailto:', 'tel:', 'javascript:')):
            continue
        parts = urlsplit(value)
        if parts.scheme or parts.netloc:
            continue
        path = unquote(parts.path)
        if not path or path == '/':
            continue
        target = (root / path.lstrip('/')) if path.startswith('/') else (html.parent / path)
        # Extensionless application routes can be handled by the host.
        if not target.exists() and Path(path).suffix:
            missing.append((html.relative_to(root), value))

if missing:
    for src, ref in missing[:50]:
        print(f'MISSING LOCAL REF: {src} -> {ref}', file=sys.stderr)
    raise SystemExit(1)
PY

# 모두의 숲 3D 빌보드(1단계 ?world3d=1 숨김 모드) 번들이 배포 산출물에 함께 실렸는지 확인합니다.
for f in world3d-boot.js forest-world-3d.js forest-world-3d-anchors.js forest-world-3d.css assets/world3d/v1/three.min.js assets/world3d/v2/tree_01.webp assets/world3d/v2/tree_14.webp assets/world3d/v2/tree_meta.json; do
  [[ -f "$DIST_DIR/$f" ]] || fail "world3d bundle missing: $f"
done

# ?parkPreview=1 미니파크가 재활용하는 수채화 가구 10종과 여행자 캐릭터가 함께 실렸는지 확인합니다.
for f in assets/world3d/v1/character_traveler.webp assets/decorations/shop-pinecone-candle-wc.webp assets/decorations/shop-watering-can-wc.webp assets/decorations/shop-bird-bath-wc.webp assets/decorations/shop-swing-bench-wc.webp assets/decorations/shop-birch-tea-table-wc.webp assets/decorations/shop-straw-parasol-wc.webp assets/decorations/shop-rope-hammock-wc.webp assets/decorations/shop-moss-arch-gate-wc.webp assets/decorations/shop-pond-bridge-wc.webp assets/decorations/shop-glass-greenhouse-wc.webp; do
  [[ -f "$DIST_DIR/$f" ]] || fail "park preview source asset missing: $f"
done

printf 'Production artifact verification passed.\n'

# Browser error monitoring must ship on core pages with privacy-first settings.
[[ -f "$DIST_DIR/todayforest-error-monitor.js" ]] || fail "error monitor bootstrap is missing"
for page in index.html app.html one-of-ten.html one-of-ten-friend.html admin.html; do
  grep -q 'todayforest-error-monitor.js' "$DIST_DIR/$page" || fail "error monitor missing from $page"
done

grep -q 'sendDefaultPii: false' "$DIST_DIR/todayforest-error-monitor.js" || fail "Sentry PII safeguard is missing"
grep -q 'maxBreadcrumbs: 0' "$DIST_DIR/todayforest-error-monitor.js" || fail "Sentry breadcrumb safeguard is missing"
grep -q 'tracesSampleRate: 0' "$DIST_DIR/todayforest-error-monitor.js" || fail "Sentry tracing safeguard is missing"
grep -q 'replaysSessionSampleRate: 0' "$DIST_DIR/todayforest-error-monitor.js" || fail "Sentry replay safeguard is missing"
