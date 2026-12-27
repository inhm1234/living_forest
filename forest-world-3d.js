/* =========================================================
 * 오늘의숲 · 「모두의 숲」 3D 빌보드 숲 — forest-world-3d.js (world3d-v1)
 *
 *  1단계 숨김 모드(?world3d=1): 기존 2D 「모두의 숲」 위에 얹는 렌더 레이어 + 2D DOM 브리지.
 *
 *  · 핵심 탐색: 오솔길 산책 경로(pathT 0~1)를 따라 걷습니다 — 돌길 뜰 → 개울가 갈림길 → 징검다리 →
 *    햇살 언덕 → 달빛 숲. 위/아래 드래그(와 마우스 휠)가 관성(damping)과 함께 pathT 를 앞뒤로 움직이고,
 *    좌/우 드래그는 길 진행 방향 기준 ±90°(±π/2) 자유 시선(yawOffset)으로 고개를 돌립니다.
 *    카메라 높이는 실제 지형 높이(getTerrainHeight) + 눈높이(EYE_H)이며 개울/징검다리에서도 물 위입니다.
 *  · 나무 배치: Supabase get_world_trees 의 실제 나무(현재 섹터)를
 *    forest-world-3d-anchors.js 의 결정론 앵커(2D 지형 X·Z 유기적 군락)에 세우고,
 *    그 뒤·옆과 오솔길 양옆·테두리 능선은 장식 숲(배경 나무, resolveDecoForest)이 채웁니다.
 *    장식 나무는 realTrees 가 아니라 InstancedMesh 풀(decoPools)로만 그리므로 픽·관찰 카드 대상이 아니고,
 *    이용자 나무·빈 자리(보호 상자)를 가리지 않는 자리에만 결정론적으로 놓입니다(하트·리본 스프라이트 7~10단계는 이용자 전용).
 *  · 앞 나무 반투명: 나무를 탭하거나 '내 나무로'로 선택되면 카메라가 그 나무로 다가가고,
 *    카메라–대상 나무 시야를 가로막는 앞쪽 나무만 alpha 0.32 로 부드럽게 비칩니다.
 *  · 쓰기 0: 새 RPC·테이블 없음. 읽기(get_world_trees)만. 마음 남기기·관찰 카드·이웃·답장은
 *    숨겨진 2D DOM(.world-tree/.world-slot) 합성 클릭으로 기존 forest-world.js 핸들러를 그대로 태웁니다.
 *  · 공개 표면: create({host, api, flags}) → controller. window 오염은 컨트롤러 하나뿐.
 * ========================================================= */
import {
  clamp, lerp, smooth, mulberry32, hashString, hash2, vnoise, fbm,
  riverX, riverSlope, distRiver, baseHills, getTerrainHeight, PATH, PATH_MAIN_RAW, distPath, catmull,
  SLOT_KEYS, SLOT_ZONES, WALK_Z_MAX, WALK_Z_MIN, WALK_X_MIN, WALK_X_MAX,
  resolveSectorAnchors, slotIdFor, parseSlotId, heightForStage, SECTOR3D, HALF, WATER_Y,
  resolveDecoForest, decoBlocksView, DECO_LIMITS, DECO_LAYOUT,
} from "./forest-world-3d-anchors.js";

export const VERSION = "world3d-v1";
const ASSET = "./assets/world3d/v1/";
const PI = Math.PI, TWO_PI = PI * 2;

/* 나무 컷아웃 원본 크기(가로×세로 px) — tree_meta.json / 3D 데모와 동일 */
const TREE_META = {
  1: [226, 158], 2: [180, 148], 3: [291, 346], 4: [291, 291], 5: [341, 340], 6: [448, 361], 7: [408, 433],
  8: [420, 421], 9: [435, 406], 10: [432, 411], 11: [438, 401], 12: [434, 406], 13: [463, 411], 14: [449, 405],
};
const TREE_ASPECT = {}; for (const s in TREE_META) TREE_ASPECT[s] = TREE_META[s][0] / TREE_META[s][1];
/* 장식(배경) 나무 색조 — 이용자 나무(곱셈 1,1,1 = 가장 밝고 따뜻함)보다 짙고 차갑게:
   숲 배경으로 읽히고, 이용자 나무가 그 사이에서 밝게 도드라집니다. 나무마다 색이 조금씩 다릅니다. */
const DECO_TINTS = [
  [0.72, 0.86, 0.76],   // 깊은 숲 그늘(청록)
  [0.78, 0.90, 0.74],   // 이끼빛 초록
  [0.66, 0.82, 0.80],   // 서늘한 물빛 청록
  [0.88, 0.94, 0.76],   // 햇살 든 연녹
  [0.80, 0.88, 0.90],   // 안개빛 회청
  [0.96, 0.92, 0.74],   // 따스한 크림(드물게)
  [0.74, 0.80, 0.66],   // 짙은 올리브
  [0.84, 0.92, 0.84],   // 연한 이끼
];
const DECO_RIDGE_TINTS = [[0.74, 0.86, 0.86], [0.80, 0.90, 0.88], [0.72, 0.84, 0.84], [0.86, 0.92, 0.84]];
const PROP_TEX = {
  tuft: "tuft_a.webp", gcA: "grass-clump-a.webp", gcB: "grass-clump-b.webp", fern: "fern-clump.webp",
  clover: "clover-patch.webp", wdaisy: "wildflowers-daisy.webp", wpink: "wildflowers-pink.webp",
  daisyW: "white-daisies-wc.webp", pinkW: "pink-wildflower-wc.webp", amber: "amber-mushroom-wc.webp",
  mush: "mushroom-pair-wc.webp", leaf: "leafy-pile-wc.webp", sign: "little-sign-wc.webp",
  stone: "stone_a.webp", moss: "mossy-round-rock-wc.webp", squirrel: "squirrel_a.webp",
  rabbit: "rabbit_a.webp", bird: "bird_a.webp",
};
const TREE_LIKE_PROPS = new Set(["sign", "squirrel", "rabbit", "bird", "moss", "stone"]);

/* 카메라 기본값: 오솔길 산책(경로 따라 이동) + 좌우 ±90° 자유 시선 */
const EYE_H = 3.0;                  // 지형 위 눈높이(m) — 살짝 높은 3인칭 산책 시점
const PITCH_BASE = -0.15;           // 기본 시선: 수평에서 약 8.6° 아래(길과 나무를 함께)
const YAW_LIMIT = PI / 2;           // 길 진행 방향 기준 좌우 ±90° 자유 시선
const ZOOM_MIN = 0.66, ZOOM_MAX = 1.65;
const WALK_M_PER_PX = 0.045;        // 세로 드래그 1px = 0.045m 산책(위로 끌면 앞으로)
/* 어지러움 완화(2026-12-27): 좌우 회전 감도·관성을 20~30% 부드럽게, 길 굽이·걷기 스무딩 미세 조정.
   기존값 → 새값: 회전 감도(화면 폭 62%→80% 드래그 = ±90°, −22.5%) · 시선 추종 9.5→7.0/s(−26%) ·
   위치 추종 9.5→8.2/s(−14%) · 관성 감쇠 9.0→7.2/s(−20%) · 최대 관성 속도 0.42→0.36 ·
   길 굽이 추종 8→6/s(−25%)·최대 회전 1.35→1.0 rad/s(≈77→57°/s) · 발걸음 흔들림 0.045→0.030m · 8.2→7.0 rad/s */
const YAW_DRAG_FRAC = 0.80;         // 화면 폭의 80% 드래그 = ±90° (기존 0.62)
const YAW_FOLLOW = 7.0;             // 좌우 시선 추종(1/s) (기존 9.5)
const WALK_FOLLOW = 8.2;            // 오솔길 위치 추종(1/s) (기존 9.5)
const WALK_INERTIA = 7.2;           // 손을 뗀 뒤 관성 감쇠(1/s) (기존 9.0)
const WALK_VEL_MAX = 0.36;          // pathT/s 최대 관성 속도 (기존 0.42)
const PATH_TURN_FOLLOW = 6.0;       // 길 굽이 진행 방향 추종(1/s) (기존 8)
const PATH_TURN_MAX = 1.0;          // 길 굽이 최대 회전(rad/s, ≈57°/s) (기존 1.35 ≈ 77°/s)
const BOB_AMP = 0.030;              // 발걸음 위아래 흔들림(m) (기존 0.045)
const BOB_RATE = 7.0;               // 발걸음 주기(rad/s) (기존 8.2)
const WHEEL_M_PER_UNIT = 2.4 / 100; // 휠 deltaY 100 = 2.4m
const WATER_FLOOR = WATER_Y + 0.25; // 개울·징검다리 위 최저 발밑 높이(수면 위)
const FADE_ALPHA = 0.32;            // 앞 나무 반투명 목표 alpha (0.30~0.38)
const FADE_OVERLAP = 0.20;          // 대상 나무 화면 사각형을 20% 이상 가리면 반투명

/* 함께하기 3요소(2026-12-27): 실제 나무(realTrees)에만 보이는 흔적·온기, 빈 자리 햇살 단서.
   · 공개 메타데이터(나무 이름·마음 N일째(record_days)·받은 마음(cheer_count))만 사용 — 일기 본문 없음 */
const WARM_NEAR = 10.5;             // 온기 칩이 떠오르기 시작하는 카메라–나무 거리(m)
const WARM_FULL = 8.2;              // 이 안에서는 칩이 완전히 보임
const WARM_MAX_CHIPS = 2;           // 한 번에 최대 2그루까지만
const TAG_FAR = 32;                 // 나무 이름표가 사라지는 거리(m) — 먼 새싹도 이름은 읽히게
const SLOT_HINT_NEAR = 13.0;        // 빈 자리 「여기에 내 나무 심기」 힌트 거리(m)
const SLOT_HINT_FULL = 9.5;

/* 오솔길 산책 경로(섹터 로컬 x,z): 돌길 뜰 → 갈림길 → 개울가 → 징검다리 → 햇살 언덕 → 달빛 숲
   · 서쪽 흙길(돌길 뜰)에서 시작해 실제 2D 오솔길(PATH_MAIN)을 따라 내려와, 개울가 갈림길(PATH_BRANCH)에서
     징검다리(STONES)를 건너 동쪽 햇살 언덕과 달빛 숲 능선을 돕니다. 카메라는 언제나 이 경로 위를 걷습니다.
     (나무 앵커 12자리와 2.3m 이상 떨어지고, 개울은 징검다리 위로만 건넙니다) */
const WALK_ROUTE_RAW = [
  [-10.4, -16.2], [-6.2, -13.6], [-3.4, -12.0], [-1.2, -9.5], [0.1, -6.3], [-0.3, -2.7], [0.2, 0.9], [1.0, 4.5],
  [2.4, 3.6], [4.0, 2.8], [5.4, 2.8], [6.6, 3.4], [7.71, 3.64], [9.42, 2.82], [11.14, 2.22], [12.85, 1.18], [14.57, 0.36],
  [14.6, -1.6], [15.9, -3.4], [17.2, -5.8], [17.0, -8.2], [14.9, -10.4], [14.3, -12.6],
  [15.4, -14.8], [16.4, -15.6], [18.0, -15.4], [19.8, -14.0], [21.0, -11.6], [21.5, -8.6], [21.4, -5.6],
  [20.3, -2.4], [19.3, 0.7], [19.2, 1.9],
];
const WALK_N = 520;
/* 구역 버튼(돌길 뜰·개울가·햇살 언덕·달빛 숲) → 오솔길 위 대표 지점(가장 가까운 경로 지점으로 스냅) */
const ZONE_WALK_AT = {
  stone: { x: -6.6, z: -13.9, yaw: 0.0 },     // 돌길 뜰 — 흙길이 개울가로 내려다보이는 언덕길
  stream: { x: 6.2, z: 3.25, yaw: 0.78 },     // 개울가 — 징검다리 첫 돌 앞 냇가, 돌다리가 건너편까지 이어짐(왼쪽 44° 시선)
  hill: { x: 16.3, z: -4.1, yaw: 0.0 },       // 햇살 언덕 — 개울 건너 동쪽 언덕 능선
  moon: { x: 21.3, z: -5.3, yaw: 0.0 },       // 달빛 숲 — 동쪽 능선에서 개울 굽이를 내려다보는 길
};
const WALK_ZONE_ORDER = ["stone", "stream", "hill", "moon"];
/* 3D 산책 안내 문구(진입 직후 world3d-boot 의 문구를 이 산책 조작에 맞게 덮어씀) */
const HINT_TEXT_3D = {
  coarse: "위로 끌어 오솔길 산책 · 좌우로 둘러보기 · 나무를 톡",
  fine: "휠·위아래로 오솔길 산책 · 좌우로 둘러보기 · 나무를 클릭",
};

