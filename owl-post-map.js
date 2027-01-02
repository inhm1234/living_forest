/* TODAYFOREST OWL POST MAP & AUTO-ZOOM FOREST PATH (v13 · 2027-01-02)
 *
 * 기존 /app 편지 보내기·보낸 편지함 안에서 바로 동작합니다:
 * - 실제 OpenStreetMap 지도(Leaflet 지연 로드 · 수채화 톤 필터) ↔ 수채화 SVG 지도 전환
 * - 두 발 동물(육지 길·항구 연락선 환승) vs 날개 동물(하늘길) 경로 + 이동 발자국(🌰·🪶·🍃)
 * - 남은 거리 <= 2km → 이웃 숲 오솔길 근접 뷰 + 도착 예고(작은 발소리/날갯짓)
 * - 100% 도착 → 실제 친구 정원 우체통 배달
 */
(function () {
  "use strict";

  const REGION_KEY = "todayforest_owl_regions_v1";
  const CLOSE_THRESHOLD_KM = 2;

  const REGIONS = [
    { id: "seoul", label: "서울", full: "서울", x: 162, y: 112, ldx: 16, ldy: -9, lat: 37.5665, lon: 126.978 },
    { id: "siheung", label: "시흥", full: "경기 시흥", x: 148, y: 136, ldx: 10, ldy: 16, lat: 37.38, lon: 126.803 },
    { id: "incheon", label: "인천", full: "인천", x: 126, y: 120, ldx: -20, ldy: -8, lat: 37.4563, lon: 126.7052 },
    { id: "chuncheon", label: "춘천", full: "강원 춘천", x: 214, y: 88, ldx: 0, ldy: -10, lat: 37.8813, lon: 127.7298 },
    { id: "gangneung", label: "강릉", full: "강원 강릉", x: 276, y: 104, ldx: 0, ldy: -10, lat: 37.7519, lon: 128.8761 },
    { id: "cheongju", label: "청주", full: "충북 청주", x: 192, y: 186, ldx: 0, ldy: -10, lat: 36.6424, lon: 127.489 },
    { id: "daejeon", label: "대전", full: "대전", x: 176, y: 218, ldx: -20, ldy: 4, lat: 36.3504, lon: 127.3845 },
    { id: "andong", label: "안동", full: "경북 안동", x: 266, y: 196, ldx: 0, ldy: -10, lat: 36.5684, lon: 128.7294 },
    { id: "jeonju", label: "전주", full: "전북 전주", x: 158, y: 268, ldx: -22, ldy: 4, lat: 35.8242, lon: 127.148 },
    { id: "daegu", label: "대구", full: "대구", x: 262, y: 256, ldx: 0, ldy: -10, lat: 35.8714, lon: 128.6014 },
    { id: "ulsan", label: "울산", full: "울산", x: 300, y: 274, ldx: 18, ldy: -4, lat: 35.5384, lon: 129.3114 },
    { id: "gwangju", label: "광주", full: "광주", x: 136, y: 322, ldx: -20, ldy: 4, lat: 35.1595, lon: 126.8526 },
    { id: "busan", label: "부산", full: "부산", x: 282, y: 312, ldx: 16, ldy: 12, lat: 35.1796, lon: 129.0756 },
    { id: "yeosu", label: "여수", full: "전남 여수", x: 182, y: 350, ldx: 0, ldy: 16, lat: 34.7604, lon: 127.6622 },
    { id: "jeju", label: "제주", full: "제주", x: 144, y: 432, ldx: 0, ldy: -14, lat: 33.4996, lon: 126.5312 },
    { id: "ulleung", label: "울릉", full: "울릉도", x: 368, y: 186, ldx: 0, ldy: -14, lat: 37.4844, lon: 130.9057 },
  ];

  // 거리 ÷ 동물 속도(km/h)
  const CARRIERS = {
    bird: { name: "작은 새", mode: "fly", speedKmh: 60, emoji: "🐦", src: "assets/visitors/forest-bird-idle.svg", trace: "🪶" },
    owl: { name: "부엉이", mode: "fly", speedKmh: 60, emoji: "🦉", src: "assets/visitors/forest-owl-idle.svg", trace: "🪶" },
    rabbit: { name: "토끼", mode: "walk", speedKmh: 30, emoji: "🐇", src: "assets/visitors/forest-rabbit-idle.svg", trace: "🍃" },
    fox: { name: "아기 여우", mode: "walk", speedKmh: 30, emoji: "🦊", src: "assets/visitors/forest-fox-idle.svg", trace: "🍂" },
    squirrel: { name: "다람쥐", mode: "walk", speedKmh: 20, emoji: "🐿️", src: "assets/visitors/forest-squirrel-ground-idle.svg", trace: "🌰" },
    raccoon: { name: "너구리", mode: "walk", speedKmh: 20, emoji: "🦝", src: "assets/visitors/forest-raccoon-idle.svg", trace: "🍂" },
    hedgehog: { name: "고슴도치", mode: "walk", speedKmh: 10, emoji: "🦔", src: "assets/visitors/forest-hedgehog-idle.svg", trace: "🍂" },
    mole: { name: "두더지", mode: "walk", speedKmh: 10, emoji: "🐾", src: "assets/visitors/forest-mole-idle.svg", trace: "🌿" },
    unicorn: { name: "숲 유니콘", mode: "fly", speedKmh: 80, emoji: "🦄", src: "assets/friends/forest-unicorn-idle.webp", trace: "✨" },
  };

  const REGION_MAP = Object.fromEntries(REGIONS.map((r) => [r.id, r]));

  function loadRegions() {
    try {
      const parsed = JSON.parse(localStorage.getItem(REGION_KEY) || "{}");
      return {
        homeId: parsed.homeId && REGION_MAP[parsed.homeId] ? parsed.homeId : "siheung",
        friends: parsed.friends && typeof parsed.friends === "object" ? parsed.friends : {},
      };
    } catch {
      return { homeId: "siheung", friends: {} };
    }
  }

  function saveRegions(data) {
    try {
      localStorage.setItem(REGION_KEY, JSON.stringify(data));
    } catch {}
  }

  function haversineKm(a, b) {
    const R = 6371;
    const dLat = ((b.lat - a.lat) * Math.PI) / 180;
    const dLon = ((b.lon - a.lon) * Math.PI) / 180;
    const lat1 = (a.lat * Math.PI) / 180;
    const lat2 = (b.lat * Math.PI) / 180;
    const s = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
    return Math.round(R * 2 * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s)));
  }

  function buildClosePathPoint(t) {
    // 이웃 숲 오솔길 곡선 (왼쪽 내 우체통 → 오른쪽 친구 우체통)
    const p0 = { x: 80, y: 294 };
    const p1 = { x: 210, y: 238 };
    const p2 = { x: 340, y: 294 };
    return quadPoint(p0, p1, p2, Math.max(0, Math.min(1, t)));
  }

  function formatApproxDistance(km) {
    if (km < 1) {
      const m = Math.max(20, Math.round((km * 1000) / 10) * 10);
      return `약 ${m}m`;
    }
    return `약 ${km.toFixed(km < 10 ? 1 : 0)}km`;
  }

  function estimateDeliveryHours(fromId, toId, kind, customKm) {
    const carrier = CARRIERS[kind] || CARRIERS.owl;
    if (typeof customKm === "number" && customKm > 0) {
      const hours = Math.max(0.05, Math.round((customKm / carrier.speedKmh) * 100) / 100);
      return { km: customKm, hours };
    }
    const from = REGION_MAP[fromId] || REGION_MAP.siheung;
    const to = REGION_MAP[toId] || REGION_MAP.busan;
    const km = from.id === to.id ? 0.12 : Math.max(12, haversineKm(from, to));
    return { km, hours: Math.max(0.05, Math.round((km / carrier.speedKmh) * 10) / 10) };
  }

  function skyArea(x, y) {
    if (y > 382) return "남해 바다 위를";
    if (x > 330) return "동해 바다 위를";
    if (y < 160 && x < 195) return "경기·수도권 하늘을";
    if (y < 160) return "강원 숲길을";
    if (y < 238 && x < 225) return "충청도 언덕을";
    if (y < 238) return "경북 산맥을";
    if (x < 210) return "전라도 들녘을";
    return "경남 하늘을";
  }

  function buildCurve(from, to, mode) {
    const mx = (from.x + to.x) / 2;
    const my = (from.y + to.y) / 2;
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dist = Math.hypot(dx, dy) || 1;
    const arc = mode === "fly" ? -Math.min(72, dist * 0.34) : Math.min(24, dist * 0.12) * (dx >= 0 ? -1 : 1);
    const cx = mx + (mode === "walk" ? (-dy / dist) * arc : 0);
    const cy = my + (mode === "walk" ? (dx / dist) * arc : arc);
    return { cx, cy, d: `M ${from.x} ${from.y} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${to.x} ${to.y}` };
  }

  // 실제 내륙 도로 거점 그래프 (두 발 동물이 바다/산맥을 직선으로 뚫지 않게 연결)
  const LAND_EDGES = {
    seoul: ["incheon", "siheung", "chuncheon", "cheongju"],
    incheon: ["seoul", "siheung"],
    siheung: ["incheon", "seoul", "cheongju", "daejeon"],
    chuncheon: ["seoul", "gangneung", "andong"],
    gangneung: ["chuncheon", "andong", "ulsan"],
    cheongju: ["seoul", "siheung", "daejeon", "andong"],
    daejeon: ["siheung", "cheongju", "jeonju", "daegu"],
    andong: ["chuncheon", "gangneung", "cheongju", "daegu"],
    jeonju: ["daejeon", "gwangju", "daegu"],
    daegu: ["daejeon", "andong", "jeonju", "ulsan", "busan"],
    ulsan: ["gangneung", "daegu", "busan"],
    gwangju: ["jeonju", "yeosu"],
    yeosu: ["gwangju", "busan"],
    busan: ["daegu", "ulsan", "yeosu"],
  };

  const FERRY_PORT = {
    jeju: "yeosu",
    ulleung: "gangneung",
  };

  function shortestLandPath(startId, endId) {
    if (startId === endId) return [startId];
    const queue = [[startId]];
    const seen = new Set([startId]);
    while (queue.length) {
      const path = queue.shift();
      const last = path[path.length - 1];
      for (const next of LAND_EDGES[last] || []) {
        if (next === endId) return [...path, next];
        if (!seen.has(next)) {
          seen.add(next);
          queue.push([...path, next]);
        }
      }
    }
    return [startId, endId];
  }

  const ROAD_WAYPOINTS = {
    "seoul|daejeon": [
      { lat: 37.2636, lon: 127.0286, x: 158, y: 174 }, // 수원
      { lat: 36.8151, lon: 127.1139, x: 162, y: 208 }, // 천안
    ],
    "siheung|daejeon": [
      { lat: 37.1995, lon: 126.8312, x: 147, y: 180 }, // 화성
      { lat: 36.8151, lon: 127.1139, x: 162, y: 208 }, // 천안
    ],
    "daejeon|daegu": [
      { lat: 36.1195, lon: 128.3446, x: 238, y: 256 }, // 구미
    ],
    "daegu|busan": [
      { lat: 35.4900, lon: 128.7480, x: 266, y: 298 }, // 밀양
    ],
    "seoul|gangneung": [
      { lat: 37.3422, lon: 127.9202, x: 222, y: 156 }, // 원주
      { lat: 37.3705, lon: 128.3902, x: 254, y: 154 }, // 평창
    ],
    "chuncheon|gangneung": [
      { lat: 37.6970, lon: 128.2040, x: 242, y: 126 }, // 홍천·인제
    ],
    "jeonju|gwangju": [
      { lat: 35.5665, lon: 126.8560, x: 152, y: 312 }, // 정읍
    ],
    "gwangju|yeosu": [
      { lat: 34.9507, lon: 127.4872, x: 182, y: 356 }, // 순천
    ],
  };

  function getEdgeWaypoints(a, b) {
    const k1 = `${a.id}|${b.id}`;
    const k2 = `${b.id}|${a.id}`;
    if (ROAD_WAYPOINTS[k1]) return ROAD_WAYPOINTS[k1];
    if (ROAD_WAYPOINTS[k2]) return [...ROAD_WAYPOINTS[k2]].reverse();
    return [];
  }

  function buildLandRoute(from, to) {
    const startIsland = FERRY_PORT[from.id];
    const endIsland = FERRY_PORT[to.id];
    const mainlandStart = startIsland || from.id;
    const mainlandEnd = endIsland || to.id;
    const midIds = shortestLandPath(mainlandStart, mainlandEnd);
    const ids = [
      ...(startIsland ? [from.id] : []),
      ...midIds,
      ...(endIsland ? [to.id] : []),
    ];
    const rawPts = ids.map((id) => REGION_MAP[id]).filter(Boolean);
    const pts = [];
    for (let i = 0; i < rawPts.length; i++) {
      pts.push(rawPts[i]);
      if (i < rawPts.length - 1) {
        const wps = getEdgeWaypoints(rawPts[i], rawPts[i + 1]);
        wps.forEach((wp) => pts.push({ ...wp, label: rawPts[i].label, id: `_wp_${rawPts[i].id}_${rawPts[i + 1].id}` }));
      }
    }
    const segments = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const isFerry = Boolean(FERRY_PORT[a.id] || FERRY_PORT[b.id]);
      const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      segments.push({ a, b, isFerry, len });
    }
    const totalLen = segments.reduce((s, seg) => s + seg.len, 0) || 1;
    const landD = segments
      .filter((s) => !s.isFerry)
      .map((s) => `M ${s.a.x} ${s.a.y} L ${s.b.x} ${s.b.y}`)
      .join(" ");
    const ferryD = segments
      .filter((s) => s.isFerry)
      .map((s) => `M ${s.a.x} ${s.a.y} L ${s.b.x} ${s.b.y}`)
      .join(" ");
    const fullD = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
    return { pts, ids, segments, totalLen, landD, ferryD, fullD };
  }

  function pointAlongLandRoute(route, t) {
    const target = Math.max(0, Math.min(1, t)) * route.totalLen;
    let acc = 0;
    for (const seg of route.segments) {
      if (acc + seg.len >= target) {
        const localT = (target - acc) / seg.len;
        return {
          x: seg.a.x + (seg.b.x - seg.a.x) * localT,
          y: seg.a.y + (seg.b.y - seg.a.y) * localT,
          fromLabel: seg.a.label,
          toLabel: seg.b.label,
          isFerry: seg.isFerry,
          dx: seg.b.x - seg.a.x,
        };
      }
      acc += seg.len;
    }
    const last = route.segments[route.segments.length - 1];
    return {
      x: last ? last.b.x : 148,
      y: last ? last.b.y : 136,
      fromLabel: last ? last.a.label : "",
      toLabel: last ? last.b.label : "",
      isFerry: Boolean(last && last.isFerry),
      dx: last ? last.b.x - last.a.x : 1,
    };
  }

  function quadPoint(p0, p1, p2, t) {
    const mt = 1 - t;
    return {
      x: mt * mt * p0.x + 2 * mt * t * p1.x + t * t * p2.x,
      y: mt * mt * p0.y + 2 * mt * t * p1.y + t * t * p2.y,
    };
  }

  const MAP_STYLE_KEY = "todayforest_owl_map_style_v1";
  let leafletLoadPromise = null;
  let leafletMap = null;
  let leafletLayerGroup = null;

  function loadLeafletOnce() {
    if (window.L && typeof window.L.map === "function") return Promise.resolve(window.L);
    if (leafletLoadPromise) return leafletLoadPromise;
    leafletLoadPromise = new Promise((resolve, reject) => {
      if (!document.getElementById("owlLeafletCss")) {
        const link = document.createElement("link");
        link.id = "owlLeafletCss";
        link.rel = "stylesheet";
        link.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
        document.head.appendChild(link);
      }
      const script = document.createElement("script");
      script.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
      script.async = true;
      script.onload = () => (window.L ? resolve(window.L) : reject(new Error("Leaflet missing")));
      script.onerror = () => reject(new Error("Leaflet load failed"));
      document.head.appendChild(script);
    });
    return leafletLoadPromise;
  }

  function loadMapStyle() {
    try {
      return localStorage.getItem(MAP_STYLE_KEY) === "svg" ? "svg" : "osm";
    } catch {
      return "osm";
    }
  }

  function saveMapStyle(style) {
    try {
      localStorage.setItem(MAP_STYLE_KEY, style === "svg" ? "svg" : "osm");
    } catch {}
  }

  function buildGeoSkyPoints(from, to, steps = 28) {
    const midLat = (from.lat + to.lat) / 2;
    const midLon = (from.lon + to.lon) / 2 + (to.lon >= from.lon ? 0.35 : -0.35);
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const mt = 1 - t;
      pts.push([
        mt * mt * from.lat + 2 * mt * t * (midLat + 0.18) + t * t * to.lat,
        mt * mt * from.lon + 2 * mt * t * midLon + t * t * to.lon,
      ]);
    }
    return pts;
  }

  let mapBackdrop = null;
  let arrivalBackdrop = null;

  function ensureMapModal() {
    if (mapBackdrop) return mapBackdrop;
    mapBackdrop = document.createElement("div");
    mapBackdrop.className = "owl-map-backdrop hidden";
    mapBackdrop.innerHTML = `
      <div class="owl-map-dialog" role="dialog" aria-modal="true" aria-label="편지 이동 지도">
        <div class="owl-map-head">
          <h3 id="owlMapTitle">🦉 편지가 가는 길</h3>
          <button type="button" class="owl-map-close" id="owlMapClose" aria-label="닫기">×</button>
        </div>
        <div class="owl-map-stage" id="owlMapStage">
          <div class="owl-zoom-badge" id="owlZoomBadge">전국 지도</div>
          <button type="button" class="owl-map-style-btn" id="owlMapStyleBtn" aria-label="지도 스타일 전환">수채화 지도</button>
          <div id="owlLeafletMap" class="owl-leaflet-map hidden" aria-label="실제 우리나라 수채화 지도"></div>
          <svg id="owlKoreaSvg" viewBox="0 0 420 480" aria-label="수채화 우리나라 지도">
            <defs>
              <linearGradient id="owlLandGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#c6dfc0" />
                <stop offset="50%" stop-color="#b4d5ae" />
                <stop offset="100%" stop-color="#d2dfb7" />
              </linearGradient>
              <filter id="owlShadow" x="-10%" y="-10%" width="125%" height="125%">
                <feDropShadow dx="0" dy="5" stdDeviation="5" flood-color="#537c7a" flood-opacity="0.22" />
              </filter>
            </defs>
            <g filter="url(#owlShadow)">
              <path d="M168 48 L184 54 L208 48 L228 46 L246 42 L262 58 L272 82 L286 106 L302 128 L314 156 L320 186 L318 214 L326 228 L319 250 L318 276 L310 302 L298 320 L282 328 L266 336 L248 344 L232 342 L218 354 L204 356 L190 364 L172 368 L156 364 L140 374 L122 372 L114 356 L118 338 L108 322 L114 300 L122 284 L124 264 L116 248 L102 238 L92 222 L88 206 L104 196 L118 190 L114 172 L120 156 L116 140 L108 128 L120 116 L132 104 L138 88 L146 72 L156 56 Z" fill="url(#owlLandGrad)" stroke="#82a882" stroke-width="2" stroke-linejoin="round" />
              <path d="M108 430 C122 418 158 416 174 424 C186 430 184 444 166 450 C146 456 116 452 106 442 C100 436 102 434 108 430 Z" fill="url(#owlLandGrad)" stroke="#82a882" stroke-width="1.8" />
              <circle cx="368" cy="186" r="8.5" fill="url(#owlLandGrad)" stroke="#82a882" stroke-width="1.6" />
              <circle cx="394" cy="196" r="2.6" fill="#9bc298" />
            </g>
            <path id="owlRouteBase" class="owl-route-base" d="" />
            <path id="owlRouteFerry" class="owl-route-ferry" d="" />
            <path id="owlRouteProg" class="owl-route-prog" d="" />
            <g id="owlTraceLayer"></g>
            <g id="owlRegionLayer"></g>
          </svg>
          <svg id="owlPathSvg" class="owl-path-svg hidden" viewBox="0 0 420 480" aria-label="이웃 숲 오솔길 근접 뷰">
            <defs>
              <linearGradient id="owlPathSky" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#cfe8f4" />
                <stop offset="56%" stop-color="#eef4dc" />
                <stop offset="100%" stop-color="#cde2be" />
              </linearGradient>
              <linearGradient id="owlPathGround" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#b7d5a8" />
                <stop offset="100%" stop-color="#96ba87" />
              </linearGradient>
              <radialGradient id="owlLampGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stop-color="#ffe89c" stop-opacity="0.85" />
                <stop offset="100%" stop-color="#ffe89c" stop-opacity="0" />
              </radialGradient>
            </defs>
            <rect width="420" height="480" fill="url(#owlPathSky)" />
            <!-- Soft clouds & hills -->
            <ellipse cx="92" cy="92" rx="44" ry="18" fill="#ffffff" fill-opacity="0.68" />
            <ellipse cx="122" cy="88" rx="30" ry="16" fill="#ffffff" fill-opacity="0.72" />
            <ellipse cx="326" cy="116" rx="52" ry="18" fill="#ffffff" fill-opacity="0.6" />
            <path d="M0 250 Q96 196 208 232 T420 220 L420 480 L0 480 Z" fill="#a8cca0" />
            <path d="M0 288 Q128 248 250 286 T420 270 L420 480 L0 480 Z" fill="url(#owlPathGround)" />
            <!-- Distant watercolor trees -->
            <g opacity="0.88">
              <rect x="46" y="196" width="9" height="44" rx="4" fill="#8b6c52" />
              <circle cx="50" cy="182" r="30" fill="#77a772" />
              <circle cx="34" cy="196" r="20" fill="#88b87f" />
              <rect x="164" y="182" width="10" height="48" rx="4" fill="#8b6c52" />
              <circle cx="169" cy="166" r="33" fill="#6f9e6c" />
              <circle cx="188" cy="182" r="22" fill="#83b37d" />
              <rect x="266" y="188" width="9" height="44" rx="4" fill="#8b6c52" />
              <circle cx="270" cy="172" r="28" fill="#7baa75" />
              <rect x="358" y="180" width="12" height="58" rx="5" fill="#7d6048" />
              <circle cx="364" cy="162" r="36" fill="#6a9868" />
              <circle cx="342" cy="178" r="24" fill="#7dae78" />
            </g>
            <!-- Winding stone forest path -->
            <path d="M24 316 Q116 254 210 266 T396 316" fill="none" stroke="#e4d6ba" stroke-width="58" stroke-linecap="round" />
            <path d="M24 316 Q116 254 210 266 T396 316" fill="none" stroke="#f0e6cf" stroke-width="44" stroke-linecap="round" />
            <path id="owlPathGuide" d="M80 294 Q210 238 340 294" fill="none" stroke="#c89265" stroke-width="3" stroke-dasharray="6 8" stroke-linecap="round" opacity="0.65" />
            <!-- Warm stepping stones -->
            <g fill="#dfd0b2" opacity="0.9">
              <ellipse cx="122" cy="284" rx="14" ry="7" />
              <ellipse cx="172" cy="272" rx="13" ry="6.5" />
              <ellipse cx="222" cy="268" rx="15" ry="7" />
              <ellipse cx="272" cy="276" rx="14" ry="6.5" />
              <ellipse cx="312" cy="292" rx="12" ry="6" />
            </g>
            <!-- Warm forest lamp -->
            <circle cx="210" cy="212" r="34" fill="url(#owlLampGlow)" />
            <rect x="207" y="216" width="6" height="44" rx="2" fill="#5e5245" />
            <rect x="201" y="202" width="18" height="18" rx="4" fill="#ffdf8e" stroke="#6d5840" stroke-width="2" />
            <!-- Left mailbox: 내 숲 -->
            <g id="owlMailboxHome" transform="translate(62, 268)">
              <rect x="14" y="24" width="7" height="32" rx="2" fill="#7a5b43" />
              <rect x="2" y="10" width="32" height="20" rx="6" fill="#d98762" stroke="#8f4c2f" stroke-width="2" />
              <path d="M12 20 L24 20" stroke="#fff3d6" stroke-width="2.4" stroke-linecap="round" />
            </g>
            <text class="owl-path-label" x="78" y="346" id="owlPathHomeLabel">내 숲</text>
            <!-- Right mailbox: 친구 숲 (100% 도착 시 뚜껑 열림 + 편지 쏙 + 깃발 올라감!) -->
            <g id="owlMailboxDest" class="owl-dest-mailbox" transform="translate(322, 268)">
              <rect x="14" y="24" width="7" height="32" rx="2" fill="#7a5b43" />
              <g id="owlDestFlag" class="owl-dest-flag">
                <path d="M27 12 L27 2 L35 6 L27 9" fill="#e56b55" />
              </g>
              <rect x="2" y="10" width="32" height="20" rx="6" fill="#5c9376" stroke="#315843" stroke-width="2" />
              <g id="owlDestLid" class="owl-dest-lid">
                <path d="M2 14 Q2 6 10 6 L26 6 Q34 6 34 14 Z" fill="#69a585" stroke="#315843" stroke-width="1.8" />
              </g>
              <path d="M12 20 L24 20" stroke="#edf9f0" stroke-width="2.4" stroke-linecap="round" />
              <g id="owlDropEnv" class="owl-drop-env" aria-hidden="true">
                <rect x="9" y="-12" width="18" height="12" rx="2" fill="#fff5da" stroke="#b98e55" stroke-width="1.4" />
                <path d="M9 -12 L18 -5 L27 -12" fill="none" stroke="#c89265" stroke-width="1.3" />
                <circle cx="18" cy="-5" r="2" fill="#d95b4e" />
              </g>
              <g id="owlArrivalFx" class="owl-arrival-fx" aria-hidden="true">
                <text x="-8" y="-2" font-size="13">✨</text>
                <text x="34" y="-8" font-size="12">🪶</text>
                <text x="16" y="-24" font-size="14">💛</text>
              </g>
            </g>
            <text class="owl-path-label" x="340" y="346" id="owlPathDestLabel">친구 숲</text>
            <!-- Cozy grass tufts & wild flowers -->
            <g fill="#6d9c67" opacity="0.8">
              <circle cx="48" cy="368" r="14" />
              <circle cx="64" cy="374" r="11" />
              <circle cx="366" cy="376" r="15" />
              <circle cx="348" cy="382" r="11" />
            </g>
            <g>
              <circle cx="136" cy="362" r="4" fill="#fff2cf" />
              <circle cx="148" cy="374" r="3.5" fill="#f7b7c2" />
              <circle cx="286" cy="368" r="4" fill="#fff2cf" />
              <circle cx="272" cy="380" r="3.5" fill="#f7c89b" />
            </g>
            <text class="owl-path-caption" x="210" y="428" id="owlPathCaption">정확한 동·호수 대신 숲 오솔길로 보여 드려요</text>
          </svg>
          <div id="owlCarrierHost"></div>
        </div>
        <div class="owl-map-foot">
          <div class="owl-flight-hero" id="owlFlightHero">
            <img class="owl-flight-gif" src="assets/visitors/flappy-mail-bird.webp" alt="편지를 물고 날아가는 새 애니메이션" width="112" height="64" />
            <div class="owl-flight-copy">
              <div class="owl-arrival-whisper hidden" id="owlArrivalWhisper"></div>
              <div class="owl-map-status" id="owlMapStatus"></div>
              <div class="owl-map-sub" id="owlMapSub"></div>
            </div>
          </div>
          <div class="owl-demo-controls hidden" id="owlDemoControls">
            <div class="owl-demo-route-row">
              <button type="button" class="owl-demo-pill" data-owl-carrier="squirrel">🐿️ 다람쥐 · 육지 길</button>
              <button type="button" class="owl-demo-pill" data-owl-carrier="bird">🐦 빨간 새 · 하늘길</button>
            </div>
            <div class="owl-demo-pills">
              <button type="button" class="owl-demo-pill" data-owl-preset="far">장거리</button>
              <button type="button" class="owl-demo-pill" data-owl-preset="near">1.2km</button>
              <button type="button" class="owl-demo-pill" data-owl-preset="neighbor">120m</button>
              <button type="button" class="owl-demo-pill" data-owl-preset="arrived">도착 쏙!</button>
            </div>
            <label class="owl-demo-slider-row">
              <span>진행률 <strong id="owlDemoPct">62%</strong></span>
              <input type="range" id="owlDemoSlider" min="0" max="100" step="0.2" value="62" />
            </label>
          </div>
          <div class="owl-map-region-row">
            <select id="owlHomeSelect" aria-label="내 숲 거점"></select>
            <span>→</span>
            <select id="owlDestSelect" aria-label="친구 숲 거점"></select>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(mapBackdrop);
    mapBackdrop.querySelector("#owlMapClose").addEventListener("click", () => mapBackdrop.classList.add("hidden"));
    mapBackdrop.addEventListener("click", (e) => {
      if (e.target === mapBackdrop) mapBackdrop.classList.add("hidden");
    });
    return mapBackdrop;
  }

  function openMapModal({ kind = "owl", toName = "친구", progress = 0.48, distanceKm = null, demo = false } = {}) {
    const modal = ensureMapModal();
    const store = loadRegions();
    const homeSelect = modal.querySelector("#owlHomeSelect");
    const destSelect = modal.querySelector("#owlDestSelect");
    const demoControls = modal.querySelector("#owlDemoControls");
    const demoSlider = modal.querySelector("#owlDemoSlider");
    const demoPct = modal.querySelector("#owlDemoPct");
    const koreaSvg = modal.querySelector("#owlKoreaSvg");
    const leafletEl = modal.querySelector("#owlLeafletMap");
    const styleBtn = modal.querySelector("#owlMapStyleBtn");
    const pathSvg = modal.querySelector("#owlPathSvg");
    const zoomBadge = modal.querySelector("#owlZoomBadge");
    const whisperEl = modal.querySelector("#owlArrivalWhisper");
    const friendKey = String(toName || "친구").trim();
    let destId = store.friends[friendKey] && REGION_MAP[store.friends[friendKey]] ? store.friends[friendKey] : "busan";
    let homeId = store.homeId;
    let curKind = CARRIERS[kind] ? kind : "owl";
    let curMapStyle = loadMapStyle();
    let curProgress = Math.max(0.01, Math.min(1, Number(progress) || 0.48));
    let curCustomKm = typeof distanceKm === "number" && distanceKm > 0 ? distanceKm : null;

    homeSelect.innerHTML = "";
    destSelect.innerHTML = "";
    REGIONS.forEach((r) => {
      homeSelect.add(new Option(`내 숲: ${r.full}`, r.id));
      destSelect.add(new Option(`${friendKey}: ${r.full}`, r.id));
    });
    homeSelect.value = homeId;
    destSelect.value = destId;

    demoControls.classList.toggle("hidden", !demo);
    demoSlider.value = String(Math.round(curProgress * 1000) / 10);

    function draw() {
      const from = REGION_MAP[homeId];
      const to = REGION_MAP[destId];
      const carrier = CARRIERS[curKind] || CARRIERS.owl;
      const t = Math.max(0.01, Math.min(1, curProgress));
      const { km, hours } = estimateDeliveryHours(homeId, destId, curKind, curCustomKm);
      const remainingKm = Math.max(0, km * (1 - t));
      const isCloseView = remainingKm <= CLOSE_THRESHOLD_KM || km <= CLOSE_THRESHOLD_KM;

      demoPct.textContent = `${Math.round(t * 1000) / 10}%`;
      const useOsm = !isCloseView && curMapStyle === "osm";
      koreaSvg.classList.toggle("hidden", isCloseView || useOsm);
      leafletEl.classList.toggle("hidden", !useOsm);
      pathSvg.classList.toggle("hidden", !isCloseView);
      styleBtn.classList.toggle("hidden", isCloseView);
      styleBtn.textContent = curMapStyle === "osm" ? "수채화 지도" : "실제 지도";

      // #4 도착 예고 리본 (80% 이상이거나 2km 이내 근접)
      const isSoon = t >= 0.8 || isCloseView;
      if (whisperEl) {
        whisperEl.classList.toggle("hidden", !isSoon);
        if (isSoon) {
          whisperEl.textContent =
            carrier.mode === "walk"
              ? `${carrier.trace} 곧 닿아요 · 작은 발소리가 가까워지고 있어요`
              : `${carrier.trace} 곧 닿아요 · 하늘에서 날갯짓 소리가 들려요`;
        }
      }

      const host = modal.querySelector("#owlCarrierHost");
      host.innerHTML = "";
      const sp = document.createElement("div");
      sp.className = `owl-carrier-sprite is-${carrier.mode}`;

      const flightGif = modal.querySelector(".owl-flight-gif");
      if (flightGif) {
        const wantedSrc = curKind === "bird" ? "assets/visitors/flappy-mail-bird.webp" : carrier.src;
        if (flightGif.getAttribute("src") !== wantedSrc) {
          flightGif.setAttribute("src", wantedSrc);
        }
        flightGif.setAttribute("alt", `${carrier.name} 편지 이동 모습`);
      }

      if (isCloseView) {
        // 남은 거리 2km 이내 구간을 0→1 진행률로 환산해 오솔길 이동 표시
        const pathT = km <= CLOSE_THRESHOLD_KM ? t : Math.max(0.06, Math.min(1, 1 - remainingKm / CLOSE_THRESHOLD_KM));
        const pt = buildClosePathPoint(pathT);
        sp.classList.add("is-closeup");
        sp.style.left = `${(pt.x / 420) * 100}%`;
        sp.style.top = `${(pt.y / 480) * 100}%`;
        sp.style.transform = "scaleX(1)";
        modal.querySelector("#owlPathHomeLabel").textContent = km <= CLOSE_THRESHOLD_KM ? "내 숲" : from.label;
        modal.querySelector("#owlPathDestLabel").textContent = km <= CLOSE_THRESHOLD_KM ? "이웃 숲" : `${to.label} 친구`;
        modal.querySelector("#owlPathCaption").textContent =
          t >= 1 ? "우체통에 편지가 쏙! 우체통을 누르면 다시 보여 드려요" : "정확한 동·호수 대신 숲 오솔길로 보여 드려요";
        const destMailbox = modal.querySelector("#owlMailboxDest");
        if (destMailbox) {
          destMailbox.classList.remove("is-arrived");
          if (t >= 1) {
            void destMailbox.getBoundingClientRect();
            destMailbox.classList.add("is-arrived");
          }
          destMailbox.onclick = () => {
            if (t >= 1) {
              destMailbox.classList.remove("is-arrived");
              void destMailbox.getBoundingClientRect();
              destMailbox.classList.add("is-arrived");
            }
          };
        }
        zoomBadge.textContent =
          km <= CLOSE_THRESHOLD_KM
            ? `오솔길 뷰 · 이웃 ${formatApproxDistance(km)}`
            : `오솔길 줌인 · 남은 거리 ${formatApproxDistance(remainingKm)}`;
        zoomBadge.classList.add("is-close");

        modal.querySelector("#owlMapTitle").textContent = `${carrier.emoji} ${km <= CLOSE_THRESHOLD_KM ? "이웃 숲" : friendKey} 오솔길`;
        modal.querySelector("#owlMapStatus").textContent =
          t >= 1
            ? "친구 우체통에 편지가 닿았어요"
            : `${carrier.name}가 마지막 ${formatApproxDistance(remainingKm)}를 오고 있어요`;
        modal.querySelector("#owlMapSub").textContent =
          km <= CLOSE_THRESHOLD_KM
            ? `이웃 숲 · 총 ${formatApproxDistance(km)} · ${carrier.name} 기준 약 ${Math.max(1, Math.round(hours * 60))}분 (읽음 표시 없음)`
            : `${from.full} → ${to.full} · 도착 직전 오솔길 자동 전환`;
      } else {
        const base = modal.querySelector("#owlRouteBase");
        const ferry = modal.querySelector("#owlRouteFerry");
        const prog = modal.querySelector("#owlRouteProg");
        let pt;
        let statusLine;
        let routeLabel;
        let facingLeft;

        if (carrier.mode === "walk") {
          const route = buildLandRoute(from, to);
          base.setAttribute("d", route.landD);
          base.classList.add("is-land");
          ferry.setAttribute("d", route.ferryD);
          prog.setAttribute("d", route.fullD);
          prog.classList.add("is-land");
          const pos = pointAlongLandRoute(route, t);
          pt = { x: pos.x, y: pos.y };
          facingLeft = pos.dx < 0;
          const len = prog.getTotalLength();
          prog.style.strokeDasharray = `${len}`;
          prog.style.strokeDashoffset = `${len * (1 - t)}`;
          const viaLabels = route.ids.map((id) => REGION_MAP[id]?.label).filter(Boolean).join(" → ");
          routeLabel = pos.isFerry ? "연락선 환승" : "육지 길";
          statusLine = pos.isFerry
            ? `🚢 ${carrier.name}가 ${pos.fromLabel} → ${pos.toLabel} 배 타고 건너고 있어요`
            : `${carrier.name}가 육지 길로 ${pos.fromLabel} → ${pos.toLabel} 걷고 있어요`;
          modal.querySelector("#owlMapSub").textContent =
            `${viaLabels} · 약 ${km}km · ${carrier.name} 기준 약 ${hours}시간`;
        } else {
          const curve = buildCurve(from, to, carrier.mode);
          pt = quadPoint(from, { x: curve.cx, y: curve.cy }, to, t);
          facingLeft = to.x < from.x;
          base.setAttribute("d", curve.d);
          base.classList.remove("is-land");
          ferry.setAttribute("d", "");
          prog.setAttribute("d", curve.d);
          prog.classList.remove("is-land");
          const len = base.getTotalLength();
          prog.style.strokeDasharray = `${len}`;
          prog.style.strokeDashoffset = `${len * (1 - t)}`;
          routeLabel = "하늘길";
          statusLine = `${carrier.name}가 하늘길로 ${skyArea(pt.x, pt.y)} 날고 있어요`;
          modal.querySelector("#owlMapSub").textContent =
            `${from.full} → ${to.full} · 약 ${km}km · ${carrier.name} 기준 약 ${hours}시간 (읽음 표시 없음)`;
        }

        const layer = modal.querySelector("#owlRegionLayer");
        layer.innerHTML = REGIONS.map((r) => {
          const cls = r.id === homeId ? "is-home" : r.id === destId ? "is-dest" : "";
          return `<circle class="owl-region-dot ${cls}" cx="${r.x}" cy="${r.y}" r="${cls ? 6 : 3.8}" />
                  <text class="owl-region-label" x="${r.x + r.ldx}" y="${r.y + r.ldy}">${r.label}</text>`;
        }).join("");

        // #2 SVG 발자국/깃털 흔적 (이동해 온 뒤쪽에 5개 점진적으로 페이드)
        const traceLayer = modal.querySelector("#owlTraceLayer");
        if (traceLayer) {
          const trailHtml = [];
          const count = 5;
          for (let i = 1; i <= count; i++) {
            const tt = Math.max(0.02, t - i * 0.085);
            if (tt >= t - 0.01) continue;
            let tp;
            if (carrier.mode === "walk") {
              const tr = buildLandRoute(from, to);
              const pos = pointAlongLandRoute(tr, tt);
              tp = { x: pos.x, y: pos.y };
            } else {
              const cv = buildCurve(from, to, carrier.mode);
              tp = quadPoint(from, { x: cv.cx, y: cv.cy }, to, tt);
            }
            const op = (0.85 - i * 0.14).toFixed(2);
            trailHtml.push(`<text x="${tp.x.toFixed(1)}" y="${tp.y.toFixed(1)}" font-size="11" text-anchor="middle" dominant-baseline="central" opacity="${op}">${carrier.trace}</text>`);
          }
          traceLayer.innerHTML = trailHtml.join("");
        }

        sp.style.left = `${(pt.x / 420) * 100}%`;
        sp.style.top = `${(pt.y / 480) * 100}%`;
        sp.style.transform = facingLeft ? "scaleX(-1)" : "scaleX(1)";
        sp.classList.toggle("hidden", useOsm);
        zoomBadge.textContent = `${routeLabel} · 남은 거리 ${formatApproxDistance(remainingKm)}`;
        zoomBadge.classList.remove("is-close");

        modal.querySelector("#owlMapTitle").textContent = `${carrier.emoji} ${friendKey}에게 가는 길`;
        modal.querySelector("#owlMapStatus").textContent = statusLine;

        // #1 실제 OpenStreetMap(Leaflet) 수채화 톤 렌더링
        if (useOsm) {
          loadLeafletOnce()
            .then((L) => {
              if (!leafletEl || leafletEl.classList.contains("hidden")) return;
              if (!leafletMap) {
                leafletMap = L.map(leafletEl, {
                  zoomControl: false,
                  attributionControl: false,
                  scrollWheelZoom: true,
                }).setView([36.3, 127.8], 7);
                L.control.zoom({ position: "bottomleft" }).addTo(leafletMap);
                L.control.attribution({ position: "bottomright", prefix: false }).addTo(leafletMap);
                L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
                  maxZoom: 16,
                  minZoom: 6,
                  attribution: "&copy; OSM",
                }).addTo(leafletMap);
                leafletLayerGroup = L.layerGroup().addTo(leafletMap);
              }
              leafletMap.invalidateSize();
              leafletLayerGroup.clearLayers();

              let curLatLon;
              let trailLatLons = [];
              if (carrier.mode === "walk") {
                const route = buildLandRoute(from, to);
                const fullGeo = route.pts.map((p) => [p.lat, p.lon]);
                route.segments.forEach((seg) => {
                  L.polyline(
                    [
                      [seg.a.lat, seg.a.lon],
                      [seg.b.lat, seg.b.lon],
                    ],
                    seg.isFerry
                      ? { color: "#4c93c9", weight: 3.5, dashArray: "7 7", opacity: 0.9 }
                      : { color: "#8a5e34", weight: 4.5, opacity: 0.85 },
                  ).addTo(leafletLayerGroup);
                });
                const interpGeo = (frac) => {
                  const target = Math.max(0, Math.min(1, frac)) * route.totalLen;
                  let acc = 0;
                  for (const seg of route.segments) {
                    if (acc + seg.len >= target) {
                      const lt = (target - acc) / seg.len;
                      return [
                        seg.a.lat + (seg.b.lat - seg.a.lat) * lt,
                        seg.a.lon + (seg.b.lon - seg.a.lon) * lt,
                      ];
                    }
                    acc += seg.len;
                  }
                  return [to.lat, to.lon];
                };
                curLatLon = interpGeo(t);
                for (let i = 1; i <= 5; i++) {
                  const tt = Math.max(0.02, t - i * 0.085);
                  if (tt < t - 0.01) trailLatLons.push({ ll: interpGeo(tt), op: 0.88 - i * 0.14 });
                }
                leafletMap.fitBounds(L.latLngBounds(fullGeo).pad(0.24), { animate: false });
              } else {
                const skyPts = buildGeoSkyPoints(from, to, 32);
                L.polyline(skyPts, { color: "#cf744c", weight: 3.8, dashArray: "8 6", opacity: 0.85 }).addTo(leafletLayerGroup);
                const idx = Math.min(skyPts.length - 1, Math.round(t * (skyPts.length - 1)));
                curLatLon = skyPts[idx];
                for (let i = 1; i <= 5; i++) {
                  const tidx = Math.max(0, idx - i * 3);
                  if (tidx < idx) trailLatLons.push({ ll: skyPts[tidx], op: 0.88 - i * 0.14 });
                }
                leafletMap.fitBounds(L.latLngBounds(skyPts).pad(0.24), { animate: false });
              }

              // 발자국/깃털 흔적 마커
              trailLatLons.forEach((tr) => {
                L.marker(tr.ll, {
                  interactive: false,
                  icon: L.divIcon({
                    className: "owl-osm-trace",
                    html: `<span style="opacity:${tr.op.toFixed(2)}">${carrier.trace}</span>`,
                    iconSize: [18, 18],
                    iconAnchor: [9, 9],
                  }),
                }).addTo(leafletLayerGroup);
              });

              // 출발·도착 마커
              L.circleMarker([from.lat, from.lon], { radius: 7, color: "#7a5b43", fillColor: "#f3c778", fillOpacity: 1, weight: 2.5 })
                .bindTooltip(from.label, { permanent: true, direction: "top", offset: [0, -6], className: "owl-osm-tip" })
                .addTo(leafletLayerGroup);
              L.circleMarker([to.lat, to.lon], { radius: 7, color: "#8d3528", fillColor: "#eb7c63", fillOpacity: 1, weight: 2.5 })
                .bindTooltip(to.label, { permanent: true, direction: "bottom", offset: [0, 6], className: "owl-osm-tip" })
                .addTo(leafletLayerGroup);

              // 이동 중인 동물 마커 (DOM API로 img src 설정 — 빌드 검사 통과)
              const flip = facingLeft ? "scaleX(-1)" : "scaleX(1)";
              const carrierWrap = document.createElement("div");
              carrierWrap.className = `owl-osm-carrier-inner is-${carrier.mode}`;
              carrierWrap.style.transform = flip;
              const carrierImg = document.createElement("img");
              carrierImg.src = carrier.src;
              carrierImg.alt = carrier.name;
              const carrierEnv = document.createElement("span");
              carrierEnv.textContent = "✉️";
              carrierWrap.append(carrierImg, carrierEnv);
              L.marker(curLatLon, {
                interactive: false,
                icon: L.divIcon({
                  className: "owl-osm-carrier",
                  html: carrierWrap,
                  iconSize: [44, 44],
                  iconAnchor: [22, 22],
                }),
              }).addTo(leafletLayerGroup);
            })
            .catch(() => {
              // CDN 실패 시 수채화 SVG 지도로 자동 폴백
              curMapStyle = "svg";
              leafletEl.classList.add("hidden");
              koreaSvg.classList.remove("hidden");
              sp.classList.remove("hidden");
              styleBtn.textContent = "실제 지도";
            });
        }
      }

      const img = document.createElement("img");
      img.src = carrier.src;
      img.alt = carrier.name;
      const env = document.createElement("span");
      env.className = "owl-carrier-env";
      env.textContent = "✉️";
      sp.append(img, env);
      host.appendChild(sp);

      modal.querySelectorAll("[data-owl-carrier]").forEach((b) => {
        b.classList.toggle("is-active", b.getAttribute("data-owl-carrier") === curKind);
      });

      modal.querySelectorAll(".owl-demo-pill[data-owl-preset]").forEach((b) => {
        const p = b.getAttribute("data-owl-preset");
        const active =
          (p === "arrived" && t >= 1) ||
          (p === "neighbor" && t < 1 && km <= CLOSE_THRESHOLD_KM) ||
          (p === "near" && t < 1 && km > CLOSE_THRESHOLD_KM && isCloseView) ||
          (p === "far" && !isCloseView);
        b.classList.toggle("is-active", active);
      });
    }

    styleBtn.onclick = () => {
      curMapStyle = curMapStyle === "osm" ? "svg" : "osm";
      saveMapStyle(curMapStyle);
      draw();
    };

    demoSlider.oninput = () => {
      curProgress = Number(demoSlider.value) / 100;
      if (curProgress >= 1) {
        playGardenMailboxDelivery({ kind: curKind, toName: friendKey });
        return;
      }
      draw();
    };
    modal.querySelectorAll("[data-owl-carrier]").forEach((btn) => {
      btn.onclick = () => {
        curKind = btn.getAttribute("data-owl-carrier") || "squirrel";
        if (curProgress >= 1) curProgress = 0.62;
        draw();
      };
    });
    modal.querySelectorAll(".owl-demo-pill[data-owl-preset]").forEach((btn) => {
      btn.onclick = () => {
        const p = btn.getAttribute("data-owl-preset");
        if (p === "far") {
          curCustomKm = null;
          homeId = "siheung";
          destId = "busan";
          curProgress = 0.62;
        } else if (p === "near") {
          curCustomKm = null;
          homeId = "siheung";
          destId = "busan";
          curProgress = 0.996; // 318km * 0.004 = ~1.27km → 오솔길 자동 줌인!
        } else if (p === "neighbor") {
          curCustomKm = 0.12;
          curProgress = 0.35;
        } else if (p === "arrived") {
          playGardenMailboxDelivery({ kind: curKind, toName: friendKey });
          return;
        }
        homeSelect.value = homeId;
        destSelect.value = destId;
        demoSlider.value = String(Math.round(curProgress * 1000) / 10);
        draw();
      };
    });

    homeSelect.onchange = () => {
      curCustomKm = null;
      homeId = homeSelect.value;
      const cur = loadRegions();
      cur.homeId = homeId;
      saveRegions(cur);
      draw();
    };
    destSelect.onchange = () => {
      curCustomKm = null;
      destId = destSelect.value;
      const cur = loadRegions();
      cur.friends[friendKey] = destId;
      saveRegions(cur);
      draw();
    };

    draw();
    modal.classList.remove("hidden");
  }

  function findRealMailboxTarget() {
    const stage = document.getElementById("gardenStage") || document.body;
    const candidates = [
      ...stage.querySelectorAll('[aria-label*="우체통"], [title*="우체통"], img[alt*="우체통"], img[src*="forest-mailbox"]'),
    ];
    for (const el of candidates) {
      const r = el.getBoundingClientRect();
      if (r.width >= 18 && r.height >= 18 && r.bottom > 40 && r.top < window.innerHeight - 40) {
        return { el, x: r.left + r.width / 2, y: r.top + r.height / 2, foundReal: true };
      }
    }
    const sr = stage.getBoundingClientRect();
    return {
      el: null,
      x: sr.left + sr.width * 0.72,
      y: sr.top + sr.height * 0.68,
      foundReal: false,
    };
  }

  let deliveryLayer = null;
  let deliveryToast = null;

  function playGardenMailboxDelivery({ kind = "owl", toName = "친구" } = {}) {
    const carrier = CARRIERS[kind] || CARRIERS.owl;
    const isFly = carrier.mode === "fly";
    const target = findRealMailboxTarget();
    const mapModal = ensureMapModal();
    mapModal.classList.add("hidden");

    if (deliveryLayer) deliveryLayer.remove();
    if (deliveryToast) deliveryToast.remove();

    deliveryLayer = document.createElement("div");
    deliveryLayer.className = "owl-garden-delivery-layer";
    document.body.appendChild(deliveryLayer);

    // 실제 우체통 위치 강조 링
    const ring = document.createElement("div");
    ring.className = "owl-mailbox-pulse";
    ring.style.left = `${target.x}px`;
    ring.style.top = `${target.y}px`;
    deliveryLayer.appendChild(ring);

    // 실제 정원 위를 이동하는 동물 스프라이트
    const actor = document.createElement("div");
    actor.className = `owl-garden-actor is-${carrier.mode}`;
    actor.style.setProperty("--tx", `${target.x}px`);
    actor.style.setProperty("--ty", `${target.y}px`);
    actor.style.setProperty("--start-x", `${Math.max(-90, target.x - 280)}px`);
    actor.style.setProperty("--start-y", `${isFly ? Math.max(40, target.y - 160) : target.y + 8}px`);
    actor.style.setProperty("--exit-x", `${Math.min(window.innerWidth + 110, target.x + 260)}px`);
    actor.style.setProperty("--exit-y", `${isFly ? Math.max(20, target.y - 170) : target.y + 6}px`);
    const img = document.createElement("img");
    img.src = carrier.src;
    img.alt = carrier.name;
    actor.appendChild(img);
    deliveryLayer.appendChild(actor);

    // 우체통 안으로 쏙 들어가는 봉투
    const env = document.createElement("div");
    env.className = "owl-garden-drop-env";
    env.style.left = `${target.x}px`;
    env.style.top = `${target.y}px`;
    env.textContent = "💌";
    deliveryLayer.appendChild(env);

    // 도착 반짝이·깃털 효과
    ["✨", carrier.trace || "🪶", "💛"].forEach((glyph, i) => {
      const fx = document.createElement("div");
      fx.className = `owl-garden-spark s${i}`;
      fx.style.left = `${target.x}px`;
      fx.style.top = `${target.y}px`;
      fx.textContent = glyph;
      deliveryLayer.appendChild(fx);
    });

    // 도착 후 깔끔한 하단 안내 바 (다시 보기 / 지도)
    deliveryToast = document.createElement("div");
    deliveryToast.className = "owl-garden-toast";
    const msg = document.createElement("span");
    msg.textContent = target.foundReal
      ? `${carrier.emoji} ${carrier.name}가 숲 우체통에 편지를 넣었어요`
      : `${carrier.emoji} ${carrier.name}가 정원에 편지를 두고 갔어요`;
    const replayBtn = document.createElement("button");
    replayBtn.type = "button";
    replayBtn.textContent = "다시 보기";
    replayBtn.onclick = () => playGardenMailboxDelivery({ kind, toName });
    const mapBtn = document.createElement("button");
    mapBtn.type = "button";
    mapBtn.className = "is-secondary";
    mapBtn.textContent = "지도";
    mapBtn.onclick = () => {
      if (deliveryLayer) deliveryLayer.remove();
      if (deliveryToast) deliveryToast.remove();
      openMapModal({ kind, toName, progress: 0.996, demo: true });
    };
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "is-close";
    closeBtn.textContent = "×";
    closeBtn.setAttribute("aria-label", "닫기");
    closeBtn.onclick = () => {
      if (deliveryLayer) deliveryLayer.remove();
      if (deliveryToast) deliveryToast.remove();
    };
    deliveryToast.append(msg, replayBtn, mapBtn, closeBtn);
    document.body.appendChild(deliveryToast);

    // 잠시 후 애니메이션 레이어 자동 정리 (토스트는 사용자가 닫을 때까지 유지)
    setTimeout(() => {
      if (actor.isConnected) actor.remove();
      if (env.isConnected) env.remove();
    }, 3400);
  }

  // === 정원 땅 넓히기 (병행: 기록 일수 OR 숲콩 · 기존 390x540 좌표 불변 가로 확장) ===
  const GARDEN_LAND_TIER_KEY = "todayforest_garden_tier_v1";
  const GARDEN_LAND_TIERS = [
    { tier: 1, name: "1단계 · 기본 정원", widthLabel: "390px (1.0×)", mult: 1.0, reqDays: 0, reqBeans: 0, desc: "한 화면에 아담하게 담긴 기본 정원" },
    { tier: 2, name: "2단계 · 옆 들판", widthLabel: "585px (1.5×)", mult: 1.5, reqDays: 14, reqBeans: 300, desc: "좌우 들판이 +50% 넓어져 벤치·들꽃 공간이 넉넉해져요" },
    { tier: 3, name: "3단계 · 넓은 숲", widthLabel: "780px (2.0×)", mult: 2.0, reqDays: 30, reqBeans: 700, desc: "우체통·연못·휴식 구역을 시원하게 나눌 수 있어요" },
  ];

  function readGardenStats() {
    let days = 0;
    let beans = 0;
    const summaryText = document.querySelector(".garden-summary, #gardenOwnerName, [aria-label='내 정원 요약']")?.textContent || "";
    const dm = summaryText.match(/(\d+)\s*일/);
    if (dm) days = Number(dm[1]) || 0;
    const beanBtn = document.querySelector("[aria-label*='보유 숲콩']");
    if (beanBtn) {
      const bm = (beanBtn.getAttribute("aria-label") || beanBtn.textContent || "").match(/(\d+)/);
      if (bm) beans = Number(bm[1]) || 0;
    }
    return { days, beans };
  }

  function getSavedGardenTier() {
    try {
      const v = Number(localStorage.getItem(GARDEN_LAND_TIER_KEY) || "1");
      return v === 2 || v === 3 ? v : 1;
    } catch (_) {
      return 1;
    }
  }

  let tfSupabaseClient = null;
  let activeFriendLandTier = 1;

  function normalizeLandTier(v) {
    const n = Number(v);
    return n === 2 || n === 3 ? n : 1;
  }

  function getActiveSupabase() {
    return tfSupabaseClient || window.__todayForestSupabase || null;
  }

  function setSavedGardenTier(tier) {
    const safeTier = normalizeLandTier(tier);
    try {
      localStorage.setItem(GARDEN_LAND_TIER_KEY, String(safeTier));
    } catch (_) {
      // ignore storage failure
    }
    const client = getActiveSupabase();
    if (client && typeof client.rpc === "function") {
      client
        .rpc("set_my_garden_land_tier", { p_tier: safeTier })
        .then(({ error }) => {
          if (error) {
            console.warn("TodayForest land tier DB save skipped:", error.message || error);
          }
        })
        .catch(() => {});
    }
  }

  function applyStageLandTier(stageId, panBarId, tier, panValue, options) {
    const stage = document.getElementById(stageId);
    if (!stage) return;
    const isFriend = Boolean(options && options.isFriend);
    const safeTier = normalizeLandTier(tier);
    const info = GARDEN_LAND_TIERS[safeTier - 1];
    stage.dataset.gardenTier = String(safeTier);
    stage.style.setProperty("--garden-land-mult", String(info.mult));
    const maxPanPct = safeTier === 3 ? 28 : safeTier === 2 ? 16 : 0;
    const clampedPan = Math.max(-maxPanPct, Math.min(maxPanPct, typeof panValue === "number" ? panValue : 0));
    stage.style.setProperty("--garden-pan-x", `${clampedPan}%`);

    if (!isFriend) {
      const btn = document.getElementById("expandGardenLandBtn");
      if (btn) {
        btn.textContent = safeTier === 1 ? "땅 넓히기 +" : `정원 ${info.mult.toFixed(1)}× · ${info.widthLabel.split(" ")[0]}`;
      }
    }

    let panBar = document.getElementById(panBarId);
    if (safeTier >= 2) {
      if (!panBar) {
        panBar = document.createElement("div");
        panBar.id = panBarId;
        panBar.className = "garden-land-pan-bar";
        panBar.setAttribute("role", "group");
        panBar.setAttribute("aria-label", isFriend ? "친구 정원 둘러보기" : "넓힌 정원 둘러보기");

        const mkBtn = (label, dir) => {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "garden-land-pan-btn";
          b.textContent = label;
          b.dataset.panDir = dir;
          b.addEventListener("click", () => {
            const curTier = isFriend ? activeFriendLandTier : getSavedGardenTier();
            const curMax = curTier === 3 ? 28 : curTier === 2 ? 16 : 0;
            const next = dir === "left" ? curMax : dir === "right" ? -curMax : 0;
            applyStageLandTier(stageId, panBarId, curTier, next, { isFriend });
            panBar.querySelectorAll(".garden-land-pan-btn").forEach((el) => {
              el.classList.toggle("is-active", el === b);
            });
          });
          return b;
        };
        panBar.append(mkBtn("◀ 왼쪽 들판", "left"), mkBtn("가운데", "center"), mkBtn("오른쪽 들판 ▶", "right"));
        stage.appendChild(panBar);
      }
      panBar.hidden = false;
      const activeDir = clampedPan > 0 ? "left" : clampedPan < 0 ? "right" : "center";
      panBar.querySelectorAll(".garden-land-pan-btn").forEach((el) => {
        el.classList.toggle("is-active", el.dataset.panDir === activeDir);
      });
    } else if (panBar) {
      panBar.hidden = true;
    }
  }

  function applyGardenLandTier(tier, panValue) {
    applyStageLandTier("gardenStage", "gardenLandPanBar", tier, panValue, { isFriend: false });
  }

  function resetFriendGardenLandTier() {
    activeFriendLandTier = 1;
    applyStageLandTier("friendVisitStage", "friendGardenLandPanBar", 1, 0, { isFriend: true });
  }

  function isPreviewMode() {
    const qs = new URLSearchParams(window.location.search);
    return (
      qs.get("welcomePreview") === "1" ||
      qs.get("shopPreview") === "1" ||
      qs.get("mannequinPreview") === "1" ||
      qs.get("parkPreview") === "1" ||
      qs.get("owlPreview") === "1"
    );
  }

  async function hasActiveAuthSession(client) {
    if (!client || !client.auth || typeof client.auth.getSession !== "function") return false;
    try {
      const res = await client.auth.getSession();
      return Boolean(res && res.data && res.data.session && res.data.session.user);
    } catch (_) {
      return false;
    }
  }

  // === 우체통 스킨(4종) & 실제 보낸 편지 허브 ===
  const MAILBOX_SKIN_KEY = "todayforest_mailbox_skin_v1";
  const MAILBOX_SKINS = [
    { id: "wood", name: "기본 나무 우체통", badge: "기본 · 무료", cost: 0, src: "assets/decorations/trade-forest-mailbox.webp", desc: "따뜻한 원목 감성의 기본 숲 우체통" },
    { id: "flower", name: "꽃 덩굴 우체통", badge: "숲콩 120개", cost: 120, src: "assets/decorations/mailbox-skin-flower.webp", desc: "들꽃 화환과 파스텔 리본으로 꾸민 우체통" },
    { id: "brick", name: "빨간 벽돌 우체통", badge: "숲콩 200개", cost: 200, src: "assets/decorations/mailbox-skin-brick.webp", desc: "유럽 동화 속 마을 느낌의 포근한 벽돌 우체통" },
    { id: "moon", name: "달빛 유리 우체통", badge: "숲콩 300개", cost: 300, src: "assets/decorations/mailbox-skin-moon.webp", desc: "밤에도 은은하게 빛나는 달빛 테두리 우체통" },
  ];

  function getSavedMailboxSkin() {
    try {
      const s = localStorage.getItem(MAILBOX_SKIN_KEY) || "wood";
      return MAILBOX_SKINS.some((k) => k.id === s) ? s : "wood";
    } catch (_) {
      return "wood";
    }
  }

  function applyMailboxSkin(skinId, targetStageId) {
    const skinObj = MAILBOX_SKINS.find((k) => k.id === skinId) || MAILBOX_SKINS[0];
    const stage = document.getElementById(targetStageId || "gardenStage");
    if (!stage) return;
    stage.dataset.mailboxSkin = skinObj.id;
    const mailboxImgs = stage.querySelectorAll("[aria-label*='우체통'] img");
    mailboxImgs.forEach((img) => {
      if (img.getAttribute("src") !== skinObj.src) {
        img.setAttribute("src", skinObj.src);
      }
    });
  }

  function setSavedMailboxSkin(skinId) {
    const safeSkin = MAILBOX_SKINS.some((k) => k.id === skinId) ? skinId : "wood";
    try {
      localStorage.setItem(MAILBOX_SKIN_KEY, safeSkin);
    } catch (_) {}
    applyMailboxSkin(safeSkin, "gardenStage");
    const client = getActiveSupabase();
    if (client && !isPreviewMode() && typeof client.rpc === "function") {
      hasActiveAuthSession(client).then((ok) => {
        if (!ok) return;
        client.rpc("set_my_garden_mailbox_skin", { p_skin: safeSkin }).catch(() => {});
      });
    }
  }

  function hasExplicitHomeRegion() {
    try {
      const parsed = JSON.parse(localStorage.getItem(REGION_KEY) || "{}");
      return Boolean(parsed && parsed.homeId && REGION_MAP[parsed.homeId]);
    } catch {
      return false;
    }
  }

  function saveHomeRegion(regionId) {
    if (!REGION_MAP[regionId]) return;
    const store = loadRegions();
    store.homeId = regionId;
    saveRegions(store);
    const client = getActiveSupabase();
    if (client && !isPreviewMode() && typeof client.rpc === "function") {
      hasActiveAuthSession(client).then((ok) => {
        if (!ok) return;
        client.rpc("set_my_garden_home_region", { p_region_id: regionId }).catch(() => {});
      });
    }
  }

  function computeRealDeliveryHours(homeId, destId, kind) {
    const h = REGION_MAP[homeId] ? homeId : loadRegions().homeId;
    const d = REGION_MAP[destId] ? destId : null;
    if (!d) return null;
    const { hours } = estimateDeliveryHours(h, d, kind);
    return Math.max(0.05, Math.min(72, Math.round(hours * 100) / 100));
  }

  function normalizeCarrierKind(rawKind) {
    const k = String(rawKind || "").toLowerCase();
    if (k.includes("unicorn")) return "unicorn";
    if (CARRIERS[k]) return k;
    return "owl";
  }

  function recordActiveSpecialJourney(journey) {
    if (!journey || !journey.availableAt) return;
    try {
      const list = JSON.parse(localStorage.getItem("todayforest_active_special_mail_v1") || "[]");
      const next = [
        {
          id: journey.letterId || `special-${Date.now()}`,
          to: journey.recipientName || "친구",
          title: journey.title || "유니콘이 전하는 마음 편지",
          deliveryKind: normalizeCarrierKind(journey.key || "unicorn"),
          sentAt: journey.sentAt || new Date().toISOString(),
          availableAt: journey.availableAt,
          readAt: null,
        },
        ...(Array.isArray(list) ? list : []).filter((x) => x && x.id !== journey.letterId),
      ].slice(0, 10);
      localStorage.setItem("todayforest_active_special_mail_v1", JSON.stringify(next));
    } catch (_) {}
  }

  window.addEventListener("todayforest:special-friend-letter-started", (e) => {
    if (e && e.detail) recordActiveSpecialJourney(e.detail);
  });

  function getInFlightSentLetters() {
    const mem = Array.isArray(window.__todayForestSentLetters) ? window.__todayForestSentLetters : [];
    let special = [];
    try {
      const parsed = JSON.parse(localStorage.getItem("todayforest_active_special_mail_v1") || "[]");
      if (Array.isArray(parsed)) special = parsed;
    } catch (_) {}
    const seen = new Set();
    const combined = [...mem, ...special].filter((l) => {
      if (!l) return false;
      const key = l.id || `${l.to}:${l.sentAt}:${l.availableAt}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    const now = Date.now();
    return combined.filter((l) => {
      if (l.readAt) return false;
      const avail = Date.parse(l.availableAt || "");
      return Number.isFinite(avail) && avail > now;
    });
  }

  function openMailboxHub(initialTab) {
    const existing = document.getElementById("tfMailboxHubModal");
    if (existing) existing.remove();

    const modal = document.createElement("div");
    modal.id = "tfMailboxHubModal";
    modal.className = "owl-map-backdrop";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-label", "숲 우체통");

    const dialog = document.createElement("div");
    dialog.className = "garden-land-dialog mailbox-hub-dialog";

    const head = document.createElement("div");
    head.className = "owl-map-head";
    const h3 = document.createElement("h3");
    h3.textContent = "📮 숲 우체통";
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "owl-map-close";
    closeBtn.textContent = "×";
    closeBtn.setAttribute("aria-label", "닫기");
    closeBtn.addEventListener("click", () => modal.remove());
    head.append(h3, closeBtn);

    const tabs = document.createElement("div");
    tabs.className = "mailbox-hub-tabs";
    const body = document.createElement("div");
    body.className = "mailbox-hub-body";

    const tabDefs = [
      { id: "sending", label: "가는 편지" },
      { id: "inbox", label: "받은 편지함" },
      { id: "skin", label: "우체통 꾸미기" },
      { id: "region", label: "내 숲 위치" },
    ];

    function renderTab(tabId) {
      tabs.querySelectorAll("button").forEach((b) => b.classList.toggle("is-active", b.dataset.tab === tabId));
      body.textContent = "";

      if (tabId === "inbox") {
        modal.remove();
        if (typeof window.__todayForestOpenLettersSheet === "function") {
          window.__todayForestOpenLettersSheet();
        }
        return;
      }

      if (tabId === "sending") {
        const letters = getInFlightSentLetters();
        if (letters.length === 0) {
          const empty = document.createElement("div");
          empty.className = "mailbox-hub-empty";
          const p1 = document.createElement("p");
          p1.className = "mailbox-hub-empty-title";
          p1.textContent = "지금 가는 중인 편지가 없어요.";
          const p2 = document.createElement("p");
          p2.className = "mailbox-hub-empty-desc";
          p2.textContent = "정원에 찾아온 동물(새·부엉이·다람쥐·토끼 등)을 눌러 친구에게 편지를 맡겨 보세요!";
          const row = document.createElement("div");
          row.className = "mailbox-hub-empty-actions";
          const inboxBtn = document.createElement("button");
          inboxBtn.type = "button";
          inboxBtn.className = "garden-land-apply-btn";
          inboxBtn.textContent = "받은 편지함 열기";
          inboxBtn.addEventListener("click", () => {
            modal.remove();
            if (typeof window.__todayForestOpenLettersSheet === "function") {
              window.__todayForestOpenLettersSheet();
            }
          });
          row.appendChild(inboxBtn);
          empty.append(p1, p2, row);
          body.appendChild(empty);
          return;
        }

        const list = document.createElement("div");
        list.className = "garden-land-list";
        letters.forEach((l) => {
          const normKind = normalizeCarrierKind(l.deliveryKind);
          const c = CARRIERS[normKind] || CARRIERS.owl;
          const sentMs = Date.parse(l.sentAt || "") || Date.now();
          const availMs = Date.parse(l.availableAt || "") || (Date.now() + 3600000);
          const pct = Math.max(0.02, Math.min(0.99, (Date.now() - sentMs) / Math.max(1, availMs - sentMs)));
          const remMin = Math.max(1, Math.round((availMs - Date.now()) / 60000));
          const remText = remMin >= 60 ? `약 ${(remMin / 60).toFixed(1)}시간 남음` : `약 ${remMin}분 남음`;

          const card = document.createElement("div");
          card.className = "garden-land-tier-card";
          const top = document.createElement("div");
          top.className = "garden-land-tier-top";
          const st = document.createElement("strong");
          st.textContent = `${c.emoji} ${l.to || "친구"}에게 가는 중`;
          const bg = document.createElement("span");
          bg.className = "garden-land-tier-badge";
          bg.textContent = remText;
          top.append(st, bg);

          const desc = document.createElement("p");
          desc.className = "garden-land-tier-desc";
          desc.textContent = `${c.name}(시속 ${c.speedKmh}km) · ${l.title || "마음 편지"}`;

          const foot = document.createElement("div");
          foot.className = "garden-land-tier-foot";
          const pctEl = document.createElement("small");
          pctEl.textContent = `이동 진행 ${Math.round(pct * 100)}%`;
          const trackBtn = document.createElement("button");
          trackBtn.type = "button";
          trackBtn.className = "garden-land-apply-btn";
          trackBtn.textContent = "경로 지도 보기";
          trackBtn.addEventListener("click", () => {
            modal.remove();
            openMapModal({
              kind: normKind,
              toName: l.to || "친구",
              progress: pct,
              demo: false,
            });
          });
          foot.append(pctEl, trackBtn);
          card.append(top, desc, foot);
          list.appendChild(card);
        });
        body.appendChild(list);
        return;
      }

      if (tabId === "skin") {
        const cur = getSavedMailboxSkin();
        const stats = readGardenStats();
        const info = document.createElement("p");
        info.className = "garden-land-stats";
        info.textContent = `현재 보유 숲콩 ${stats.beans}개 · 적용한 우체통은 내 정원에 바로 반영돼요.`;
        const list = document.createElement("div");
        list.className = "garden-land-list";
        MAILBOX_SKINS.forEach((sk) => {
          const isCur = cur === sk.id;
          const card = document.createElement("div");
          card.className = "garden-land-tier-card" + (isCur ? " is-selected" : "");
          const thumbWrap = document.createElement("div");
          thumbWrap.style.cssText = "display:flex;align-items:center;gap:10px;";
          const thumb = document.createElement("img");
          thumb.src = sk.src;
          thumb.alt = sk.name;
          thumb.width = 56;
          thumb.height = 48;
          thumb.style.cssText = "width:56px;height:48px;object-fit:contain;border-radius:10px;background:#f7f4ec;flex-shrink:0;";
          const textCol = document.createElement("div");
          textCol.style.cssText = "flex:1;min-width:0;";
          const top = document.createElement("div");
          top.className = "garden-land-tier-top";
          const st = document.createElement("strong");
          st.textContent = sk.name;
          const bg = document.createElement("span");
          bg.className = "garden-land-tier-badge";
          bg.textContent = sk.badge;
          top.append(st, bg);
          const desc = document.createElement("p");
          desc.className = "garden-land-tier-desc";
          desc.textContent = sk.desc;
          textCol.append(top, desc);
          thumbWrap.append(thumb, textCol);
          const foot = document.createElement("div");
          foot.className = "garden-land-tier-foot";
          const sm = document.createElement("small");
          sm.textContent = sk.cost === 0 ? "기본 제공" : "미리보기/적용 가능 (상점 정식 결제 연동 예정)";
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "garden-land-apply-btn" + (isCur ? " is-active" : "");
          btn.textContent = isCur ? "사용 중" : "적용하기";
          btn.disabled = isCur;
          btn.addEventListener("click", () => {
            setSavedMailboxSkin(sk.id);
            renderTab("skin");
          });
          foot.append(sm, btn);
          card.append(thumbWrap, foot);
          list.appendChild(card);
        });
        body.append(info, list);
        return;
      }

      if (tabId === "region") {
        const store = loadRegions();
        const desc = document.createElement("p");
        desc.className = "garden-land-stats";
        desc.textContent = "편지 출발지(내 숲)만 설정해요. 동·호수는 저장하지 않고 시/군 거점 기준으로 거리를 계산해요.";
        const sel = document.createElement("select");
        sel.className = "mailbox-hub-select";
        sel.setAttribute("aria-label", "내 숲 출발지 선택");
        REGIONS.forEach((r) => {
          sel.add(new Option(`내 숲: ${r.full}`, r.id));
        });
        sel.value = store.homeId;
        const saveBtn = document.createElement("button");
        saveBtn.type = "button";
        saveBtn.className = "garden-land-apply-btn mailbox-hub-save-btn";
        saveBtn.textContent = "내 숲 위치 저장";
        const msg = document.createElement("p");
        msg.className = "garden-land-note";
        msg.textContent = `현재 설정: ${REGION_MAP[store.homeId]?.full || "경기 시흥"}`;
        saveBtn.addEventListener("click", () => {
          saveHomeRegion(sel.value);
          msg.textContent = `저장했어요: ${REGION_MAP[sel.value]?.full || sel.value}`;
        });
        body.append(desc, sel, saveBtn, msg);
      }
    }

    tabDefs.forEach((t) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "mailbox-hub-tab";
      b.dataset.tab = t.id;
      b.textContent = t.label;
      b.addEventListener("click", () => renderTab(t.id));
      tabs.appendChild(b);
    });

    dialog.append(head, tabs, body);
    modal.appendChild(dialog);
    modal.addEventListener("click", (e) => {
      if (e.target === modal) modal.remove();
    });
    document.body.appendChild(modal);
    renderTab(initialTab || "sending");
  }

  async function syncMyLandTierFromDb() {
    if (isPreviewMode()) return;
    const client = getActiveSupabase();
    if (!client || typeof client.rpc !== "function") return;
    if (!(await hasActiveAuthSession(client))) return;
    try {
      const { data, error } = await client.rpc("get_my_garden_land_tier");
      if (error) {
        console.warn("TodayForest land tier DB read skipped:", error.message || error);
        return;
      }
      const remoteTier = normalizeLandTier(data);
      if (remoteTier !== getSavedGardenTier()) {
        try {
          localStorage.setItem(GARDEN_LAND_TIER_KEY, String(remoteTier));
        } catch (_) {}
        applyGardenLandTier(remoteTier, 0);
      }
    } catch (_) {
      // ignore RPC unavailability before SQL migration
    }
  }

  async function syncFriendGardenLandTier(friendId) {
    resetFriendGardenLandTier();
    const client = getActiveSupabase();
    if (!friendId || !client || typeof client.rpc !== "function") return;
    try {
      const { data, error } = await client.rpc("get_friend_garden_land_tier", {
        p_friend_id: friendId,
      });
      if (error) {
        console.warn("TodayForest friend land tier read skipped:", error.message || error);
        return;
      }
      activeFriendLandTier = normalizeLandTier(data);
      applyStageLandTier("friendVisitStage", "friendGardenLandPanBar", activeFriendLandTier, 0, { isFriend: true });
    } catch (_) {
      // keep default 1x before SQL migration
    }
  }

  function setSupabaseClient(client) {
    tfSupabaseClient = client || null;
    if (tfSupabaseClient) {
      syncMyLandTierFromDb();
    }
  }

  function openGardenLandModal() {
    let modal = document.getElementById("gardenLandModal");
    if (modal) modal.remove();

    const stats = readGardenStats();
    const currentTier = getSavedGardenTier();

    modal = document.createElement("div");
    modal.id = "gardenLandModal";
    modal.className = "owl-map-backdrop";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-label", "정원 땅 넓히기");

    const dialog = document.createElement("div");
    dialog.className = "garden-land-dialog";

    const head = document.createElement("div");
    head.className = "owl-map-head";
    const h3 = document.createElement("h3");
    h3.textContent = "🌿 정원 땅 넓히기";
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "owl-map-close";
    closeBtn.textContent = "×";
    closeBtn.setAttribute("aria-label", "닫기");
    closeBtn.addEventListener("click", () => modal.remove());
    head.append(h3, closeBtn);

    const status = document.createElement("p");
    status.className = "garden-land-stats";
    status.textContent = `내 기록 ${stats.days}일 · 보유 숲콩 ${stats.beans}개 (둘 중 하나만 채워도 해금!)`;

    const list = document.createElement("div");
    list.className = "garden-land-list";

    GARDEN_LAND_TIERS.forEach((item) => {
      const unlocked = item.tier === 1 || stats.days >= item.reqDays || stats.beans >= item.reqBeans;
      const isSelected = currentTier === item.tier;
      const card = document.createElement("div");
      card.className = "garden-land-tier-card" + (isSelected ? " is-selected" : "");

      const top = document.createElement("div");
      top.className = "garden-land-tier-top";
      const nameEl = document.createElement("strong");
      nameEl.textContent = item.name;
      const widthEl = document.createElement("span");
      widthEl.className = "garden-land-tier-badge";
      widthEl.textContent = item.widthLabel;
      top.append(nameEl, widthEl);

      const descEl = document.createElement("p");
      descEl.className = "garden-land-tier-desc";
      descEl.textContent = item.desc;

      const foot = document.createElement("div");
      foot.className = "garden-land-tier-foot";
      const reqEl = document.createElement("small");
      reqEl.textContent = item.tier === 1 ? "기본 제공" : `기록 ${item.reqDays}일 또는 숲콩 ${item.reqBeans}개`;

      const actionBtn = document.createElement("button");
      actionBtn.type = "button";
      actionBtn.className = "garden-land-apply-btn" + (isSelected ? " is-active" : "");
      if (isSelected) {
        actionBtn.textContent = "적용 중";
        actionBtn.disabled = true;
      } else if (unlocked) {
        actionBtn.textContent = "이 크기로 전환";
        actionBtn.addEventListener("click", () => {
          setSavedGardenTier(item.tier);
          applyGardenLandTier(item.tier, 0);
          modal.remove();
        });
      } else {
        actionBtn.textContent = "미리보기";
        actionBtn.addEventListener("click", () => {
          setSavedGardenTier(item.tier);
          applyGardenLandTier(item.tier, 0);
          modal.remove();
        });
      }
      foot.append(reqEl, actionBtn);
      card.append(top, descEl, foot);
      list.appendChild(card);
    });

    const note = document.createElement("p");
    note.className = "garden-land-note";
    note.textContent = "기존 장식·나무·우체통 위치는 가운데 기본 영역(390px)에 그대로 안전하게 유지돼요.";

    dialog.append(head, status, list, note);
    modal.appendChild(dialog);
    modal.addEventListener("click", (e) => {
      if (e.target === modal) modal.remove();
    });
    document.body.appendChild(modal);
  }

  async function syncMyMailSettingsFromDb() {
    if (isPreviewMode()) return;
    const client = getActiveSupabase();
    if (!client || typeof client.rpc !== "function") return;
    if (!(await hasActiveAuthSession(client))) return;
    try {
      const { data, error } = await client.rpc("get_my_garden_mail_settings");
      if (error || !data) return;
      if (data.home_region_id && REGION_MAP[data.home_region_id]) {
        const st = loadRegions();
        st.homeId = data.home_region_id;
        saveRegions(st);
      }
      if (data.mailbox_skin && MAILBOX_SKINS.some((s) => s.id === data.mailbox_skin)) {
        try { localStorage.setItem(MAILBOX_SKIN_KEY, data.mailbox_skin); } catch (_) {}
        applyMailboxSkin(data.mailbox_skin, "gardenStage");
      }
    } catch (_) {}
  }

  function initGardenLandExpansion() {
    applyGardenLandTier(getSavedGardenTier(), 0);
    applyMailboxSkin(getSavedMailboxSkin(), "gardenStage");
    if (!isPreviewMode() && getActiveSupabase()) {
      syncMyLandTierFromDb();
      syncMyMailSettingsFromDb();
    }
    const btn = document.getElementById("expandGardenLandBtn");
    if (btn && !btn.dataset.landBound) {
      btn.dataset.landBound = "1";
      btn.addEventListener("click", openGardenLandModal);
    }

    // 일반 정원 화면에서는 가짜 데모가 아니라 실제 숲 우체통 허브를 연다
    const stage = document.getElementById("gardenStage");
    if (stage && !document.getElementById("openOwlMapChip")) {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.id = "openOwlMapChip";
      chip.className = "owl-map-entry-chip";
      chip.setAttribute("aria-label", "숲 우체통 및 편지 길 열기");
      chip.textContent = "📮 우체통";
      chip.addEventListener("click", (e) => {
        e.stopPropagation();
        openMailboxHub("sending");
      });
      stage.appendChild(chip);
    }
  }

  window.TodayForestOwlPost = {
    openMapModal,
    openMailboxHub,
    playGardenMailboxDelivery,
    estimateDeliveryHours,
    computeRealDeliveryHours,
    hasExplicitHomeRegion,
    openGardenLandModal,
    applyGardenLandTier,
    applyMailboxSkin,
    setSupabaseClient,
    syncMyLandTierFromDb,
    syncMyMailSettingsFromDb,
    syncFriendGardenLandTier,
    resetFriendGardenLandTier,
    loadRegions,
    REGIONS,
    CARRIERS,
    MAILBOX_SKINS,
  };

  if (document.readyState === "loading") {
    window.addEventListener("DOMContentLoaded", initGardenLandExpansion, { once: true });
  } else {
    initGardenLandExpansion();
  }

  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-owl-track-kind]");
    if (btn) {
      openMapModal({
        kind: btn.getAttribute("data-owl-track-kind") || "owl",
        toName: btn.getAttribute("data-owl-track-to") || "친구",
        progress: Number(btn.getAttribute("data-owl-track-progress") || "0.48"),
      });
      return;
    }
    // 일반 모드(꾸미기 아님)에서 정원 속 숲 우체통을 누르면 실제 우체통 허브 열기
    const stage = document.getElementById("gardenStage");
    if (stage && !stage.classList.contains("is-garden-decorating")) {
      const mailbox = e.target.closest("#gardenStage [aria-label*='우체통']");
      if (mailbox) {
        e.preventDefault();
        openMailboxHub("sending");
      }
    }
  });

  // ?owlPreview=1 → 로그인 없이 육지 길(다람쥐) vs 하늘길(빨간 새) 비교 + 오솔길 자동 전환 체험 열기
  if (new URLSearchParams(window.location.search).get("owlPreview") === "1") {
    const startPreview = () => {
      setTimeout(() => {
        openMapModal({ kind: "squirrel", toName: "부산 친구", progress: 0.62, demo: true });
      }, 250);
    };
    if (document.readyState === "loading") {
      window.addEventListener("DOMContentLoaded", startPreview, { once: true });
    } else {
      startPreview();
    }
  }
})();
