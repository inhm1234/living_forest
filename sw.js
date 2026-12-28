// 오늘의숲 운영 PWA + 원오브텐 웹 푸시 v0.7 · 새 버전 자동 업데이트 알림 + 안전한 정적 에셋 캐시
// HTML 문서·version.json·API·외부 도메인은 캐시하지 않아 배포 직후 최신 코드를 읽습니다.
// 같은 오리진의 버전 쿼리(?v=) CSS/JS와 /assets/ 정적 파일만 서비스워커 캐시에서 서빙합니다.
const SW_VERSION = "todayforest-sw-2026-12-28-2";
const STATIC_CACHE_PREFIX = "todayforest-static-";
const STATIC_CACHE_NAME = "todayforest-static-2026-12-28-1";
const STATIC_CACHE_MAX_ENTRIES = 220;
const SCOPE_PATH = new URL(self.registration.scope).pathname;
const ASSETS_PATH = SCOPE_PATH + "assets/";
// 검증·디버깅용 누적 카운터 (민감 정보 없음)
const swStats = { cacheHits: 0, cacheMisses: 0, networkFetches: 0, evictions: 0 };

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    // 이전 버전의 정적 에셋 캐시만 정리하고 지금 버전 캐시는 유지합니다.
    try {
      const names = await caches.keys();
      await Promise.all(names.map((name) => (
        name.startsWith(STATIC_CACHE_PREFIX) && name !== STATIC_CACHE_NAME
          ? caches.delete(name)
          : Promise.resolve(false)
      )));
    } catch (error) {
      // 캐시 정리가 실패해도 서비스워커 동작에는 영향이 없습니다.
    }
    await self.clients.claim();
    // 이미 열려 있던 창이 있으면 새 배포가 활성화되었음을 알려 페이지가 업데이트 토스트를 띄웁니다.
    // (첫 설치로 제어권을 처음 얻는 창은 페이지 쪽에서 initialController로 걸러냅니다.)
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    windows.forEach((client) => {
      try {
        client.postMessage({ type: "todayforest:sw-activated", version: SW_VERSION });
      } catch (error) {
        // 알림 전송이 실패해도 서비스워커 동작에는 영향이 없습니다.
      }
    });
  })());
});

self.addEventListener("message", (event) => {
  const payload = event.data && typeof event.data === "object" ? event.data : {};
  if (payload.type === "todayforest:get-sw-version") {
    if (event.source && typeof event.source.postMessage === "function") {
      event.source.postMessage({ type: "todayforest:sw-version", version: SW_VERSION });
    }
    return;
  }
  if (payload.type === "todayforest:skip-waiting") {
    self.skipWaiting();
  }
  if (payload.type === "todayforest:get-sw-stats") {
    if (event.source && typeof event.source.postMessage === "function") {
      event.source.postMessage({ type: "todayforest:sw-stats", version: SW_VERSION, cacheName: STATIC_CACHE_NAME, stats: Object.assign({}, swStats) });
    }
  }
});

/* ---------- 정적 에셋 캐시 (HTML·version.json·API·외부 도메인은 network-only) ---------- */

function isCacheableRequest(url, request) {
  if (request.method !== "GET") return false;
  if (request.mode === "navigate" || request.destination === "document") return false;
  if (request.headers && request.headers.has("range")) return false; // 오디오 구간 요청은 캐시하지 않습니다.
  if (url.origin !== self.location.origin) return false;            // Supabase·GA4·AdSense·AdFit 등 외부 도메인
  var path = url.pathname;
  if (!path.startsWith(SCOPE_PATH)) return false;
  if (path === SCOPE_PATH + "version.json" || path.endsWith("/version.json")) return false;
  if (path === SCOPE_PATH + "sw.js" || path.endsWith("/sw.js")) return false;
  if (/\.html$/i.test(path) || path.endsWith("/")) return false;   // HTML 문서는 항상 네트워크
  // /assets/ 아래의 이미지·오디오·3D 에셋·vendored 파일 (배포마다 파일명이 바뀌는 불변 자산)
  if (path.startsWith(ASSETS_PATH)) return true;
  // 같은 오리진의 버전 쿼리(?v=)가 붙은 CSS·JS만 캐시합니다.
  if (url.searchParams.has("v") && /\.(?:css|js)$/i.test(path)) return true;
  return false;
}

function isVersionedCode(url) {
  return !url.pathname.startsWith(ASSETS_PATH) && url.searchParams.has("v") && /\.(?:css|js)$/i.test(url.pathname);
}