export async function create({ host, api, flags = {} }) {
  const THREE = window.THREE;
  if (!THREE) throw new Error("three-missing");
  const interact = flags.interact !== false;
  const reducedMotion = Boolean(flags.reducedMotion);
  const debugPanel = Boolean(flags.debug);
  const onError = typeof flags.onError === "function" ? flags.onError : () => {};
  let alive = true;
  let disposed = false;

  /* ============================================================
     0. Renderer / scene / camera
     ============================================================ */
  /* 모바일(터치·소형 기기)은 플래그십이어도 GPU 여유가 크지 않아 low 트랙(안티앨리어스 끔 · DPR 1.25 · 소품 밀도 low)으로 그립니다.
     데스크톱은 기존과 같습니다(안티앨리어스 켬 · DPR 2 · high 밀도). */
  const uaStr = (typeof navigator !== "undefined" && navigator.userAgent) || "";
  const coarsePointer = (() => { try { return window.matchMedia("(pointer: coarse)").matches; } catch (e) { return false; } })();
  const mobileLike = coarsePointer || /Android|iPhone|iPad|iPod|Mobile/i.test(uaStr)
    || ((navigator.maxTouchPoints || 0) > 0 && Math.min(window.innerWidth || 9999, window.innerHeight || 9999) < 700);
  const lowHint = flags.tier === "low" || reducedMotion || mobileLike;
  const renderer = new THREE.WebGLRenderer({ antialias: !lowHint, alpha: false, powerPreference: "high-performance", preserveDrawingBuffer: false });
  let glInfo = "";
  try {
    const gl = renderer.getContext();
    const dbg = gl.getExtension("WEBGL_debug_renderer_info");
    glInfo = String((dbg && gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) || gl.getParameter(gl.RENDERER) || "");
  } catch (e) { /* ignore */ }
  const softwareGL = /swiftshader|llvmpipe|software|basic render|microsoft basic/i.test(glInfo);
  const antialiasOn = !!(renderer.getContext().getContextAttributes() || {}).antialias;
  let tier = (flags.tier === "low" || softwareGL || reducedMotion || mobileLike) ? "low" : "high";
  /* low/모바일 DPR 상한 1.5 → 1.25 (픽셀 약 31%↓). 40ms 초과 창이 잡히면 1.0까지 자동 적응합니다. */
  let dprCap = tier === "low" ? 1.25 : 2;
  const setDpr = () => renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
  setDpr();
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0xe2efe2, 1);
  renderer.domElement.className = "world3d-canvas";
  renderer.domElement.setAttribute("role", "img");
  renderer.domElement.setAttribute("aria-label", "모두의 숲 3D 화면 — 위아래로 끌어 오솔길을 걷고, 좌우로 둘러보고, 나무를 눌러 관찰 카드를 열 수 있어요");
  host.appendChild(renderer.domElement);
  const canvas = renderer.domElement;

  const scene = new THREE.Scene();
  const MOODS = buildMoods(THREE);
  const cur = cloneMood(MOODS.day);   // 현재 보간된 팔레트
  let moodTarget = MOODS.day;
  scene.fog = new THREE.FogExp2(MOODS.day.fog, MOODS.day.fogDensity);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 700);
  const hemi = new THREE.HemisphereLight(MOODS.day.hemiSky, MOODS.day.hemiGround, MOODS.day.hemiI);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(MOODS.day.sun, MOODS.day.sunI);
  sun.position.set(-18, 30, -24);
  scene.add(sun); scene.add(sun.target);

  /* ---- Textures ---- */
  const TL = new THREE.TextureLoader();
  let pendingTex = 0; let texResolve; const texPromise = new Promise((r) => (texResolve = r));
  const texFailures = [];
  function tex(file, opt = {}) {
    pendingTex += 1;
    const t = TL.load(ASSET + file, () => { pendingTex -= 1; if (pendingTex === 0) texResolve(); }, undefined, () => {
      texFailures.push(file); pendingTex -= 1; if (pendingTex === 0) texResolve();
    });
    t.colorSpace = THREE.SRGBColorSpace;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
    if (opt.premult !== false) t.premultiplyAlpha = true;
    /* 빌보드는 항상 카메라를 향해 비스듬한 각도가 드물어, low/모바일에서는 이방성 필터링을 2x로 낮춰 텍스처 샘플링 비용을 아낍니다. */
    t.anisotropy = Math.min(tier === "low" ? 2 : 8, renderer.capabilities.getMaxAnisotropy());
    return t;
  }

  /* ============================================================
     1. Sky dome · distant ridges · terrain · water · stones  (수채화 3D 데모 이식)
     ============================================================ */
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
    uniforms: {
      uTop: { value: new THREE.Color(MOODS.day.skyTop) }, uMid: { value: new THREE.Color(MOODS.day.skyMid) }, uHorizon: { value: new THREE.Color(MOODS.day.skyHorizon) },
      uFog: { value: new THREE.Color(MOODS.day.fog) }, uSunDir: { value: MOODS.day.vSunDir.clone() }, uSunColor: { value: new THREE.Color(MOODS.day.sun) },
      uTime: { value: 0 }, uDusk: { value: 0 },
    },
    vertexShader: `
      varying vec3 vDir;
      void main(){
        vDir = normalize(position);
        vec4 mv = viewMatrix * vec4((modelMatrix * vec4(position, 1.0)).xyz, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_Position.z = gl_Position.w * 0.99999;
      }`,
    fragmentShader: `
      precision highp float;
      varying vec3 vDir;
      uniform vec3 uTop, uMid, uHorizon, uFog, uSunColor, uSunDir;
      uniform float uTime, uDusk;
      float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        float a=h21(i), b=h21(i+vec2(1.0,0.0)), c=h21(i+vec2(0.0,1.0)), d=h21(i+vec2(1.0,1.0));
        return mix(mix(a,b,f.x), mix(c,d,f.x), f.y); }
      float fb(vec2 p){ return vn(p)*0.62 + vn(p*2.13+5.2)*0.38; }
      void main(){
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.24, h));
        col = mix(col, uTop, smoothstep(0.16, 0.8, h));
        col = mix(uFog, col, smoothstep(-0.08, 0.02, h));
        float sd = max(dot(d, normalize(uSunDir)), 0.0);
        col += uSunColor * (pow(sd, 260.0) * 1.5 + pow(sd, 18.0) * 0.32 + pow(sd, 3.0) * 0.10);
        vec2 cp = d.xz / (abs(d.y) + 0.32) * 1.35;
        float cl = fb(cp + vec2(uTime * 0.006, 0.0));
        cl = smoothstep(0.50, 0.82, cl) * smoothstep(0.015, 0.2, h) * (1.0 - smoothstep(0.55, 0.92, h));
        vec3 cloudCol = mix(vec3(1.0, 0.985, 0.955), uSunColor, 0.35);
        col = mix(col, cloudCol, cl * 0.58 * (1.0 - uDusk * 0.35));
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(320, 24, 12), skyMat);
  sky.renderOrder = -10; sky.frustumCulled = false;
  scene.add(sky);

  const ridges = [];
  (function buildRidges() {
    const cfg = [
      { r: 56, top: 10.5, amp: 3.4, seed: 0.7, freq: [3, 7, 13], base: -10 },
      { r: 70, top: 15.5, amp: 4.4, seed: 2.1, freq: [2, 5, 11], base: -10 },
      { r: 86, top: 21.0, amp: 5.2, seed: 4.4, freq: [3, 6, 9], base: -10 },
    ];
    cfg.forEach((c, li) => {
      const SEG = 110, pos = [], idx = [], vv = [];
      for (let i = 0; i <= SEG; i++) {
        const a = i / SEG * TWO_PI;
        const top = c.top + c.amp * (0.5 + 0.5 * Math.sin(a * c.freq[0] + c.seed)) + c.amp * 0.45 * Math.sin(a * c.freq[1] + c.seed * 2.3) + c.amp * 0.22 * Math.sin(a * c.freq[2] + c.seed * 3.1);
        const x = Math.cos(a) * c.r, z = Math.sin(a) * c.r;
        pos.push(x, c.base, z, x, top, z); vv.push(0, 1);
        if (i < SEG) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute("aV", new THREE.Float32BufferAttribute(vv, 1));
      g.setIndex(idx);
      const mat = new THREE.ShaderMaterial({
        side: THREE.DoubleSide, depthWrite: true, depthTest: true, fog: false,
        uniforms: { uTop: { value: MOODS.day.cRidge[li].clone() }, uBottom: { value: new THREE.Color(MOODS.day.fog) }, uMist: { value: new THREE.Color(MOODS.day.fog) } },
        vertexShader: `attribute float aV; varying float vV; void main(){ vV = aV; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `varying float vV; uniform vec3 uTop, uBottom, uMist;
          void main(){
            vec3 c = mix(uBottom, uTop, smoothstep(0.05, 0.85, vV));
            c = mix(c, uMist, (1.0 - smoothstep(0.25, 1.0, vV)) * 0.35);
            gl_FragColor = vec4(c, 1.0);
            #include <colorspace_fragment>
          }`,
      });
      const m = new THREE.Mesh(g, mat);
      m.renderOrder = -8 + li; m.frustumCulled = false;
      scene.add(m); ridges.push(mat);
    });
  })();

  const groundGrassTex = tex("ground_grass_wc.webp", { premult: false });
  const groundPathTex = tex("ground_path_wc.webp", { premult: false });
  groundGrassTex.anisotropy = 2; groundPathTex.anisotropy = 2;
  groundGrassTex.wrapS = groundGrassTex.wrapT = THREE.RepeatWrapping;
  groundPathTex.wrapS = groundPathTex.wrapT = THREE.RepeatWrapping;
  groundGrassTex.needsUpdate = true; groundPathTex.needsUpdate = true;
  const groundUniforms = {
    uGrassMap: { value: groundGrassTex }, uPathMap: { value: groundPathTex },
    uTime: { value: 0 }, uDusk: { value: 0 },
    uWarm: { value: new THREE.Color(MOODS.day.warm) }, uWarmAmt: { value: MOODS.day.warmAmt },
  };
  const PAL = {
    wet: new THREE.Color(0x6cb080), emerald: new THREE.Color(0x519f74), meadow: new THREE.Color(0x9acd72),
    light: new THREE.Color(0xb2d97e), sunny: new THREE.Color(0xdde28c), cream: new THREE.Color(0xefe5aa),
    sand: new THREE.Color(0xe6d6a8), pebble: new THREE.Color(0xd2c9b4), dirt: new THREE.Color(0xdfb784), dirtDark: new THREE.Color(0xc59a62),
    bedDeep: new THREE.Color(0x4f8a8a),
  };
  const _c1 = new THREE.Color(), _c2 = new THREE.Color();
  function terrainColor(x, z, h, d, pd, out) {
    const n1 = fbm(x * 0.33 + 11, z * 0.33 + 3), n2 = fbm(x * 1.15 + 5, z * 1.15 + 9);
    _c1.copy(PAL.meadow).lerp(PAL.light, clamp(smooth(0.1, 1.9, h) * 0.62 + (n1 - 0.5) * 0.55 + 0.18, 0, 1));
    _c1.lerp(PAL.sunny, clamp(smooth(1.9, 3.6, h + (n1 - 0.5) * 1.3) * 0.88, 0, 1));
    _c1.lerp(PAL.cream, clamp(smooth(3.7, 6.2, h + (n2 - 0.5) * 1.1) * 0.8, 0, 1));
    _c1.lerp(PAL.wet, clamp((1 - smooth(4.8, 10.0, d)) * 0.78, 0, 1));
    _c1.lerp(PAL.emerald, clamp((1 - smooth(2.4, 5.6, d)) * 0.85, 0, 1));
    const sandF = clamp((1 - smooth(4.6, 8.6, d)) * smooth(-1.1, -0.42, h) * (0.8 + 0.25 * n2), 0, 1);
    _c1.lerp(PAL.sand, sandF * 0.92);
    const bedF = clamp((1 - smooth(3.6, 5.2, d)) * smooth(-0.35, -0.7, h), 0, 1);
    _c1.lerp(PAL.pebble, bedF * 0.7);
    _c1.lerp(PAL.bedDeep, clamp((1 - smooth(0.4, 3.4, d)) * 0.85, 0, 1));
    const pf = 1 - smooth(0.5, 1.35 + n1 * 0.7, pd);
    if (pf > 0.002) {
      _c2.copy(PAL.dirt).lerp(PAL.dirtDark, clamp(smooth(0.45, 0.95, n2) * 0.5, 0, 1));
      _c1.lerp(_c2, pf * 0.93);
    }
    const wetF = 1 - smooth(0.0, 0.8, h - WATER_Y);
    if (wetF > 0.01) { _c2.setRGB(0.36, 0.30, 0.22); _c1.lerp(_c2, wetF * 0.20); }
    const v = 0.93 + (n1 - 0.5) * 0.17 + (n2 - 0.5) * 0.11;
    out[0] = clamp(_c1.r * v, 0, 1); out[1] = clamp(_c1.g * v, 0, 1); out[2] = clamp(_c1.b * v, 0, 1);
    out[3] = pf; out[4] = clamp(sandF + bedF, 0, 1);
  }
  function buildTerrain() {
    /* 지면 200×200(80,000 tri) → 96×96(18,432 tri). 수채화 언덕은 1m 격자로도 매끄럽고,
       버텍스 셰이딩·시작 시 지형 계산(40,401 → 9,409 정점)이 4.3배 가벼워집니다. */
    const SEG = 96, SIZE = 90;
    const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
    geo.rotateX(-PI / 2);
    const pos = geo.attributes.position, uv = geo.attributes.uv;
    const colors = new Float32Array(pos.count * 3);
    const masks = new Float32Array(pos.count * 3);
    const col = [0, 0, 0, 0, 0];
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const h = getTerrainHeight(x, z);
      pos.setY(i, h);
      const d = distRiver(x, z), pd = distPath(x, z);
      terrainColor(x, z, h, d, pd, col);
      colors[i * 3] = col[0]; colors[i * 3 + 1] = col[1]; colors[i * 3 + 2] = col[2];
      masks[i * 3] = col[3]; masks[i * 3 + 1] = col[4];
      masks[i * 3 + 2] = clamp(1 - smooth(0.02, 0.95, h - WATER_Y), 0, 1);
      uv.setXY(i, (x + HALF) / SIZE, (z + HALF) / SIZE);
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geo.setAttribute("aMask", new THREE.BufferAttribute(masks, 3));
    geo.computeVertexNormals();
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    mat.customProgramCacheKey = () => "wcGround_v1";
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, groundUniforms);
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nattribute vec3 aMask; varying vec3 vMask; varying vec2 vWPos;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvMask = aMask; vWPos = position.xz;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>
          varying vec3 vMask; varying vec2 vWPos;
          uniform sampler2D uGrassMap, uPathMap;
          uniform float uTime, uDusk, uWarmAmt; uniform vec3 uWarm;
          float ghash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float gnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
            float a = ghash(i), b = ghash(i+vec2(1.0,0.0)), c = ghash(i+vec2(0.0,1.0)), d = ghash(i+vec2(1.0,1.0));
            return mix(mix(a,b,f.x), mix(c,d,f.x), f.y); }
          float gfbm(vec2 p){ return gnoise(p)*0.55 + gnoise(p*2.13+5.2)*0.30 + gnoise(p*4.3+9.1)*0.15; }
          /* 모바일 GPU 아끼기: 저주파 결(잔디 얼룩·바람 띠)은 2옥타브로 충분해 sin 해시 16회를 덜 씁니다. */
          float gfbm2(vec2 p){ return gnoise(p)*0.62 + gnoise(p*2.13+5.2)*0.38; }
          vec2 grot(vec2 p, float a){ float c = cos(a), s = sin(a); return vec2(c*p.x - s*p.y, s*p.x + c*p.y); }
        `)
        .replace("#include <map_fragment>", `
          vec2 P = vWPos;
          float nLo = gfbm2(P * 0.075 + 3.1);
          float nMd = gfbm2(P * 0.55);
          float nHi = gfbm2(P * 1.9 + 4.0);
          float nDrift = gfbm2(P * 0.15 + vec2(uTime * 0.011, uTime * 0.007));
          float nSpk = gnoise(P * 0.46 - vec2(uTime * 0.02, 0.0));
          float nCloud = gnoise(P * 0.034 + vec2(uTime * 0.006, 1.7));
          vec3 g1 = texture2D(uGrassMap, P * 0.082).rgb;
          vec3 g2 = texture2D(uGrassMap, grot(P, 1.15) * 0.185 + vec2(0.37, 0.11)).rgb;
          vec3 g3 = texture2D(uGrassMap, grot(P, 2.35) * 0.415 + vec2(0.71, 0.53)).rgb;
          vec3 grassTex = (g1 * 0.46 + g2 * 0.30 + g3 * 0.24) * 1.34;
          float glum = dot(grassTex, vec3(0.2126, 0.7152, 0.0722));
          grassTex = mix(vec3(glum), grassTex, 0.56);
          grassTex = (grassTex - 0.83) * 1.24 + 0.83;
          float b1 = gnoise(vec2(P.x * 4.2 + P.y * 1.2, P.y * 1.15 - P.x * 0.75) + 17.0);
          float b2 = gnoise(vec2(P.x * 8.6 - P.y * 2.4, P.y * 2.4 + P.x * 1.4) + 41.0);
          float stroke = (b1 * 0.58 + b2 * 0.42) - 0.5;
          grassTex *= 1.0 + stroke * 0.17;
          grassTex *= mix(vec3(1.03, 1.0, 0.98), vec3(0.96, 1.02, 0.99), nLo);
          vec3 p1 = texture2D(uPathMap, P * 0.115 + vec2(0.23, 0.31)).rgb;
          vec3 p2 = texture2D(uPathMap, grot(P, 0.85) * 0.30 + vec2(0.61, 0.17)).rgb;
          vec3 pathTex = (p1 * 0.62 + p2 * 0.38) * 1.40;
          float pl = dot(pathTex, vec3(0.2126, 0.7152, 0.0722));
          pathTex = mix(vec3(pl), pathTex, 0.90);
          pathTex = (pathTex - 0.86) * 1.18 + 0.86;
          float edgeN = nMd * 0.62 + nHi * 0.38;
          float pathM = smoothstep(0.13, 0.62, vMask.x + (edgeN - 0.5) * 0.62);
          float sandM = smoothstep(0.06, 0.72, vMask.y + (nHi - 0.5) * 0.28 + (nMd - 0.5) * 0.10);
          float wet = clamp(vMask.z, 0.0, 1.0);
          /* 자갈·모래알 결은 물가(wet > 0)에서만 계산합니다 — 화면 대부분인 육지 픽셀은 4회 sin 을 건너뜁니다. */
          float nSp = 0.0; if (wet > 0.002) nSp = gnoise(P * 9.0);
          vec3 texCol = grassTex;
          texCol = mix(texCol, pathTex, pathM);
          vec3 sandTex = vec3(pl) * vec3(1.02, 0.96, 0.85);
          texCol = mix(texCol, sandTex, sandM * 0.82);
          float gravelF = wet * (0.45 + 0.55 * smoothstep(0.35, 0.65, nHi));
          texCol = mix(texCol, pathTex, gravelF * 0.55);
          float speck = smoothstep(0.74, 0.86, nSp) * wet;
          texCol = mix(texCol, vec3(0.62, 0.56, 0.46), speck * 0.55);
          float fringe = pathM * (1.0 - pathM) * 4.0;
          float tuftN = smoothstep(0.50, 0.74, nHi);
          texCol = mix(texCol, grassTex * vec3(0.82, 1.0, 0.74), fringe * (0.35 + 0.55 * tuftN));
          float wear = smoothstep(0.45, 0.95, vMask.x) * (0.5 + 0.5 * nMd);
          texCol *= 1.0 - wear * 0.10;
          texCol *= mix(vec3(1.0), vec3(0.74, 0.80, 0.74), wet * 0.62);
          float peb = smoothstep(0.60, 0.84, nSp) * wet;
          texCol = mix(texCol, vec3(0.44, 0.46, 0.42) * (0.9 + 0.3 * glum), peb * 0.32);
          float cloud = smoothstep(0.56, 0.86, nCloud);
          texCol *= 1.0 - cloud * 0.085;
          float dl = nDrift * 0.62 + nSpk * 0.38;
          float dapple = smoothstep(0.44, 0.72, dl);
          texCol += vec3(1.0, 0.95, 0.78) * dapple * 0.085 * (1.0 - uDusk * 0.35);
          texCol = mix(texCol, texCol * uWarm * 1.15, uWarmAmt * 0.32 * (1.0 - smoothstep(0.2, 0.9, wet)));
          diffuseColor.rgb *= texCol;
        `);
    };
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false; mesh.name = "ground";
    return mesh;
  }

  /* ---- Water ---- */
  const STONES = [];
  (function () {
    const zc = 2.0, cx = riverX(zc), sl = riverSlope(zc);
    const nl = Math.sqrt(1 + sl * sl);
    const perp = [1 / nl, -sl / nl];
    const offs = [-3.8, -1.9, 0.0, 1.9, 3.8];
    for (let i = 0; i < offs.length; i++) {
      const s = offs[i];
      STONES.push({ x: cx + s * perp[0], z: zc + s * perp[1] + (i === 2 ? 0.22 : 0), r: 0.95 });
    }
  })();
  const waterUniforms = {
    uTime: { value: 0 }, uCam: { value: new THREE.Vector3() },
    uDeep: { value: MOODS.day.c_waterDeep.clone() }, uShallow: { value: MOODS.day.c_waterShallow.clone() },
    uFoamC: { value: MOODS.day.c_foam.clone() }, uSunC: { value: MOODS.day.c_waterSun.clone() }, uSunDir: { value: MOODS.day.vSunDir.clone() },
    uFogColor: { value: new THREE.Color(MOODS.day.fog) }, uFogDensity: { value: MOODS.day.fogDensity },
    uStones: { value: STONES.map((s) => new THREE.Vector4(s.x, s.z, s.r, 1)) },
  };
  function buildWater() {
    const rows = 120, cols = 10, zMin = -47, zMax = 47, halfW = 8.6;
    const pos = [], uv = [], dep = [], idx = [];
    for (let r = 0; r <= rows; r++) {
      const z = lerp(zMin, zMax, r / rows), cx = riverX(z);
      for (let c = 0; c <= cols; c++) {
        const u = c / cols;
        const x = cx + (u - 0.5) * 2 * halfW;
        pos.push(x, WATER_Y, z);
        uv.push(u, (z - zMin) / (zMax - zMin));
        dep.push(clamp(WATER_Y - getTerrainHeight(x, z), 0, 2.0));
      }
    }
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const a = r * (cols + 1) + c, b = a + 1, d = a + cols + 1, e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute("aDepth", new THREE.Float32BufferAttribute(dep, 1));
    g.setIndex(idx);
    const mat = new THREE.ShaderMaterial({
      uniforms: waterUniforms, transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide,
      vertexShader: `
        attribute float aDepth;
        uniform float uTime;
        varying vec2 vUv; varying float vDepth; varying vec3 vWorld; varying float vFogDepth;
        void main(){
          vUv = uv; vDepth = aDepth;
          vec3 p = position;
          float keep = smoothstep(0.0, 0.35, aDepth);
          p.y += (sin(p.z*0.85 + uTime*1.9 + uv.x*7.0)*0.035 + sin(p.z*2.1 - uTime*2.6 + uv.x*13.0)*0.02) * keep;
          vWorld = p;
          vec4 mv = viewMatrix * vec4(p, 1.0);
          vFogDepth = -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        precision highp float;
        uniform float uTime; uniform vec3 uCam;
        uniform vec3 uDeep, uShallow, uFoamC, uSunC, uSunDir, uFogColor; uniform float uFogDensity;
        uniform vec4 uStones[5];
        varying vec2 vUv; varying float vDepth; varying vec3 vWorld; varying float vFogDepth;
        float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        void main(){
          if (vDepth < 0.015) discard;
          float x = vWorld.x, y = vWorld.z, t = uTime;
          float depthN = clamp(vDepth / 1.15, 0.0, 1.0);
          float flow = t * 1.55;
          vec2 q = vec2(x * 0.85, y * 0.62 - flow * 0.62);
          float w1 = sin(q.y*2.1 + sin(q.x*2.3 + 1.3)*1.7 + sin(q.y*0.8 + t*0.22)*1.5);
          float w2 = sin(q.y*3.9 - q.x*1.7 + 2.0 + sin(q.y*1.3 + t*0.45)*1.3);
          float w3 = sin(q.y*7.3 + q.x*4.4 + sin(q.x*3.1 - q.y*1.2 + t*0.6)*2.3);
          float w4 = sin(q.y*13.0 - q.x*6.0 + w1*1.8 + 0.6);
          float ripple = w1*0.44 + w2*0.30 + w3*0.17 + w4*0.09;
          vec3 baseCol = mix(uShallow, uDeep, smoothstep(0.04, 0.80, depthN + 0.12*w1));
          vec3 col = baseCol;
          col += uSunC * smoothstep(0.18, 0.92, ripple) * 0.13;
          col -= uDeep * 0.10 * smoothstep(0.1, 0.9, -ripple);
          float thread = smoothstep(0.80, 0.99, sin(q.y*4.6 + sin(q.x*2.4 + q.y*0.9 + t*0.3)*2.6 + w1*1.5)*0.5 + 0.5);
          thread *= smoothstep(0.30, 0.95, sin(q.x*3.0 + q.y*1.3 + 1.7)*0.5 + 0.5);
          col = mix(col, uFoamC, thread * 0.16 * (0.4 + 0.6*depthN));
          vec2 g = vec2(x*1.35, y*0.60 - t*1.15);
          vec2 gi = floor(g), gf = fract(g);
          float hs = h21(gi);
          float tw = pow(max(sin(t*4.6 + hs*63.0), 0.0), 6.0);
          vec2 dv = gf - 0.5 - (vec2(h21(gi+3.1), h21(gi+7.7)) - 0.5) * 0.65;
          float sp = smoothstep(0.10, 0.0, length(dv)) * step(0.70, hs) * tw;
          col += uSunC * sp * 1.9 * (0.3 + depthN*0.7);
          vec3 V = normalize(uCam - vWorld);
          float fres = pow(1.0 - clamp(V.y, 0.0, 1.0), 2.4);
          col = mix(col, uSunC*0.90 + vec3(0.08), fres * 0.24);
          float bank = smoothstep(0.44, 0.04, vDepth) * (0.55 + 0.45*sin(q.y*9.0 + q.x*8.0 - t*2.4 + w2*2.2));
          bank += smoothstep(0.90, 0.66, vDepth) * 0.32 * smoothstep(0.5, 0.95, sin(q.y*5.2 + q.x*3.0 + w3*1.9)*0.5+0.5);
          float foam = max(bank, 0.0);
          float rippleArc = 0.0;
          for (int i = 0; i < 5; i++) {
            vec4 s = uStones[i];
            vec2 dv2 = vWorld.xz - s.xy;
            vec2 dn = dv2 / vec2(s.z * 1.10, s.z * 0.90);
            float ds = length(dn);
            float ang = atan(dn.y, dn.x);
            float up = smoothstep(-0.7, 0.9, -dn.y);
            float wob = 0.04 * sin(ang * 7.0 + t * 2.1 + float(i));
            float lip = smoothstep(1.17 + wob, 0.99, ds) * smoothstep(0.84, 0.95, ds);
            float outer = smoothstep(1.62 + up * 0.60 + wob, 1.02, ds) * smoothstep(0.94, 1.04, ds);
            float boil = 0.52 + 0.48 * sin(ds * 17.0 - t * 6.5 + ang * 4.0 + float(i) * 1.7);
            float froth = outer * (0.35 + 0.65 * boil) * (0.72 + 0.28 * up);
            float ra = smoothstep(2.5, 1.25, ds) * smoothstep(1.14, 1.32, ds);
            rippleArc = max(rippleArc, ra * smoothstep(0.70, 0.97, sin((ds - 1.10) * 12.0 - t * 3.4 + ang * 2.0) * 0.5 + 0.5));
            foam += clamp(lip * 1.15 + froth * 0.92, 0.0, 1.2);
          }
          foam = clamp(foam, 0.0, 1.0);
          col = mix(col, uFoamC, foam * 0.86);
          col += uSunC * rippleArc * 0.08;
          float alpha = mix(0.74, 0.94, depthN);
          alpha = max(alpha, foam * 0.96);
          float fogF = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
          col = mix(col, uFogColor, fogF);
          gl_FragColor = vec4(col, alpha * (1.0 - fogF * 0.5));
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new THREE.Mesh(g, mat);
    mesh.renderOrder = 2; mesh.frustumCulled = false;
    scene.add(mesh);
  }
  /* 여러 BufferGeometry(position·normal·uv·color)를 정점 배열 수준에서 하나로 합칩니다(같은 재질 → 드로우콜 1). */
  function mergeBufferGeos(list) {
    let vCount = 0, iCount = 0;
    for (const g of list) { vCount += g.attributes.position.count; iCount += g.index.count; }
    const pos = new Float32Array(vCount * 3), nrm = new Float32Array(vCount * 3), uvs = new Float32Array(vCount * 2), col = new Float32Array(vCount * 3), idx = new Uint32Array(iCount);
    let vo = 0, io = 0;
    for (const g of list) {
      const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, c = g.attributes.color, ix = g.index;
      pos.set(p.array.subarray(0, p.count * 3), vo * 3);
      nrm.set(n.array.subarray(0, n.count * 3), vo * 3);
      uvs.set(u.array.subarray(0, u.count * 2), vo * 2);
      col.set(c.array.subarray(0, c.count * 3), vo * 3);
      for (let k = 0; k < ix.count; k++) idx[io + k] = ix.getX(k) + vo;
      vo += p.count; io += ix.count;
      g.dispose();
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    out.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
    out.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
    out.setAttribute("color", new THREE.BufferAttribute(col, 3));
    out.setIndex(new THREE.BufferAttribute(idx, 1));
    return out;
  }
  function buildStones() {
    const stoneTex = tex("stone_wc.webp", { premult: false });
    stoneTex.anisotropy = tier === "low" ? 2 : 4;
    stoneTex.wrapS = stoneTex.wrapT = THREE.RepeatWrapping;
    stoneTex.needsUpdate = true;
    const R = mulberry32(4242);
    const parts = [];
    STONES.forEach((s, i) => {
      /* 38×24(돌당 1,752 tri) → 28×16(840 tri). 둥근 징검다리 실루엣은 그대로입니다. */
      const geo = new THREE.SphereGeometry(1, 28, 16);
      const pos = geo.attributes.position, uv = geo.attributes.uv;
      const seed = i * 2.73 + 1.31;
      const mossAmt = [0.95, 0.55, 0.80, 0.40, 0.70][i % 5];
      const warmStain = [0.25, 0.55, 0.35, 0.50, 0.20][i % 5];
      const lumps = [
        [1.9 + R() * 1.4, R() * 6.28, 0.10 + R() * 0.06],
        [3.3 + R() * 2.0, R() * 6.28, 0.07 + R() * 0.05],
        [5.1 + R() * 2.4, R() * 6.28, 0.04 + R() * 0.035],
      ];
      const sx = s.r * 1.08, sy = s.r * 0.94, sz = s.r * 0.88;
      const cy = WATER_Y + 0.30 - 0.47 * sy;
      for (let vi = 0; vi < pos.count; vi++) {
        let x = pos.getX(vi), y = pos.getY(vi), z = pos.getZ(vi);
        const nx = x, ny = y, nz = z;
        let d = 0;
        for (const L of lumps) d += L[2] * Math.sin(nx * L[0] * 1.9 + L[1]) * Math.cos(nz * L[0] * 1.55 + L[1] * 1.7) * Math.cos(ny * 1.4 + L[1] * 0.6);
        d += 0.034 * Math.sin(nx * 7.1 + seed) * Math.sin(nz * 6.3 + seed * 2.0) * Math.cos(ny * 5.2 + seed * 1.3);
        const rr = 1.0 + d * (y < 0 ? 0.5 : 1.0);
        x *= rr; z *= rr;
        let yy = y > 0 ? y * (0.48 - 0.08 * y) : y * 0.38;
        if (y > 0) yy += 0.055 * Math.sin(nx * 4.3 + seed) * Math.cos(nz * 3.9 + seed * 1.6) + 0.035 * Math.sin(nz * 2.1 + seed * 0.7);
        pos.setXYZ(vi, x, yy, z);
        uv.setXY(vi, (x * 0.52 + 0.5) + i * 0.31, (z * 0.52 + 0.5) + i * 0.47);
      }
      geo.computeVertexNormals();
      const colors = new Float32Array(pos.count * 3);
      const nrm = geo.attributes.normal;
      for (let vi = 0; vi < pos.count; vi++) {
        const x = pos.getX(vi), y = pos.getY(vi), z = pos.getZ(vi);
        const ny = nrm.getY(vi);
        const m1 = Math.sin(x * 3.4 + seed) * Math.cos(z * 2.9 + seed * 1.7) * 0.5 + 0.5;
        const m2 = Math.sin(x * 7.3 - z * 6.1 + seed * 2.2) * 0.5 + 0.5;
        const m3 = Math.sin((x + z) * 11.0 + seed * 3.1) * Math.sin((x - z) * 9.0 + seed) * 0.5 + 0.5;
        const top = smooth(0.15, 0.8, ny) * smooth(-0.1, 0.35, y);
        let moss = smooth(0.60, 0.82, m1 * 0.55 + m2 * 0.45 + top * 0.22 + 0.04 * Math.sin(seed));
        moss *= smooth(0.05, 0.45, ny); moss *= mossAmt;
        const shade = 0.78 + 0.30 * m3 * (0.6 + 0.4 * ny);
        let r = 1.66 * shade, g = 1.61 * shade, b = 1.48 * shade;
        const stain = smooth(0.42, 0.78, m1 * 0.6 + (1 - m2) * 0.4) * warmStain;
        r = lerp(r, 1.76 * shade, stain * 0.6); g = lerp(g, 1.45 * shade, stain * 0.6); b = lerp(b, 1.16 * shade, stain * 0.6);
        r = lerp(r, 1.08, moss * 0.78); g = lerp(g, 1.44, moss * 0.78); b = lerp(b, 0.80, moss * 0.78);
        const wy = cy + y * sy;
        const wet = clamp(1 - smooth(WATER_Y - 0.05, WATER_Y + 0.15, wy), 0, 1);
        const damp = clamp(1 - smooth(WATER_Y + 0.12, WATER_Y + 0.40, wy), 0, 1);
        r *= 1 - wet * 0.46; g *= 1 - wet * 0.40; b *= 1 - wet * 0.34;
        r *= 1 - damp * 0.10; g *= 1 - damp * 0.10; b *= 1 - damp * 0.06;
        colors[vi * 3] = r; colors[vi * 3 + 1] = g; colors[vi * 3 + 2] = b;
      }
      geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
      /* 5개 돌을 하나의 메시로 합칩니다(드로우콜 5 → 1). 스케일·회전·위치를 정점에 직접 적용 */
      const mtx = new THREE.Matrix4().compose(new THREE.Vector3(s.x, cy, s.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), i * 0.7 + 0.2), new THREE.Vector3(sx, sy, sz));
      geo.applyMatrix4(mtx);
      parts.push(geo);
    });
    const mat = new THREE.MeshLambertMaterial({ map: stoneTex, vertexColors: true });
    const m = new THREE.Mesh(mergeBufferGeos(parts), mat);
    m.renderOrder = 1; m.frustumCulled = false; m.name = "stones";
    scene.add(m);
  }

  /* ============================================================
     2. Billboards — instanced pools (props / 안개 숲 나무) + 개별 나무 빌보드(반투명 페이드용)
     ============================================================ */
  const BILL_VS = `
    attribute vec3 aPos; attribute vec2 aScale; attribute vec3 aTint; attribute float aPhase; attribute float aSway; attribute float aBounce;
    uniform vec3 uCam; uniform float uTime; uniform float uWind;
    varying vec2 vUv; varying float vFogDepth; varying vec3 vTint;
    void main(){
      vUv = uv; vTint = aTint;
      float t = uTime;
      float bend = uv.y * uv.y;
      float w1 = sin(t*1.15 + aPos.x*0.33 + aPos.z*0.27 + aPhase);
      float w2 = sin(t*1.9 + aPos.x*0.71 + aPos.z*0.53 + aPhase*1.7);
      float w3 = sin(t*3.3 + uv.x*7.0 + aPos.z*1.9 + aPhase*2.3);
      vec2 windDir = vec2(0.82, 0.38);
      vec2 off = windDir * ((w1*0.72 + w2*0.28) * aSway * uWind * bend);
      off += vec2(-windDir.y, windDir.x) * (w3 * 0.14 * aSway * uWind * uv.y * bend);
      float b = aBounce;
      float sy = aScale.y * (1.0 + b*0.09);
      float sx = aScale.x * (1.0 - b*0.05);
      vec3 base = aPos + vec3(off.x, 0.0, off.y);
      vec3 toCam = uCam - base; toCam.y = 0.0;
      toCam = normalize(toCam + vec3(0.0001, 0.0, 0.0001));
      vec3 right = vec3(toCam.z, 0.0, -toCam.x);
      vec3 wp = base + right * ((uv.x - 0.5) * sx + b * 0.16 * aScale.x * uv.y) + vec3(0.0, 1.0, 0.0) * (uv.y * sy);
      vec4 mv = viewMatrix * vec4(wp, 1.0);
      vFogDepth = -mv.z;
      gl_Position = projectionMatrix * mv;
    }`;
  const BILL_FS = `
    precision highp float;
    uniform sampler2D uMap; uniform vec3 uTint, uWarm, uFogColor; uniform float uFogDensity, uAlphaTest, uShadeBottom, uShadeTop, uWarmAmt;
    varying vec2 vUv; varying float vFogDepth; varying vec3 vTint;
    void main(){
      vec4 tx = texture2D(uMap, vUv);
      float a = tx.a;
      if (a < uAlphaTest) discard;
      float sh = mix(uShadeBottom, uShadeTop, smoothstep(0.0, 0.78, vUv.y));
      vec3 col = tx.rgb * uTint * sh * vTint;
      col += uWarm * a * uWarmAmt * smoothstep(0.40, 1.0, vUv.y) * (0.55 + 0.45 * vUv.x);
      float fogF = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
      col = mix(col, uFogColor * a, fogF);
      gl_FragColor = vec4(col, a);
      #include <colorspace_fragment>
    }`;
  const billMaterials = [];
  const billBaseGeo = new THREE.PlaneGeometry(1, 1);
  billBaseGeo.translate(0, 0.5, 0);

  function makeBillPool(texture, opt) {
    opt = opt || {};
    const pools = [];
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: texture }, uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uWind: { value: 1.0 },
        uTint: { value: new THREE.Color(MOODS.day.tint) }, uWarm: { value: new THREE.Color(MOODS.day.warm) }, uWarmAmt: { value: MOODS.day.warmAmt },
        uFogColor: { value: new THREE.Color(MOODS.day.fog) }, uFogDensity: { value: MOODS.day.fogDensity },
        uAlphaTest: { value: opt.alphaTest !== undefined ? opt.alphaTest : 0.16 },
        uShadeBottom: { value: opt.shadeBottom !== undefined ? opt.shadeBottom : 0.80 },
        uShadeTop: { value: opt.shadeTop !== undefined ? opt.shadeTop : 1.06 },
      },
      vertexShader: BILL_VS, fragmentShader: BILL_FS,
      transparent: true, depthWrite: true, depthTest: true, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    billMaterials.push(mat);
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
    mesh.name = opt.name || "bill";
    mesh.frustumCulled = false;
    mesh.renderOrder = opt.renderOrder !== undefined ? opt.renderOrder : 4;
    mesh.visible = false;
    scene.add(mesh);
    let capacity = 0, geo = null, attrs = null, count = 0;
    function allocate(cap) {
      capacity = Math.max(4, cap);
      if (geo) geo.dispose();
      geo = new THREE.InstancedBufferGeometry();
      geo.index = billBaseGeo.index;
      geo.setAttribute("position", billBaseGeo.attributes.position);
      geo.setAttribute("uv", billBaseGeo.attributes.uv);
      const aPos = new Float32Array(capacity * 3), aScale = new Float32Array(capacity * 2), aPhase = new Float32Array(capacity), aSway = new Float32Array(capacity), aBounce = new Float32Array(capacity);
      const aTint = new Float32Array(capacity * 3); aTint.fill(1);
      geo.setAttribute("aPos", new THREE.InstancedBufferAttribute(aPos, 3));
      geo.setAttribute("aScale", new THREE.InstancedBufferAttribute(aScale, 2));
      geo.setAttribute("aTint", new THREE.InstancedBufferAttribute(aTint, 3));
      geo.setAttribute("aPhase", new THREE.InstancedBufferAttribute(aPhase, 1));
      geo.setAttribute("aSway", new THREE.InstancedBufferAttribute(aSway, 1));
      geo.setAttribute("aBounce", new THREE.InstancedBufferAttribute(aBounce, 1));
      mesh.geometry = geo;
      attrs = { aPos, aScale, aTint, aPhase, aSway, aBounce, nPos: geo.attributes.aPos, nScale: geo.attributes.aScale, nTint: geo.attributes.aTint, nPhase: geo.attributes.aPhase, nSway: geo.attributes.aSway, nBounce: geo.attributes.aBounce };
    }
    return {
      mat, mesh,
      set(items) {
        const len = items.length;
        if (len === 0) { count = 0; if (geo) geo.instanceCount = 0; mesh.visible = false; return; }
        if (len > capacity) allocate(Math.ceil(len * 1.25) + 4);
        for (let i = 0; i < len; i++) {
          const it = items[i];
          attrs.aPos[i * 3] = it.x;
          attrs.aPos[i * 3 + 1] = (it.y !== undefined ? it.y : getTerrainHeight(it.x, it.z)) + (it.yOff || 0);
          attrs.aPos[i * 3 + 2] = it.z;
          attrs.aScale[i * 2] = it.w; attrs.aScale[i * 2 + 1] = it.h;
          const tn = it.tint;
          attrs.aTint[i * 3] = tn ? tn[0] : 1; attrs.aTint[i * 3 + 1] = tn ? tn[1] : 1; attrs.aTint[i * 3 + 2] = tn ? tn[2] : 1;
          attrs.aPhase[i] = it.phase || 0; attrs.aSway[i] = it.sway || 0; attrs.aBounce[i] = 0;
        }
        count = len;
        geo.instanceCount = len;
        attrs.nPos.needsUpdate = true; attrs.nScale.needsUpdate = true; attrs.nTint.needsUpdate = true; attrs.nPhase.needsUpdate = true; attrs.nSway.needsUpdate = true; attrs.nBounce.needsUpdate = true;
        mesh.visible = true;
      },
      get count() { return count; },
      dispose() { if (geo) geo.dispose(); mesh.geometry = null; scene.remove(mesh); mat.dispose(); },
    };
  }

  /* 개별 나무 빌보드(반투명 uFade 지원) — 실제 DB 나무 전용 */
  const TREE_VS = `
    uniform vec3 uOrigin; uniform vec2 uScale; uniform float uPhase, uSway, uBounce;
    uniform vec3 uCam; uniform float uTime; uniform float uWind;
    varying vec2 vUv; varying float vFogDepth;
    void main(){
      vUv = uv;
      float t = uTime;
      float bend = uv.y * uv.y;
      float w1 = sin(t*1.15 + uOrigin.x*0.33 + uOrigin.z*0.27 + uPhase);
      float w2 = sin(t*1.9 + uOrigin.x*0.71 + uOrigin.z*0.53 + uPhase*1.7);
      float w3 = sin(t*3.3 + uv.x*7.0 + uOrigin.z*1.9 + uPhase*2.3);
      vec2 windDir = vec2(0.82, 0.38);
      vec2 off = windDir * ((w1*0.72 + w2*0.28) * uSway * uWind * bend);
      off += vec2(-windDir.y, windDir.x) * (w3 * 0.14 * uSway * uWind * uv.y * bend);
      float b = uBounce;
      float sy = uScale.y * (1.0 + b*0.09);
      float sx = uScale.x * (1.0 - b*0.05);
      vec3 base = uOrigin + vec3(off.x, 0.0, off.y);
      vec3 toCam = uCam - base; toCam.y = 0.0;
      toCam = normalize(toCam + vec3(0.0001, 0.0, 0.0001));
      vec3 right = vec3(toCam.z, 0.0, -toCam.x);
      vec3 wp = base + right * ((uv.x - 0.5) * sx + b * 0.16 * uScale.x * uv.y) + vec3(0.0, 1.0, 0.0) * (uv.y * sy);
      vec4 mv = viewMatrix * vec4(wp, 1.0);
      vFogDepth = -mv.z;
      gl_Position = projectionMatrix * mv;
    }`;
  const TREE_FS = `
    precision highp float;
    uniform sampler2D uMap; uniform vec3 uTint, uWarm, uFogColor; uniform float uFogDensity, uAlphaTest, uShadeBottom, uShadeTop, uWarmAmt, uFade;
    varying vec2 vUv; varying float vFogDepth;
    void main(){
      vec4 tx = texture2D(uMap, vUv);
      float a = tx.a;
      if (a < uAlphaTest) discard;
      float sh = mix(uShadeBottom, uShadeTop, smoothstep(0.0, 0.78, vUv.y));
      vec3 col = tx.rgb * uTint * sh;
      col += uWarm * a * uWarmAmt * smoothstep(0.40, 1.0, vUv.y) * (0.55 + 0.45 * vUv.x);
      float fogF = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
      col = mix(col, uFogColor * a, fogF);
      gl_FragColor = vec4(col, a);
      #include <colorspace_fragment>
      /* 반투명(앞 나무 비치기): 표시 색공간으로 바꾼 뒤 premultiplied rgb·a 를 같은 비율로 줄입니다.
         (색공간 변환 전에 rgb 만 줄이면 감마 때문에 뿌옇게 밝아져 '비치는' 느낌이 사라집니다) */
      float f = clamp(uFade, 0.0, 1.0);
      gl_FragColor = vec4(gl_FragColor.rgb * f, gl_FragColor.a * f);
    }`;
  const treeMaterials = [];   // 모든 나무 빌보드 재질(공통 유니폼 갱신용)

  /* ============================================================
     3. Shadows (instanced soft ellipses)
     ============================================================ */
  const SHADOW_CAP = 820;
  const shadowTex = (function makeShadowTexture() {
    const S = 128, c = document.createElement("canvas"); c.width = c.height = S; const g = c.getContext("2d");
    const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    gr.addColorStop(0, "rgba(0,0,0,0.62)"); gr.addColorStop(0.45, "rgba(0,0,0,0.36)"); gr.addColorStop(0.8, "rgba(0,0,0,0.08)"); gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; return t;
  })();
  const shadowMesh = (function () {
    const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-PI / 2);
    const mat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, color: 0x2e4a30, opacity: 0.62, fog: true });
    const mesh = new THREE.InstancedMesh(geo, mat, SHADOW_CAP);
    mesh.frustumCulled = false; mesh.renderOrder = 1; mesh.count = 0;
    scene.add(mesh);
    return mesh;
  })();
  const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0), _n = new THREE.Vector3(), _p = new THREE.Vector3(), _sc = new THREE.Vector3();
  function terrainNormal(x, z, out) {
    const e = 0.35;
    const hx = getTerrainHeight(x + e, z) - getTerrainHeight(x - e, z);
    const hz = getTerrainHeight(x, z + e) - getTerrainHeight(x, z - e);
    return out.set(-hx, 2 * e, -hz).normalize();
  }
  function writeShadows(list) {
    const n = Math.min(list.length, SHADOW_CAP);
    for (let i = 0; i < n; i++) {
      const s = list[i];
      terrainNormal(s.x + s.rx * 0.25, s.z + s.rz * 0.25, _n);
      _q.setFromUnitVectors(_up, _n);
      _q2.setFromAxisAngle(_up, s.rot || 0);
      _q.multiply(_q2);
      _p.set(s.x, getTerrainHeight(s.x, s.z) + (s.lift || 0.05), s.z);
      _sc.set(s.rx * 2, 1, s.rz * 2);
      _m4.compose(_p, _q, _sc);
      shadowMesh.setMatrixAt(i, _m4);
    }
    shadowMesh.count = n;
    shadowMesh.instanceMatrix.needsUpdate = true;
  }

  /* ============================================================
     4. Atmosphere: god rays · pollen · butterflies
     ============================================================ */
  /* 빛줄기 6장을 하나의 메시로 합칩니다(드로우콜 6 → 1). 기존처럼 카메라를 향해 Y축 빌보드되고,
     장마다 기울기·밝기·위상은 정점 attribute 로 넘깁니다(매 프레임 6개 Mesh 회전·재질 갱신 없음). */
  let godRayMat = null;
  function buildGodRays() {
    const c = document.createElement("canvas"); c.width = 128; c.height = 512; const g = c.getContext("2d");
    g.clearRect(0, 0, 128, 512);
    const R = mulberry32(31);
    const img = g.createImageData(128, 512);
    const streaks = [0.35, 0.52, 0.68, 0.82].map((u) => ({ u, w: 0.05 + R() * 0.06, k: 0.55 + R() * 0.45 }));
    for (let y = 0; y < 512; y++) {
      const v = y / 512;
      const fade = Math.pow(1 - v, 1.6) * smooth(0.0, 0.08, v);
      for (let x = 0; x < 128; x++) {
        const u = x / 128;
        const env = Math.pow(Math.sin(PI * u), 1.6);
        let st = 0.22;
        for (const s of streaks) { const d = Math.abs(u - s.u); st += s.k * Math.exp(-(d * d) / (s.w * s.w)); }
        const a = clamp(fade * env * st, 0, 1);
        const i = (y * 128 + x) * 4;
        img.data[i] = 255; img.data[i + 1] = 255; img.data[i + 2] = 255; img.data[i + 3] = Math.round(a * 255);
      }
    }
    g.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace;
    const defs = [
      [-13, -5, 7, 30, 0.24], [-7.5, -9, 6, 34, 0.22], [-2.5, -7, 7.5, 32, 0.20], [2.0, -11.5, 6, 30, 0.22],
      [-17, 0, 8, 28, 0.26], [-5, 1.5, 5, 26, 0.20],
    ];
    const n = defs.length, NV = n * 4;
    const pos = new Float32Array(NV * 3), uv = new Float32Array(NV * 2);
    const aCenter = new Float32Array(NV * 3), aSize = new Float32Array(NV * 2), aTilt = new Float32Array(NV), aOp = new Float32Array(NV), aPhase = new Float32Array(NV);
    const idx = [];
    const cr = [[0, 0], [1, 0], [0, 1], [1, 1]];
    defs.forEach((d, i) => {
      const gy = getTerrainHeight(d[0], d[1]);
      const cy = gy + d[3] * 0.46;
      for (let k = 0; k < 4; k++) {
        const vi = i * 4 + k;
        uv[vi * 2] = cr[k][0]; uv[vi * 2 + 1] = cr[k][1];
        aCenter[vi * 3] = d[0]; aCenter[vi * 3 + 1] = cy; aCenter[vi * 3 + 2] = d[1];
        aSize[vi * 2] = d[2]; aSize[vi * 2 + 1] = d[3];
        aTilt[vi] = 0.22 + (i % 3) * 0.03; aOp[vi] = d[4] / 0.22; aPhase[vi] = i;
      }
      const b = i * 4; idx.push(b, b + 1, b + 2, b + 2, b + 1, b + 3);
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geo.setAttribute("aCenter", new THREE.BufferAttribute(aCenter, 3));
    geo.setAttribute("aSize", new THREE.BufferAttribute(aSize, 2));
    geo.setAttribute("aTilt", new THREE.BufferAttribute(aTilt, 1));
    geo.setAttribute("aOp", new THREE.BufferAttribute(aOp, 1));
    geo.setAttribute("aPhase", new THREE.BufferAttribute(aPhase, 1));
    geo.setIndex(idx);
    godRayMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide,
      uniforms: { uMap: { value: t }, uColor: { value: MOODS.day.c_god.clone() }, uGodOp: { value: MOODS.day.godOp }, uTime: { value: 0 }, uCam: { value: new THREE.Vector3() } },
      vertexShader: `
        attribute vec3 aCenter; attribute vec2 aSize; attribute float aTilt; attribute float aOp; attribute float aPhase;
        uniform vec3 uCam; uniform float uTime;
        varying vec2 vUv; varying float vOp;
        void main(){
          vUv = uv;
          vec2 q = (uv - 0.5) * aSize;
          float tilt = aTilt + sin(uTime * 0.22 + aPhase) * 0.025;
          vec3 p = vec3(cos(tilt) * q.x - sin(tilt) * q.y, sin(tilt) * q.x + cos(tilt) * q.y, 0.0);
          float yaw = atan(uCam.x - aCenter.x, uCam.z - aCenter.z);
          float cy = cos(yaw), sy = sin(yaw);
          vec3 wp = aCenter + vec3(cy * p.x + sy * p.z, p.y, -sy * p.x + cy * p.z);
          vOp = aOp * (0.86 + 0.14 * sin(uTime * 0.7 + aPhase * 1.9));
          gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
        }`,
      fragmentShader: `
        precision highp float;
        uniform sampler2D uMap; uniform vec3 uColor; uniform float uGodOp;
        varying vec2 vUv; varying float vOp;
        void main(){
          float a = texture2D(uMap, vUv).a;
          gl_FragColor = vec4(uColor, a * uGodOp * vOp);
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new THREE.Mesh(geo, godRayMat);
    mesh.renderOrder = 8; mesh.frustumCulled = false; mesh.name = "godrays";
    scene.add(mesh);
  }
  let pollen = null;
  function buildPollen() {
    const N = tier === "low" ? 180 : 280;
    const base = new Float32Array(N * 3), seed = new Float32Array(N), size = new Float32Array(N);
    const R = mulberry32(99);
    for (let i = 0; i < N; i++) {
      const x = (R() * 2 - 1) * 30, z = (R() * 2 - 1) * 30;
      base[i * 3] = x; base[i * 3 + 1] = Math.max(getTerrainHeight(x, z), WATER_Y) + 0.7 + R() * 7.5; base[i * 3 + 2] = z;
      seed[i] = R(); size[i] = 1.2 + R() * 2.6;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(base, 3));
    g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
    g.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending, fog: false,
      uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(MOODS.day.pollen) }, uPR: { value: Math.min(window.devicePixelRatio || 1, dprCap) }, uFogColor: { value: new THREE.Color(MOODS.day.fog) }, uFogDensity: { value: MOODS.day.fogDensity } },
      vertexShader: `
        attribute float aSeed; attribute float aSize;
        uniform float uTime, uPR; varying float vA;
        void main(){
          float s = aSeed;
          vec3 p = position;
          p.x += sin(uTime*0.21 + s*6.28)*1.4 + sin(uTime*0.07 + s*21.0)*2.4;
          p.z += cos(uTime*0.18 + s*9.0)*1.4 + cos(uTime*0.05 + s*13.0)*2.0;
          p.y += sin(uTime*0.42 + s*12.0)*0.55 + sin(uTime*0.13 + s*4.0)*0.5;
          vec4 mv = viewMatrix * vec4(p, 1.0);
          float dist = -mv.z;
          gl_PointSize = clamp(aSize * uPR * (150.0 / max(dist, 1.0)), 1.0, 22.0);
          vA = (0.55 + 0.45*sin(uTime*1.3 + s*30.0)) * (1.0 - smoothstep(30.0, 70.0, dist)) * smoothstep(0.5, 3.0, dist);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        precision highp float; uniform vec3 uColor; varying float vA;
        void main(){
          vec2 d = gl_PointCoord - 0.5; float r = length(d);
          float a = smoothstep(0.5, 0.0, r); a = a*a;
          gl_FragColor = vec4(uColor * (0.7 + 0.6*a) * vA, a * vA);
          #include <colorspace_fragment>
        }`,
    });
    const pts = new THREE.Points(g, mat);
    pts.frustumCulled = false; pts.renderOrder = 9;
    scene.add(pts);
    pollen = { mat, geo: g, pts };
  }
  let butterflies = [];
  function buildButterflies() {
    const S = 128, c = document.createElement("canvas"); c.width = c.height = S; const g = c.getContext("2d");
    g.clearRect(0, 0, S, S);
    function lobe(cx, cy, rx, ry, rot) { g.save(); g.translate(cx, cy); g.rotate(rot); g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, TWO_PI); g.fill(); g.restore(); }
    g.fillStyle = "rgba(255,255,255,0.96)";
    lobe(76, 46, 42, 40, -0.35); lobe(70, 92, 30, 26, 0.35);
    g.globalCompositeOperation = "source-atop";
    const gr = g.createRadialGradient(62, 40, 4, 62, 40, 60); gr.addColorStop(0, "rgba(255,255,255,0.9)"); gr.addColorStop(0.55, "rgba(255,235,180,0.35)"); gr.addColorStop(1, "rgba(255,190,120,0.22)");
    g.fillStyle = gr; g.beginPath(); g.arc(60, 60, 62, 0, TWO_PI); g.fill();
    g.fillStyle = "rgba(120,80,40,0.5)"; lobe(102, 40, 7, 7, 0); lobe(92, 96, 5, 5, 0);
    g.globalCompositeOperation = "source-over";
    const wt = new THREE.CanvasTexture(c); wt.colorSpace = THREE.SRGBColorSpace;
    const wingGeo = new THREE.PlaneGeometry(0.62, 0.52); wingGeo.translate(0.31, 0, 0); wingGeo.rotateX(-PI / 2);
    const colors = [0xffd45e, 0xff9cc0, 0x8fd2ff, 0xc7a4ff, 0xffb070, 0xfff08a, 0xff8f9a];
    const defs = [
      [2.6, 4.0, 2.3, 0.55, 1.7], [-3.2, 4.6, 2.0, 0.8, 1.5], [2.4, -2.2, 1.8, 0.4, 1.9], [-8.2, 4.6, 2.4, 0.7, 1.8],
      [5.8, 0.2, 2.0, 0.5, 1.4], [-4.6, -5.6, 2.2, 1.1, 2.0], [0.8, 9.2, 2.6, 0.9, 1.6],
    ].slice(0, tier === "low" ? 4 : 7);
    const list = [];
    defs.forEach((d, i) => {
      const grp = new THREE.Group();
      const mat = new THREE.MeshBasicMaterial({ map: wt, color: colors[i % colors.length], transparent: true, alphaTest: 0.08, side: THREE.DoubleSide, depthWrite: false, fog: true });
      const mat2 = mat.clone(); mat2.color = new THREE.Color(colors[i % colors.length]).multiplyScalar(0.86);
      const Rw = new THREE.Mesh(wingGeo, mat); const Lw = new THREE.Mesh(wingGeo, mat2); Lw.scale.x = -1;
      grp.add(Rw, Lw);
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.025, 0.34, 6), new THREE.MeshBasicMaterial({ color: 0x5a4632, fog: true }));
      body.rotation.x = PI / 2; grp.add(body);
      grp.scale.setScalar(0.62 + (i % 3) * 0.08);
      grp.renderOrder = 6; Rw.renderOrder = 6; Lw.renderOrder = 6;
      scene.add(grp);
      list.push({ grp, Rw, Lw, cx: d[0], cz: d[1], rad: d[2], ph: d[3], sp: d[4], hover: 1.35 + (i % 3) * 0.35 });
    });
    butterflies = list;
  }

  /* ============================================================
     5. Click FX: rings · hearts · chime
     ============================================================ */
  const rings = [];
  const RING_SEG = 40;
  for (let i = 0; i < 4; i++) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array((RING_SEG + 1) * 2 * 3), 3));
    const idx = [];
    for (let k = 0; k < RING_SEG; k++) { const a = k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    geo.setIndex(idx);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffcb4e, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    m.visible = false; m.frustumCulled = false; m.renderOrder = 7; scene.add(m);
    rings.push({ mesh: m, t0: -99, life: 0.95, tr: null, s0: 1 });
  }
  const _ringBase = [0.80, 1.0];
  function updateRingMesh(r, scale) {
    const tr = r.tr; if (!tr) return;
    const pos = r.mesh.geometry.attributes.position.array;
    for (let k = 0; k <= RING_SEG; k++) {
      const a = k / RING_SEG * TWO_PI, ca = Math.cos(a), sa = Math.sin(a);
      for (let j = 0; j < 2; j++) {
        const rr = _ringBase[j] * scale;
        const x = tr.x + ca * rr, z = tr.z + sa * rr;
        const o = (k * 2 + j) * 3;
        pos[o] = x; pos[o + 1] = Math.max(getTerrainHeight(x, z), WATER_Y) + 0.12 + j * 0.03; pos[o + 2] = z;
      }
    }
    r.mesh.geometry.attributes.position.needsUpdate = true;
    r.mesh.geometry.computeBoundingSphere();
  }
  const hearts = (function () {
    const S = 128, c = document.createElement("canvas"); c.width = c.height = S; const g = c.getContext("2d");
    g.translate(S / 2, S / 2 + 6); g.scale(1.05, 1.05);
    g.shadowColor = "rgba(255,140,170,0.9)"; g.shadowBlur = 14;
    g.fillStyle = "#ff86a6";
    g.beginPath(); g.moveTo(0, 34); g.bezierCurveTo(-58, -6, -38, -52, 0, -22); g.bezierCurveTo(38, -52, 58, -6, 0, 34); g.fill();
    g.shadowBlur = 0; g.fillStyle = "rgba(255,255,255,0.55)"; g.beginPath(); g.ellipse(-16, -18, 9, 6, -0.6, 0, TWO_PI); g.fill();
    const ht = new THREE.CanvasTexture(c); ht.colorSpace = THREE.SRGBColorSpace;
    const pool = [];
    for (let i = 0; i < 24; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: ht, transparent: true, opacity: 0, depthWrite: false, color: 0xffffff, fog: false }));
      sp.visible = false; sp.renderOrder = 9; scene.add(sp);
      pool.push({ sp, t0: -99, life: 1.6, x0: 0, y0: 0, z0: 0, vx: 0, vy: 1.6, vz: 0, size: 0.5, ph: 0 });
    }
    return pool;
  })();
  function spawnHearts(tr) {
    let n = 0;
    let fx = camera.position.x - tr.x, fz = camera.position.z - tr.z;
    const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
    for (const h of hearts) {
      if (n >= 11) break;
      if (h.t0 + h.life > T) continue;
      h.t0 = T + n * 0.045;
      h.life = 1.35 + Math.random() * 0.6;
      const lat = (Math.random() - 0.5) * tr.w * 0.66;
      const fwd = tr.w * 0.20 + Math.random() * 0.35;
      h.x0 = tr.x - fz * lat + fx * fwd;
      h.y0 = tr.y + tr.h * (0.46 + Math.random() * 0.42);
      h.z0 = tr.z + fx * lat + fz * fwd;
      h.vx = (Math.random() - 0.5) * 0.65; h.vy = 1.15 + Math.random() * 0.95; h.vz = (Math.random() - 0.5) * 0.4;
      h.size = 0.55 + Math.random() * 0.42; h.ph = Math.random() * 6.28;
      h.sp.visible = true;
      n++;
    }
  }
  function spawnRings(tr) {
    let n = 0;
    for (const r of rings) {
      if (n >= 2) break;
      if (r.t0 + r.life > T) continue;
      r.t0 = T + n * 0.14; r.life = 0.95; r.tr = tr; r.s0 = tr.w * 0.30;
      updateRingMesh(r, r.s0);
      r.mesh.visible = true;
      n++;
    }
  }
  let clickCount = 0;
  function doClick(tr) {
    tr.bv += 3.2;
    clickCount += 1;
    spawnRings(tr); spawnHearts(tr);
    if (reducedMotion) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        const ac = new AC(); const o = ac.createOscillator(), g = ac.createGain();
        o.type = "sine"; o.frequency.setValueAtTime(880, ac.currentTime); o.frequency.exponentialRampToValueAtTime(1320, ac.currentTime + 0.12);
        g.gain.setValueAtTime(0.0001, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.06, ac.currentTime + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.45);
        o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + 0.5);
        window.setTimeout(() => ac.close(), 800);
      }
    } catch (e) { /* no audio */ }
  }

  /* ============================================================
     6. Sector content: real trees · empty-slot markers · ambient forest · scatter
     ============================================================ */
  const treeTextures = {};
  for (let s = 1; s <= 14; s++) treeTextures[s] = tex("tree_" + String(s).padStart(2, "0") + ".webp");
  const propTextures = {};
  for (const k in PROP_TEX) propTextures[k] = tex(PROP_TEX[k]);
  const propPools = {};
  const decoPools = {};   // 장식 숲(배경 나무) 스테이지별 InstancedMesh 풀 — 스테이지당 드로우콜 1
  let decoItems = [];     // 현재 섹터 장식 나무(배경) — realTrees 가 아님(픽·관찰 카드 대상 아님)
  let decoLayers = { lane: 0, vista: 0, cluster: 0, scatter: 0, ridge: 0 };
  let decoWalkCache = null;
  const treeGeo = new THREE.PlaneGeometry(1, 1); treeGeo.translate(0, 0.5, 0);

  let currentSector = 0;
  let realTrees = [];      // 현재 섹터의 DB 나무(빌보드)
  let emptySlots = [];     // 현재 섹터의 빈 자리
  let focusTree = null;    // 선택/탭된 나무
  let pendingFocusUserId = "";
  let anchorsNow = resolveSectorAnchors(0);

  /* 빈 자리 마커: 지형을 따라 빛나는 링 + 「＋ 빈 자리」 스프라이트 */
  const slotMarkerTex = (function () {
    const Wd = 256, Hd = 112, c = document.createElement("canvas"); c.width = Wd; c.height = Hd;
    const g = c.getContext("2d");
    const r = 42, x = 14, y = 14, w = Wd - 28, h = Hd - 28;
    g.beginPath();
    g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r); g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r); g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath();
    g.fillStyle = "rgba(255,252,240,0.93)"; g.fill();
    g.lineWidth = 4; g.strokeStyle = "rgba(120,160,120,0.55)"; g.stroke();
    g.fillStyle = "#3f6a52"; g.font = "800 40px 'Pretendard','Noto Sans KR','Malgun Gothic',system-ui,sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText("＋ 빈 자리", Wd / 2, Hd / 2 + 2);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  /* 빈 자리 링 12개를 하나의 메시(드로우콜 1)로 합칩니다. 지형 높이는 자리가 정해질 때 한 번만 계산하고,
     매 프레임은 펄스(반경 ±10%·밝기)만 갱신합니다(이전: 빈 자리마다 매 프레임 176회 getTerrainHeight). */
  const SLOT_RING_R = 1.15;
  const SLOT_RING_V = (RING_SEG + 1) * 2;   // 링 하나의 정점 수(안쪽·바깥쪽 2겹)
  const slotRingGeo = (function () {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(12 * SLOT_RING_V * 3), 3));
    geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(12 * SLOT_RING_V * 4), 4));
    const idx = [];
    for (let s = 0; s < 12; s++) {
      const base = s * SLOT_RING_V;
      for (let k = 0; k < RING_SEG; k++) { const a = base + k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    geo.setIndex(idx);
    return geo;
  })();
  const slotRingMesh = new THREE.Mesh(slotRingGeo, new THREE.MeshBasicMaterial({ color: 0xfff0a8, transparent: true, opacity: 1, vertexColors: true, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  slotRingMesh.frustumCulled = false; slotRingMesh.renderOrder = 7; slotRingMesh.name = "slotRings"; scene.add(slotRingMesh);
  const slotMarkers = (function () {
    const arr = [];
    for (let i = 0; i < 12; i++) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: slotMarkerTex, transparent: true, opacity: 0.96, depthWrite: false, fog: false }));
      sprite.center.set(0.5, 0.0);
      sprite.visible = false; sprite.renderOrder = 8; scene.add(sprite);
      arr.push({ sprite, tr: null, phase: i * 0.9, base: new Float32Array(SLOT_RING_V * 3), cx: 0, cz: 0, active: false });
    }
    return arr;
  })();
  /* 링 하나의 기준 정점(반경 SLOT_RING_R)을 지형 높이와 함께 한 번 구워 둡니다. slot=null 이면 숨김(정점을 한 점으로 접고 투명) */
  function bakeSlotRing(i, tr) {
    const m = slotMarkers[i], off = i * SLOT_RING_V;
    const pos = slotRingGeo.attributes.position.array, col = slotRingGeo.attributes.color.array;
    if (!tr) {
      for (let k = 0; k < SLOT_RING_V; k++) {
        pos[(off + k) * 3] = 0; pos[(off + k) * 3 + 1] = -99; pos[(off + k) * 3 + 2] = 0;
        col[(off + k) * 4 + 3] = 0;
      }
      m.active = false;
      slotRingGeo.attributes.position.needsUpdate = true; slotRingGeo.attributes.color.needsUpdate = true;
      return;
    }
    m.cx = tr.x; m.cz = tr.z;
    const base = m.base;
    for (let k = 0; k <= RING_SEG; k++) {
      const a = k / RING_SEG * TWO_PI, ca = Math.cos(a), sa = Math.sin(a);
      for (let j = 0; j < 2; j++) {
        const rr = _ringBase[j] * SLOT_RING_R;
        const x = tr.x + ca * rr, z = tr.z + sa * rr;
        const o = (k * 2 + j) * 3;
        base[o] = x; base[o + 1] = Math.max(getTerrainHeight(x, z), WATER_Y) + 0.14 + j * 0.03; base[o + 2] = z;
        const po = (off + k * 2 + j) * 3;
        pos[po] = x; pos[po + 1] = base[o + 1]; pos[po + 2] = z;
      }
    }
    m.active = true;
    slotRingGeo.attributes.position.needsUpdate = true;
  }
  function updateSlotRings(t) {
    const pos = slotRingGeo.attributes.position.array, col = slotRingGeo.attributes.color.array;
    let any = false;
    for (let i = 0; i < slotMarkers.length; i++) {
      const m = slotMarkers[i];
      if (!m.active || !m.tr) continue;
      any = true;
      const pulse = reducedMotion ? 1.0 : 1.0 + 0.10 * Math.sin(t * 2.2 + m.phase);
      let boost = 0;
      if (m.pulse !== undefined) { const age = t - m.pulse; if (age >= 0 && age < 0.9) boost = 1 + age * 2.2; }
      const alpha = (reducedMotion ? 0.6 : 0.55 + 0.25 * Math.sin(t * 2.2 + m.phase)) * (1 - Math.min(0.9, (boost - 1) * 0.6));
      const off = i * SLOT_RING_V, base = m.base;
      for (let k = 0; k < SLOT_RING_V; k++) {
        const o = k * 3, po = (off + k) * 3, co = (off + k) * 4;
        pos[po] = m.cx + (base[o] - m.cx) * pulse;
        pos[po + 1] = base[o + 1];
        pos[po + 2] = m.cz + (base[o + 2] - m.cz) * pulse;
        col[co] = 1; col[co + 1] = 1; col[co + 2] = 1; col[co + 3] = alpha;
      }
    }
    if (any) { slotRingGeo.attributes.position.needsUpdate = true; slotRingGeo.attributes.color.needsUpdate = true; }
  }

  /* ============================================================
     6.4 함께하기 3요소 — 사람 나무 흔적 · 스쳐 가는 온기 칩 · 햇살 드는 빈 자리
       · 사람 나무(realTrees)에만: 따뜻한 지면 빛무리(1메시) + 은은한 반딧불(Points 1메시) + 작은 이름표(DOM)
       · 오솔길을 걸어 가까워지면(≤ WARM_NEAR) 가장 가까운 1~2그루에 공개 메타만 담은 유리 온기 칩(DOM)이 떠오름
       · 빈 자리(emptySlots): 햇살 기둥(Instanced 1메시) + 작은 새싹(Instanced 1메시) + 가까우면 「여기에 내 나무 심기」 힌트(DOM)
       · 장식 나무(decoItems)에는 어떤 표식도 붙지 않음 · 쓰기/새 조회 0 · 드로우콜 +4 이내
     ============================================================ */

  /* ---- DOM 오버레이 (캔버스 위 · pointer-events:none → 탭/드래그/휠은 캔버스로 그대로) ---- */
  const belongLayer = document.createElement("div");
  belongLayer.className = "world3d-belong";
  belongLayer.setAttribute("aria-hidden", "true");
  host.appendChild(belongLayer);
  const slotHintEl = document.createElement("div");
  slotHintEl.className = "world3d-slot-hint";
  slotHintEl.innerHTML = '<span aria-hidden="true">🌱</span><b>여기에 내 나무 심기</b>';
  slotHintEl.style.visibility = "hidden";
  belongLayer.appendChild(slotHintEl);

  function belongText(v, max) { return String(v == null ? "" : v).slice(0, max || 40); }

  /* ---- A. 지면 빛무리: 사람 나무 = 따뜻한 금빛 / 빈 자리 = 햇살 든 연둣빛 (합친 메시 하나 · 드로우콜 1) ---- */
  const GLOW_SEG = 14, GLOW_CAP = 24, GLOW_V = 1 + GLOW_SEG * 2;      // 중심 1 + 안쪽 링 14 + 바깥 링 14
  const GLOW_IDX_PER = GLOW_SEG * 9;                                    // 중심 부채 14삼각형 + 링 띠 28삼각형 = 42삼각형
  const glowTex = (function () {
    const S = 128, c = document.createElement("canvas"); c.width = c.height = S; const g = c.getContext("2d");
    const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    gr.addColorStop(0, "rgba(255,255,255,0.95)"); gr.addColorStop(0.36, "rgba(255,255,255,0.60)");
    gr.addColorStop(0.72, "rgba(255,255,255,0.19)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const glowGeo = (function () {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(GLOW_CAP * GLOW_V * 3), 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(GLOW_CAP * GLOW_V * 2), 2));
    geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(GLOW_CAP * GLOW_V * 4), 4));
    const idx = [];
    for (let s = 0; s < GLOW_CAP; s++) {
      const b = s * GLOW_V;
      for (let k = 0; k < GLOW_SEG; k++) {
        const k1 = (k + 1) % GLOW_SEG;
        idx.push(b, b + 1 + k1, b + 1 + k);                                       // 중심 부채(위를 향함)
        const i0 = b + 1 + k, i1 = b + 1 + k1, o0 = b + 1 + GLOW_SEG + k, o1 = b + 1 + GLOW_SEG + k1;
        idx.push(i0, i1, o0, i1, o1, o0);                                         // 안쪽 링 → 바깥 링(위를 향함 · FrontSide)
      }
    }
    geo.setIndex(idx);
    geo.setDrawRange(0, 0);
    return geo;
  })();
  const glowMesh = new THREE.Mesh(glowGeo, new THREE.MeshBasicMaterial({
    map: glowTex, transparent: true, vertexColors: true, depthWrite: false, depthTest: true,
    blending: THREE.AdditiveBlending, side: THREE.FrontSide, fog: false,
  }));
  glowMesh.frustumCulled = false; glowMesh.renderOrder = 2; glowMesh.name = "belongGlow"; scene.add(glowMesh);
  const GLOW_TREE_COL = [1.0, 0.84, 0.5], GLOW_SLOT_COL = [0.9, 0.95, 0.58];
  const glowSpots = [];
  function bakeGlow() {
    glowSpots.length = 0;
    for (const t of realTrees) {
      glowSpots.push({ x: t.x, z: t.z, r: clamp(t.w * 0.62, 1.45, 3.1), phase: t.phase || 0, base: 0.58, col: GLOW_TREE_COL });
    }
    for (const s of emptySlots) {
      glowSpots.push({ x: s.x, z: s.z, r: 1.95, phase: glowSpots.length * 1.9 + 0.6, base: 0.32, col: GLOW_SLOT_COL });
    }
    const n = Math.min(glowSpots.length, GLOW_CAP);
    const pos = glowGeo.attributes.position.array, uv = glowGeo.attributes.uv.array, col = glowGeo.attributes.color.array;
    for (let s = 0; s < n; s++) {
      const g = glowSpots[s], b = s * GLOW_V, rIn = g.r * 0.52;
      const put = (vi, x, z, u, v) => {
        const o = vi * 3; pos[o] = x; pos[o + 1] = Math.max(getTerrainHeight(x, z), WATER_Y) + 0.11; pos[o + 2] = z;
        const q = vi * 2; uv[q] = u; uv[q + 1] = v;
      };
      put(b, g.x, g.z, 0.5, 0.5);
      for (let k = 0; k < GLOW_SEG; k++) {
        const a = k / GLOW_SEG * TWO_PI, ca = Math.cos(a), sa = Math.sin(a);
        put(b + 1 + k, g.x + ca * rIn, g.z + sa * rIn, 0.5 + ca * 0.26, 0.5 + sa * 0.26);
        put(b + 1 + GLOW_SEG + k, g.x + ca * g.r, g.z + sa * g.r, 0.5 + ca * 0.5, 0.5 + sa * 0.5);
      }
      for (let k = 0; k < GLOW_V; k++) { const c = (b + k) * 4; col[c] = g.col[0]; col[c + 1] = g.col[1]; col[c + 2] = g.col[2]; col[c + 3] = 0; }
    }
    glowSpots.length = n;
    glowGeo.setDrawRange(0, n * GLOW_IDX_PER);
    glowGeo.attributes.position.needsUpdate = true; glowGeo.attributes.uv.needsUpdate = true; glowGeo.attributes.color.needsUpdate = true;
    glowMesh.visible = n > 0;
    return n;
  }
  function updateGlow(t) {
    const col = glowGeo.attributes.color.array;
    const cx = camera.position.x, cz = camera.position.z;
    for (let s = 0; s < glowSpots.length; s++) {
      const g = glowSpots[s];
      const d = Math.hypot(g.x - cx, g.z - cz);
      const fade = 1 - smooth(22, 36, d);
      const pulse = reducedMotion ? 1 : 0.84 + 0.16 * Math.sin(t * (g.base > 0.4 ? 1.15 : 1.7) + g.phase);
      const a = g.base * pulse * fade;
      const b = s * GLOW_V;
      for (let k = 0; k < GLOW_V; k++) col[(b + k) * 4 + 3] = a;
    }
    glowGeo.attributes.color.needsUpdate = true;
  }

  /* ---- B. 반딧불: 사람 나무 주변에만 느리게 떠도는 작은 금빛 점 (Points 1메시 · 셰이더 애니메이션) ---- */
  const FF_CAP = 96;
  const fireflies = (function () {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(FF_CAP * 3), 3));
    geo.setAttribute("aPhase", new THREE.BufferAttribute(new Float32Array(FF_CAP), 1));
    geo.setAttribute("aSize", new THREE.BufferAttribute(new Float32Array(FF_CAP), 1));
    geo.setDrawRange(0, 0);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending, fog: false,
      uniforms: { uTime: { value: 0 }, uPR: { value: 1 }, uColor: { value: new THREE.Color(0xffdf9c) } },
      vertexShader: `
        attribute float aPhase; attribute float aSize;
        uniform float uTime, uPR; varying float vA;
        void main(){
          float s = aPhase;
          vec3 p = position;
          p.x += sin(uTime * 0.52 + s * 6.28) * 0.30 + sin(uTime * 0.19 + s * 13.0) * 0.18;
          p.z += cos(uTime * 0.47 + s * 7.7) * 0.30 + cos(uTime * 0.17 + s * 9.0) * 0.18;
          p.y += sin(uTime * 0.78 + s * 11.0) * 0.26 + sin(uTime * 0.30 + s * 4.0) * 0.14;
          vec4 mv = viewMatrix * vec4(p, 1.0);
          float dist = -mv.z;
          gl_PointSize = clamp(aSize * uPR * (32.0 / max(dist, 1.0)), 1.5, 14.0);
          float tw = 0.5 + 0.5 * pow(max(0.0, sin(uTime * 1.45 + s * 24.0)), 1.6);
          vA = tw * (1.0 - smoothstep(26.0, 42.0, dist)) * smoothstep(0.8, 2.4, dist);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        precision highp float; uniform vec3 uColor; varying float vA;
        void main(){
          vec2 d = gl_PointCoord - 0.5; float r = length(d);
          float a = smoothstep(0.5, 0.05, r);
          gl_FragColor = vec4(uColor * (0.85 + 0.35 * a) * vA, a * a * vA);
          #include <colorspace_fragment>
        }`,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false; pts.renderOrder = 9; pts.visible = false; pts.name = "belongFireflies";
    scene.add(pts);
    return { geo, mat, pts };
  })();
  function bakeFireflies(sector) {
    const pos = fireflies.geo.attributes.position.array, ph = fireflies.geo.attributes.aPhase.array, sz = fireflies.geo.attributes.aSize.array;
    let n = 0;
    const per = tier === "low" ? 5 : 8;
    for (const t of realTrees) {
      const rng = mulberry32(hashString(`belong:${sector}:${t.user_id}`));
      for (let i = 0; i < per && n < FF_CAP; i++) {
        const a = rng() * TWO_PI, rr = (0.30 + rng() * 0.36) * t.w;
        const canopy = i < per - 2;
        const y = canopy ? t.y + t.h * (0.14 + rng() * 0.4) : t.y + 0.30 + rng() * 0.5;
        pos[n * 3] = t.x + Math.cos(a) * rr; pos[n * 3 + 1] = Math.max(y, WATER_Y + 0.3); pos[n * 3 + 2] = t.z + Math.sin(a) * rr;
        ph[n] = rng(); sz[n] = 1.9 + rng() * 1.4;
        n++;
      }
    }
    fireflies.geo.setDrawRange(0, n);
    fireflies.geo.attributes.position.needsUpdate = true; fireflies.geo.attributes.aPhase.needsUpdate = true; fireflies.geo.attributes.aSize.needsUpdate = true;
    fireflies.pts.visible = n > 0;
    return n;
  }

  /* ---- C. 빈 자리 햇살 기둥(Instanced 1메시 · 카메라를 향해 Y축 빌보드 · Additive) ---- */
  const beamTex = (function () {
    const Wd = 64, Hd = 256, c = document.createElement("canvas"); c.width = Wd; c.height = Hd; const g = c.getContext("2d");
    const img = g.createImageData(Wd, Hd);
    for (let y = 0; y < Hd; y++) {
      const v = 1 - y / Hd;                          // 0 = 아래(땅), 1 = 위
      const vert = Math.pow(1 - v, 1.55) * smooth(0.0, 0.06, v) * (0.55 + 0.45 * Math.exp(-v * 7));
      for (let x = 0; x < Wd; x++) {
        const u = (x + 0.5) / Wd;
        const gs = Math.exp(-Math.pow((u - 0.5) / 0.17, 2)) * 0.82 + Math.exp(-Math.pow((u - 0.5) / 0.36, 2)) * 0.18;
        const edge = Math.pow(Math.sin(PI * u), 0.6);
        const a = clamp(vert * gs * edge * 1.15, 0, 1);
        const i = (y * Wd + x) * 4;
        img.data[i] = 255; img.data[i + 1] = 255; img.data[i + 2] = 255; img.data[i + 3] = Math.round(a * 255);
      }
    }
    g.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; return t;
  })();
  const beamPool = (function () {
    const CAP = 12;
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = billBaseGeo.index;
    geo.setAttribute("position", billBaseGeo.attributes.position);
    geo.setAttribute("uv", billBaseGeo.attributes.uv);
    const aPos = new Float32Array(CAP * 3), aScale = new Float32Array(CAP * 2), aPhase = new Float32Array(CAP);
    geo.setAttribute("aPos", new THREE.InstancedBufferAttribute(aPos, 3));
    geo.setAttribute("aScale", new THREE.InstancedBufferAttribute(aScale, 2));
    geo.setAttribute("aPhase", new THREE.InstancedBufferAttribute(aPhase, 1));
    geo.instanceCount = 0;
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
      uniforms: { uMap: { value: beamTex }, uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uColor: { value: new THREE.Color(0xffeab4) }, uOp: { value: 0.72 } },
      vertexShader: `
        attribute vec3 aPos; attribute vec2 aScale; attribute float aPhase;
        uniform vec3 uCam; uniform float uTime; varying vec2 vUv;
        void main(){
          vUv = uv;
          vec3 toCam = uCam - aPos; toCam.y = 0.0; toCam = normalize(toCam + vec3(0.0001, 0.0, 0.0001));
          vec3 right = vec3(toCam.z, 0.0, -toCam.x);
          float widen = mix(0.42, 1.0, uv.y);
          float sway = sin(uTime * 0.7 + aPhase) * 0.06 * uv.y * uv.y * aScale.y;
          vec3 wp = aPos + right * ((uv.x - 0.5) * aScale.x * widen + sway) + vec3(0.0, uv.y * aScale.y, 0.0);
          gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
        }`,
      fragmentShader: `
        precision highp float; uniform sampler2D uMap; uniform vec3 uColor; uniform float uOp, uTime; varying vec2 vUv;
        void main(){
          float a = texture2D(uMap, vUv).a;
          float shimmer = 0.86 + 0.14 * sin(uTime * 0.9 + vUv.y * 5.0);
          gl_FragColor = vec4(uColor, a * uOp * shimmer);
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false; mesh.renderOrder = 8; mesh.name = "belongBeams"; mesh.visible = false; scene.add(mesh);
    return { geo, mat, mesh, aPos, aScale, aPhase, nPos: geo.attributes.aPos, nScale: geo.attributes.aScale, nPhase: geo.attributes.aPhase, count: 0 };
  })();
  function bakeBeams() {
    const n = Math.min(emptySlots.length, 12);
    for (let i = 0; i < n; i++) {
      const s = emptySlots[i];
      beamPool.aPos[i * 3] = s.x; beamPool.aPos[i * 3 + 1] = s.y + 0.02; beamPool.aPos[i * 3 + 2] = s.z;
      beamPool.aScale[i * 2] = 2.9; beamPool.aScale[i * 2 + 1] = 4.6;
      beamPool.aPhase[i] = i * 1.37;
    }
    beamPool.count = n;
    beamPool.geo.instanceCount = n;
    beamPool.nPos.needsUpdate = true; beamPool.nScale.needsUpdate = true; beamPool.nPhase.needsUpdate = true;
    beamPool.mesh.visible = n > 0;
    return n;
  }

  /* ---- D. 빈 자리 작은 새싹 (Instanced 1메시 · 기존 빌보드 셰이더 풀 재사용 → 바람에 살랑) ---- */
  const sproutTex = (function () {
    const S = 128, c = document.createElement("canvas"); c.width = c.height = S; const g = c.getContext("2d");
    g.clearRect(0, 0, S, S);
    g.fillStyle = "rgba(112, 84, 52, 0.55)";
    g.beginPath(); g.ellipse(64, 112, 27, 8, 0, 0, TWO_PI); g.fill();
    g.strokeStyle = "#5e8f52"; g.lineWidth = 6; g.lineCap = "round";
    g.beginPath(); g.moveTo(64, 110); g.quadraticCurveTo(61, 86, 64, 62); g.stroke();
    function leaf(cx, cy, rx, ry, rot, c1, c2) {
      g.save(); g.translate(cx, cy); g.rotate(rot);
      const gr = g.createLinearGradient(-rx, -ry, rx, ry); gr.addColorStop(0, c1); gr.addColorStop(1, c2);
      g.fillStyle = gr; g.beginPath(); g.moveTo(-rx, 0); g.quadraticCurveTo(0, -ry * 1.5, rx, 0); g.quadraticCurveTo(0, ry * 1.5, -rx, 0); g.fill();
      g.strokeStyle = "rgba(255,255,255,0.42)"; g.lineWidth = 2;
      g.beginPath(); g.moveTo(-rx * 0.72, 0); g.quadraticCurveTo(0, -ry * 0.16, rx * 0.72, 0); g.stroke();
      g.restore();
    }
    leaf(40, 66, 25, 13, -0.62, "#a9d67f", "#6ea557");
    leaf(89, 62, 27, 14, 0.52, "#b8de8b", "#79b061");
    leaf(64, 47, 12, 8, -1.5, "#c4e697", "#8cbf6c");
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.premultiplyAlpha = true; return t;
  })();
  const sproutPool = makeBillPool(sproutTex, { name: "belongSprout", alphaTest: 0.10, shadeBottom: 0.90, shadeTop: 1.06, renderOrder: 5 });
  function bakeSprouts() {
    const items = emptySlots.map((s, i) => ({ x: s.x, z: s.z, y: s.y + 0.02, w: 0.66, h: 0.66, sway: 0.16, phase: i * 1.3, tint: [1, 1, 1] }));
    sproutPool.set(items);
    return items.length;
  }

  /* ---- E. 사람 나무 이름표·온기 칩 (DOM) — 공개 메타데이터만 ---- */
  function chipSubText(t) {
    const days = Math.max(0, Math.round(Number(t.record_days) || 0));
    const cheers = Math.max(0, Math.round(Number(t.cheer_count) || 0));
    const parts = [];
    if (days > 0) parts.push("마음 " + days + "일째");
    if (cheers > 0) parts.push("💛 " + cheers);
    return parts.join(" · ");
  }
  function makeTagEl(name) {
    const el = document.createElement("div");
    el.className = "world3d-tag";
    const dot = document.createElement("i"); dot.setAttribute("aria-hidden", "true");
    const b = document.createElement("b"); b.textContent = name;
    el.appendChild(dot); el.appendChild(b);
    el.style.visibility = "hidden";
    belongLayer.appendChild(el);
    return el;
  }
  function makeChipEl(t) {
    const el = document.createElement("div");
    el.className = "world3d-chip";
    const top = document.createElement("span"); top.className = "world3d-chip-top";
    const dot = document.createElement("i"); dot.setAttribute("aria-hidden", "true");
    const b = document.createElement("b"); b.textContent = belongText(t.garden_name, 40);
    top.appendChild(dot); top.appendChild(b); el.appendChild(top);
    const sub = chipSubText(t);
    if (sub) { const s = document.createElement("span"); s.className = "world3d-chip-sub"; s.textContent = sub; el.appendChild(s); }
    el.style.visibility = "hidden";
    belongLayer.appendChild(el);
    return el;
  }

  const _bp = new THREE.Vector3(), _bv = new THREE.Vector3();
  const belongState = { chips: 0, tags: 0, hint: 0, hintA: 0, hintVis: false, hintStr: "", lastHintA: -1, hintSnap: null,
    glow: 0, fireflies: 0, beams: 0, sprouts: 0, snapshot: null, all: [] };
  let hudCache = null, hudAt = -999;
  function safeBand() {
    /* HUD(상단 바·하단 구역 버튼/CTA)에 가리지 않는 세로 범위(host 기준 px) — 1초에 한 번만 잽니다 */
    const now = (typeof performance !== "undefined" && performance.now) ? performance.now() : 0;
    if (hudCache && now - hudAt < 1000) return hudCache;
    const hr = host.getBoundingClientRect();
    let top = 0, bottom = hr.height || viewportSize().h;
    const q = (sel) => { const el = document.querySelector(sel); if (!el) return null; const r = el.getBoundingClientRect(); return (r.width > 0 && r.height > 0) ? r : null; };
    for (const r of [q(".world-topbar"), q(".world-explorer-bar"), q(".world-eco-bar")]) if (r) top = Math.max(top, r.bottom - hr.top);
    for (const r of [q(".world-zone-nav"), q(".world-guest-cta"), q(".world-place-bar")]) if (r) bottom = Math.min(bottom, r.top - hr.top);
    if (bottom < top + 100) bottom = top + 100;
    hudCache = { top: top + 2, bottom: bottom - 2 }; hudAt = now;
    return hudCache;
  }
  function hudFade(py, band) {
    return Math.min(clamp((py - (band.top - 24)) / 24, 0, 1), clamp(((band.bottom + 24) - py) / 24, 0, 1));
  }
  function toScreen(x, y, z) {
    _bv.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
    if (_bv.z > -0.3) return null;                 // 등 뒤·카메라 코앞
    _bp.set(x, y, z).project(camera);
    if (_bp.z > 1 || _bp.z < -1) return null;
    return { x: (_bp.x + 1) * 0.5 * viewportSize().w, y: (1 - _bp.y) * 0.5 * viewportSize().h };
  }
  function buildBelonging(sector) {
    for (const t of realTrees) {
      t.ui = { tag: makeTagEl(belongText(t.garden_name, 40)), chip: makeChipEl(t), sub: chipSubText(t),
        tagA: 0, chipA: 0, tagStr: "", chipStr: "", lastTagA: -1, lastChipA: -1, tagVis: false, chipVis: false };
    }
    belongState.glow = bakeGlow();
    belongState.fireflies = bakeFireflies(sector);
    belongState.beams = bakeBeams();
    belongState.sprouts = bakeSprouts();
    belongState.chips = 0; belongState.tags = 0; belongState.hint = 0;
    belongState.snapshot = null; belongState.all = []; belongState.hintSnap = null;
    updateBelonging(0, 0);
  }
  function updateBelonging(t, dt) {
    const { w: vw, h: vh } = viewportSize();
    const band = safeBand();
    const cx = camera.position.x, cz = camera.position.z;
    updateGlow(t);
    const animT = reducedMotion ? 0 : t;
    fireflies.mat.uniforms.uTime.value = animT;
    beamPool.mat.uniforms.uTime.value = animT; beamPool.mat.uniforms.uCam.value.copy(camera.position);
    sproutPool.mat.uniforms.uTime.value = animT; sproutPool.mat.uniforms.uCam.value.copy(camera.position);
    /* 온기 칩 후보: 가까운 실제 나무(≤ WARM_NEAR) 중 화면 안에 있고 거리순 상위 WARM_MAX_CHIPS 그루만 */
    const chipPicks = [];
    for (const tr of realTrees) {
      const dist = Math.hypot(tr.x - cx, tr.z - cz);
      if (dist > WARM_NEAR) continue;
      const s = toScreen(tr.x, tr.y + Math.min(tr.h * 0.72, 3.6) + 0.3, tr.z);
      if (!s || s.x < -40 || s.x > vw + 40 || s.y < -300 || s.y > vh + 20) continue;
      /* 칩은 HUD 안쪽 안전 영역으로 살짝 접어 넣습니다(높은 언덕 나무도 칩이 HUD 뒤로 숨지 않게) */
      const sx = clamp(s.x, 36, vw - 36), sy = clamp(s.y, band.top + 60, band.bottom - 44);
      let a = smooth(WARM_NEAR, WARM_FULL, dist) * Math.min(1, tr.fade * 1.25);
      if (cardOpen) a = 0;
      if (a > 0.01) chipPicks.push({ tr, dist, sx, sy, a });
    }
    chipPicks.sort((p, q) => p.dist - q.dist);
    const chipOn = new Map();
    for (let i = 0; i < Math.min(WARM_MAX_CHIPS, chipPicks.length); i++) chipOn.set(chipPicks[i].tr, chipPicks[i]);
    const ease = reducedMotion ? 1 : Math.min(1, (dt || 0.016) * 9);
    let tagsShown = 0, chipsShown = 0;
    const snapList = [];
    for (const tr of realTrees) {
      const ui = tr.ui; if (!ui) continue;
      const dist = Math.hypot(tr.x - cx, tr.z - cz) || 1;
      /* 이름표: 나무 밑동에 작은 명패(먼 곳·화면 밖·HUD 아래에선 부드럽게 사라짐) */
      let tagTarget = 0, tx = -999, ty = -999;
      if (dist < TAG_FAR) {
        const s = toScreen(tr.x, tr.y + 0.04, tr.z);
        if (s && s.x > -40 && s.x < vw + 40 && s.y > -20 && s.y < vh + 20) {
          tx = s.x; ty = s.y;
          tagTarget = smooth(TAG_FAR, TAG_FAR - 7, dist) * smooth(0.9, 2.4, dist) * Math.min(1, tr.fade * 1.15) * hudFade(s.y, band);
        }
      }
      const pick = chipOn.get(tr);
      let chipTarget = 0, chx = -999, chy = -999;
      if (pick) { chx = pick.sx; chy = pick.sy; chipTarget = pick.a; }
      if (chipTarget > 0.02) tagTarget *= (1 - chipTarget);    // 칩이 이름을 품고 있으면 명패는 잠시 비켜 줌
      ui.tagA += (tagTarget - ui.tagA) * ease;
      ui.chipA += (chipTarget - ui.chipA) * ease;
      if (ui.tagA < 0.004) ui.tagA = 0;
      if (ui.chipA < 0.004) ui.chipA = 0;
      if (ui.tagA > 0.004 && tx > -900) {
        const ty2 = ty + (reducedMotion ? 0 : Math.sin(t * 0.9 + (tr.phase || 0)) * 0.8);
        const str = "translate3d(" + tx.toFixed(1) + "px," + ty2.toFixed(1) + "px,0) translate(-50%,-50%)";
        if (str !== ui.tagStr) { ui.tagStr = str; ui.tag.style.transform = str; }
        if (Math.abs(ui.tagA - ui.lastTagA) > 0.01) { ui.lastTagA = ui.tagA; ui.tag.style.opacity = ui.tagA.toFixed(2); }
        if (!ui.tagVis) { ui.tag.style.visibility = "visible"; ui.tagVis = true; }
        tagsShown++;
      } else if (ui.tagVis) { ui.tag.style.visibility = "hidden"; ui.tagVis = false; }
      if (ui.chipA > 0.004 && chx > -900) {
        const rise = reducedMotion ? 0 : (1 - ui.chipA) * 8 + Math.sin(t * 1.25 + (tr.phase || 0)) * 1.6;
        const str = "translate3d(" + chx.toFixed(1) + "px," + (chy + rise).toFixed(1) + "px,0) translate(-50%,-100%)";
        if (str !== ui.chipStr) { ui.chipStr = str; ui.chip.style.transform = str; }
        if (Math.abs(ui.chipA - ui.lastChipA) > 0.01) { ui.lastChipA = ui.chipA; ui.chip.style.opacity = ui.chipA.toFixed(2); }
        if (!ui.chipVis) { ui.chip.style.visibility = "visible"; ui.chipVis = true; }
        chipsShown++;
      } else if (ui.chipVis) { ui.chip.style.visibility = "hidden"; ui.chipVis = false; }
      snapList.push({ name: tr.garden_name, sub: ui.sub, tagA: Math.round(ui.tagA * 100) / 100, chipA: Math.round(ui.chipA * 100) / 100,
        tx: Math.round(tx), ty: Math.round(ty), cx: Math.round(chx), cy: Math.round(chy) });
    }
    /* 햇살 드는 빈 자리 힌트: 가장 가까운 빈 자리 하나에만 */
    let hintPick = null;
    for (const s of emptySlots) {
      const d = Math.hypot(s.x - cx, s.z - cz);
      if (d > SLOT_HINT_NEAR) continue;
      const p = toScreen(s.x, s.y + 2.45, s.z);
      if (!p || p.x < -20 || p.x > vw + 20 || p.y < -40 || p.y > vh + 40) continue;
      const a = smooth(SLOT_HINT_NEAR, SLOT_HINT_FULL, d) * hudFade(p.y - 26, band);
      if (a > 0.02 && (!hintPick || d < hintPick.d)) hintPick = { s, d, sx: p.x, sy: p.y, a };
    }
    belongState.hintA += ((hintPick ? hintPick.a : 0) - belongState.hintA) * ease;
    if (belongState.hintA < 0.004) belongState.hintA = 0;
    if (belongState.hintA > 0.004 && hintPick) {
      const bob = reducedMotion ? 0 : Math.sin(t * 1.5) * 2.0;
      const str = "translate3d(" + hintPick.sx.toFixed(1) + "px," + (hintPick.sy + bob).toFixed(1) + "px,0) translate(-50%,-100%)";
      if (str !== belongState.hintStr) { belongState.hintStr = str; slotHintEl.style.transform = str; }
      if (Math.abs(belongState.hintA - belongState.lastHintA) > 0.01) { belongState.lastHintA = belongState.hintA; slotHintEl.style.opacity = belongState.hintA.toFixed(2); }
      if (!belongState.hintVis) { slotHintEl.style.visibility = "visible"; belongState.hintVis = true; }
    } else if (belongState.hintVis) { slotHintEl.style.visibility = "hidden"; belongState.hintVis = false; }
    /* 「＋ 빈 자리」 스프라이트는 힌트가 뜨는 동안 옅게(라벨 겹침 방지) */
    for (const m of slotMarkers) {
      if (!m.tr) continue;
      m.hintDim = (hintPick && belongState.hintA > 0.02 && m.tr === hintPick.s) ? Math.max(0, 1 - 1.05 * belongState.hintA) : 1;
    }
    belongState.chips = chipsShown; belongState.tags = tagsShown; belongState.hint = belongState.hintA > 0.05 ? 1 : 0;
    belongState.snapshot = snapList; belongState.all = snapList;
    belongState.hintSnap = hintPick ? { slot: hintPick.s.slotId, x: Math.round(hintPick.sx), y: Math.round(hintPick.sy), a: Math.round(belongState.hintA * 100) / 100 } : null;
  }
  function chipTapAt(clientX, clientY) {
    for (const tr of realTrees) {
      const ui = tr.ui;
      if (!ui || !ui.chipVis || ui.chipA < 0.25) continue;
      const r = ui.chip.getBoundingClientRect();
      if (r.width > 0 && clientX >= r.left - 4 && clientX <= r.right + 4 && clientY >= r.top - 4 && clientY <= r.bottom + 8) return tr;
    }
    return null;
  }

  function disposeTreeMeshes() {
    for (const t of realTrees) {
      if (t.ui) {
        if (t.ui.tag && t.ui.tag.parentNode) t.ui.tag.parentNode.removeChild(t.ui.tag);
        if (t.ui.chip && t.ui.chip.parentNode) t.ui.chip.parentNode.removeChild(t.ui.chip);
        t.ui = null;
      }
      if (t.mesh) {
        scene.remove(t.mesh);
        const mi = treeMaterials.indexOf(t.mat);
        if (mi >= 0) treeMaterials.splice(mi, 1);
        t.mat.dispose();
      }
    }
    realTrees = [];
  }
  function makeTreeBill(tree) {
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: treeTextures[tree.tree_stage] },
        uTime: { value: 0 }, uCam: { value: camera.position }, uWind: { value: 1.0 },
        uOrigin: { value: new THREE.Vector3(tree.x, tree.y - tree.h * 0.012, tree.z) },
        uScale: { value: new THREE.Vector2(tree.w, tree.h) },
        uPhase: { value: tree.phase }, uSway: { value: 0.10 + tree.h * 0.030 }, uBounce: { value: 0 },
        uTint: { value: new THREE.Color(MOODS.day.tint) }, uWarm: { value: new THREE.Color(MOODS.day.warm) }, uWarmAmt: { value: MOODS.day.warmAmt },
        uFogColor: { value: new THREE.Color(MOODS.day.fog) }, uFogDensity: { value: MOODS.day.fogDensity },
        uAlphaTest: { value: 0.17 }, uShadeBottom: { value: 0.80 }, uShadeTop: { value: 1.06 },
        uFade: { value: 1.0 },
      },
      vertexShader: TREE_VS, fragmentShader: TREE_FS,
      transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    const mesh = new THREE.Mesh(treeGeo, mat);
    mesh.position.set(tree.x, tree.y, tree.z);   // three.js 투명 정렬 기준(거리 정렬)
    mesh.frustumCulled = false;
    mesh.renderOrder = 5;
    mesh.name = "realtree_" + tree.slotKey;
    scene.add(mesh);
    treeMaterials.push(mat);
    tree.mat = mat; tree.mesh = mesh;
    tree.fade = 1.0; tree.fadeTarget = 1.0;
    tree.bounce = 0; tree.bv = 0;
  }

  function normalizeRow(row) {
    if (!row || !row.user_id) return null;
    const parsed = parseSlotId(row.slot_id);
    if (!parsed) return null;
    return {
      user_id: String(row.user_id),
      garden_name: String(row.garden_name || "이름 없는 숲").slice(0, 40),
      tree_stage: clamp(Math.round(Number(row.tree_stage) || 1), 1, 14),
      record_days: Math.max(0, Math.round(Number(row.record_days) || 0)),
      trait_key: String(row.trait_key || "sparkling_fruit"),
      cheer_count: Math.max(0, Math.round(Number(row.cheer_count) || 0)),
      slot_id: slotIdFor(parsed.sector, parsed.localKey),
      sector_idx: parsed.sector,
      local_key: parsed.localKey,
      zone: parsed.zone,
    };
  }

  /* 섹터 데이터: 읽기 RPC 1회(60초 캐시). 실패하면 2D DOM 에서 읽어 폴백. */
  const sectorCache = new Map();
  let supaPromise = null;
  function getClient() {
    if (window.__todayForestSupabase) return Promise.resolve(window.__todayForestSupabase);
    if (!supaPromise) {
      supaPromise = import("./todayforest-supabase-config.js").then((cfg) => import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm").then(({ createClient }) => createClient(cfg.SUPABASE_URL, cfg.SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, flowType: "pkce" } }))).catch((e) => { supaPromise = null; throw e; });
    }
    return supaPromise;
  }
  async function fetchSectorTrees(sector) {
    const hit = sectorCache.get(sector);
    if (hit && Date.now() - hit.at < 60000) return hit.rows;
    const client = await getClient();
    const { data, error } = await client.rpc("get_world_trees", { p_sector_from: sector, p_sector_to: sector });
    if (error) throw error;
    const rows = (Array.isArray(data) ? data : (data ? [data] : [])).map(normalizeRow).filter((r) => r && r.sector_idx === sector);
    sectorCache.set(sector, { rows, at: Date.now() });
    return rows;
  }
  /* 2D DOM 폴백: 마운트된 .world-tree 들에서 공개 메타만 읽음(네트워크 0) */
  function domFallbackRows(sector) {
    const out = [];
    document.querySelectorAll(`#worldStage .world-tree[data-sector="${sector}"]`).forEach((el) => {
      const parsed = parseSlotId(el.dataset.slotId);
      if (!parsed || parsed.sector !== sector) return;
      const name = el.querySelector(".world-tree-tag b")?.textContent || "이름 없는 숲";
      const src = el.querySelector(".world-tree-sprite")?.getAttribute("src") || "";
      const m = src.match(/tree_stage(\d{2})\.webp/);
      const daysEl = el.querySelector(".world-tree-tag small");
      const days = Number((daysEl?.textContent || "").replace(/[^0-9]/g, "")) || 0;
      const cheerEl = el.querySelector("[data-tree-cheer]");
      const cheer = Number((cheerEl?.textContent || "").replace(/[^0-9]/g, "")) || 0;
      out.push({
        user_id: String(el.dataset.userId || ""), garden_name: name,
        tree_stage: m ? Number(m[1]) : 1, record_days: days, trait_key: el.dataset.trait || "sparkling_fruit",
        cheer_count: cheer, slot_id: slotIdFor(sector, parsed.localKey), sector_idx: sector, local_key: parsed.localKey, zone: parsed.zone,
      });
    });
    return out;
  }

  /* ---- Decorative forest (장식 숲 — 배경 나무) ------------------------------------------------------------------
     이용자 나무 12자리(앵커) 뒤·옆과 오솔길 양옆·테두리 능선을 채우는 결정론적 배경 나무입니다.
     · 배치: forest-world-3d-anchors.js resolveDecoForest (앵커 3.5m 밖 · 빈 자리/이용자 나무 시야 가림 금지 · 결정론)
     · realTrees 에 넣지 않고 decoPools(스테이지별 InstancedMesh)로만 그립니다 → pickAt 대상이 아니라 탭해도 관찰 카드가 열리지 않음
     · 색: 인스턴스별 aTint 곱셈으로 짙고 차갑게(숲 배경) → 이용자 나무(1,1,1, 밝고 따뜻함)가 도드라집니다
     · 이용자 나무 표식인 하트·리본 스프라이트(7~10단계)는 장식에 쓰지 않습니다
     · 성능: 스테이지당 드로우콜 1 — low 는 4·5·6·11·12·13 6풀(기존 안개 숲 6풀을 그대로 대체 → 추가 드로우콜 0) · 인스턴스당 삼각형 2개 */
  function getDecoWalk() {
    if (!decoWalkCache) {
      const pts = [];
      for (let k = 0; k < WALK_N; k += 4) pts.push({ x: walkPath.X[k], z: walkPath.Z[k], y: walkPath.Y[k] });
      decoWalkCache = pts;
    }
    return decoWalkCache;
  }
  function buildDecoForest(sector) {
    /* 보호 상자: 이용자 나무(실제 캐노피 크기) · 빈 자리(링 반지름 1.15m + 「＋ 빈 자리」 이름표 중심) */
    const protect = SLOT_KEYS.map((k) => {
      const a = anchorsNow[k];
      const tr = realTrees.find((t) => t.slotKey === k);
      if (tr) return { x: tr.x, z: tr.z, y: tr.y, w: tr.w * 0.80, h: Math.max(tr.h * 0.94, 1.15), key: k };
      return { x: a.x, z: a.z, y: a.h, w: 2.8, h: 3.4, key: k };
    });
    const res = resolveDecoForest(sector, { tier, walk: getDecoWalk(), protect, aspect: TREE_ASPECT });
    decoItems = res.items;
    decoLayers = res.layers;
    const byStage = {};
    for (const it of decoItems) (byStage[it.stage] = byStage[it.stage] || []).push(it);
    for (let s = 1; s <= 14; s++) {
      const items = byStage[s] || [];
      if (!items.length) { if (decoPools[s]) decoPools[s].set([]); continue; }
      if (!decoPools[s]) decoPools[s] = makeBillPool(treeTextures[s], { name: "deco_" + s, alphaTest: 0.17, shadeBottom: 0.74, shadeTop: 0.985, renderOrder: 4 });
      decoPools[s].set(items.map((it) => {
        const pal = it.layer === "ridge" ? DECO_RIDGE_TINTS : DECO_TINTS;
        return { x: it.x, z: it.z, w: it.w, h: it.h, phase: it.phase, sway: it.sway, tint: pal[it.tint % pal.length] };
      }));
    }
    return decoItems.length;
  }

  /* ---- Props scatter (seed = hash("scatter:"+sector) → 섹터마다 다른 숲) ---- */
  function buildScatter(sector) {
    const rng = mulberry32(hashString(`scatter:${sector}`));
    const bean = { tuft: [], gcA: [], gcB: [], fern: [], clover: [], wdaisy: [], wpink: [], daisyW: [], pinkW: [], amber: [], mush: [], leaf: [], sign: [], stone: [], moss: [], squirrel: [], rabbit: [], bird: [] };
    const shadows = [];
    const put = (key, x, z, w, h, sway, phase, yOff) => { bean[key].push({ x, z, w, h, sway: sway || 0, phase: phase !== undefined ? phase : rng() * 6.283, yOff: yOff || 0 }); };
    const nearTree = (x, z, r) => { for (const t of realTrees) if ((t.x - x) ** 2 + (t.z - z) ** 2 < r * r) return t; return null; };
    const addShadow = (x, z, rx, rz, rot, lift) => shadows.push({ x, z, rx, rz, rot: rot || 0, lift: lift || 0.05 });

    // 나무 그림자 + 뿌리 스커트
    realTrees.forEach((t) => {
      addShadow(t.x + 0.55, t.z + 0.35, t.w * 0.40, t.w * 0.29, 0.45, 0.055);
      const n = t.h > 3 ? 3 : 2;
      for (let k = 0; k < n; k++) {
        const a = rng() * TWO_PI, rr = t.w * (0.16 + rng() * 0.16);
        const x = t.x + Math.cos(a) * rr, z = t.z + Math.sin(a) * rr + t.w * 0.04;
        if (distRiver(x, z) < 5.4 || distPath(x, z) < 0.7) continue;
        if (k === 0) put("gcA", x, z, 0.62 + rng() * 0.3, 0.84 + rng() * 0.35, 0.09, undefined, -0.03);
        else if (k === 1) put("tuft", x, z, 0.6 + rng() * 0.25, 0.62 + rng() * 0.3, 0.07, undefined, -0.02);
        else put(rng() < 0.5 ? "wdaisy" : "wpink", x, z, 0.52 + rng() * 0.2, 0.6 + rng() * 0.22, 0.07, undefined, -0.02);
      }
    });

    // 초원 산개 (구역 전체 2D 밀도)
    const SW = tier === "low"
      ? { tuft: 42, gcA: 18, fern: 10, wdaisy: 12, wpink: 9, daisyW: 8, clover: 7, pinkW: 5, mush: 5, amber: 4, leaf: 3, gcB: 6 }
      : { tuft: 86, gcA: 38, fern: 24, wdaisy: 28, wpink: 20, daisyW: 20, clover: 14, pinkW: 10, mush: 8, amber: 6, leaf: 4, gcB: 12 };
    /* low/모바일: 먼 링(21~40m) 소품 비중을 줄이고 걸어 다니는 가까운 초원은 그대로 둡니다. */
    const nearShare = tier === "low" ? 0.76 : 0.68;
    {
      let total = 0; for (const k in SW) total += SW[k];
      let done = 0, tries = 0;
      while (done < total && tries < 16000) {
        tries += 1;
        let x, z;
        if (done < total * nearShare) { const a = rng() * TWO_PI, rad = 3 + Math.sqrt(rng()) * 24; x = Math.cos(a) * rad; z = Math.sin(a) * rad - 1; }
        else { const a = rng() * TWO_PI, rad = 21 + rng() * 19; x = Math.cos(a) * rad; z = Math.sin(a) * rad; }
        if (Math.abs(x) > 42 || Math.abs(z) > 42) continue;
        if (distRiver(x, z) < 5.6 || distPath(x, z) < 1.15) continue;
        let pick = Math.floor(rng() * total), key = "tuft";
        for (const k in SW) { if (pick < SW[k]) { key = k; break; } pick -= SW[k]; }
        const far = done >= total * nearShare, sz = far ? 1.25 : 1;
        const P = {
          tuft: [0.55 + rng() * 0.3, 0.6 + rng() * 0.34, 0.075],
          gcA: [0.72 + rng() * 0.4, 0.86 + rng() * 0.4, 0.095],
          gcB: [0.7 + rng() * 0.3, 0.95 + rng() * 0.45, 0.10],
          fern: [0.72 + rng() * 0.35, 0.78 + rng() * 0.36, 0.075],
          clover: [1.0 + rng() * 0.5, 0.46 + rng() * 0.2, 0.03],
          wdaisy: [0.5 + rng() * 0.25, 0.56 + rng() * 0.28, 0.075],
          wpink: [0.5 + rng() * 0.25, 0.56 + rng() * 0.28, 0.075],
          daisyW: [0.52 + rng() * 0.25, 0.58 + rng() * 0.26, 0.075],
          pinkW: [0.66 + rng() * 0.3, 0.72 + rng() * 0.34, 0.085],
          mush: [0.48 + rng() * 0.22, 0.48 + rng() * 0.22, 0.02],
          amber: [0.42 + rng() * 0.2, 0.42 + rng() * 0.2, 0.02],
          leaf: [0.55 + rng() * 0.25, 0.42 + rng() * 0.2, 0.0],
        }[key];
        put(key, x, z, P[0] * sz, P[1] * sz, P[2], undefined, -0.02);
        if (key !== "clover" && key !== "leaf" && key !== "mush" && key !== "amber" && rng() < (far ? 0.42 : 0.28)) addShadow(x, z, P[0] * 0.42, P[0] * 0.2, 0.3, 0.035);
        done += 1;
      }
    }

    // 강변 갈대·수변 꽃 군락
    const skipBank = tier === "low" ? 0.46 : 0.16;
    for (let z = -43; z <= 43; z += 1.02) {
      for (const side of [-1, 1]) {
        if (rng() < skipBank) continue;
        const sl = riverSlope(z), d = 4.95 + rng() * 1.75;
        const x = riverX(z) + side * d * Math.sqrt(1 + sl * sl) + (rng() - 0.5) * 1.0;
        const zz = z + (rng() - 0.5) * 1.25;
        const hh = getTerrainHeight(x, zz);
        if (hh < -0.66) continue;
        if (Math.abs(x) > 43 || Math.abs(zz) > 43) continue;
        const rr = rng();
        if (rr < 0.44) put("gcB", x, zz, 0.78 + rng() * 0.4, 1.0 + rng() * 0.55, 0.11, undefined, -0.03);
        else if (rr < 0.66) put("tuft", x, zz, 0.68 + rng() * 0.32, 0.7 + rng() * 0.38, 0.085, undefined, -0.02);
        else if (rr < 0.82) put("wpink", x, zz, 0.6 + rng() * 0.28, 0.66 + rng() * 0.3, 0.08, undefined, -0.02);
        else if (rr < 0.94) put("fern", x, zz, 0.75 + rng() * 0.32, 0.8 + rng() * 0.34, 0.08, undefined, -0.02);
        else put("daisyW", x, zz, 0.55 + rng() * 0.25, 0.6 + rng() * 0.26, 0.075, undefined, -0.02);
        if (rng() < 0.14 && hh > -0.5) {
          const dw = 4.35 + rng() * 0.5, xw = riverX(zz) + side * dw * Math.sqrt(1 + sl * sl);
          const hw = getTerrainHeight(xw, zz);
          if (hw > -0.95 && hw < -0.45) put("stone", xw, zz, 0.34 + rng() * 0.22, 0.28 + rng() * 0.18, 0.0, undefined, -0.06);
        }
      }
    }
    const colonies = tier === "low" ? 20 : 46;
    for (let k = 0; k < colonies; k++) {
      const zz = -40 + rng() * 80; const side = rng() < 0.6 ? -1 : 1;
      const sl = riverSlope(zz); const d = 5.1 + rng() * 1.7;
      const cx = riverX(zz) + side * d * Math.sqrt(1 + sl * sl), cz = zz + (rng() - 0.5) * 2;
      if (Math.abs(cx) > 42 || Math.abs(cz) > 42) continue;
      const kind = rng() < 0.45 ? "wpink" : (rng() < 0.6 ? "pinkW" : "daisyW");
      const n = 2 + ((rng() * 3) | 0);
      for (let j = 0; j < n; j++) {
        const ax = cx + (rng() - 0.5) * 2.0, az = cz + (rng() - 0.5) * 1.8;
        if (distRiver(ax, az) < 4.75) continue;
        const hh = getTerrainHeight(ax, az); if (hh < -0.55) continue;
        if (kind === "pinkW") put("pinkW", ax, az, 0.52 + rng() * 0.25, 0.56 + rng() * 0.28, 0.08, undefined, -0.02);
        else put(kind, ax, az, 0.5 + rng() * 0.26, 0.56 + rng() * 0.28, 0.075, undefined, -0.02);
        if (rng() < 0.5) put("clover", ax + (rng() - 0.5) * 0.7, az + (rng() - 0.5) * 0.7, 0.85 + rng() * 0.3, 0.4 + rng() * 0.15, 0.03, undefined, -0.02);
      }
    }

    // 오솔길 가장자리 잔풀
    {
      const MAIN_N = (PATH_MAIN_RAW.length - 1) * 14;
      for (let i = 2; i < PATH.length - 2; i += 2) {
        const p = PATH[i], pn = PATH[i + 1], pp = PATH[i - 1];
        const tx = pn[0] - pp[0], tz = pn[1] - pp[1]; const tl = Math.hypot(tx, tz) || 1;
        const nx = -tz / tl, nz = tx / tl;
        const isBranch = i >= MAIN_N;
        for (const side of [-1, 1]) {
          if (rng() < (isBranch ? 0.45 : 0.28)) continue;
          const off = 0.88 + rng() * 1.05;
          const x = p[0] + nx * side * off + (rng() - 0.5) * 0.35;
          const z = p[1] + nz * side * off + (rng() - 0.5) * 0.35;
          if (Math.abs(x) > 42 || Math.abs(z) > 42) continue;
          if (distRiver(x, z) < 5.3) continue;
          const hh = getTerrainHeight(x, z); if (hh < -0.35) continue;
          if (nearTree(x, z, 0.9)) continue;
          const rr = rng();
          if (rr < 0.34) put("tuft", x, z, 0.42 + rng() * 0.22, 0.44 + rng() * 0.26, 0.075, undefined, -0.02);
          else if (rr < 0.62) put("gcA", x, z, 0.5 + rng() * 0.26, 0.56 + rng() * 0.3, 0.09, undefined, -0.025);
          else if (rr < 0.8) put("clover", x, z, 0.8 + rng() * 0.35, 0.38 + rng() * 0.15, 0.03, undefined, -0.02);
          else if (rr < 0.92) put("wdaisy", x, z, 0.42 + rng() * 0.18, 0.46 + rng() * 0.2, 0.07, undefined, -0.02);
          else put("fern", x, z, 0.55 + rng() * 0.25, 0.58 + rng() * 0.26, 0.075, undefined, -0.02);
        }
      }
    }

    // 바위
    {
      const want = tier === "low" ? 14 : 28;
      let placedR = 0, tries = 0;
      while (placedR < want && tries < 1200) {
        tries += 1;
        let x, z;
        if (placedR < want * 0.66) {
          const zz = -40 + rng() * 80; const sl = riverSlope(zz); const side = rng() < 0.62 ? -1 : 1;
          const d = 5.05 + rng() * 2.9;
          x = riverX(zz) + side * d * Math.sqrt(1 + sl * sl); z = zz + (rng() - 0.5) * 2;
        } else { const a = rng() * TWO_PI, rad = 4 + rng() * 24; x = Math.cos(a) * rad; z = Math.sin(a) * rad - 1; }
        if (Math.abs(x) > 42 || Math.abs(z) > 42) continue;
        if (distRiver(x, z) < 4.75 || distPath(x, z) < 1.5) continue;
        if (getTerrainHeight(x, z) < -0.55) continue;
        if (nearTree(x, z, 1.2)) continue;
        let tooClose = false;
        for (const b of bean.moss.concat(bean.stone)) if ((b.x - x) ** 2 + (b.z - z) ** 2 < 1.1) { tooClose = true; break; }
        if (tooClose) continue;
        const big = rng() < 0.42;
        const w = big ? 1.15 + rng() * 0.55 : 0.62 + rng() * 0.3, h = w * (big ? 0.86 : 0.74);
        put(big ? "moss" : "stone", x, z, w, h, 0.0, undefined, -0.06 * h);
        addShadow(x, z, w * 0.46, w * 0.3, 0.4, 0.05);
        placedR += 1;
      }
    }

    // 오솔길 입구 안내판
    put("sign", 2.3, 9.4, 1.05, 1.15, 0.0, 0.4, -0.02);
    addShadow(2.3, 9.4, 0.42, 0.22, 0.3, 0.04);

    // 작은 동물들 (나무·물가 주변, 결정론)
    {
      const kinds = ["rabbit", "rabbit", "squirrel", "squirrel", "bird", "bird", "bird", "bird"];
      for (let i = 0; i < kinds.length; i++) {
        let done = false;
        for (let tr = 0; tr < 40 && !done; tr++) {
          const base = realTrees.length ? realTrees[Math.floor(rng() * realTrees.length)] : null;
          const a = rng() * TWO_PI, rr = 1.6 + rng() * 3.0;
          const x = (base ? base.x : 0) + Math.cos(a) * rr, z = (base ? base.z : 0) + Math.sin(a) * rr;
          if (Math.abs(x) > 38 || Math.abs(z) > 38) continue;
          if (distRiver(x, z) < 5.0 || distPath(x, z) < 1.0) continue;
          if (getTerrainHeight(x, z) < -0.3) continue;
          if (nearTree(x, z, 0.8)) continue;
          const k = kinds[i];
          const sz = k === "bird" ? [0.42, 0.4] : (k === "rabbit" ? [0.84, 0.88] : [0.88, 0.92]);
          put(k, x, z, sz[0], sz[1], 0.02, rng() * 6.28, -0.02);
          addShadow(x, z, sz[0] * 0.42, sz[0] * 0.2, 0.3, 0.035);
          done = true;
        }
      }
    }

    // 장식 숲 바닥: 장식 나무 밑동의 풀·양치·들꽃·버섯 + 옅은 그림자 (기존 소품 풀을 재사용 → 추가 드로우콜 0)
    {
      for (const it of decoItems) {
        if (it.layer === "ridge") continue;
        if (it.x * it.x + it.z * it.z < 34 * 34) addShadow(it.x + 0.5, it.z + 0.32, it.w * 0.38, it.w * 0.27, 0.45, 0.05);
        const n = it.layer === "lane" ? 2 : 1;
        for (let j = 0; j < n; j++) {
          const a = rng() * TWO_PI, rr = it.w * (0.15 + rng() * 0.2);
          const x = it.x + Math.cos(a) * rr, z = it.z + Math.sin(a) * rr + it.w * 0.03;
          if (Math.abs(x) > 42 || Math.abs(z) > 42) continue;
          if (distRiver(x, z) < 5.1 || distPath(x, z) < 0.7) continue;
          if (getTerrainHeight(x, z) < -0.3) continue;
          const q = rng();
          if (q < 0.30) put("gcA", x, z, 0.68 + rng() * 0.34, 0.92 + rng() * 0.42, 0.09, undefined, -0.03);
          else if (q < 0.52) put("fern", x, z, 0.74 + rng() * 0.36, 0.82 + rng() * 0.4, 0.075, undefined, -0.02);
          else if (q < 0.70) put("gcB", x, z, 0.74 + rng() * 0.34, 0.96 + rng() * 0.42, 0.10, undefined, -0.03);
          else if (q < 0.84) put(rng() < 0.5 ? "wdaisy" : "wpink", x, z, 0.52 + rng() * 0.24, 0.58 + rng() * 0.24, 0.07, undefined, -0.02);
          else if (q < 0.93) put("mush", x, z, 0.5 + rng() * 0.22, 0.5 + rng() * 0.22, 0.02, undefined, -0.02);
          else put("amber", x, z, 0.44 + rng() * 0.2, 0.44 + rng() * 0.2, 0.02, undefined, -0.02);
        }
      }
    }

    // 풀별 인스턴스 버퍼 갱신
    let total = 0;
    for (const k in PROP_TEX) {
      const items = bean[k];
      if (!items.length) { if (propPools[k]) propPools[k].set([]); continue; }
      if (!propPools[k]) {
        const isTreeLike = TREE_LIKE_PROPS.has(k);
        propPools[k] = makeBillPool(propTextures[k], {
          name: "prop_" + k, alphaTest: k === "sign" ? 0.2 : 0.16,
          shadeBottom: isTreeLike ? 0.84 : 0.80, shadeTop: isTreeLike ? 1.05 : 1.06, renderOrder: 4,
        });
      }
      propPools[k].set(items);
      total += items.length;
    }
    writeShadows(shadows);
    return total;
  }

  function rebuildEmptySlotMarkers() {
    slotMarkers.forEach((m, i) => {
      const slot = emptySlots[i];
      if (!slot) { m.tr = null; m.slotId = undefined; m.sprite.visible = false; bakeSlotRing(i, null); return; }
      m.tr = slot;
      m.slotId = slot.slotId;
      m.sprite.visible = true;
      bakeSlotRing(i, slot);
    });
  }

  function buildSector(sector, rows) {
    const keepFocusUser = focusTree ? focusTree.user_id : pendingFocusUserId;
    currentSector = sector;
    anchorsNow = resolveSectorAnchors(sector);
    disposeTreeMeshes();
    focusTree = null;
    const used = new Set();
    for (const row of rows) {
      const a = anchorsNow[row.local_key];
      if (!a || used.has(row.local_key)) continue;
      used.add(row.local_key);
      const stage = clamp(row.tree_stage, 1, 14);
      const meta = TREE_META[stage];
      const h = heightForStage(stage);
      const w = h * meta[0] / meta[1];
      const y = a.h;
      const tree = { ...row, tree_stage: stage, x: a.x, z: a.z, y, h, w, slotKey: row.local_key, phase: hashString(row.user_id) % 628 / 100, bounce: 0, bv: 0, fade: 1, fadeTarget: 1 };
      realTrees.push(tree);
      makeTreeBill(tree);
    }
    emptySlots = SLOT_KEYS.filter((k) => !used.has(k)).map((k) => ({ key: k, slotId: slotIdFor(sector, k), zone: SLOT_ZONES[k], x: anchorsNow[k].x, z: anchorsNow[k].z, y: anchorsNow[k].h }));
    rebuildEmptySlotMarkers();
    if (keepFocusUser) { const keep = realTrees.find((t) => t.user_id === keepFocusUser); if (keep) focusTree = keep; }
    const decoCount = buildDecoForest(sector);
    const propCount = buildScatter(sector);
    updateFades(0, true);
    buildBelonging(sector);
    lastBuilt = { sector, trees: realTrees.length, empty: emptySlots.length, props: propCount, deco: decoCount, decoLayers };
  }
  let lastBuilt = { sector: -1, trees: 0, empty: 0, props: 0, deco: 0, decoLayers: null };

  /* ============================================================
     6.5 오솔길 산책 경로 — 균일 호길이 샘플(위치·전방·발밑 높이)
     ============================================================ */
  function groundAtWalk(x, z) {
    /* 실제 지형 높이 + 개울·징검다리 구간의 최저 발밑(수면 위) — 카메라가 물/땅을 뚫지 않게 */
    return Math.max(getTerrainHeight(x, z), WATER_FLOOR);
  }
  const walkPath = (function buildWalkPath() {
    const raw = catmull(WALK_ROUTE_RAW.map((p) => p.slice()), 18);
    const cum = [0];
    for (let i = 1; i < raw.length; i++) cum.push(cum[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
    const total = cum[cum.length - 1];
    const X = new Float32Array(WALK_N), Z = new Float32Array(WALK_N), Y = new Float32Array(WALK_N);
    const FX = new Float32Array(WALK_N), FZ = new Float32Array(WALK_N);
    let j = 0;
    for (let k = 0; k < WALK_N; k++) {
      const d = total * k / (WALK_N - 1);
      while (j < cum.length - 2 && cum[j + 1] < d) j += 1;
      const a = clamp((d - cum[j]) / Math.max(1e-9, cum[j + 1] - cum[j]), 0, 1);
      const x = lerp(raw[j][0], raw[j + 1][0], a), z = lerp(raw[j][1], raw[j + 1][1], a);
      X[k] = x; Z[k] = z; Y[k] = groundAtWalk(x, z);
    }
    for (let k = 0; k < WALK_N; k++) {
      const i0 = Math.max(0, k - 3), i1 = Math.min(WALK_N - 1, k + 3);
      const fx = X[i1] - X[i0], fz = Z[i1] - Z[i0];
      const l = Math.hypot(fx, fz) || 1;
      FX[k] = fx / l; FZ[k] = fz / l;
    }
    return { total, X, Z, Y, FX, FZ };
  })();
  function sampleWalk(t) {
    const P = walkPath;
    const f = clamp(t, 0, 1) * (WALK_N - 1);
    const i = Math.min(WALK_N - 1, Math.floor(f)), j = Math.min(WALK_N - 1, i + 1), a = f - i;
    let fx = lerp(P.FX[i], P.FX[j], a), fz = lerp(P.FZ[i], P.FZ[j], a);
    const l = Math.hypot(fx, fz) || 1;
    return { x: lerp(P.X[i], P.X[j], a), z: lerp(P.Z[i], P.Z[j], a), y: lerp(P.Y[i], P.Y[j], a), fx: fx / l, fz: fz / l };
  }
  function nearestWalkT(x, z) {
    const P = walkPath; let best = 0, bd = 1e9;
    for (let k = 0; k < WALK_N; k++) { const dx = P.X[k] - x, dz = P.Z[k] - z; const d = dx * dx + dz * dz; if (d < bd) { bd = d; best = k; } }
    return best / (WALK_N - 1);
  }
  const ZONE_WALK = {};
  for (const key of WALK_ZONE_ORDER) ZONE_WALK[key] = { t: nearestWalkT(ZONE_WALK_AT[key].x, ZONE_WALK_AT[key].z), yaw: ZONE_WALK_AT[key].yaw || 0 };
  function zoneKeyAtT(t) {
    let best = WALK_ZONE_ORDER[0], bd = 1e9;
    for (const key of WALK_ZONE_ORDER) { const d = Math.abs(ZONE_WALK[key].t - t); if (d < bd) { bd = d; best = key; } }
    return best;
  }
  /* 나무 한 그루를 가장 잘 볼 수 있는 오솔길 지점(pathT)·시선 각도(yawOffset)·고개 높이(pitch) */
  function treeViewFor(tree) {
    const P = walkPath;
    let kNear = 0, bd = 1e9;
    for (let k = 0; k < WALK_N; k++) { const dx = P.X[k] - tree.x, dz = P.Z[k] - tree.z; const d = dx * dx + dz * dz; if (d < bd) { bd = d; kNear = k; } }
    let best = null;
    for (let k = 0; k < WALK_N; k++) {
      const dx = tree.x - P.X[k], dz = tree.z - P.Z[k];
      const d = Math.hypot(dx, dz);
      if (d < 2.2 || d > 17) continue;
      let off = Math.atan2(dx, dz) - Math.atan2(P.FX[k], P.FZ[k]);
      off = Math.atan2(Math.sin(off), Math.cos(off));
      if (Math.abs(off) > YAW_LIMIT - 0.05) continue;
      let score = Math.abs(off) * 0.85 + Math.abs(d - 8.0) * 0.09 + Math.max(0, 4.5 - d) * 0.28;
      if (k > kNear + 6) score += 0.4;      // 나무를 지나친 자리보다 다가가는 길목에서
      if (!best || score < best.score) best = { score, k, off, d };
    }
    if (!best) {
      const k = kNear, dx = tree.x - P.X[k], dz = tree.z - P.Z[k];
      let off = Math.atan2(dx, dz) - Math.atan2(P.FX[k], P.FZ[k]);
      off = Math.atan2(Math.sin(off), Math.cos(off));
      best = { k, off, d: Math.hypot(dx, dz) || 1 };
    }
    const k = best.k, d = Math.max(3.5, best.d);
    const eyeY = P.Y[k] + EYE_H;
    const centerY = tree.y + tree.h * 0.44;
    const pitch = clamp(Math.atan2(centerY - eyeY, d) + 0.02, -0.30, 0.34);
    return { t: k / (WALK_N - 1), yawOffset: clamp(best.off, -YAW_LIMIT, YAW_LIMIT), pitch, dist: best.d };
  }

  /* ============================================================
     7. Camera state · controls · picking
     ============================================================ */
  const cam = { pathT: 0, yawOffset: 0, pitch: PITCH_BASE, zoom: 1, baseYaw: 0 };
  const camT = { ...cam };
  let walkVel = 0;           // 손을 뗀 뒤 관성(pathT/s)
  let walkGlide = 0;         // 구역 버튼·나무 선택으로 부드럽게 이동하는 동안 느린 이징(s)
  let bobAmp = 0, bobY = 0, prevWalkT = 0;
  let zoneSyncKey = "";      // 걷는 위치와 구역 버튼 하이라이트 동기화용
  let focusFrame = 0;        // 카드 열림 시 대상 나무를 화면 왼쪽/위로 비켜 두는 프레이밍 가중치(0..1)
  let cardOpen = false;
  let dragging = false, dragMoved = 0, downTime = 0, panOrbit = false, lastMoveAt = 0;
  const pointers = new Map();
  let pinchDist = 0;

  function viewportSize() { return { w: Math.max(1, host.clientWidth || window.innerWidth), h: Math.max(1, host.clientHeight || window.innerHeight) }; }
  function applySize() {
    const { w, h } = viewportSize();
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (pollen) pollen.mat.uniforms.uPR.value = Math.min(window.devicePixelRatio || 1, dprCap);
    if (fireflies) fireflies.mat.uniforms.uPR.value = Math.min(window.devicePixelRatio || 1, dprCap);
  }
  function narrowInfo() {
    const aspect = camera.aspect || 1.6;
    const narrow = aspect < 0.95 ? Math.min(1.45, Math.pow(0.95 / aspect, 0.55)) : 1;
    const fov = aspect < 0.95 ? Math.min(70, 48 + (0.95 - aspect) * 38) : 50;
    return { narrow, fov, aspect };
  }
  const _dir = new THREE.Vector3(), _right = new THREE.Vector3(), _camUp = new THREE.Vector3(), _look = new THREE.Vector3();
  function applyCamera() {
    const { fov: baseFov, aspect } = narrowInfo();
    const fov = clamp(baseFov / cam.zoom, 22, 72);
    if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
    const s = sampleWalk(cam.pathT);
    const yaw = cam.baseYaw + cam.yawOffset;   // 진행 방향(cam.baseYaw) + 좌우 ±90° 고개(cam.yawOffset)
    const eyeY = s.y + EYE_H + bobY;
    camera.position.set(s.x, eyeY, s.z);
    const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    _dir.set(Math.sin(yaw) * cp, sp, Math.cos(yaw) * cp);
    const LOOK = 10;
    _look.set(s.x + _dir.x * LOOK, eyeY + _dir.y * LOOK, s.z + _dir.z * LOOK);
    /* 카드가 열려 있으면 대상 나무가 카드에 가리지 않게 시선을 살짝 비켜 둡니다(2D openVisitCard 와 같은 비율). */
    let shiftA = 0, shiftB = 0;
    if (focusFrame > 0.001) {
      const visH = 2 * LOOK * Math.tan(fov * PI / 360);
      const visW = visH * aspect;
      if (aspect >= 0.95) shiftA = 0.14 * visW * focusFrame;       // 넓은 화면: 나무를 왼쪽 36%에
      else shiftB = -0.22 * visH * focusFrame;                     // 좁은 화면: 나무를 위쪽 28%에
    }
    if (Math.abs(shiftA) + Math.abs(shiftB) > 0.0001) {
      _right.crossVectors(_dir, _camUp.set(0, 1, 0)).normalize();
      _camUp.crossVectors(_right, _dir).normalize();
      _look.addScaledVector(_right, shiftA).addScaledVector(_camUp, shiftB);
    }
    camera.lookAt(_look);
    camera.updateMatrixWorld();
  }

  function headingAt(t) { const s = sampleWalk(clamp(t, 0, 1)); return Math.atan2(s.fx, s.fz); }
  function resetWalk() {
    camT.pathT = 0; camT.yawOffset = 0; camT.pitch = PITCH_BASE; camT.zoom = 1;
    cam.baseYaw = headingAt(0);
    walkVel = 0; walkGlide = 0; focusTree = null; focusFrame = 0;
  }
  function assignCamTarget() { cam.pathT = camT.pathT; cam.yawOffset = camT.yawOffset; cam.pitch = camT.pitch; cam.zoom = camT.zoom; cam.baseYaw = headingAt(cam.pathT); }
  function focusOnTree(tree, instant) {
    focusTree = tree;
    const v = treeViewFor(tree);
    camT.pathT = clamp(v.t, 0, 1); camT.yawOffset = v.yawOffset; camT.pitch = v.pitch;
    walkVel = 0; walkGlide = 0.85;
    focusFrame = cardOpen ? 1 : 0;
    if (instant) { assignCamTarget(); focusFrame = cardOpen ? 1 : 0; }
  }
  function releaseFocus() { focusTree = null; camT.pitch = PITCH_BASE; }
  function snapToZone(zoneKey) {
    const z = ZONE_WALK[zoneKey];
    if (!z) return false;
    focusTree = null;
    walkVel = 0; walkGlide = 0.9;
    camT.pathT = z.t; camT.yawOffset = z.yaw || 0; camT.pitch = PITCH_BASE;
    zoneSyncKey = zoneKey;
    return true;
  }
  function clampCamTarget() {
    camT.pathT = clamp(camT.pathT, 0, 1);
    camT.yawOffset = clamp(camT.yawOffset, -YAW_LIMIT, YAW_LIMIT);
    camT.pitch = clamp(camT.pitch, -0.30, 0.34);
    camT.zoom = clamp(camT.zoom, ZOOM_MIN, ZOOM_MAX);
  }

  /* ---- Picking ---- */
  const ALPHA_MASKS = {};
  function alphaAt(stage, u, v) {
    let mk = ALPHA_MASKS[stage];
    if (!mk) {
      const img = treeTextures[stage]?.image, S = 64;
      const c = document.createElement("canvas"); c.width = c.height = S; const g = c.getContext("2d");
      if (img && img.width) g.drawImage(img, 0, 0, S, S);
      const d = g.getImageData(0, 0, S, S).data, m = new Uint8Array(S * S);
      for (let i = 0; i < S * S; i++) m[i] = d[i * 4 + 3];
      mk = ALPHA_MASKS[stage] = { m, S };
    }
    const ix = clamp(Math.floor(u * mk.S), 0, mk.S - 1), iy = clamp(Math.floor((1 - v) * mk.S), 0, mk.S - 1);
    return mk.m[iy * mk.S + ix];
  }
  const _ray = new THREE.Raycaster(), _ndc = new THREE.Vector2();
  const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3();
  function pickAt(clientX, clientY) {
    const { w, h } = viewportSize();
    const r = canvas.getBoundingClientRect();
    const px = clientX - r.left, py = clientY - r.top;
    _ndc.set((px / w) * 2 - 1, -(py / h) * 2 + 1);
    _ray.setFromCamera(_ndc, camera);
    let best = null, bestT = 1e9;
    for (const tr of realTrees) {
      if (tr.fade < 0.55) continue;       // 반투명해진 앞 나무는 통과해서 뒤 나무를 집음
      const baseY = tr.y - tr.h * 0.012;
      _v1.set(tr.x, baseY, tr.z);
      _v2.set(camera.position.x - tr.x, 0, camera.position.z - tr.z).normalize();
      _v3.set(_v2.z, 0, -_v2.x);
      const denom = _ray.ray.direction.dot(_v2);
      if (Math.abs(denom) < 1e-4) continue;
      _v4.subVectors(_v1, _ray.ray.origin);
      const t = _v4.dot(_v2) / denom;
      if (t <= 0 || t >= bestT) continue;
      _v4.copy(_ray.ray.origin).addScaledVector(_ray.ray.direction, t);
      const uu = ((_v4.x - tr.x) * _v3.x + (_v4.z - tr.z) * _v3.z) / tr.w + 0.5;
      const vv = (_v4.y - baseY) / tr.h;
      if (uu > 0.03 && uu < 0.97 && vv > 0.02 && vv < 0.99 && alphaAt(tr.tree_stage, uu, vv) > 32) { best = { kind: "tree", tree: tr }; bestT = t; }
    }
    if (best) return best;
    /* 빈 자리: 화면에 투영한 자리 링 주변 또는 「＋ 빈 자리」 이름표 주변을 탭하면 집음 */
    const slotR = Math.max(52, w * 0.055);
    let bestSlot = null, bestD = slotR;
    for (const s of emptySlots) {
      _p.set(s.x, s.y + 1.1, s.z).project(camera);
      if (_p.z > 1 || _p.z < -1) continue;
      const ax = (_p.x + 1) * 0.5 * w, ay = (1 - _p.y) * 0.5 * h;
      _p.set(s.x, s.y + 1.42 + (slotR / h) * 3.2, s.z).project(camera);
      const lx = (_p.x + 1) * 0.5 * w, ly = (1 - _p.y) * 0.5 * h;
      const d = Math.min(Math.hypot(ax - px, ay - py), Math.hypot(lx - px, ly - py));
      if (d < bestD) { bestD = d; bestSlot = s; }
    }
    if (bestSlot) return { kind: "slot", slot: bestSlot };
    return null;
  }

  /* ---- 2D DOM 브리지 (합성 클릭 → 기존 forest-world.js 핸들러) ---- */
  function cssEsc(v) { return (window.CSS && typeof window.CSS.escape === "function") ? window.CSS.escape(v) : String(v).replace(/["\\]/g, "\\$&"); }
  let retryTimers = [];
  function later(fn, ms) { const id = window.setTimeout(() => { retryTimers = retryTimers.filter((x) => x !== id); fn(); }, ms); retryTimers.push(id); }
  function fireClick(el) { if (!el) return false; el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window })); return true; }
  function openCardVia2D(userId) {
    if (!interact) return;
    const sel = `#worldStage .world-tree[data-user-id="${cssEsc(userId)}"]`;
    if (fireClick(document.querySelector(sel))) return;
    try { api?.focusSector?.(currentSector); } catch (e) { /* ignore */ }
    later(() => fireClick(document.querySelector(sel)), 480);
  }
  function clickSlotVia2D(slotId) {
    if (!interact) return;
    const sel = `#worldStage .world-slot[data-slot-id="${cssEsc(slotId)}"]`;
    if (fireClick(document.querySelector(sel))) return;
    try { api?.focusSector?.(currentSector); } catch (e) { /* ignore */ }
    later(() => fireClick(document.querySelector(sel)), 480);
  }

  /* ---- Pointer / wheel / keyboard ---- */
  function yawPerPx() { return YAW_LIMIT / Math.max(220, YAW_DRAG_FRAC * viewportSize().w); }   // 화면 폭의 80% 드래그 = ±90° (어지러움 완화: 기존 62%)
  function onPointerDown(e) {
    e.stopPropagation();
    if (e.pointerType === "mouse" && e.button !== 0 && e.button !== 2) return;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      dragMoved = 0; downTime = performance.now(); lastMoveAt = downTime; dragging = true; panOrbit = (e.button === 2) || e.shiftKey;
      walkVel = 0; walkGlide = 0;
      canvas.classList.add("is-dragging");
    } else if (pointers.size === 2) {
      const p = [...pointers.values()]; pinchDist = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
      dragging = false; walkVel = 0;
    }
    if (e.cancelable) e.preventDefault();
  }
  function onPointerMove(e) {
    const p = pointers.get(e.pointerId); if (!p) return;
    e.stopPropagation();
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (pointers.size === 2) {
      const ps = [...pointers.values()]; const d = Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y);
      if (pinchDist > 0 && d > 1) camT.zoom = clamp(camT.zoom * d / pinchDist, ZOOM_MIN, ZOOM_MAX);   // 두 손가락 벌리면 줌인
      pinchDist = d; dragMoved += Math.abs(dx) + Math.abs(dy);
      return;
    }
    if (!dragging) return;
    dragMoved += Math.abs(dx) + Math.abs(dy);
    if (panOrbit) {
      /* 우클릭/Shift: 걷지 않고 시선만 좌우로 */
      camT.yawOffset = clamp(camT.yawOffset - dx * yawPerPx(), -YAW_LIMIT, YAW_LIMIT);
      clampCamTarget();
      return;
    }
    if (focusTree) { focusTree = null; camT.pitch = PITCH_BASE; }   // 직접 움직이면 선택 나무 고정만 풀림(카드는 그대로)
    const now = performance.now();
    const dtm = clamp((now - lastMoveAt) / 1000, 0.008, 0.12); lastMoveAt = now;
    /* 위/아래 드래그: 오솔길을 따라 앞/뒤로 산책 — 위로 끌면(dy<0) 앞으로(pathT 증가) */
    const dT = -dy * WALK_M_PER_PX / walkPath.total;
    camT.pathT = clamp(camT.pathT + dT, 0, 1);
    /* 좌/우 드래그: 길 진행 방향 기준 ±90° 고개 돌리기 (오른쪽으로 끌면 오른쪽을 봅니다) */
    camT.yawOffset = clamp(camT.yawOffset - dx * yawPerPx(), -YAW_LIMIT, YAW_LIMIT);
    /* 손을 떼면 살짝 미끄러지도록 최근 속도 기록 */
    const inst = clamp(dT / dtm, -WALK_VEL_MAX, WALK_VEL_MAX);
    walkVel = clamp(walkVel * 0.55 + inst * 0.45, -WALK_VEL_MAX, WALK_VEL_MAX);
    clampCamTarget();
  }
  function onPointerUp(e) {
    if (!pointers.has(e.pointerId)) return;
    e.stopPropagation();
    const wasSingle = pointers.size === 1;
    pointers.delete(e.pointerId);
    if (pointers.size === 0) {
      canvas.classList.remove("is-dragging");
      const wasDragging = dragging;
      dragging = false;
      if (wasDragging && wasSingle && dragMoved < 8 && performance.now() - downTime < 650) {
        walkVel = 0;
        handleTap(e.clientX, e.clientY);
      }   /* 손을 뗀 직후의 관성(walkVel)은 updateScene 이 시간에 따라 줄이며 이어 걷습니다 */
    }
  }
  function handleTap(clientX, clientY) {
    /* 온기 칩(또는 이름표 근처)을 탭하면 그 나무의 관찰 카드를 엽니다 — 그 외에는 기존 픽 그대로 */
    const chipTree = chipTapAt(clientX, clientY);
    if (chipTree) { tapTree(chipTree); return; }
    const hit = pickAt(clientX, clientY);
    if (!hit) return;
    if (hit.kind === "tree") {
      tapTree(hit.tree);
    } else if (hit.kind === "slot") {
      const s = hit.slot;
      const m = slotMarkers.find((x) => x.slotId === s.slotId);
      if (m) { m.pulse = T; }
      clickSlotVia2D(s.slotId);
    }
  }
  function tapTree(tr) {
    doClick(tr);
    if (cardOpen && focusTree === tr) {
      /* 이미 같은 나무 카드가 열려 있으면 다시 집기만 */
      return;
    }
    focusOnTree(tr);
    lastMirror.selected = tr.user_id;
    lastMirror.cardOpen = true; cardOpen = true; focusFrame = 1;
    openCardVia2D(tr.user_id);
  }
  function onWheel(e) {
    e.preventDefault(); e.stopPropagation();
    if (e.ctrlKey) {
      /* 트랙패드 핀치 → 시야 줌 */
      camT.zoom = clamp(camT.zoom * Math.exp(-e.deltaY * 0.01), ZOOM_MIN, ZOOM_MAX);
      clampCamTarget();
      return;
    }
    if (focusTree) { focusTree = null; camT.pitch = PITCH_BASE; }
    /* 휠: 오솔길을 따라 앞/뒤로 (위로 굴리면 deltaY<0 → 앞으로) */
    camT.pathT = clamp(camT.pathT - e.deltaY * WHEEL_M_PER_UNIT / walkPath.total, 0, 1);
    walkVel = 0;
    clampCamTarget();
  }
  function onContextMenu(e) { e.preventDefault(); e.stopPropagation(); }
  function onKeyDown(e) {
    if (!active || !isOpen()) return;
    const tag = (e.target && e.target.tagName) || "";
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(tag) || (e.target && e.target.isContentEditable)) return;
    const k = e.key;
    const step = 2.4 / walkPath.total;
    if (k === "w" || k === "W" || k === "ArrowUp") { if (focusTree) { focusTree = null; camT.pitch = PITCH_BASE; } camT.pathT = clamp(camT.pathT + step, 0, 1); clampCamTarget(); }
    else if (k === "s" || k === "S" || k === "ArrowDown") { if (focusTree) { focusTree = null; camT.pitch = PITCH_BASE; } camT.pathT = clamp(camT.pathT - step, 0, 1); clampCamTarget(); }
    else if (k === "a" || k === "A" || k === "ArrowLeft") { camT.yawOffset = clamp(camT.yawOffset + 0.11, -YAW_LIMIT, YAW_LIMIT); clampCamTarget(); }
    else if (k === "d" || k === "D" || k === "ArrowRight") { camT.yawOffset = clamp(camT.yawOffset - 0.11, -YAW_LIMIT, YAW_LIMIT); clampCamTarget(); }
    else if (k === "+" || k === "=") { camT.zoom = clamp(camT.zoom * 1.12, ZOOM_MIN, ZOOM_MAX); clampCamTarget(); }
    else if (k === "-" || k === "_") { camT.zoom = clamp(camT.zoom / 1.12, ZOOM_MIN, ZOOM_MAX); clampCamTarget(); }
  }
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  canvas.addEventListener("contextmenu", onContextMenu);
  window.addEventListener("keydown", onKeyDown);
  const onCtxLost = (ev) => { try { ev.preventDefault(); } catch (e) { /* ignore */ } onError("context-lost"); };
  canvas.addEventListener("webglcontextlost", onCtxLost, false);

  /* 구역 버튼(돌길 뜰·개울가·햇살 언덕·달빛 숲): 3D 에서는 각 구역의 오솔길 지점으로 부드럽게 이동 */
  const zoneButtons = Array.from(document.querySelectorAll(".world-zone-button"));
  const onZoneButtonClick = (e) => {
    const btn = e.currentTarget;
    const key = btn && btn.dataset ? btn.dataset.worldZone : "";
    if (key) { snapToZone(key); lastMirror.zone = key; }
  };
  zoneButtons.forEach((btn) => btn.addEventListener("click", onZoneButtonClick));

  /* 3D 산책 안내 문구: world3d-boot 의 문구를 이 조작에 맞게 살짝 덮어씀(숨김 모드 전용) */
  function applyHintText3D() {
    try {
      const el = document.getElementById("worldHint");
      if (!el || el.classList.contains("is-hidden")) return;
      const coarse = (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) || window.innerWidth < 620;
      el.textContent = coarse ? HINT_TEXT_3D.coarse : HINT_TEXT_3D.fine;
    } catch (e) { /* ignore */ }
  }

  /* ============================================================
     8. Occlusion fade — 카메라와 대상 나무 사이를 가로막는 앞 나무만 반투명
     ============================================================ */
  const _pr = new THREE.Vector3();
  const _rectT = { minX: 0, maxX: 0, minY: 0, maxY: 0, depth: 0 };
  function projectTreeRect(tree, out) {
    const dx = camera.position.x - tree.x, dz = camera.position.z - tree.z;
    const l = Math.hypot(dx, dz) || 1;
    const rx = dz / l, rz = -dx / l;
    const baseY = tree.y - tree.h * 0.012;
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    for (let c = 0; c < 4; c++) {
      const ux = c & 1, uy = (c >> 1) & 1;
      _pr.set(tree.x + rx * (ux - 0.5) * tree.w, baseY + uy * tree.h, tree.z + rz * (ux - 0.5) * tree.w).project(camera);
      if (_pr.x < minX) minX = _pr.x; if (_pr.x > maxX) maxX = _pr.x;
      if (_pr.y < minY) minY = _pr.y; if (_pr.y > maxY) maxY = _pr.y;
    }
    out.minX = minX; out.maxX = maxX; out.minY = minY; out.maxY = maxY;
    out.depth = Math.hypot(camera.position.x - tree.x, camera.position.y - (baseY + tree.h * 0.5), camera.position.z - tree.z);
    out.area = Math.max(1e-6, (maxX - minX) * (maxY - minY));
  }
  const _rectB = { minX: 0, maxX: 0, minY: 0, maxY: 0, depth: 0 };
  const blockerIds = [];
  function updateFades(dt, instant) {
    blockerIds.length = 0;
    let anyFading = false;
    if (focusTree && realTrees.includes(focusTree)) {
      projectTreeRect(focusTree, _rectT);
      for (const t of realTrees) {
        if (t === focusTree) continue;
        let want = 1;
        const dc = Math.hypot(camera.position.x - t.x, camera.position.z - t.z);
        if (dc < 3.4) want = Math.min(want, smooth(1.0, 3.4, dc));       // 카메라 바로 앞을 스치는 나무는 옅게
        if (want > 0.5) {
          projectTreeRect(t, _rectB);
          if (_rectB.depth < _rectT.depth - 0.2) {
            const ox = Math.min(_rectT.maxX, _rectB.maxX) - Math.max(_rectT.minX, _rectB.minX);
            const oy = Math.min(_rectT.maxY, _rectB.maxY) - Math.max(_rectT.minY, _rectB.minY);
            if (ox > 0 && oy > 0) {
              const frac = (ox * oy) / _rectT.area;
              if (frac > FADE_OVERLAP) { want = Math.min(want, FADE_ALPHA); blockerIds.push(t.user_id); }
            }
          }
        }
        t.fadeTarget = want;
      }
    } else {
      for (const t of realTrees) {
        let want = 1;
        const dc = Math.hypot(camera.position.x - t.x, camera.position.z - t.z);
        if (dc < 1.9) want = smooth(0.6, 1.9, dc);   // 걷다가 카메라가 나무를 스칠 때만 옅게(경로는 나무와 2.3m 이상)
        t.fadeTarget = want;
      }
    }
    for (const t of realTrees) {
      if (t.lockedFade !== undefined) { t.fadeTarget = t.lockedFade; if (t.mat) t.mat.uniforms.uFade.value = clamp(t.fade, 0.0001, 1); }
      if (instant || reducedMotion) t.fade = t.fadeTarget;
      else t.fade += (t.fadeTarget - t.fade) * Math.min(1, (dt || 0.016) * 7.5);
      if (t.fade < 0.999 || t.fadeTarget < 1) anyFading = true;
      if (t.mat) t.mat.uniforms.uFade.value = clamp(t.fade, 0.0001, 1);
    }
    return anyFading;
  }
  /* ============================================================
     9. Mood (아침·낮·노을·밤) — 2D data-time 자동 연동
     ============================================================ */
  const MOOD_COLOR_KEYS = ["fog", "sun", "hemiSky", "hemiGround", "tint", "warm", "waterDeep", "waterShallow", "foam", "waterSun", "god", "pollen", "skyTop", "skyMid", "skyHorizon"];
  const MOOD_NUM_KEYS = ["fogDensity", "sunI", "hemiI", "warmAmt", "godOp"];
  let timeSlot = "day";
  let moodAnimating = true;
  function snapMood() {
    for (const key of MOOD_NUM_KEYS) cur[key] = moodTarget[key];
    for (const key of MOOD_COLOR_KEYS) cur["c_" + key].copy(moodTarget["c_" + key]);
    for (let i = 0; i < 3; i++) cur.cRidge[i].copy(moodTarget.cRidge[i]);
    cur.vSunDir.copy(moodTarget.vSunDir);
    moodAnimating = false;
    applyMood();
  }
  function setTime(slot) {
    const key = ["morning", "day", "sunset", "night"].includes(slot) ? slot : "day";
    timeSlot = key;
    moodTarget = MOODS[key] || MOODS.day;
    moodAnimating = true;
    if (reducedMotion) snapMood();
  }
  function stepMood(dt) {
    if (!moodAnimating) return;
    if (reducedMotion) { snapMood(); return; }
    const k = Math.min(1, (dt || 0.016) * 2.8);
    let maxDelta = 0;
    for (const key of MOOD_NUM_KEYS) {
      const d = moodTarget[key] - cur[key];
      cur[key] += d * k;
      maxDelta = Math.max(maxDelta, Math.abs(d));
    }
    for (const key of MOOD_COLOR_KEYS) {
      const c = cur["c_" + key], t = moodTarget["c_" + key];
      maxDelta = Math.max(maxDelta, Math.abs(t.r - c.r), Math.abs(t.g - c.g), Math.abs(t.b - c.b));
      c.lerp(t, k);
    }
    for (let i = 0; i < 3; i++) cur.cRidge[i].lerp(moodTarget.cRidge[i], k);
    cur.vSunDir.lerp(moodTarget.vSunDir, k).normalize();
    if (maxDelta < 0.0015) { snapMood(); return; }
    applyMood();
  }
  function applyMood() {
    scene.fog.color.copy(cur.c_fog);
    scene.fog.density = cur.fogDensity;
    renderer.setClearColor(scene.fog.color, 1);
    hemi.color.copy(cur.c_hemiSky); hemi.groundColor.copy(cur.c_hemiGround); hemi.intensity = cur.hemiI;
    sun.color.copy(cur.c_sun); sun.intensity = cur.sunI;
    sun.position.copy(cur.vSunDir).multiplyScalar(45);
    skyMat.uniforms.uTop.value.copy(cur.c_skyTop); skyMat.uniforms.uMid.value.copy(cur.c_skyMid); skyMat.uniforms.uHorizon.value.copy(cur.c_skyHorizon);
    skyMat.uniforms.uFog.value.copy(scene.fog.color);
    skyMat.uniforms.uSunColor.value.copy(sun.color);
    skyMat.uniforms.uSunDir.value.copy(cur.vSunDir);
    skyMat.uniforms.uDusk.value = timeSlot === "sunset" ? 1 : 0;
    ridges.forEach((rm, i) => { rm.uniforms.uTop.value.copy(cur.cRidge[i]); rm.uniforms.uBottom.value.copy(scene.fog.color); rm.uniforms.uMist.value.copy(scene.fog.color); });
    waterUniforms.uDeep.value.copy(cur.c_waterDeep); waterUniforms.uShallow.value.copy(cur.c_waterShallow);
    waterUniforms.uFoamC.value.copy(cur.c_foam); waterUniforms.uSunC.value.copy(cur.c_waterSun);
    waterUniforms.uSunDir.value.copy(cur.vSunDir); waterUniforms.uFogColor.value.copy(scene.fog.color); waterUniforms.uFogDensity.value = scene.fog.density;
    groundUniforms.uWarm.value.copy(cur.c_warm); groundUniforms.uWarmAmt.value = cur.warmAmt; groundUniforms.uDusk.value = timeSlot === "sunset" ? 1 : 0;
    for (const m of billMaterials) {
      m.uniforms.uTint.value.copy(cur.c_tint); m.uniforms.uWarm.value.copy(cur.c_warm); m.uniforms.uWarmAmt.value = cur.warmAmt;
      m.uniforms.uFogColor.value.copy(scene.fog.color); m.uniforms.uFogDensity.value = scene.fog.density;
    }
    for (const m of treeMaterials) {
      m.uniforms.uTint.value.copy(cur.c_tint); m.uniforms.uWarm.value.copy(cur.c_warm); m.uniforms.uWarmAmt.value = cur.warmAmt;
      m.uniforms.uFogColor.value.copy(scene.fog.color); m.uniforms.uFogDensity.value = scene.fog.density;
    }
    if (godRayMat) { godRayMat.uniforms.uColor.value.copy(cur.c_god); godRayMat.uniforms.uGodOp.value = cur.godOp; }
    if (pollen) { pollen.mat.uniforms.uColor.value.copy(cur.c_pollen); pollen.mat.uniforms.uFogColor.value.copy(scene.fog.color); pollen.mat.uniforms.uFogDensity.value = scene.fog.density; }
  }

  /* ============================================================
     10. Simulation + render loop
     ============================================================ */
  let T = 0, prevT = 0, active = false, rafId = 0, running = false, firstFrameDone = false;
  let fpsAccum = 0, fpsFrames = 0, fpsAvg = 0, frameMsAccum = 0, frameMsFrames = 0, frameMsAvg = 0;
  let slowWindows = 0, qualityStep = 0;
  let loopErrors = 0;
  let frameCount = 0;

  function isOpen() {
    const ov = document.getElementById("forestWorldOverlay");
    return !!ov && !ov.classList.contains("hidden");
  }
  function updateScene(t, dt) {
    /* camera easing: 오솔길 산책(관성) + 고개 돌리기 + 줌 */
    if (dragging) {
      if (performance.now() - lastMoveAt > 80) walkVel *= Math.exp(-dt * 16);   // 누른 채 멈추면 미끄러짐 소멸
    } else if (Math.abs(walkVel) > 0.0004) {
      camT.pathT = clamp(camT.pathT + walkVel * dt, 0, 1);
      walkVel *= Math.exp(-dt * WALK_INERTIA);
      if (camT.pathT <= 0 || camT.pathT >= 1) walkVel = 0;
    } else walkVel = 0;
    /* 어지러움 완화: 위치(8.2/s)·시선(7.0/s) 추종을 종전 9.5/s 보다 부드럽게. 비행(focusTree)·구역 이동(walkGlide)은 비례해 느려짐 */
    const kPath = 1 - Math.exp(-dt * (focusTree ? 3.0 : (walkGlide > 0 ? 4.6 : WALK_FOLLOW)));
    const kRot = 1 - Math.exp(-dt * (focusTree ? 2.6 : (walkGlide > 0 ? 4.0 : YAW_FOLLOW)));
    if (walkGlide > 0) walkGlide = Math.max(0, walkGlide - dt);
    cam.pathT += (camT.pathT - cam.pathT) * kPath;
    cam.yawOffset += (camT.yawOffset - cam.yawOffset) * kRot;
    cam.pitch += (camT.pitch - cam.pitch) * kRot;
    cam.zoom += (camT.zoom - cam.zoom) * Math.min(1, dt * 10);
    /* 길이 굽는 곳에서도 고개가 훅 꺾이지 않게: 진행 방향(cam.baseYaw)은 최대 약 57°/s 로 따라갑니다(기존 77°/s) */
    const swHead = sampleWalk(cam.pathT);
    const headGoal = Math.atan2(swHead.fx, swHead.fz);
    const dyaw = Math.atan2(Math.sin(headGoal - cam.baseYaw), Math.cos(headGoal - cam.baseYaw));
    const maxTurn = PATH_TURN_MAX * dt;
    cam.baseYaw += clamp(dyaw * (1 - Math.exp(-dt * PATH_TURN_FOLLOW)), -maxTurn, maxTurn);
    cam.baseYaw = Math.atan2(Math.sin(cam.baseYaw), Math.cos(cam.baseYaw));
    /* 걷는 속도에 맞춘 아주 옅은 발걸음 흔들림(0.030m) */
    const speedM = dt > 0 ? Math.abs(camT.pathT - prevWalkT) / dt * walkPath.total : 0;
    prevWalkT = camT.pathT;
    bobAmp += (clamp(speedM / 3.2, 0, 1) - bobAmp) * Math.min(1, dt * 3.5);
    bobY = reducedMotion ? 0 : Math.sin(t * BOB_RATE) * BOB_AMP * bobAmp;
    const frameTarget = (focusTree && cardOpen) ? 1 : 0;
    focusFrame += (frameTarget - focusFrame) * Math.min(1, dt * 5.5);
    if (Math.abs(focusFrame - frameTarget) < 0.002) focusFrame = frameTarget;
    applyCamera();
    sky.position.copy(camera.position);

    waterUniforms.uTime.value = t; waterUniforms.uCam.value.copy(camera.position);
    groundUniforms.uTime.value = t;
    if (pollen) pollen.mat.uniforms.uTime.value = t;
    skyMat.uniforms.uTime.value = t;
    for (const k2 in propPools) { const u = propPools[k2].mat.uniforms; u.uTime.value = t; u.uCam.value.copy(camera.position); }
    for (const s in decoPools) { const u = decoPools[s].mat.uniforms; u.uTime.value = t; u.uCam.value.copy(camera.position); }
    for (const m of treeMaterials) { m.uniforms.uTime.value = t; m.uniforms.uCam.value.copy(camera.position); }

    if (godRayMat) { godRayMat.uniforms.uTime.value = t; godRayMat.uniforms.uCam.value.copy(camera.position); }

    if (!reducedMotion) {
      for (const b of butterflies) {
        const t0 = t * b.sp + b.ph;
        const x = b.cx + Math.sin(t0 * 0.62) * b.rad + Math.sin(t0 * 1.37 + 1.0) * b.rad * 0.32;
        const z = b.cz + Math.cos(t0 * 0.51 + 0.7) * b.rad * 0.85 + Math.sin(t0 * 1.11) * b.rad * 0.26;
        const gy = getTerrainHeight(x, z);
        const y = Math.max(gy, WATER_Y) + b.hover + Math.sin(t0 * 1.7) * 0.38 + Math.sin(t0 * 0.43) * 0.35;
        const e = 0.05;
        const x2 = b.cx + Math.sin((t0 + e) * 0.62) * b.rad + Math.sin((t0 + e) * 1.37 + 1.0) * b.rad * 0.32;
        const z2 = b.cz + Math.cos((t0 + e) * 0.51 + 0.7) * b.rad * 0.85 + Math.sin((t0 + e) * 1.11) * b.rad * 0.26;
        const yaw = Math.atan2(x2 - x, z2 - z);
        b.grp.position.set(x, y, z);
        b.grp.rotation.set(0.12 * Math.sin(t0 * 2.1), yaw, 0.1 * Math.sin(t0 * 1.3));
        const flap = 0.18 + Math.sin(t * 15.0 * b.sp + b.ph * 3.0) * 0.95;
        b.Rw.rotation.z = flap; b.Lw.rotation.z = -flap;
      }
    }

    /* tree bounce springs */
    for (const tr of realTrees) {
      if (Math.abs(tr.bounce) < 0.0005 && Math.abs(tr.bv) < 0.0005) continue;
      if (dt > 0) {
        const steps = Math.max(1, Math.ceil(dt / 0.016));
        const h = dt / steps;
        for (let i = 0; i < steps; i++) {
          const acc = -78 * tr.bounce - 6.5 * tr.bv;
          tr.bv += acc * h; tr.bounce += tr.bv * h;
        }
      }
      if (Math.abs(tr.bounce) < 0.0004 && Math.abs(tr.bv) < 0.004) { tr.bounce = 0; tr.bv = 0; }
      if (tr.mat) tr.mat.uniforms.uBounce.value = tr.bounce;
    }
    /* rings */
    for (const r of rings) {
      const age = t - r.t0;
      if (age < 0 || age > r.life) { if (r.mesh.visible && age > r.life) r.mesh.visible = false; continue; }
      const u = age / r.life;
      updateRingMesh(r, (r.s0 || 1) * (1.0 + u * 2.4));
      r.mesh.material.opacity = Math.min(1, Math.pow(1 - u, 1.1) * 1.18);
      r.mesh.visible = true;
    }
    /* hearts */
    for (const h of hearts) {
      const age = t - h.t0;
      if (age < 0 || h.sp.visible === false) { if (age > h.life) h.sp.visible = false; continue; }
      if (age > h.life) { h.sp.visible = false; continue; }
      const u = age / h.life;
      const x = h.x0 + h.vx * age + Math.sin(age * 3.2 + h.ph) * 0.22;
      const y = h.y0 + h.vy * age + Math.sin(age * 2.0 + h.ph) * 0.08;
      const z = h.z0 + h.vz * age;
      h.sp.position.set(x, y, z);
      const s = h.size * (0.55 + 0.55 * Math.min(1, age * 5));
      h.sp.scale.set(s, s, 1);
      h.sp.material.opacity = smooth(0.0, 0.08, u) * (1 - smooth(0.55, 1.0, u));
    }
    /* 빈 자리 마커: 링 펄스(합친 메시 1개) + 스프라이트 둥실 */
    updateSlotRings(t);
    updateBelonging(t, dt);
    slotMarkers.forEach((m, i) => {
      if (!m.tr) return;
      const bob = reducedMotion ? 0 : Math.sin(t * 1.6 + m.phase) * 0.08;
      m.sprite.position.set(m.tr.x, m.tr.y + 1.42 + bob, m.tr.z);
      /* 빈 자리 이름표: 가까운 산책 시점에서도 화면에서 적당한 크기가 되도록 거리에 비례해 조절 */
      const sdist = clamp(Math.hypot(m.tr.x - camera.position.x, m.tr.z - camera.position.z), 2.5, 40);
      const sc = clamp(0.19 * sdist, 0.95, 4.6);
      m.sprite.scale.set(sc, sc * 0.44, 1);
      m.sprite.material.opacity = 0.94 * (m.hintDim === undefined ? 1 : m.hintDim);
    });
    stepMood(dt);
    const anyFade = updateFades(dt, false);
    /* 불필요한 투명 정렬 비용을 줄이기 위해 페이드 중이 아니면 depthWrite 유지 없음(항상 false) */
    return anyFade;
  }
  function render() { renderer.render(scene, camera); }

  function frame(now) {
    if (!running) { rafId = 0; return; }
    rafId = window.requestAnimationFrame(frame);
    const t = now / 1000;
    let dt = Math.min(0.05, Math.max(0.001, t - prevT));
    if (!prevT) dt = 0.016;
    prevT = t;
    T += dt;
    try {
      updateScene(T, dt);
      render();
      if (!firstFrameDone) { firstFrameDone = true; if (flags.onFirstFrame) flags.onFirstFrame(); }
      if (dbgText && (frameCount += 1) % 20 === 0) updateDebugPanel();
      /* 성능 관찰(소프트웨어 GL 제외) */
      if (!reducedMotion && !document.hidden && dt > 0) {
        fpsAccum += dt; fpsFrames += 1;
        if (fpsAccum >= 1.0) { fpsAvg = fpsFrames / fpsAccum; fpsAccum = 0; fpsFrames = 0; }
        frameMsAccum += dt * 1000; frameMsFrames += 1;
        if (frameMsFrames >= 90) {
          frameMsAvg = frameMsAccum / frameMsFrames; frameMsAccum = 0; frameMsFrames = 0;
          if (!softwareGL && !reducedMotion) {
            if (frameMsAvg > 40) {
              slowWindows += 1;
              if (slowWindows === 1 && qualityStep === 0) { qualityStep = 1; dprCap = Math.min(dprCap, tier === "low" ? 1.0 : 1.25); setDpr(); applySize(); }
              else if (slowWindows >= 2) { slowWindows = 0; onError("slow"); return; }
            } else slowWindows = 0;
          }
        }
      }
    } catch (err) {
      loopErrors += 1;
      if (loopErrors <= 3) console.warn("[world3d] frame error", err);
      if (loopErrors >= 2) { onError("error"); }
    }
  }
  function startLoop() {
    if (running || disposed) return;
    running = true; prevT = 0;
    rafId = window.requestAnimationFrame(frame);
  }
  function stopLoop() {
    running = false;
    if (rafId) { window.cancelAnimationFrame(rafId); rafId = 0; }
  }
  function onVisibility() { if (document.hidden) { /* rAF 는 브라우저가 멈춤 */ } else prevT = 0; }
  document.addEventListener("visibilitychange", onVisibility);

  /* ============================================================
     11. 2D 미러링 (250ms 스로틀 + 이벤트) · 섹터 로드 · 부트
     ============================================================ */
  const lastMirror = { sector: -1, selected: "", zone: "", time: "", placement: false, cardOpen: false, zoom: 0.7 };
  let mirrorTimer = 0;
  let loadToken = 0;
  function safeStates() { try { return api && typeof api.states === "function" ? api.states() : null; } catch (e) { return null; } }

  async function loadSector(sector, { resetView = false } = {}) {
    const token = ++loadToken;
    currentSector = sector;
    let rows;
    try { rows = await fetchSectorTrees(sector); }
    catch (e) { rows = domFallbackRows(sector); }
    if (token !== loadToken || disposed) return;
    buildSector(sector, rows);
    if (pendingFocusUserId) {
      const t = realTrees.find((x) => x.user_id === pendingFocusUserId);
      if (t) { focusOnTree(t); pendingFocusUserId = ""; } else if (resetView) resetWalk();
    } else if (resetView) {
      resetWalk();
    }
  }
  async function focusUser(userId) {
    let tree = realTrees.find((t) => t.user_id === userId);
    if (tree) { pendingFocusUserId = ""; focusOnTree(tree); return; }
    pendingFocusUserId = userId;
    const st = safeStates();
    const sec = st && typeof st.activeSector === "number" ? st.activeSector : currentSector;
    await loadSector(sec, { resetView: false });
  }
  /* 걷는 위치가 구역 경계를 넘으면 2D 구역 버튼 하이라이트도 따라 옮깁니다(2D 카메라 이동은 화면에 보이지 않음). */
  function syncZoneHighlight() {
    if (disposed || !active || dragging || focusTree || cardOpen) return;
    const key = zoneKeyAtT(camT.pathT);
    if (key === zoneSyncKey) return;
    zoneSyncKey = key;
    try { if (api && typeof api.focusZone === "function") api.focusZone(key); } catch (e) { /* ignore */ }
    lastMirror.zone = key;
  }
  function mirrorTick() {
    if (!alive || disposed || !running) return;
    const st = safeStates();
    if (!st) return;
    if (st.time && st.time !== lastMirror.time) { lastMirror.time = st.time; setTime(st.time); }
    let sectorChanged = false;
    if (typeof st.activeSector === "number" && st.activeSector !== lastMirror.sector) {
      const target = st.activeSector;
      const first = lastMirror.sector < 0;
      lastMirror.sector = target;
      /* 섹터를 바꿔도 같은 오솔길 위 같은 자리에서 이어 걷습니다(처음 진입할 때만 걷기 시작 지점으로) */
      if (target !== currentSector || first) { void loadSector(target, { resetView: first }); sectorChanged = true; }
    }
    /* 2D 줌 버튼(＋/−)을 3D 시야 줌에 상대 반영 (한 번 누를 때마다 약 1.2배) */
    if (typeof st.zoom === "number" && lastMirror.zoom > 0 && Math.abs(st.zoom - lastMirror.zoom) > 1e-4) {
      camT.zoom = clamp(camT.zoom * (st.zoom / lastMirror.zoom), ZOOM_MIN, ZOOM_MAX);
      lastMirror.zoom = st.zoom;
    }
    const cardEl = document.getElementById("worldVisitCard");
    const cardVis = !!(cardEl && !cardEl.classList.contains("hidden"));
    if (cardVis !== lastMirror.cardOpen) { lastMirror.cardOpen = cardVis; cardOpen = cardVis; }
    if (st.selectedUserId !== lastMirror.selected) {
      const id = st.selectedUserId || "";
      lastMirror.selected = id;
      if (id) void focusUser(id);
      else releaseFocus();
    }
    if (st.activeZone && st.activeZone !== lastMirror.zone) {
      const prev = lastMirror.zone;
      lastMirror.zone = st.activeZone;
      if (!sectorChanged && prev !== "" && !focusTree && !st.selectedUserId && !st.placementMode) snapToZone(st.activeZone);
    }
    lastMirror.placement = !!st.placementMode;
    syncZoneHighlight();
  }

  function onWorldOpened() {
    if (disposed) return;
    const wasRunning = running;
    active = true;
    if (!wasRunning) {
      const st = safeStates();
      if (st && st.time) { lastMirror.time = st.time; setTime(st.time); }
      lastMirror.selected = (st && st.selectedUserId) || "";
      lastMirror.cardOpen = false; cardOpen = false;
      lastMirror.zone = (st && st.activeZone) || "";
      lastMirror.zoom = st && typeof st.zoom === "number" ? st.zoom : 0.7;
      zoneSyncKey = "";
      resetWalk();
      assignCamTarget();
      startLoop();
      later(applyHintText3D, 120);
    }
  }
  function onWorldClosed() { active = false; stopLoop(); releaseFocus(); }
  function onWorldLoaded() { /* 2D가 새로 읽음 → 캐시 무효화 후 현재 섹터 재구성 */ if (active) { sectorCache.delete(currentSector); void loadSector(currentSector, { resetView: false }); } }
  function onTreePlaced() { if (active) { sectorCache.delete(currentSector); void loadSector(currentSector, { resetView: false }); } }
  function onTimeChanged(e) { const slot = e && e.detail && e.detail.slot; if (slot) setTime(slot); }

  window.addEventListener("todayforest:world-opened", onWorldOpened);
  window.addEventListener("todayforest:world-closed", onWorldClosed);
  window.addEventListener("todayforest:world-loaded", onWorldLoaded);
  window.addEventListener("todayforest:world-tree-placed", onTreePlaced);
  window.addEventListener("todayforest:garden-time-changed", onTimeChanged);
  window.addEventListener("todayforest:garden-record-saved", onWorldLoaded);

  /* ============================================================
     12. Debug panel (flags.debug=true 일 때만)
     ============================================================ */
  let dbgEl = null, dbgText = null;
  function buildDebugPanel() {
    if (!debugPanel) return;
    dbgEl = document.createElement("div");
    dbgEl.id = "world3dDebug";
    dbgText = document.createElement("pre");
    dbgEl.appendChild(dbgText);
    host.appendChild(dbgEl);
  }
  function updateDebugPanel() {
    if (!dbgText) return;
    const b = lastBuilt;
    const s = sampleWalk(cam.pathT);
    dbgText.textContent = `fps ${fpsAvg.toFixed(0)} · frame ${frameMsAvg.toFixed(1)}ms · tier ${tier}${softwareGL ? " (sw)" : ""}\n`
      + `call ${renderer.info.render.calls} · tri ${renderer.info.render.triangles}\n`
      + `sector ${currentSector} · trees ${b.trees} · empty ${b.empty} · deco ${b.deco || 0} · props ${b.props}\n`
      + `pathT ${cam.pathT.toFixed(3)} (${(cam.pathT * walkPath.total).toFixed(1)}m/${walkPath.total.toFixed(0)}m) · yaw ${(cam.yawOffset * 180 / PI).toFixed(0)}° · zoom ${cam.zoom.toFixed(2)}\n`
      + `pos x ${s.x.toFixed(1)} z ${s.z.toFixed(1)} y ${(s.y + EYE_H).toFixed(1)} · gy ${s.y.toFixed(1)} · heading ${(Math.atan2(s.fx, s.fz) * 180 / PI).toFixed(0)}°\n`
      + `focus ${focusTree ? focusTree.garden_name : "-"} · fade [${blockerIds.map((id) => { const t = realTrees.find((x) => x.user_id === id); return t ? t.garden_name + " " + t.fade.toFixed(2) : id; }).join(", ")}]\n`
      + `time ${timeSlot} · ${glInfo.slice(0, 24)}`;
  }

  /* ============================================================
     13. Controller
     ============================================================ */
  const controller = {
    version: VERSION,
    async enter({ sector = 0 } = {}) {
      if (disposed) throw new Error("disposed");
      /* 자산 로딩 대기(타임아웃은 boot 가 관리) */
      if (pendingTex > 0) await texPromise;
      /* 정적 씬 (1회) */
      scene.add(buildTerrain());
      buildWater();
      buildStones();
      buildGodRays();
      buildPollen();
      buildButterflies();
      buildDebugPanel();
      applySize();
      const st = safeStates();
      if (st && st.time) { lastMirror.time = st.time; setTime(st.time); }
      lastMirror.selected = (st && st.selectedUserId) || "";
      lastMirror.zone = (st && st.activeZone) || "";
      lastMirror.zoom = st && typeof st.zoom === "number" ? st.zoom : 0.7;
      lastMirror.sector = sector;
      zoneSyncKey = "";
      applyMood();
      await loadSector(sector, { resetView: true });
      if (st && st.selectedUserId) await focusUser(st.selectedUserId);
      assignCamTarget();
      applyCamera();
      updateScene(0, 0.016);
      render();
      active = true;
      startLoop();
      mirrorTimer = window.setInterval(mirrorTick, 250);
      later(applyHintText3D, 80);
      later(applyHintText3D, 420);
      return controller;
    },
    refresh() { sectorCache.delete(currentSector); return loadSector(currentSector, { resetView: false }); },
    setTime,
    pause() { stopLoop(); },
    resume() { if (active && !running) startLoop(); },
    isActive() { return active && !disposed; },
    stats() {
      const s = sampleWalk(cam.pathT);
      return {
        version: VERSION, tier, softwareGL, sector: currentSector, time: timeSlot,
        trees: realTrees.length, emptySlots: emptySlots.length, built: lastBuilt,
        deco: lastBuilt.deco, decoLayers: lastBuilt.decoLayers,
        calls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
        fps: Math.round(fpsAvg), frameMs: Math.round(frameMsAvg * 10) / 10,
        cam: {
          pathT: Math.round(cam.pathT * 10000) / 10000, yawOffset: Math.round(cam.yawOffset * 1000) / 1000, yawDeg: Math.round(cam.yawOffset * 180 / PI * 10) / 10,
          pitch: Math.round(cam.pitch * 1000) / 1000, zoom: Math.round(cam.zoom * 100) / 100,
          x: Math.round(s.x * 100) / 100, y: Math.round((s.y + EYE_H) * 100) / 100, z: Math.round(s.z * 100) / 100, ground: Math.round(s.y * 100) / 100,
          headingDeg: Math.round(Math.atan2(s.fx, s.fz) * 180 / PI * 10) / 10, pathLen: Math.round(walkPath.total * 10) / 10,
        },
        focus: focusTree ? { user: focusTree.user_id, name: focusTree.garden_name, slot: focusTree.slotKey } : null,
        fades: realTrees.map((t) => ({ user: t.user_id, name: t.garden_name, slot: t.slotKey, fade: Math.round(t.fade * 100) / 100, target: Math.round(t.fadeTarget * 100) / 100 })),
        blockers: blockerIds.slice(), clickCount, textureFailures: texFailures.slice(),
        belonging: { glowSpots: belongState.glow, fireflies: belongState.fireflies, beams: belongState.beams, sprouts: belongState.sprouts, chips: belongState.chips, tags: belongState.tags, hint: belongState.hint },
        perf: { dpr: Math.round(renderer.getPixelRatio() * 100) / 100, antialias: antialiasOn, canvas: [canvas.width, canvas.height], pixels: canvas.width * canvas.height, lowTier: tier === "low", mobileLike, qualityStep, propCount: lastBuilt.props },
      };
    },
    /* 테스트·캡처용 제어(숨김 모드 검증 전용, 화면 UI 없음) */
    debug: {
      listTrees() {
        return realTrees.map((t) => {
          _pr.set(t.x, t.y + t.h * 0.5, t.z).project(camera);
          const { w, h } = viewportSize();
          return { user: t.user_id, name: t.garden_name, slot: t.slotKey, stage: t.tree_stage, x: t.x, z: t.z, h: t.h, w: t.w, fade: Math.round(t.fade * 100) / 100, screen: [Math.round((_pr.x + 1) * 0.5 * w), Math.round((1 - _pr.y) * 0.5 * h)], visible: _pr.z < 1 };
        });
      },
      listSlots() {
        const { w, h } = viewportSize();
        return emptySlots.map((s) => {
          _pr.set(s.x, s.y + 1.1, s.z).project(camera);
          return { slot: s.slotId, key: s.key, x: s.x, z: s.z, screen: [Math.round((_pr.x + 1) * 0.5 * w), Math.round((1 - _pr.y) * 0.5 * h)] };
        });
      },
      /* 장식(배경) 나무 목록 — 검증용: 레이어·앵커 거리·화면 투영·보호 상자 가림 여부 */
      listDeco() {
        const { w, h } = viewportSize();
        return decoItems.map((it) => {
          _pr.set(it.x, getTerrainHeight(it.x, it.z) + it.h * 0.5, it.z).project(camera);
          const fs = focusTree || null;
          return {
            stage: it.stage, layer: it.layer, x: it.x, z: it.z, h: it.h, w: it.w,
            screen: [Math.round((_pr.x + 1) * 0.5 * w), Math.round((1 - _pr.y) * 0.5 * h)], inFront: _pr.z < 1,
            anchorDist: Math.round(Math.min(...SLOT_KEYS.map((k) => Math.hypot(anchorsNow[k].x - it.x, anchorsNow[k].z - it.z))) * 100) / 100,
            blocksFocus: fs ? decoBlocksView(it.x, it.z, it.w, it.h, [{ x: fs.x, z: fs.z, y: fs.y, w: fs.w * 0.8, h: Math.max(fs.h * 0.94, 1.15) }], [{ x: camera.position.x - 0, z: camera.position.z, y: camera.position.y - EYE_H }]) : false,
          };
        });
      },
      decoInfo() { return { count: decoItems.length, layers: decoLayers, limits: DECO_LIMITS, layout: DECO_LAYOUT[tier] }; },
      /* 함께하기 3요소 검증용 — 실제 나무 이름표·온기 칩·빈 자리 힌트의 현재 화면 상태 */
      belonging() {
        const snap = belongState.snapshot || [];
        return {
          chips: belongState.chips, tags: belongState.tags, hint: belongState.hint, hintA: Math.round((belongState.hintA || 0) * 100) / 100, hintSnap: belongState.hintSnap || null,
          glowSpots: belongState.glow, fireflies: belongState.fireflies, beams: belongState.beams, sprouts: belongState.sprouts,
          chipsShown: snap.filter((x) => x.chipA > 0.05), tagsShown: snap.filter((x) => x.tagA > 0.05), all: snap,
          dom: { tags: belongLayer.querySelectorAll(".world3d-tag").length, chips: belongLayer.querySelectorAll(".world3d-chip").length, hint: !!belongLayer.querySelector(".world3d-slot-hint") },
          constants: { WARM_NEAR, WARM_FULL, WARM_MAX_CHIPS, TAG_FAR, SLOT_HINT_NEAR, SLOT_HINT_FULL },
        };
      },
      getCam() {
        const s = sampleWalk(cam.pathT);
        return {
          pathT: cam.pathT, yawOffset: cam.yawOffset, yawDeg: Math.round(cam.yawOffset * 180 / PI * 10) / 10, pitch: cam.pitch, zoom: cam.zoom,
          x: Math.round(s.x * 100) / 100, y: Math.round((s.y + EYE_H + bobY) * 100) / 100, z: Math.round(s.z * 100) / 100, ground: Math.round(s.y * 100) / 100,
          headingDeg: Math.round(Math.atan2(s.fx, s.fz) * 180 / PI * 10) / 10, pathLen: Math.round(walkPath.total * 10) / 10, walkVel,
        };
      },
      setCam(extra, instant = true) {
        for (const key of ["pathT", "yawOffset", "pitch", "zoom"]) if (extra && typeof extra[key] === "number") camT[key] = extra[key];
        clampCamTarget();
        if (instant) assignCamTarget();
        updateScene(T, 0.016); render();
      },
      /* 오솔길 위 위치(pathT)와 시선(yawOffset rad)으로 바로 옮기기(검증 전용) */
      walk(t, instant = true) { camT.pathT = clamp(t, 0, 1); walkVel = 0; if (instant) cam.pathT = camT.pathT; updateScene(T, 0.016); render(); },
      look(rad, instant = true) { camT.yawOffset = clamp(rad, -YAW_LIMIT, YAW_LIMIT); if (instant) cam.yawOffset = camT.yawOffset; updateScene(T, 0.016); render(); },
      zone(zoneKey) { const ok = snapToZone(zoneKey); return ok ? { ...ZONE_WALK[zoneKey] } : null; },
      zones() { return Object.fromEntries(WALK_ZONE_ORDER.map((k) => [k, { ...ZONE_WALK[k] }])); },
      treeViewFor(userId) { const t = realTrees.find((x) => x.user_id === userId); return t ? treeViewFor(t) : null; },
      pathSamples(step = 20) { const out = []; for (let k = 0; k < WALK_N; k += step) out.push({ t: k / (WALK_N - 1), x: Math.round(walkPath.X[k] * 100) / 100, z: Math.round(walkPath.Z[k] * 100) / 100, y: Math.round(walkPath.Y[k] * 100) / 100 }); return out; },
      selectUser(userId, opts) {
        const t = realTrees.find((x) => x.user_id === userId);
        if (t) { if (!opts || opts.fx !== false) doClick(t); focusOnTree(t); }
        lastMirror.selected = userId; cardOpen = true; lastMirror.cardOpen = true; focusFrame = 1;
        openCardVia2D(userId);
        return true;
      },
      tapAt(x, y) { handleTap(x, y); return true; },
      pickAt,
      lockFade(name, v) { const t = realTrees.find((x) => x.garden_name === name); if (!t) return false; t.lockedFade = v; t.fade = v; t.fadeTarget = v; t.mat.uniforms.uFade.value = v; updateScene(T, 0.016); render(); return true; },
      runtime() { return { frame: renderer.info.render.frame, running, firstFrameDone, locked: document.hidden, uFade: realTrees.map((t) => [t.garden_name, t.mat && t.mat.uniforms.uFade.value]), vis: realTrees.filter((t) => t.mesh && t.mesh.visible).length }; },
      perf() { return { dpr: renderer.getPixelRatio(), antialias: antialiasOn, canvas: [canvas.width, canvas.height], qualityStep, programs: renderer.info.programs ? renderer.info.programs.length : 0, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, mobileLike, tier }; },
      occlusion() {
        if (!focusTree) return { focus: null };
        projectTreeRect(focusTree, _rectT);
        const res = { focus: focusTree.garden_name, cam: [Math.round(camera.position.x * 100) / 100, Math.round(camera.position.y * 100) / 100, Math.round(camera.position.z * 100) / 100],
          target: { minX: +_rectT.minX.toFixed(3), maxX: +_rectT.maxX.toFixed(3), minY: +_rectT.minY.toFixed(3), maxY: +_rectT.maxY.toFixed(3), depth: +_rectT.depth.toFixed(2) }, rects: [] };
        for (const t of realTrees) {
          if (t === focusTree) continue;
          projectTreeRect(t, _rectB);
          const ox = Math.min(_rectT.maxX, _rectB.maxX) - Math.max(_rectT.minX, _rectB.minX);
          const oy = Math.min(_rectT.maxY, _rectB.maxY) - Math.max(_rectT.minY, _rectB.minY);
          res.rects.push({ name: t.garden_name, minX: +_rectB.minX.toFixed(3), maxX: +_rectB.maxX.toFixed(3), minY: +_rectB.minY.toFixed(3), maxY: +_rectB.maxY.toFixed(3), depth: +_rectB.depth.toFixed(2), ox: +ox.toFixed(3), oy: +oy.toFixed(3), frac: +(ox > 0 && oy > 0 ? (ox * oy) / _rectT.area : 0).toFixed(3) });
        }
        return res;
      },
      renderNow() { updateScene(T, 0.016); render(); },
      snapFades() { updateFades(1, true); for (const t of realTrees) if (t.mat) t.mat.uniforms.uFade.value = clamp(t.fade, 0.0001, 1); stepMood(1); render(); return realTrees.map((t) => [t.garden_name, Math.round(t.fade * 100) / 100]); },
      constants: { EYE_H, PITCH_BASE, YAW_LIMIT, WALK_M_PER_PX, WALK_INERTIA, ZOOM_MIN, ZOOM_MAX, FADE_ALPHA, WATER_FLOOR, pathLen: walkPath.total, ZONE_WALK,
        YAW_DRAG_FRAC, YAW_FOLLOW, WALK_FOLLOW, PATH_TURN_FOLLOW, PATH_TURN_MAX, BOB_AMP, BOB_RATE, WARM_NEAR, WARM_FULL, WARM_MAX_CHIPS, TAG_FAR, SLOT_HINT_NEAR, SLOT_HINT_FULL },
    },
    dispose() {
      if (disposed) return;
      disposed = true; alive = false; active = false;
      stopLoop();
      if (mirrorTimer) window.clearInterval(mirrorTimer);
      retryTimers.forEach((id) => window.clearTimeout(id)); retryTimers = [];
      window.removeEventListener("todayforest:world-opened", onWorldOpened);
      window.removeEventListener("todayforest:world-closed", onWorldClosed);
      window.removeEventListener("todayforest:world-loaded", onWorldLoaded);
      window.removeEventListener("todayforest:world-tree-placed", onTreePlaced);
      window.removeEventListener("todayforest:garden-time-changed", onTimeChanged);
      window.removeEventListener("todayforest:garden-record-saved", onWorldLoaded);
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("visibilitychange", onVisibility);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("contextmenu", onContextMenu);
      canvas.removeEventListener("webglcontextlost", onCtxLost);
      zoneButtons.forEach((btn) => btn.removeEventListener("click", onZoneButtonClick));
      try {
        scene.traverse((o) => {
          if (o.geometry) o.geometry.dispose();
          if (o.material) {
            const mats = Array.isArray(o.material) ? o.material : [o.material];
            mats.forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); });
          }
        });
        renderer.dispose();
        try { renderer.forceContextLoss(); } catch (e) { /* ignore */ }
      } catch (e) { /* ignore */ }
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
      if (dbgEl && dbgEl.parentNode) dbgEl.parentNode.removeChild(dbgEl);
      if (belongLayer && belongLayer.parentNode) belongLayer.parentNode.removeChild(belongLayer);
      try { beamTex.dispose(); sproutTex.dispose(); } catch (e) { /* ignore */ }
    },
  };

  return controller;
}

