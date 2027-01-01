/* TODAYFOREST OWL POST MAP & HARRY-POTTER ARRIVAL REPLAY (v1 · 2027-01-02)
 *
 * 기존 /app 편지 보내기·보낸 편지함 안에서 바로 동작합니다:
 * - 내 거점 지역(home) ↔ 친구 거점 지역(dest) 직선거리 ÷ 동물 속도(km/h)
 * - 보낸 편지함 카드의 '지도에서 보기 🦉' 버튼 → 실제 sent_at~available_at 진행률로 이동 표시
 * - 해리포터 부엉이 우편 느낌의 도착 리플레이(밤하늘 강하 + 깃털 + 밀랍 씰 봉투)
 * - ?owlPreview=1 로 로그인 없이도 지도 + 도착 리플레이를 바로 체험할 수 있습니다.
 */
(function () {
  "use strict";

  const REGION_KEY = "todayforest_owl_regions_v1";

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

  function estimateDeliveryHours(fromId, toId, kind) {
    const from = REGION_MAP[fromId] || REGION_MAP.siheung;
    const to = REGION_MAP[toId] || REGION_MAP.busan;
    const carrier = CARRIERS[kind] || CARRIERS.owl;
    const km = Math.max(12, haversineKm(from, to));
    return { km, hours: Math.max(0.5, Math.round((km / carrier.speedKmh) * 10) / 10) };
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

  function quadPoint(p0, p1, p2, t) {
    const mt = 1 - t;
    return {
      x: mt * mt * p0.x + 2 * mt * t * p1.x + t * t * p2.x,
      y: mt * mt * p0.y + 2 * mt * t * p1.y + t * t * p2.y,
    };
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
          <svg viewBox="0 0 420 480" aria-label="수채화 우리나라 지도">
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
            <path id="owlRouteProg" class="owl-route-prog" d="" />
            <g id="owlRegionLayer"></g>
          </svg>
          <div id="owlCarrierHost"></div>
        </div>
        <div class="owl-map-foot">
          <div class="owl-map-status" id="owlMapStatus"></div>
          <div class="owl-map-sub" id="owlMapSub"></div>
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

  function openMapModal({ kind = "owl", toName = "친구", progress = 0.48 } = {}) {
    const modal = ensureMapModal();
    const store = loadRegions();
    const homeSelect = modal.querySelector("#owlHomeSelect");
    const destSelect = modal.querySelector("#owlDestSelect");
    const friendKey = String(toName || "친구").trim();
    let destId = store.friends[friendKey] && REGION_MAP[store.friends[friendKey]] ? store.friends[friendKey] : "busan";
    let homeId = store.homeId;

    homeSelect.innerHTML = "";
    destSelect.innerHTML = "";
    REGIONS.forEach((r) => {
      homeSelect.add(new Option(`내 숲: ${r.full}`, r.id));
      destSelect.add(new Option(`${friendKey}: ${r.full}`, r.id));
    });
    homeSelect.value = homeId;
    destSelect.value = destId;

    function draw() {
      const from = REGION_MAP[homeId];
      const to = REGION_MAP[destId];
      const carrier = CARRIERS[kind] || CARRIERS.owl;
      const t = Math.max(0.03, Math.min(1, Number(progress) || 0.48));
      const curve = buildCurve(from, to, carrier.mode);
      const pt = quadPoint(from, { x: curve.cx, y: curve.cy }, to, t);
      const { km, hours } = estimateDeliveryHours(homeId, destId, kind);

      const base = modal.querySelector("#owlRouteBase");
      const prog = modal.querySelector("#owlRouteProg");
      base.setAttribute("d", curve.d);
      prog.setAttribute("d", curve.d);
      const len = base.getTotalLength();
      prog.style.strokeDasharray = `${len}`;
      prog.style.strokeDashoffset = `${len * (1 - t)}`;

      const layer = modal.querySelector("#owlRegionLayer");
      layer.innerHTML = REGIONS.map((r) => {
        const cls = r.id === homeId ? "is-home" : r.id === destId ? "is-dest" : "";
        return `<circle class="owl-region-dot ${cls}" cx="${r.x}" cy="${r.y}" r="${cls ? 6 : 3.8}" />
                <text class="owl-region-label" x="${r.x + r.ldx}" y="${r.y + r.ldy}">${r.label}</text>`;
      }).join("");

      const host = modal.querySelector("#owlCarrierHost");
      host.innerHTML = "";
      const sp = document.createElement("div");
      sp.className = `owl-carrier-sprite is-${carrier.mode}`;
      sp.style.left = `${(pt.x / 420) * 100}%`;
      sp.style.top = `${(pt.y / 480) * 100}%`;
      sp.style.transform = to.x < from.x ? "scaleX(-1)" : "scaleX(1)";
      const img = document.createElement("img");
      img.src = carrier.src;
      img.alt = carrier.name;
      const env = document.createElement("span");
      env.className = "owl-carrier-env";
      env.textContent = "✉️";
      sp.append(img, env);
      host.appendChild(sp);

      modal.querySelector("#owlMapTitle").textContent = `${carrier.emoji} ${friendKey}에게 가는 길`;
      modal.querySelector("#owlMapStatus").textContent =
        t >= 1
          ? `${to.full} 우체통에 편지가 닿았어요`
          : `${carrier.name}가 지금 ${skyArea(pt.x, pt.y)} 지나고 있어요`;
      modal.querySelector("#owlMapSub").textContent =
        `${from.full} → ${to.full} · 약 ${km}km · ${carrier.name} 기준 약 ${hours}시간 (읽음 표시 없음)`;
    }

    homeSelect.onchange = () => {
      homeId = homeSelect.value;
      const cur = loadRegions();
      cur.homeId = homeId;
      saveRegions(cur);
      draw();
    };
    destSelect.onchange = () => {
      destId = destSelect.value;
      const cur = loadRegions();
      cur.friends[friendKey] = destId;
      saveRegions(cur);
      draw();
    };

    draw();
    modal.classList.remove("hidden");
  }

  function ensureArrivalModal() {
    if (arrivalBackdrop) return arrivalBackdrop;
    arrivalBackdrop = document.createElement("div");
    arrivalBackdrop.className = "owl-arrival-backdrop hidden";
    arrivalBackdrop.innerHTML = `
      <div class="owl-arrival-stage" id="owlArrivalStage" role="dialog" aria-modal="true" aria-label="편지 도착 장면">
        <div class="owl-arrival-bg-forest"></div>
        <div class="owl-arrival-stars"></div>
        <div class="owl-arrival-branches"></div>
        <div class="owl-feather f1" id="owlFeather1">🪶</div>
        <div class="owl-feather f2" id="owlFeather2">🪶</div>
        <div class="owl-arrival-carrier is-fly" id="owlArrivalCarrier">
          <img id="owlArrivalImg" src="assets/visitors/forest-owl-idle.svg" alt="편지를 전해 온 숲 친구" />
        </div>
        <div class="owl-wax-envelope" id="owlWaxEnvelope">
          <div class="owl-wax-seal">🦉</div>
          <div class="owl-arrival-stamp" id="owlArrivalStamp">부산에서 도착한 편지</div>
          <div class="owl-arrival-title" id="owlArrivalTitle">부엉이가 조용히 편지를 두고 갔어요</div>
        </div>
        <div class="owl-arrival-hint">봉투를 눌러 밀랍 씰을 열어 보세요</div>
        <button type="button" class="owl-arrival-close" id="owlArrivalClose">편지 열기</button>
      </div>
    `;
    document.body.appendChild(arrivalBackdrop);
    return arrivalBackdrop;
  }

  function playArrivalReplay({ kind = "owl", fromLabel = "부산", title = "따뜻한 안부가 도착했어요", onOpen } = {}) {
    const modal = ensureArrivalModal();
    const carrier = CARRIERS[kind] || CARRIERS.owl;
    const stage = modal.querySelector("#owlArrivalStage");
    const carrierEl = modal.querySelector("#owlArrivalCarrier");
    const img = modal.querySelector("#owlArrivalImg");
    img.src = carrier.src;
    img.alt = carrier.name;
    carrierEl.className = `owl-arrival-carrier is-${carrier.mode}`;
    modal.querySelector("#owlFeather1").textContent = carrier.trace;
    modal.querySelector("#owlFeather2").textContent = carrier.trace;
    modal.querySelector("#owlArrivalStamp").textContent = `${carrier.emoji} ${fromLabel} 소인`;
    modal.querySelector("#owlArrivalTitle").textContent = title;
    modal.querySelector(".owl-wax-seal").textContent = carrier.emoji;

    stage.classList.remove("is-animating");
    modal.classList.remove("hidden");
    void stage.offsetWidth;
    stage.classList.add("is-animating");

    const finish = () => {
      modal.classList.add("hidden");
      if (typeof onOpen === "function") onOpen();
    };
    modal.querySelector("#owlWaxEnvelope").onclick = finish;
    modal.querySelector("#owlArrivalClose").onclick = finish;
    modal.onclick = (e) => {
      if (e.target === modal) finish();
    };
  }

  window.TodayForestOwlPost = {
    openMapModal,
    playArrivalReplay,
    estimateDeliveryHours,
    REGIONS,
    CARRIERS,
  };

  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-owl-track-kind]");
    if (!btn) return;
    openMapModal({
      kind: btn.getAttribute("data-owl-track-kind") || "owl",
      toName: btn.getAttribute("data-owl-track-to") || "친구",
      progress: Number(btn.getAttribute("data-owl-track-progress") || "0.48"),
    });
  });

  // ?owlPreview=1 → 로그인 없이 지도 + 해리포터 원근 도착 리플레이 즉시 체험
  if (new URLSearchParams(window.location.search).get("owlPreview") === "1") {
    const startPreview = () => {
      setTimeout(() => {
        playArrivalReplay({
          kind: "owl",
          fromLabel: "부산",
          title: "부엉이가 밤하늘을 건너 편지를 두고 갔어요",
          onOpen: () => openMapModal({ kind: "owl", toName: "부산 친구", progress: 0.62 }),
        });
      }, 350);
    };
    if (document.readyState === "loading") {
      window.addEventListener("DOMContentLoaded", startPreview, { once: true });
    } else {
      startPreview();
    }
  }
})();