function isCacheableResponse(response) {
  return Boolean(response)
    && response.status === 200
    && response.type === "basic"
    && !response.headers.has("content-range");
}

async function storeAndPrune(cache, request, response) {
  try {
    await cache.put(request, response);
    // 캐시가 무한히 커지지 않도록 오래된 항목부터 정리합니다.
    const keys = await cache.keys();
    if (keys.length > STATIC_CACHE_MAX_ENTRIES) {
      const overflow = keys.slice(0, keys.length - STATIC_CACHE_MAX_ENTRIES);
      swStats.evictions += overflow.length;
      await Promise.all(overflow.map((key) => cache.delete(key)));
    }
  } catch (error) {
    // 저장 공간 부족 등으로 캐시에 못 넣어도 네트워크 응답은 그대로 전달됩니다.
  }
}

// /assets/*: 불변 정적 자산 → cache-first
async function cacheFirst(request) {
  const cache = await caches.open(STATIC_CACHE_NAME);
  const cached = await cache.match(request);
  if (cached) { swStats.cacheHits += 1; return cached; }
  swStats.cacheMisses += 1;
  const response = await fetch(request);
  swStats.networkFetches += 1;
  if (isCacheableResponse(response)) {
    await storeAndPrune(cache, request, response.clone());
  }
  return response;
}

// ?v= 버전 CSS/JS: stale-while-revalidate (캐시를 먼저 주고 뒤에서 최신본으로 갱신)
async function staleWhileRevalidate(event, request) {
  const cache = await caches.open(STATIC_CACHE_NAME);
  const cached = await cache.match(request);
  if (cached) {
    swStats.cacheHits += 1;
    event.waitUntil(fetch(request).then(async (response) => {
      swStats.networkFetches += 1;
      if (isCacheableResponse(response)) await storeAndPrune(cache, request, response.clone());
    }).catch(() => { /* 오프라인이어도 캐시 응답을 유지합니다. */ }));
    return cached;
  }
  swStats.cacheMisses += 1;
  const response = await fetch(request);
  swStats.networkFetches += 1;
  if (isCacheableResponse(response)) {
    event.waitUntil(storeAndPrune(cache, request, response.clone()));
  }
  return response;
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  let url;
  try { url = new URL(request.url); } catch (error) { return; }
  if (!isCacheableRequest(url, request)) return; // respondWith 를 부르지 않아 브라우저 기본 네트워크 처리
  if (isVersionedCode(url)) {
    event.respondWith(staleWhileRevalidate(event, request));
  } else {
    event.respondWith(cacheFirst(request));
  }
});

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data?.json() || {};
  } catch {
    payload = { body: event.data?.text() || "친구가 원오브텐 한 판을 초대했어요." };
  }

  const title = payload.title || "원오브텐 한 판 초대";
  const inviteUrl = payload.url || (payload.inviteId
    ? `./one-of-ten-friend.html?invite=${encodeURIComponent(payload.inviteId)}`
    : "./one-of-ten-friend.html");
  const options = {
    body: payload.body || "친구가 한 판을 기다리고 있어요. 눌러서 확인해 보세요.",
    icon: payload.icon || "./assets/pwa/icon-192.png",
    badge: payload.badge || "./assets/pwa/icon-192.png",
    tag: payload.tag || (payload.inviteId ? `oot-invite-${payload.inviteId}` : "oot-invite"),
    renotify: false,
    requireInteraction: false,
    actions: [{ action: "open_invite", title: "초대장 보기" }],
    data: {
      url: inviteUrl,
      inviteId: payload.inviteId || null,
    },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = new URL(
    event.notification.data?.url || "./one-of-ten-friend.html",
    self.registration.scope
  ).href;

  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });

    const exactWindow = windows.find((client) => client.url === targetUrl);
    if (exactWindow) return exactWindow.focus();

    for (const client of windows) {
      let sameOrigin = false;
      try {
        sameOrigin = new URL(client.url).origin === self.location.origin;
      } catch {
        sameOrigin = false;
      }
      if (!sameOrigin) continue;

      if (typeof client.navigate === "function") {
        try {
          const navigatedClient = await client.navigate(targetUrl);
          return (navigatedClient || client).focus();
        } catch {
          // 기존 창 이동이 거절되면 새 창 열기로 계속 진행합니다.
        }
      }
    }

    const openedWindow = await self.clients.openWindow(targetUrl);
    return openedWindow?.focus?.();
  })());
});