/* ============================================================
   Palettes (아침·낮·노을·밤) — 3D 데모의 day/dusk + 설계서의 morning/night
   ============================================================ */
function buildMoods(THREE) {
  const defs = {
    day: {
      fog: 0xd8ede4, fogDensity: 0.0105,
      skyTop: 0x58a9e6, skyMid: 0xb2dbf3, skyHorizon: 0xfff2cf,
      sun: 0xfff1c4, sunI: 2.6, hemiSky: 0xfff9e4, hemiGround: 0x8fae70, hemiI: 1.7,
      tint: 0xfffcf3, warm: 0xffefb0, warmAmt: 0.16,
      waterDeep: 0x21758f, waterShallow: 0x9fe0d2, foam: 0xfbfffb, waterSun: 0xfff3c2,
      god: 0xffefb5, godOp: 0.16, pollen: 0xffe9a0,
      ridge: [0xa9c8b4, 0xbfd9c6, 0xd3e5d5],
      sunDir: [-0.42, 0.62, -0.66],
    },
    morning: {
      fog: 0xe6f2e6, fogDensity: 0.0118,
      skyTop: 0x74b6e6, skyMid: 0xbfe0f2, skyHorizon: 0xfff0d2,
      sun: 0xffe7b8, sunI: 2.35, hemiSky: 0xfff4dc, hemiGround: 0x8fae70, hemiI: 1.65,
      tint: 0xfff7ea, warm: 0xffe6a8, warmAmt: 0.24,
      waterDeep: 0x2a7b98, waterShallow: 0xa8e3da, foam: 0xfbfffb, waterSun: 0xffeec0,
      god: 0xffeab8, godOp: 0.20, pollen: 0xffe9a0,
      ridge: [0xb2cdbd, 0xc6dccd, 0xd8e8da],
      sunDir: [-0.55, 0.42, -0.62],
    },
    sunset: {
      fog: 0xf1c6a6, fogDensity: 0.0125,
      skyTop: 0x5d6ab0, skyMid: 0xe39a98, skyHorizon: 0xffd59a,
      sun: 0xff9a5e, sunI: 2.7, hemiSky: 0xffc9a8, hemiGround: 0x6e5d70, hemiI: 1.6,
      tint: 0xffe3cc, warm: 0xff9a58, warmAmt: 0.30,
      waterDeep: 0x3c4f80, waterShallow: 0xf0a888, foam: 0xffe8d6, waterSun: 0xffb066,
      god: 0xff9d64, godOp: 0.24, pollen: 0xffb070,
      ridge: [0xa98fb0, 0xc79fa4, 0xe8bca6],
      sunDir: [-0.72, 0.24, -0.55],
    },
    night: {
      fog: 0x1c2a48, fogDensity: 0.0135,
      skyTop: 0x0c1836, skyMid: 0x1e3260, skyHorizon: 0x3e5384,
      sun: 0xd7e0ff, sunI: 1.35, hemiSky: 0x8ea6e8, hemiGround: 0x39436a, hemiI: 1.15,
      tint: 0xd9e2ff, warm: 0x7f9cff, warmAmt: 0.22,
      waterDeep: 0x122a52, waterShallow: 0x3d6c9a, foam: 0xdce8ff, waterSun: 0xbfd2ff,
      god: 0xbcd0ff, godOp: 0.10, pollen: 0xbcd0ff,
      ridge: [0x27375c, 0x33466f, 0x445b86],
      sunDir: [0.35, 0.55, -0.55],
    },
  };
  const COLOR_KEYS = ["fog", "sun", "hemiSky", "hemiGround", "tint", "warm", "waterDeep", "waterShallow", "foam", "waterSun", "god", "pollen", "skyTop", "skyMid", "skyHorizon"];
  const out = {};
  for (const name in defs) {
    const m = defs[name];
    for (const key of COLOR_KEYS) m["c_" + key] = new THREE.Color(m[key]);
    m.cRidge = m.ridge.map((h) => new THREE.Color(h));
    m.vSunDir = new THREE.Vector3().fromArray(m.sunDir).normalize();
    out[name] = m;
  }
  return out;
}
function cloneMood(m) {
  const c = { ...m };
  for (const key of ["fog", "sun", "hemiSky", "hemiGround", "tint", "warm", "waterDeep", "waterShallow", "foam", "waterSun", "god", "pollen", "skyTop", "skyMid", "skyHorizon"]) c["c_" + key] = m["c_" + key].clone();
  c.cRidge = m.cRidge.map((x) => x.clone());
  c.vSunDir = m.vSunDir.clone();
  return c;
}
