#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DIST_DIR="$ROOT_DIR/dist"

rm -rf "$DIST_DIR"
mkdir -p "$DIST_DIR"

# Production is intentionally built from an allow-by-exclusion copy.
# Internal development tools, SQL/docs, QA login pages and repository metadata
# must never be published to Cloudflare Pages.
rsync -a --delete \
  --exclude '/dist/' \
  --exclude '/.git/' \
  --exclude '/.github/' \
  --exclude '/.gitignore' \
  --exclude '/node_modules/' \
  --exclude '/tests/' \
  --exclude '/playwright-report/' \
  --exclude '/test-results/' \
  --exclude '/package.json' \
  --exclude '/package-lock.json' \
  --exclude '/playwright.config.js' \
  --exclude '/dev/' \
  --exclude '/docs/' \
  --exclude '/scripts/' \
  --exclude '/supabase/' \
  --exclude '/qa-login.html' \
  --exclude '/qa-login.js' \
  --exclude '/qa-login.css' \
  --exclude '/README.md' \
  --exclude '/README.txt' \
  --exclude '/UPLOAD_README.txt' \
  --exclude '/*.sql' \
  --exclude '/*.md' \
  --exclude '/*.txt' \
  --exclude '/assets/world/*.png' \
  --exclude '/assets/garden/*.png' \
  --exclude '/assets/garden/tree_growth/*.png' \
  --exclude '/assets/decorations/*.png' \
  --exclude '/assets/friends/*.png' \
  --exclude '/assets/friends/forest-unicorn/*.png' \
  --exclude '/assets/welcome/*.png' \
  --exclude '/assets/share/living-forest-og.png' \
  --exclude '/assets/login-bg-clear.jpg' \
  "$ROOT_DIR/" "$DIST_DIR/"

# 위 제외 목록은 모두 2026-12-21 기준 운영 화면에서 참조하지 않는 legacy PNG/JPG 입니다.
# 운영에서 쓰는 경량 WebP·SVG 자산(assets/**/*.webp 등)과 pwa/icons, OG 이미지는 그대로 포함합니다.

# ads.txt and robots.txt are the intentional public text files.
cp "$ROOT_DIR/ads.txt" "$DIST_DIR/ads.txt"
cp "$ROOT_DIR/robots.txt" "$DIST_DIR/robots.txt"

# IndexNow key file (crawler ownership proof, Bing/Naver/Yandex crawl notification).
cp "$ROOT_DIR/7120f6a25b31c2fcf1ac50c27bca9f20.txt" "$DIST_DIR/7120f6a25b31c2fcf1ac50c27bca9f20.txt"

# PWA 업데이트 확인용 배포 버전(no-cache). 배포마다 달라져 pwa-update.js가 새 버전을 감지합니다.
BUILD_VERSION="$(date -u +%Y%m%dT%H%M%SZ)-$(printf '%s' "${GITHUB_SHA:-local}" | cut -c1-7)"
printf '{"version":"%s"}\n' "$BUILD_VERSION" > "$DIST_DIR/version.json"

printf 'Built production artifact: %s\n' "$DIST_DIR"
