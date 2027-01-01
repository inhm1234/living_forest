/* =========================================================
 * 오늘의숲 · 「모두의 숲」 3D 빌보드 숲 — forest-world-3d.js (world3d-v16)
 *  사계절 시각 효과(2027-01-01 · world3d-v16): 3D 숲에 봄 벚꽃잎 · 여름 빛가루/밤 반딧불 · 가을 낙엽 · 겨울 눈송이
 *  파티클 1레이어(Points 1드로우콜, 셰이더 애니메이션 · JS 후처리 0)와 계절별 안개·햇살 색조를 더했습니다.
 *  계절 판정은 forest-seasons.js(TodayForestSeason · 한국 시간 달 · ?season= 미리보기)를 따릅니다.
 *  배경 나무 교체(2027-01-01 · world3d-v15): 구버전 클래식 배경 나무 tree_01~14(v1)을 새 수채화 4수종 기반
 *  배경 나무 14장(assets/world3d/v2/tree_01~14.webp)으로 교체했습니다. /assets/* immutable 캐시라 새 경로(v2)에 올렸습니다.
 *
 *  산들바람(2026-12-28 · living-tree-2026-12-28-1): 장식 숲(InstancedMesh)과 실제 사람 나무 빌보드에
 *  A 방식 한 방향(+X) 산들바람 파도를 넣었습니다 — 고요 → 산들바람 → 고요, 위치 기반 시차, 밑동 고정(uv.y²).
 *  좌우 왕복·물결 없음(uBreeze=1 인 장식 나무·사람 나무에만 적용, 소품·새싹은 기존 바람 그대로).
 *
 *  함께 걷기(2026-12-27 · 6.6절): 다른 방문자의 여행자가 실시간으로 함께 보이고(닉네임·캐릭터만 · 일기 0),
 *  먼저 다녀간 사람의 익명 발자국(5m 격자·30분 버킷)이 길 위에 은은하게 남으며, 「모습 숨기기」로 내 모습·발자국을 끌 수 있습니다.
 *  · 실시간 위치는 Supabase Realtime broadcast 채널로만 오갑니다(서버 저장 0 · 발신 필드 k·n·v·s·x·z·d·w 뿐).
 *  · guestPreview=1 에서는 쓰기(INSERT/UPDATE/RPC) 0 — 읽기(받기·발자국 SELECT)만 합니다.
 *  · ?debug=1 검증 모드는 기본 '관찰 전용'(송신·발자국 기록 없음)이고, debug.together.inject() 로 수신부에 더미 메시지를 흘려보낼 수 있습니다.
 *
 *  3단계 탐험(2026-12-27): 땅을 톡 누르면 수채화 숲 여행자 캐릭터가 그 자리로 걸어가고,
 *  카메라가 캐릭터 뒤에서 부드럽게 따라가는 3인칭 추적 카메라.
 *  · 땅 탭(Tap-to-walk): 목적지에 연둣빛·금빛 링이 퍼지고 사라지며 캐릭터가 아장아장 걸어감(호흡·바운스·기울기·좌우 반전).
 *    물(개울) 위는 징검다리 경로로 우회하거나 가까운 육지(강변)로 클램프, 맵 경계 밖으로도 나가지 않음.
 *  · 실제 나무 탭: 캐릭터가 나무 앞 적정 거리로 걸어가며 기존 관찰 카드 열기 · 빈 자리 탭: 그 앞으로 걸어가며 나무 심기 안내.
 *  · 좌우 드래그는 캐릭터 둘레 시점 미세 회전(9px 미만은 탭 이동) · 핀치·휠은 카메라 거리 줌.
 *  · 이름표·온기 칩·빈 자리 힌트는 2D canvas 라벨(강제 다크모드에서도 밝은 수채화 톤 유지).
 *  · 나무 배치: Supabase get_world_trees 의 실제 나무(현재 섹터)를
 *    forest-world-3d-anchors.js 의 결정론 앵커(2D 지형 X·Z 유기적 군락)에 세우고,
 *    그 뒤·옆과 오솔길 양옆·테두리 능선은 장식 숲(배경 나무, resolveDecoForest)이 채웁니다.
 *    장식 나무는 realTrees 가 아니라 InstancedMesh 풀(decoPools)로만 그리므로 픽·관찰 카드 대상이 아니고,
 *    이용자 나무·빈 자리(보호 상자)를 가리지 않는 자리에만 결정론적으로 놓입니다(하트·리본 스프라이트 7~10단계는 이용자 전용).
 *  · 앞 나무 반투명: 나무를 탭하거나 '내 나무로'로 선택되면 카메라가 그 나무로 다가가고,
 *    카메라–대상 나무 시야를 가로막는 앞쪽 나무만 alpha 0.32 로 부드럽게 비칩니다.
 *  · 이 3D 모듈 자체가 새로 쓰는 것은 익명 발자국 RPC 하나(world3d_leave_footprint · garden_world_footprints, 6.6절)뿐이고,
 *    그 외 읽기는 get_world_trees(SELECT)만 합니다(guestPreview=1 에서는 발자국 RPC 를 부르지 않아 쓰기 0).
 *    마음 남기기·관찰 카드·이웃·답장은 숨겨진 2D DOM(.world-tree/.world-slot) 합성 클릭으로 기존 forest-world.js 핸들러를 그대로 태웁니다.
 *  · 공개 표면: create({host, api, flags}) → controller. window 오염은 컨트롤러 하나뿐.
 * ========================================================= */
import {
  clamp, lerp, smooth, mulberry32, hashString, hash2, vnoise, fbm,
  riverX, riverSlope, distRiver, baseHills, getTerrainHeight, PATH, PATH_MAIN_RAW, distPath, catmull,
  SLOT_KEYS, SLOT_ZONES, WALK_Z_MAX, WALK_Z_MIN, WALK_X_MIN, WALK_X_MAX,
  resolveSectorAnchors, slotIdFor, parseSlotId, heightForStage, SECTOR3D, HALF, WATER_Y,
  resolveDecoForest, decoBlocksView, DECO_LIMITS, DECO_LAYOUT,
} from "./forest-world-3d-anchors.js";

export const VERSION = "world3d-v16";
const ASSET = "./assets/world3d/v1/";
/* 나무 컷아웃(배경 나무·classic 사람 나무 폴백)은 2027-01-01 교체분 v2 경로를 씁니다 — /assets/* 1년 immutable 캐시라 새 경로로 올립니다. */
const TREE_ASSET = "./assets/world3d/v2/";
const PI = Math.PI, TWO_PI = PI * 2;

/* 나무 컷아웃 원본 크기(가로×세로 px) — assets/world3d/v2/tree_meta.json 실측과 동일.
   배경 나무 14종 = 새 수채화 4수종(벚·단풍·전나무·버드나무) 파생 컷아웃(좌우 반전·미세 색조·가로 ±5% 실루엣 변주).
   aspect 는 장식 숲 배치(resolveDecoForest)와 classic 폴백 사람 나무의 빌보드 폭에 그대로 쓰입니다. */
const TREE_META = {
  1: [200, 224], 2: [168, 224], 3: [137, 224], 4: [233, 320], 5: [296, 320], 6: [246, 320], 7: [335, 416],
  8: [248, 416], 9: [356, 416], 10: [336, 416], 11: [401, 512], 12: [451, 512], 13: [320, 512], 14: [394, 512],
};
const TREE_ASPECT = {}; for (const s in TREE_META) TREE_ASPECT[s] = TREE_META[s][0] / TREE_META[s][1];
/* 수종(2026-12-28): 실제 사람 나무(realTrees)는 수종 텍스처를 씁니다. 2027-01-01부터 장식 숲(배경 나무)과
   classic 폴백도 같은 수채화 4수종에서 파생한 v2 배경 나무 14장을 씁니다.
   파일: assets/world3d/v1/species/{cherry,maple,pine,willow}.webp = living-tree B rig 정지 합성 1장(타이트 크롭 · 높이 512 · 밑동=아래 끝).
   aspect = 크롭 가로/세로(work/world-species-sync-2026-12-28/assets_report.json 실측). classic 은 v2 tree_XX. */
const SPECIES_TEX = {
  cherry_b: { file: "species/cherry.webp", label: "벚나무", aspect: 456 / 512 },
  maple_b: { file: "species/maple.webp", label: "단풍나무", aspect: 393 / 512 },
  pine_b: { file: "species/pine.webp", label: "전나무", aspect: 305 / 512 },
  willow_b: { file: "species/willow.webp", label: "버드나무", aspect: 406 / 512 },
};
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

/* 라벨 겹침 정리(2026-12-28): 이름표·온기 칩·빈 자리 힌트·발자국 문구·다른 여행자 이름표가
   서로, 그리고 캐릭터 모자 위를 가리지 않도록 화면 좌표에서 세로로 밀어내고,
   우선순위(가까운 실제 나무+온기 칩 > 빈 자리 힌트 > 발자국 문구 > 다른 여행자 이름표 > 원거리 이름표)를 둡니다. */
const LABEL_MAX_FLOATING = 4;       // 이름표·힌트·발자국·여행자 이름표 동시 최대 개수(온기 칩 2개는 별도)
const LABEL_PAD = 4;                // 라벨 상자 사이 최소 여백(px)
const TAG_NEAR_DIST = 16;           // 이 안의 나무 이름표는 '가까운 나무'로 우선 표시(m)
const LABEL_HEAD_PAD = 12;          // 캐릭터 모자 위로 비워 두는 여백(px)

/* 3인칭 숲 여행자 · 땅 탭 이동(Tap-to-walk) · 3인칭 추적 카메라 (2026-12-27)
   · 형민님 실폰 피드백 "이동이 좀 헷갈리긴해. 카메라 무빙말고 캐릭터가 움직이게 할까?" → 추천 1번 「땅을 탭해서 걸어가기」
   · 캐릭터가 화면 중앙 아래에 서 있고, 땅을 톡 누르면 목적지 링이 퍼지며 그 자리로 걸어갑니다.
   · 카메라는 캐릭터 뒤에서 부드럽게 추적(위치 댐핑) · 좌우 드래그는 시점만 미세 회전(탭과 9px 로 구분) */
const CHAR_ASPECT = 296 / 560;      // character_traveler.webp 가로/세로 (실측 296×560)
const CHAR_H = 1.24;                // 여행자 빌보드 키(m) — 작고 따뜻한 동화풍 비율
const CHAR_WALK_SPEED = 3.1;        // 걷기 속도(m/s)
const CHAR_DASH_SPEED = 18.0;       // 구역 버튼 빠른 이동(m/s)
const CHAR_TURN_RATE = 9.0;         // 몸 방향 회전 추종(1/s)
const CHAR_ARRIVE_EPS = 0.14;       // 도착 판정 거리(m)
const CHAR_STEP_RATE = 8.8;         // 아장아장 걸음 주기(rad/s)
const CHAR_HOP_H = 0.09;            // 걸음마다 위아래 바운스(m)
const CHAR_TILT = 0.065;            // 걸음 기울기(rad)
const CHAR_BREATH_RATE = 2.1;       // 정지 호흡 주기(rad/s)
const CHAR_SHADOW_SIZE = 1.5;       // 발밑 그림자+빛무리 쿼드 크기(m)
const TREE_STAND_DIST = 3.4;        // 나무 관찰 시 나무 앞 정지 거리(m)
const SLOT_STAND_DIST = 2.9;        // 빈 자리 앞 정지 거리(m)
const DEST_RING_LIFE = 1.05;        // 목적지 링이 퍼지고 사라지는 시간(s)
const TAP_MOVE_PX = 9;              // 이보다 적게 움직이면 탭(이동) · 크면 드래그(시점)
const RIVER_WADE = 5.5;             // 개울 중심선에서 이 안은 물 → 걸을 수 있는 육지로 클램프(징검다리 예외)
const BRIDGE_HALF = 1.35;           // 징검다리 다리 폭(돌 중심선 ±m)
const BRIDGE_EXT = 2.4;             // 징검다리 양 끝에서 육지까지 여유(m)
const WALK_BOUND = { xMin: -22.0, xMax: 26.0, zMin: -21.0, zMax: 24.0 };   // 이동 범위(기존 WALK_* 와 같은 결)
/* 3인칭 추적 카메라: 캐릭터 뒤에서 내려다보며 부드럽게 따라갑니다 */
const CAM_DIST = 7.6;               // 기본 카메라–캐릭터 거리(m) — zoom 1
const CAM_PITCH_THIRD = -0.27;      // 기본 내려다보기 각(rad, ≈ −15.5°) — 캐릭터가 화면 중앙 아래에 안정
const CAM_PITCH_MIN = -0.44, CAM_PITCH_MAX = -0.07;
const CAM_LOOK_H = 1.28;            // 카메라가 겨냥하는 캐릭터 위 기준 높이(m)
const CAM_AHEAD = 2.2;              // 시선을 앞쪽으로 살짝 — 앞쪽 숲·오솔길·나무가 시원하게 펼쳐짐
const CAM_POS_FOLLOW = 7.5;         // 카메라 위치 추종(1/s)
/* 모두의 숲 3D 산들바람(2026-12-28 · A 방식): 한 방향 +X만, 위치 기반 시차 파도, 고요→산들바람→고요.
   · 주기 11.5s 중 산들바람은 약 4.6s(상승 0.9s·유지 1.45s·하강 2.25s) — 나머지 약 6.9s는 문자 그대로 고요.
   · +X 1m당 0.06s 시차 → 화면을 가로지르는 파도(약 30m = 1.8s). 최대 기울기 0.9×aSway(수관 꼭대기 ≈ 0.17m, 화면 약 2~4px).
   · 사람 나무·장식 나무만(uBreeze=1). 풀·꽃·새싹 등 소품은 기존 바람 그대로 둡니다. */
const BREEZE_PERIOD = 11.5;
const BREEZE_AMP = 0.9;
const BREEZE_LAG_X = 0.06;
const BREEZE_LAG_Z = 0.02;
function breezeGustAt(t, x, z) {
  const mod = (a, b) => a - b * Math.floor(a / b);
  const bp = mod(t - (x * BREEZE_LAG_X + z * BREEZE_LAG_Z), BREEZE_PERIOD);
  const ss = (a, b, v) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
  return ss(0.0, 0.9, bp) * (1.0 - ss(2.35, 4.60, bp));
}
const CAM_LOOK_FOLLOW = 9.0;        // 시선 추종(1/s)
const CAM_YAW_FOLLOW = 7.0;         // 드래그 시선 추종(1/s) — 기존 어지러움 완화 값 유지
/* 뒤로 걷기 카메라 정렬(2026-12-28): 진행 방향이 카메라 정면과 반대일 때만 시선을 아주 천천히 진행 방향으로 돌립니다.
   형민님이 어지러움을 지적했으므로 회전은 느리게(≈1rad/s), 드래그 직후 2초 동안은 자동 정렬을 쉬어 줍니다. */
const CAM_BACK_ALIGN_RATE = 0.8;    // 뒤로 걸을 때 시선이 따라 도는 최대 속도(rad/s, ≈46°/s) — 천천히
const CAM_BACK_ALIGN_PAUSE_MS = 2000; // 사용자가 드래그로 시선을 돌린 뒤 자동 정렬을 멈추는 시간(ms)
const CAM_BACK_ALIGN_START = 110 * Math.PI / 180; // 진행 방향이 시선과 이만큼(110°) 넘게 벌어지면 '뒤로 걷기'로 보고 정렬 시작
const CAM_BACK_ALIGN_STOP = 18 * Math.PI / 180;   // 시선이 진행 방향과 18° 안으로 들어오면 정렬을 마칩니다
const CAM_MIN_CLEAR = 0.55;         // 카메라가 지형을 뚫지 않게 하는 최소 여유(m)
const PITCH_PER_PX = 0.0020;        // 세로 드래그 1px = 시선 기울기(rad)

/* 함께 걷기(2026-12-27): 실시간 여행자 · 익명 발자국 · 모습 숨기기
   · 실시간: 섹터별 Supabase Realtime broadcast 채널. 걷는 동안 1.5초 간격으로 위치를 보내고, 5초 무입력이면 bye(자동 숨김).
     받는 쪽은 5.6초 소식이 없으면 사라뜨립니다. 전송 값은 표시명·색조·섹터·좌표·방향·걷기 여부뿐(user_id·일기·포인트 없음). */
const TOGETHER_MAX_VISITORS = 12;      // 같은 섹터에서 그리는 최대 인원(가까운 순)
const TOGETHER_DRAW_MAX_DIST = 44;    // 이 거리 밖은 그리지 않음(m, 플레이어 기준)
const TOGETHER_FADE_FROM = 30;        // 이 거리부터 서서히 페이드
const TOGETHER_SEND_MS = 1500;        // 걷는 동안 위치 브로드캐스트 간격
const TOGETHER_IDLE_MS = 5000;        // 5초 무입력이면 자동 숨김(송신 중지 + bye)
const TOGETHER_STALE_MS = 5600;       // 수신: 이 시간 동안 소식이 없으면 자동 제거
const TOGETHER_CHANNEL_PREFIX = "todayforest-world3d-s";
const TOGETHER_NAME_MAX = 16;         // 받은 표시명 최대 길이
/* 발자국: 5m 격자 칸 + 30분 버킷 + 7일 보존 — 정확한 좌표·시각·사용자 식별자 없음 */
const FOOT_GRID = 5;
const FOOT_BUCKET_MIN = 30;
const FOOT_STORE_DAYS = 7;
const FOOT_MAX_CELLS = 28;            // 한 번에 그리는 최대 흔적 칸
const FOOT_DRAW_MAX_DIST = 46;
const FOOT_FADE_FROM = 32;
const FOOT_NEAR = 7.5, FOOT_FULL = 5.5;  // 「누군가 …」 문구가 뜨는 플레이어–흔적 거리(m)
const FOOT_RECORD_MIN_MS = 12000;     // 발자국 INSERT 최소 간격(1인당 12초) · 새 칸에 들어갔을 때만
const FOOT_REFRESH_MS = 60000;        // 발자국 목록 다시 읽기 간격
const HIDE_STORE_KEY = "todayforest_world3d_hide_me";   // 모습 숨기기 기기 저장(기본 보이기)

/* 30분 버킷 시각 → 정직한 「누군가 …」 문구(버킷 폭 안에서만 말하고 정확한 분을 지어내지 않음) */
export function footprintBucketText(bucketMs, nowMs) {
  const ago = Math.max(0, nowMs - bucketMs) / 60000;
  const dayKey = (ms) => new Date(ms + 9 * 3600000).toISOString().slice(0, 10);   // KST 날짜
  if (ago < FOOT_BUCKET_MIN) return "누군가 30분 안에 이 길을 지났어요";
  if (ago < FOOT_BUCKET_MIN * 2) return "누군가 1시간 안팎 전에 지났어요";
  if (ago < 360) return "누군가 약 " + Math.max(1, Math.round(ago / 60)) + "시간 전에 지났어요";
  if (dayKey(bucketMs) === dayKey(nowMs)) return "누군가 오늘 이 길을 걸었어요";
  if (dayKey(bucketMs) === dayKey(nowMs - 86400000)) return "누군가 어제 이 길을 걸었어요";
  return "누군가 며칠 전 이 길을 걸었어요";
}
/* 좌표 → 5m 격자 칸 인덱스(내림) — 서버에도 이 값만 보냅니다 */
export function footprintCellOf(x, z) {
  return { cx: Math.floor(x / FOOT_GRID), cz: Math.floor(z / FOOT_GRID) };
}
/* 검증(test)용 상수 목록 — 함께 걷기 계약값(빈도·격자·보존 등)을 테스트가 읽습니다 */
export const TOGETHER_CONSTANTS = Object.freeze({
  TOGETHER_MAX_VISITORS, TOGETHER_DRAW_MAX_DIST, TOGETHER_FADE_FROM, TOGETHER_SEND_MS, TOGETHER_IDLE_MS, TOGETHER_STALE_MS,
  TOGETHER_CHANNEL_PREFIX, TOGETHER_NAME_MAX, FOOT_GRID, FOOT_BUCKET_MIN, FOOT_STORE_DAYS, FOOT_MAX_CELLS,
  FOOT_DRAW_MAX_DIST, FOOT_FADE_FROM, FOOT_NEAR, FOOT_FULL, FOOT_RECORD_MIN_MS, FOOT_REFRESH_MS, HIDE_STORE_KEY,
});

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
/* 3D 산책 안내 문구(진입 직후 world3d-boot 의 문구를 이 탐험 조작에 맞게 덮어씀) */
const HINT_TEXT_3D = {
  coarse: "땅을 톡 누르면 걸어가요 · 좌우로 둘러보기 · 나무를 톡 누르면 관찰 카드가 열려요",
  fine: "땅을 클릭하면 걸어가요 · 좌우로 둘러보기 · 나무를 클릭하면 관찰 카드가 열려요",
};

export async function create({ host, api, flags = {} }) {
  const THREE = window.THREE;
  if (!THREE) throw new Error("three-missing");
  const interact = flags.interact !== false;
  const reducedMotion = Boolean(flags.reducedMotion);
  const debugPanel = Boolean(flags.debug);
  const perfNow = () => ((typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now());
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
  renderer.domElement.setAttribute("aria-label", "모두의 숲 3D 화면 — 땅을 눌러 걸어가고, 좌우로 둘러보고, 나무를 눌러 관찰 카드를 열 수 있어요");
  host.appendChild(renderer.domElement);
  const canvas = renderer.domElement;

  const scene = new THREE.Scene();
  const MOODS = buildMoods(THREE);
  const cur = cloneMood(MOODS.day);   // 현재 보간된 팔레트
  let moodTarget = MOODS.day;
  /* 2027-01-01 사계절 효과 설정 — 계절 판정은 forest-seasons.js(TodayForestSeason) 하나를 따릅니다. */
  const seasonKey = resolveSeasonKey3();
  const seasonFxDef = SEASON_FX_DEFS[seasonKey] || SEASON_FX_DEFS.winter;
  const seasonTintDef = SEASON_TINTS[seasonKey] || null;
  const seasonTint = seasonTintDef ? { strength: seasonTintDef.strength, densityMul: seasonTintDef.densityMul } : null;
  if (seasonTintDef) {
    for (const k of ["fog", "sun", "hemiSky", "hemiGround", "skyTop", "skyMid", "skyHorizon", "warm", "pollen"]) {
      seasonTint[k] = new THREE.Color(seasonTintDef[k]);
    }
  }
  const _seasonMix = new THREE.Color();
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
    const t = TL.load((opt.base || ASSET) + file, () => { pendingTex -= 1; if (pendingTex === 0) texResolve(); }, undefined, () => {
      texFailures.push((opt.base || "") + file); pendingTex -= 1; if (pendingTex === 0) texResolve();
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
      uTime: { value: 0 }, uDusk: { value: 0 }, uCloudMul: { value: 1 },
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
      uniform float uTime, uDusk, uCloudMul;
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
        col = mix(col, cloudCol, cl * 0.58 * (1.0 - uDusk * 0.35) * uCloudMul);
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
    uniform float uBreeze, uBreezeT, uBreezePeriod, uBreezeAmp; uniform vec2 uBreezeLag;
    varying vec2 vUv; varying float vFogDepth; varying vec3 vTint;
    void main(){
      vUv = uv; vTint = aTint;
      float t = uTime;
      float bend = uv.y * uv.y;
      vec2 off = vec2(0.0);
      if (uBreeze > 0.5) {
        /* A 방식 산들바람: +X 한 방향 · 위치 기반 시차 → 고요 → 산들바람 → 고요 (왕복·물결 0) */
        float bp = mod(uBreezeT - (aPos.x * uBreezeLag.x + aPos.z * uBreezeLag.y), uBreezePeriod);
        float g = smoothstep(0.0, 0.9, bp) * (1.0 - smoothstep(2.35, 4.60, bp));
        float ampK = 1.0 + 0.08 * sin(aPhase * 2.0 + 0.6);
        off = vec2(g * aSway * uWind * uBreezeAmp * ampK * bend, 0.0);
      } else {
        float w1 = sin(t*1.15 + aPos.x*0.33 + aPos.z*0.27 + aPhase);
        float w2 = sin(t*1.9 + aPos.x*0.71 + aPos.z*0.53 + aPhase*1.7);
        float w3 = sin(t*3.3 + uv.x*7.0 + aPos.z*1.9 + aPhase*2.3);
        vec2 windDir = vec2(0.82, 0.38);
        off = windDir * ((w1*0.72 + w2*0.28) * aSway * uWind * bend);
        off += vec2(-windDir.y, windDir.x) * (w3 * 0.14 * aSway * uWind * uv.y * bend);
      }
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
        uBreeze: { value: opt.breeze ? 1.0 : 0.0 }, uBreezeT: { value: 0 }, uBreezePeriod: { value: BREEZE_PERIOD }, uBreezeAmp: { value: BREEZE_AMP },
        uBreezeLag: { value: new THREE.Vector2(BREEZE_LAG_X, BREEZE_LAG_Z) },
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
    uniform float uBreezeT, uBreezePeriod, uBreezeAmp; uniform vec2 uBreezeLag;
    varying vec2 vUv; varying float vFogDepth;
    void main(){
      vUv = uv;
      float t = uTime;
      float bend = uv.y * uv.y;
      /* A 방식 산들바람: 사람 나무도 +X 한 방향 · 위치 기반 시차 · 밑동 고정(uv.y²) — 고요 → 산들바람 → 고요 */
      float bp = mod(uBreezeT - (uOrigin.x * uBreezeLag.x + uOrigin.z * uBreezeLag.y), uBreezePeriod);
      float g = smoothstep(0.0, 0.9, bp) * (1.0 - smoothstep(2.35, 4.60, bp));
      float ampK = 1.0 + 0.06 * sin(uPhase * 2.0 + 0.4);
      vec2 off = vec2(g * uSway * uWind * uBreezeAmp * ampK * bend, 0.0);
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
  /* 2027-01-01 사계절 파티클 1레이어 — Points 1메시(드로우콜 +1) · 모든 움직임은 버텍스 셰이더에서 계산합니다.
     mode 0=봄 꽃잎 · 1=여름 빛가루 · 2=가을 낙엽 · 3=겨울 눈송이 · 4=여름 밤 반딧불 */
  let seasonFx = null;
  function buildSeasonFx() {
    const def = seasonFxDef;
    const N = tier === "low" ? def.low : def.high;
    const base = new Float32Array(N * 3), seed = new Float32Array(N), size = new Float32Array(N);
    const R = mulberry32(20270101);
    for (let i = 0; i < N; i++) {
      const x = (R() * 2 - 1) * 21, z = (R() * 2 - 1) * 21;
      base[i * 3] = x; base[i * 3 + 1] = 0.8 + R() * 12.6; base[i * 3 + 2] = z;
      seed[i] = R(); size[i] = def.size[0] + R() * (def.size[1] - def.size[0]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(base, 3));
    g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
    g.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: true,
      blending: def.additive ? THREE.AdditiveBlending : THREE.NormalBlending, fog: false,
      uniforms: {
        uTime: { value: 0 }, uPR: { value: Math.min(window.devicePixelRatio || 1, dprCap) },
        uMode: { value: def.mode }, uFall: { value: def.fall || 0.7 },
        uColorA: { value: new THREE.Color(def.colors[0]) }, uColorB: { value: new THREE.Color(def.colors[1]) },
        uOpacity: { value: reducedMotion ? (def.op || 0.9) * 0.55 : (def.op || 0.9) },
      },
      vertexShader: `
        attribute float aSeed; attribute float aSize;
        uniform float uTime, uPR, uMode, uFall;
        varying float vA, vSeed, vRot;
        void main(){
          vec3 p = position;
          float s = aSeed;
          vSeed = s; vRot = 0.0; vA = 1.0;
          if (uMode < 0.5 || (uMode > 1.5 && uMode < 3.5)) {
            /* 떨어지는 꽃잎(0)·낙엽(2)·눈송이(3) — 13m 높이를 순환하며 천천히 하강 */
            float speed = uFall * (0.55 + s * 0.9);
            float y = mod(position.y - uTime * speed, 13.0);
            p.y = 0.7 + y;
            p.x += sin(uTime * 0.45 + s * 21.0) * 1.25 + sin(uTime * 0.17 + s * 7.0) * 0.85;
            p.z += cos(uTime * 0.38 + s * 17.0) * 1.05;
            vRot = uMode > 2.5 ? 0.0 : (s * 6.2831 + uTime * (0.7 + s * 1.1));
            vA = (0.62 + 0.38 * sin(uTime * 1.1 + s * 23.0)) * smoothstep(0.0, 0.5, y) * (1.0 - smoothstep(11.5, 13.0, y));
          } else if (uMode < 1.5) {
            /* 여름 낮 빛가루 — 공중에 머물며 반짝 */
            p.x += sin(uTime * 0.21 + s * 6.2831) * 1.5 + sin(uTime * 0.07 + s * 21.0) * 1.9;
            p.z += cos(uTime * 0.18 + s * 9.0) * 1.5 + cos(uTime * 0.05 + s * 13.0) * 1.3;
            p.y = 1.1 + mod(position.y, 7.5) + sin(uTime * 0.5 + s * 12.0) * 0.5;
            vA = 0.28 + 0.72 * pow(0.5 + 0.5 * sin(uTime * (0.9 + s * 1.6) + s * 31.0), 2.0);
          } else {
            /* 여름 밤 반딧불 — 낮게 떠다니며 깜박 */
            p.x += sin(uTime * 0.45 + s * 18.0) * 0.9 + sin(uTime * 0.17 + s * 5.0) * 0.4;
            p.z += cos(uTime * 0.40 + s * 13.0) * 0.9;
            p.y = 1.0 + mod(position.y, 3.4) + sin(uTime * 0.7 + s * 9.0) * 0.35;
            vA = pow(0.5 + 0.5 * sin(uTime * (1.1 + s) + s * 24.0), 2.0);
          }
          vec4 mv = viewMatrix * vec4(p, 1.0);
          float dist = -mv.z;
          float boost = (uMode > 0.5 && uMode < 1.5) || uMode > 3.5 ? 1.55 : 1.0;
          gl_PointSize = clamp(aSize * boost * uPR * (105.0 / max(dist, 1.0)), 1.0, 42.0);
          vA *= (1.0 - smoothstep(34.0, 62.0, dist)) * smoothstep(0.6, 2.6, dist);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        precision highp float;
        uniform vec3 uColorA, uColorB; uniform float uMode, uOpacity;
        varying float vA, vSeed, vRot;
        void main(){
          vec2 d = gl_PointCoord - 0.5;
          vec3 col = mix(uColorA, uColorB, vSeed);
          float a;
          if (uMode < 0.5 || (uMode > 1.5 && uMode < 2.5)) {
            /* 꽃잎·낙엽: 회전한 잎 모양 */
            float c = cos(vRot), s = sin(vRot);
            vec2 q = vec2(c * d.x - s * d.y, s * d.x + c * d.y);
            float e = length(vec2(q.x / 0.20, q.y / 0.46));
            a = smoothstep(1.0, 0.70, e);
            col = mix(col, vec3(1.0), smoothstep(0.07, 0.0, abs(q.x)) * 0.22);
          } else if (uMode > 2.5 && uMode < 3.5) {
            /* 눈송이: 부드러운 원 */
            float r = length(d);
            a = smoothstep(0.5, 0.10, r);
            col = mix(col, vec3(1.0), smoothstep(0.24, 0.0, r) * 0.5);
          } else {
            /* 빛가루·반딧불: 둥근 발광 + 밝은 중심 */
            float r = length(d);
            a = smoothstep(0.5, 0.0, r);
            a = a * a;
            col *= 0.82 + 0.55 * (1.0 - smoothstep(0.0, 0.24, r));
          }
          gl_FragColor = vec4(col, a * vA * uOpacity);
        }`,
    });
    const pts = new THREE.Points(g, mat);
    pts.frustumCulled = false; pts.renderOrder = 9; pts.name = "seasonFx";
    scene.add(pts);
    seasonFx = { def, mat, geo: g, pts, count: N, key: seasonKey };
    updateSeasonFxMode();
  }
  function updateSeasonFxMode() {
    if (!seasonFx) return;
    const def = seasonFx.def;
    const night = timeSlot === "night";
    seasonFx.mat.uniforms.uMode.value = (night && typeof def.modeNight === "number") ? def.modeNight : def.mode;
    seasonFx.pts.visible = true;
  }
  function seasonStat() {
    const hex = (c) => "#" + c.getHexString();
    return {
      key: seasonKey,
      fx: seasonFx ? seasonFx.def.name : null,
      mode: seasonFx ? Math.round(seasonFx.mat.uniforms.uMode.value) : null,
      points: seasonFx ? seasonFx.count : 0,
      drawCalls: seasonFx ? 1 : 0,
      fog: hex(scene.fog.color), fogDensity: Math.round(scene.fog.density * 100000) / 100000,
      sun: hex(sun.color), hemiSky: hex(hemi.color),
      calls: renderer.info.render.calls,
    };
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
  for (let s = 1; s <= 14; s++) treeTextures[s] = tex("tree_" + String(s).padStart(2, "0") + ".webp", { base: TREE_ASSET });
  const propTextures = {};
  for (const k in PROP_TEX) propTextures[k] = tex(PROP_TEX[k]);
  const propPools = {};
  const decoPools = {};   // 장식 숲(배경 나무) 스테이지별 InstancedMesh 풀 — 스테이지당 드로우콜 1
  let decoItems = [];     // 현재 섹터 장식 나무(배경) — realTrees 가 아님(픽·관찰 카드 대상 아님)
  let decoLayers = { lane: 0, vista: 0, cluster: 0, scatter: 0, ridge: 0 };
  let decoWalkCache = null;
  const treeGeo = new THREE.PlaneGeometry(1, 1); treeGeo.translate(0, 0.5, 0);

  /* 수종 텍스처(지연 로드): 그 섹터에 그 수종 실제 나무가 있을 때만 받습니다(classic 유저 0바이트).
     로드 전에는 classic 텍스처로 그리다가, 도착하면 그 수종 나무들의 uMap 만 바꿉니다(드로우콜 추가 0). */
  const speciesTextures = {};
  const speciesTexReady = {};
  function ensureSpeciesTexture(sp) {
    const def = SPECIES_TEX[sp];
    if (!def) return null;
    if (!speciesTextures[sp]) {
      let t = null;
      t = TL.load(ASSET + def.file, () => {
        speciesTexReady[sp] = true;
        delete ALPHA_MASKS["sp:" + sp];
        for (const tr of realTrees) if (tr.tree_species === sp && tr.mat) tr.mat.uniforms.uMap.value = t;
      }, undefined, () => { texFailures.push(def.file); });
      t.colorSpace = THREE.SRGBColorSpace;
      t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
      t.premultiplyAlpha = true;
      t.anisotropy = Math.min(tier === "low" ? 2 : 8, renderer.capabilities.getMaxAnisotropy());
      speciesTextures[sp] = t;
    }
    return speciesTexReady[sp] ? speciesTextures[sp] : null;
  }
  function speciesTextureFor(sp) { return (sp !== "classic" && speciesTexReady[sp]) ? speciesTextures[sp] : null; }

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

  /* ---- DOM 오버레이 (캔버스 위 · pointer-events:none → 탭/드래그/휠은 캔버스로 그대로) ----
     ※ 3D 이름표·온기 칩·빈 자리 힌트는 CSS 상자 대신 2D <canvas> 에 직접 그립니다.
       Samsung Internet 강제 다크모드는 CSS 배경·글자색을 자체 변환하지만 캔버스는 건드리지 않아(불변),
       어떤 브라우저 모드에서도 밝은 수채화 톤(크림·금빛·풀빛)을 그대로 유지합니다. */
  const belongLayer = document.createElement("div");
  belongLayer.className = "world3d-belong";
  belongLayer.setAttribute("aria-hidden", "true");
  host.appendChild(belongLayer);

  let timeSlot = "day";        // 라벨(2D canvas) 색 테마가 먼저 읽으므로 6.4 에서 미리 선언(9절의 무드 보간과 공유)
  const LABEL_DPR = 2;
  const LABEL_FONT = 'Pretendard, "Noto Sans KR", "Malgun Gothic", system-ui, sans-serif';
  const LABEL_THEME = {
    day: {
      tagBg: "rgba(255,252,240,0.84)", tagBorder: "rgba(196,168,104,0.55)", tagText: "#5a4a2a", tagShadow: "rgba(60,70,40,0.20)",
      chipTop: "rgba(255,253,246,0.95)", chipBot: "rgba(255,243,210,0.93)", chipBorder: "rgba(226,188,110,0.72)", chipText: "#4a3a1c", chipSub: "#806030", chipTail: "rgba(255,243,210,0.94)", chipShadow: "rgba(96,74,26,0.22)",
      hintTop: "rgba(255,253,243,0.96)", hintBot: "rgba(248,242,200,0.95)", hintBorder: "rgba(186,204,122,0.82)", hintText: "#47582a", hintShadow: "rgba(70,92,40,0.20)",
    },
    night: {
      tagBg: "rgba(48,54,88,0.86)", tagBorder: "rgba(214,190,130,0.5)", tagText: "#ffe9b8", tagShadow: "rgba(0,0,0,0.34)",
      chipTop: "rgba(58,64,102,0.93)", chipBot: "rgba(84,74,96,0.90)", chipBorder: "rgba(230,200,140,0.55)", chipText: "#ffedc6", chipSub: "#f4d79c", chipTail: "rgba(84,74,96,0.90)", chipShadow: "rgba(0,0,0,0.34)",
      hintTop: "rgba(56,66,74,0.94)", hintBot: "rgba(68,78,66,0.92)", hintBorder: "rgba(200,214,150,0.55)", hintText: "#f2f6cf", hintShadow: "rgba(0,0,0,0.30)",
    },
  };
  function labelTheme() { return timeSlot === "night" ? LABEL_THEME.night : LABEL_THEME.day; }
  function roundRect(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
    g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
    g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath();
  }
  function ellipsize(g, text, maxW) {
    if (g.measureText(text).width <= maxW) return text;
    let s = text;
    while (s.length > 1 && g.measureText(s + "…").width > maxW) s = s.slice(0, -1);
    return s + "…";
  }
  function makeLabelCanvas(cls, w, h, redraw) {
    const c = document.createElement("canvas");
    c.className = cls;
    c.width = Math.round(w * LABEL_DPR); c.height = Math.round(h * LABEL_DPR);
    c.style.width = w + "px"; c.style.height = h + "px";
    c.style.visibility = "hidden";
    c._w = w; c._h = h; c._redraw = redraw;
    belongLayer.appendChild(c);
    return c;
  }
  function drawTagLabel(c) {
    const theme = labelTheme(), g = c.getContext("2d"), w = c._w, h = c._h;
    g.setTransform(LABEL_DPR, 0, 0, LABEL_DPR, 0, 0);
    g.clearRect(0, 0, w, h);
    roundRect(g, 0.5, 0.5, w - 1, h - 1, (h - 1) / 2);
    g.save(); g.shadowColor = theme.tagShadow; g.shadowBlur = 7; g.shadowOffsetY = 2; g.fillStyle = theme.tagBg; g.fill(); g.restore();
    g.lineWidth = 1; g.strokeStyle = theme.tagBorder; g.stroke();
    const cy = h / 2;
    const dg = g.createRadialGradient(9, cy - 1, 0.5, 10.5, cy, 4);
    dg.addColorStop(0, "#fff6cf"); dg.addColorStop(0.6, "#f5c95e"); dg.addColorStop(1, "#e0a63f");
    g.fillStyle = dg; g.beginPath(); g.arc(10.5, cy, 3, 0, TWO_PI); g.fill();
    g.font = "800 10.5px " + LABEL_FONT; g.textBaseline = "middle"; g.textAlign = "left";
    g.fillStyle = theme.tagText; g.fillText(c._shown || "", 17.5, cy + 0.5);
  }
  function drawChipLabel(c) {
    const theme = labelTheme(), g = c.getContext("2d"), w = c._w, hBody = c._hBody;
    g.setTransform(LABEL_DPR, 0, 0, LABEL_DPR, 0, 0);
    g.clearRect(0, 0, w, c._h);
    /* 꼬리(아래 5px) */
    g.save();
    g.translate(w / 2, hBody - 1.5); g.rotate(PI / 4);
    g.fillStyle = theme.chipTail; g.fillRect(-4, -4, 8, 8);
    g.strokeStyle = theme.chipBorder; g.lineWidth = 1;
    g.beginPath(); g.moveTo(-4, 4); g.lineTo(4, 4); g.stroke();
    g.restore();
    /* 유리 크림 카드 */
    roundRect(g, 0.5, 0.5, w - 1, hBody - 4.5, 14);
    g.save(); g.shadowColor = theme.chipShadow; g.shadowBlur = 14; g.shadowOffsetY = 5;
    const grad = g.createLinearGradient(0, 0, 0, hBody); grad.addColorStop(0, theme.chipTop); grad.addColorStop(1, theme.chipBot);
    g.fillStyle = grad; g.fill(); g.restore();
    g.lineWidth = 1; g.strokeStyle = theme.chipBorder; g.stroke();
    /* 이름 줄(점 + 이름 가운데 정렬) */
    const contentW = Math.max(10 + c._nameW, c._hasSub ? c._subW : 0);
    const x0 = (w - contentW) / 2, cy1 = 12.5;
    const dg = g.createRadialGradient(x0 + 1, cy1 - 1, 0.5, x0 + 3, cy1, 3.4);
    dg.addColorStop(0, "#fff6cf"); dg.addColorStop(0.6, "#f5c95e"); dg.addColorStop(1, "#e0a63f");
    g.fillStyle = dg; g.beginPath(); g.arc(x0 + 3, cy1, 3, 0, TWO_PI); g.fill();
    g.font = "800 12px " + LABEL_FONT; g.textBaseline = "middle"; g.textAlign = "left"; g.fillStyle = theme.chipText;
    g.fillText(c._shownName || "", x0 + 10, cy1 + 0.5);
    if (c._hasSub) {
      g.font = "700 10.5px " + LABEL_FONT; g.textAlign = "center"; g.fillStyle = theme.chipSub;
      g.fillText(c._shownSub || "", w / 2, 26.5);
    }
  }
  function drawHintLabel(c) {
    const theme = labelTheme(), g = c.getContext("2d"), w = c._w, h = c._h;
    g.setTransform(LABEL_DPR, 0, 0, LABEL_DPR, 0, 0);
    g.clearRect(0, 0, w, h);
    roundRect(g, 0.5, 0.5, w - 1, h - 1, (h - 1) / 2);
    g.save(); g.shadowColor = theme.hintShadow; g.shadowBlur = 12; g.shadowOffsetY = 4;
    const grad = g.createLinearGradient(0, 0, 0, h); grad.addColorStop(0, theme.hintTop); grad.addColorStop(1, theme.hintBot);
    g.fillStyle = grad; g.fill(); g.restore();
    g.lineWidth = 1; g.strokeStyle = theme.hintBorder; g.stroke();
    g.textBaseline = "middle"; g.textAlign = "left"; g.fillStyle = theme.hintText;
    g.font = '13px "Apple Color Emoji","Noto Color Emoji","Segoe UI Emoji",' + LABEL_FONT;
    g.fillText("🌱", 9, h / 2 + 1);
    g.font = "800 11.5px " + LABEL_FONT;
    g.fillText(c._shown || "", 27, h / 2 + 0.5);
  }
  function makeSlotHintEl() {
    const txt = "여기에 내 나무 심기";
    const m = document.createElement("canvas").getContext("2d"); m.font = "800 11.5px " + LABEL_FONT;
    const tw = Math.ceil(m.measureText(txt).width);
    const w = 9 + 15 + 3 + tw + 12, h = 25;
    const c = makeLabelCanvas("world3d-slot-hint", w, h, drawHintLabel);
    c._shown = txt; c.dataset.text = txt; c.setAttribute("aria-label", txt);
    drawHintLabel(c);
    return c;
  }
  const slotHintEl = makeSlotHintEl();
  function refreshLabelTheme() {
    for (const el of belongLayer.children) if (el._redraw) el._redraw(el);
  }
  try { if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { try { refreshLabelTheme(); } catch (e) { /* ignore */ } }); } catch (e) { /* ignore */ }

  /* ---- F. 3인칭 숲 여행자 빌보드 + 발밑 그림자·빛무리 (추가 드로우콜 2) ----
     · character_traveler.webp (수채화 여행자, 296×560, 42.7KB) — 종이 인형처럼 카메라를 향하는 빌보드
     · 정지: 호흡으로 살짝 들썩임 · 이동: 아장아장 위아래 바운스 + 진행 방향 기울기 + 좌우 반전
     · 발밑: 부드러운 그림자 + 은은한 금빛 빛무리(합친 쿼드 하나 · 1 드로우콜) */
  const CHAR_VS = `
    uniform vec3 uPos; uniform vec2 uScale; uniform vec3 uCam;
    uniform float uTime, uHop, uTilt, uFlip, uBreath;
    varying vec2 vUv; varying float vFogDepth;
    void main(){
      vUv = uv;
      float sy = uScale.y * (1.0 + uBreath * 0.016);
      float sx = uScale.x * (1.0 - uBreath * 0.010);
      float fx = (uv.x - 0.5) * uFlip;
      vec3 base = uPos;
      vec3 toCam = uCam - base; toCam.y = 0.0;
      toCam = normalize(toCam + vec3(0.0001, 0.0, 0.0001));
      vec3 right = vec3(toCam.z, 0.0, -toCam.x);
      float lean = uv.y * sy;
      float ct = cos(uTilt), st = sin(uTilt);
      vec3 wp = base + right * (fx * sx * ct + lean * st) + vec3(0.0, uHop + lean * ct, 0.0);
      vec4 mv = viewMatrix * vec4(wp, 1.0);
      vFogDepth = -mv.z;
      gl_Position = projectionMatrix * mv;
    }`;
  const CHAR_FS = `
    precision highp float;
    uniform sampler2D uMap; uniform vec3 uTint, uWarm, uFogColor; uniform float uFogDensity, uAlphaTest, uWarmAmt;
    varying vec2 vUv; varying float vFogDepth;
    void main(){
      vec4 tx = texture2D(uMap, vUv);
      float a = tx.a;
      if (a < uAlphaTest) discard;
      vec3 col = tx.rgb * uTint;
      col += uWarm * a * uWarmAmt * 0.45;
      float fogF = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
      col = mix(col, uFogColor * a, fogF);
      gl_FragColor = vec4(col, a);
      #include <colorspace_fragment>
    }`;
  const charTex = tex("character_traveler.webp", { premult: true });
  const charMat = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: charTex }, uPos: { value: new THREE.Vector3(0, 0, 0) }, uScale: { value: new THREE.Vector2(CHAR_H * CHAR_ASPECT, CHAR_H) },
      uCam: { value: new THREE.Vector3() }, uTime: { value: 0 }, uHop: { value: 0 }, uTilt: { value: 0 }, uFlip: { value: 1 }, uBreath: { value: 0 },
      uTint: { value: new THREE.Color(MOODS.day.tint) }, uWarm: { value: new THREE.Color(MOODS.day.warm) }, uWarmAmt: { value: MOODS.day.warmAmt },
      uFogColor: { value: new THREE.Color(MOODS.day.fog) }, uFogDensity: { value: MOODS.day.fogDensity }, uAlphaTest: { value: 0.1 },
    },
    vertexShader: CHAR_VS, fragmentShader: CHAR_FS,
    transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const charMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), charMat);
  charMesh.frustumCulled = false; charMesh.renderOrder = 6; charMesh.name = "traveler"; scene.add(charMesh);
  const charGroundTex = (function () {
    const S = 128, c = document.createElement("canvas"); c.width = c.height = S; const g = c.getContext("2d");
    /* 은은한 발밑 빛무리(금빛 후광) */
    const halo = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    halo.addColorStop(0, "rgba(255,238,170,0.50)"); halo.addColorStop(0.42, "rgba(255,228,150,0.30)");
    halo.addColorStop(0.72, "rgba(255,226,160,0.10)"); halo.addColorStop(1, "rgba(255,230,170,0)");
    g.fillStyle = halo; g.fillRect(0, 0, S, S);
    /* 지면 접지 그림자(발 밑 타원) */
    const sh = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S * 0.30);
    sh.addColorStop(0, "rgba(38,58,38,0.46)"); sh.addColorStop(0.55, "rgba(38,58,38,0.24)"); sh.addColorStop(1, "rgba(38,58,38,0)");
    g.save(); g.translate(S / 2, S / 2 + 4); g.scale(1, 0.52); g.translate(-S / 2, -S / 2);
    g.fillStyle = sh; g.beginPath(); g.arc(S / 2, S / 2, S * 0.30, 0, TWO_PI); g.fill(); g.restore();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const charGroundMat = new THREE.MeshBasicMaterial({ map: charGroundTex, transparent: true, depthWrite: false, depthTest: true, fog: false, opacity: 0.92 });
  const charGroundGeo = new THREE.PlaneGeometry(1, 1); charGroundGeo.rotateX(-PI / 2);
  const charGround = new THREE.Mesh(charGroundGeo, charGroundMat);
  charGround.frustumCulled = false; charGround.renderOrder = 3; charGround.name = "travelerGround"; scene.add(charGround);

  /* ---- G. 목적지 링: 땅을 톡 누르면 연둣빛·금빛 링이 부드럽게 퍼지고 사라짐 (지형을 따라 굽은 1메시 · 1 드로우콜) ---- */
  const destRingTex = (function () {
    const S = 256, c = document.createElement("canvas"); c.width = c.height = S; const g = c.getContext("2d");
    const cx = S / 2, R = S * 0.46;
    /* 풀빛 후광(밝은 잔디 위에서도 읽히게 살짝 짙은 연둣빛) */
    const halo = g.createRadialGradient(cx, cx, R * 0.22, cx, cx, R * 1.02);
    halo.addColorStop(0, "rgba(182,224,118,0)"); halo.addColorStop(0.52, "rgba(160,208,96,0.16)");
    halo.addColorStop(0.70, "rgba(104,164,64,0.42)"); halo.addColorStop(0.86, "rgba(104,164,64,0.30)"); halo.addColorStop(1, "rgba(104,164,64,0)");
    g.fillStyle = halo; g.beginPath(); g.arc(cx, cx, R * 1.02, 0, TWO_PI); g.fill();
    /* 금빛 링: 번지는 바깥 빛 + 또렷한 가운데 선 */
    g.save(); g.shadowColor = "rgba(255,206,84,0.95)"; g.shadowBlur = 18;
    g.strokeStyle = "rgba(255,230,128,0.98)"; g.lineWidth = R * 0.14;
    g.beginPath(); g.arc(cx, cx, R * 0.70, 0, TWO_PI); g.stroke(); g.restore();
    g.strokeStyle = "rgba(255,248,210,0.96)"; g.lineWidth = R * 0.05;
    g.beginPath(); g.arc(cx, cx, R * 0.70, 0, TWO_PI); g.stroke();
    /* 안쪽 은은한 빛 */
    const inner = g.createRadialGradient(cx, cx, 0, cx, cx, R * 0.66);
    inner.addColorStop(0, "rgba(255,244,180,0.40)"); inner.addColorStop(0.65, "rgba(212,234,138,0.24)"); inner.addColorStop(1, "rgba(212,234,138,0)");
    g.fillStyle = inner; g.beginPath(); g.arc(cx, cx, R * 0.66, 0, TWO_PI); g.fill();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const destRing = (function () {
    const SEG = 36, RADII = [0.0001, 0.42, 0.644, 0.80, 1.0];
    const NV = (SEG + 1) * RADII.length;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(NV * 3), 3));
    /* 반지름 → 텍스처 원반 좌표(0.5 ± 0.5*r/R): 금빛 링은 텍스처의 0.70R 지점 */
    const uv = new Float32Array(NV * 2);
    for (let k = 0; k <= SEG; k++) {
      const a = k / SEG * TWO_PI, ca = Math.cos(a), sa = Math.sin(a);
      for (let j = 0; j < RADII.length; j++) {
        const q = (k * RADII.length + j) * 2;
        uv[q] = 0.5 + ca * RADII[j] * 0.5; uv[q + 1] = 0.5 + sa * RADII[j] * 0.5;
      }
    }
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    const idx = [];
    for (let k = 0; k < SEG; k++) for (let j = 0; j < RADII.length - 1; j++) {
      const a = k * RADII.length + j, b = (k + 1) * RADII.length + j;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
    geo.setIndex(idx);
    const mat = new THREE.MeshBasicMaterial({ map: destRingTex, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false; mesh.renderOrder = 7; mesh.visible = false; mesh.name = "destRing"; scene.add(mesh);
    return { mesh, geo, mat, SEG, RADII, R: 2.3, t0: -99, x: 0, z: 0, active: false };
  })();
  function showDestRing(x, z) {
    const { SEG, RADII, R } = destRing;
    const pos = destRing.geo.attributes.position.array;
    const baseY = groundYAt(x, z);
    destRing.x = x; destRing.z = z; destRing.t0 = T; destRing.active = true;
    destRing.mesh.position.set(x, baseY, z);
    for (let k = 0; k <= SEG; k++) {
      const a = k / SEG * TWO_PI, ca = Math.cos(a), sa = Math.sin(a);
      for (let j = 0; j < RADII.length; j++) {
        const rr = RADII[j] * R, wx = x + ca * rr, wz = z + sa * rr;
        const o = (k * RADII.length + j) * 3;
        pos[o] = ca * rr; pos[o + 1] = Math.max(getTerrainHeight(wx, wz), WATER_Y) + 0.16 - baseY; pos[o + 2] = sa * rr;
      }
    }
    destRing.geo.attributes.position.needsUpdate = true;
    destRing.mesh.scale.set(0.72, 1, 0.72);
    destRing.mat.opacity = 0;
    destRing.mesh.visible = true;
  }
  function updateDestRing(t) {
    if (!destRing.active || destRing.freeze) return;
    const age = t - destRing.t0;
    if (age < 0 || age > DEST_RING_LIFE) { destRing.active = false; destRing.mesh.visible = false; return; }
    const u = age / DEST_RING_LIFE;
    const s = reducedMotion ? 1.15 : 0.72 + 0.95 * (1 - Math.pow(1 - u, 2));
    destRing.mesh.scale.set(s, 1, s);
    destRing.mat.opacity = (reducedMotion ? 0.85 : 1.0) * Math.pow(1 - u, 0.9) * Math.min(1, age * 12);
  }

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
    const txt = belongText(name, 40);
    const m = document.createElement("canvas").getContext("2d"); m.font = "800 10.5px " + LABEL_FONT;
    const shown = ellipsize(m, txt, 68);
    const tw = Math.ceil(m.measureText(shown).width);
    const w = Math.ceil(6 + 6 + 4 + tw + 8), h = 22;
    const c = makeLabelCanvas("world3d-tag", w, h, drawTagLabel);
    c._shown = shown; c.dataset.text = txt; c.setAttribute("aria-label", txt);
    drawTagLabel(c);
    return c;
  }
  function makeChipEl(t) {
    const fullName = belongText(t.garden_name, 40);
    const sub = chipSubText(t);
    const m = document.createElement("canvas").getContext("2d");
    m.font = "800 12px " + LABEL_FONT; const shownName = ellipsize(m, fullName, 102); const nameW = Math.ceil(m.measureText(shownName).width);
    let shownSub = sub, subW = 0, hasSub = false;
    if (sub) { hasSub = true; m.font = "700 10.5px " + LABEL_FONT; shownSub = ellipsize(m, sub, 150); subW = Math.ceil(m.measureText(shownSub).width); }
    const contentW = Math.max(10 + nameW, subW);
    const w = Math.ceil(contentW + 24), hBody = hasSub ? 39 : 26, h = hBody + 5;
    const c = makeLabelCanvas("world3d-chip", w, h, drawChipLabel);
    c._shownName = shownName; c._shownSub = shownSub; c._hasSub = hasSub; c._nameW = nameW; c._subW = subW; c._hBody = hBody;
    c.dataset.text = fullName + (sub ? " / " + sub : ""); c.setAttribute("aria-label", c.dataset.text);
    drawChipLabel(c);
    return c;
  }

  const _bp = new THREE.Vector3(), _bv = new THREE.Vector3();
  const belongState = { chips: 0, tags: 0, hint: 0, hintA: 0, hintVis: false, hintStr: "", lastHintA: -1, hintSnap: null,
    glow: 0, fireflies: 0, beams: 0, sprouts: 0, snapshot: null, all: [], tagCands: [], hintCand: null };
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
      const halfChip = ((tr.ui && tr.ui.chip && tr.ui.chip._w) || 60) / 2 + 6;
      const sx = clamp(s.x, halfChip, vw - halfChip), sy = clamp(s.y, band.top + 60, band.bottom - 44);
      /* 칩은 후보가 되면 또렷하게(1) 띄웁니다 — 거리 비례로 반투명해지면 같은 나무 이름표와 겹쳐 글자가 섞여 보입니다. */
      let a = Math.min(1, tr.fade * 1.25);
      if (cardOpen) a = 0;
      if (a > 0.01) chipPicks.push({ tr, dist, sx, sy, a });
    }
    chipPicks.sort((p, q) => p.dist - q.dist);
    const chipOn = new Map();
    for (let i = 0; i < Math.min(WARM_MAX_CHIPS, chipPicks.length); i++) chipOn.set(chipPicks[i].tr, chipPicks[i]);
    /* 이름표·칩 후보만 이곳에서 계산하고, 실제 배치(겹침 세로 밀기·최대 개수 제한)는
       프레임 끝의 layoutLabels 가 우선순위대로 한 곳에서 처리합니다. */
    const tagCands = [];
    for (const tr of realTrees) {
      const ui = tr.ui; if (!ui) continue;
      const dist = Math.hypot(tr.x - cx, tr.z - cz) || 1;
      let tagTarget = 0, tx = -999, ty = -999;
      if (dist < TAG_FAR) {
        const s = toScreen(tr.x, tr.y + 0.04, tr.z);
        if (s && s.x > -40 && s.x < vw + 40 && s.y > -20 && s.y < vh + 20) {
          tx = s.x; ty = s.y;
          tagTarget = smooth(TAG_FAR, TAG_FAR - 7, dist) * smooth(0.9, 2.4, dist) * Math.min(1, tr.fade * 1.15) * hudFade(s.y, band);
        }
      }
      const pick = chipOn.get(tr) || null;
      const chipA = pick ? pick.a : 0;
      if (chipA > 0.02) tagTarget = 0;    // 칩이 이름을 품고 있으면 명패는 완전히 비켜 줌(반투명 이중 이름표 방지)
      tagCands.push({ tr, ui, dist, tx, ty, tagTarget, chipPick: pick, chipA });
    }
    /* 햇살 드는 빈 자리 힌트: 가장 가까운 빈 자리 하나에만 (화면 밖으로 반쯤 잘러나가지 않게 가로 안으로 접기) */
    let hintPick = null;
    const hintHalf = (slotHintEl._w || 136) / 2 + 6;
    for (const s of emptySlots) {
      const d = Math.hypot(s.x - cx, s.z - cz);
      if (d > SLOT_HINT_NEAR) continue;
      const p = toScreen(s.x, s.y + 2.45, s.z);
      if (!p || p.x < -20 || p.x > vw + 20 || p.y < -40 || p.y > vh + 40) continue;
      const a = smooth(SLOT_HINT_NEAR, SLOT_HINT_FULL, d) * hudFade(p.y - 26, band);
      if (a > 0.02 && (!hintPick || d < hintPick.d)) hintPick = { s, d, sx: clamp(p.x, hintHalf, vw - hintHalf), sy: p.y, a };
    }
    belongState.tagCands = tagCands;
    belongState.hintCand = hintPick;
    /* 「＋ 빈 자리」 스프라이트는 힌트가 뜨는 동안 옅게(라벨 겹침 방지) */
    for (const m of slotMarkers) {
      if (!m.tr) continue;
      m.hintDim = (hintPick && belongState.hintA > 0.02 && m.tr === hintPick.s) ? Math.max(0, 1 - 1.05 * belongState.hintA) : 1;
    }
  }

  /* ── 라벨 배치(겹침 정리) — 프레임마다 한 번, updateTogether 뒤에 실행 ─────────────
     우선순위: ① 온기 칩(가까운 실제 나무, 최대 2) ② 가까운 나무 이름표(≤ TAG_NEAR_DIST)
              ③ 빈 자리 「여기에 내 나무 심기」 힌트 ④ 「누군가 …」 발자국 문구
              ⑤ 다른 여행자 이름표 ⑥ 원거리 나무 이름표
     · 이미 놓인 라벨(또는 캐릭터 머리 위 영역)과 겹치면 위로 밀어 올리고, 너무 멀어지거나
       동시에 뜨는 이름표류가 LABEL_MAX_FLOATING(4)개를 넘으면 이번 프레임은 숨깁니다. */
  const labelFrame = { rects: [], floating: 0, head: null, vw: 1, vh: 1 };
  function rectsHit(a, b) { return a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1; }
  function playerHeadRect() {
    const top = toScreen(player.x, player.y + CHAR_H + 0.06, player.z);
    const bot = toScreen(player.x, player.y + 0.05, player.z);
    if (!top || !bot) return null;
    const h = Math.max(8, bot.y - top.y);
    const halfW = Math.max(22, h * CHAR_ASPECT * 0.5 + 8);
    return { x1: top.x - halfW, y1: top.y - LABEL_HEAD_PAD, x2: top.x + halfW, y2: bot.y };
  }
  function labelPlace({ anchor, x, y, w, h, band, maxShift, countAsFloating }) {
    if (countAsFloating && labelFrame.floating >= LABEL_MAX_FLOATING) return null;
    const hw = w / 2 + 6;
    const ax = clamp(x, hw, Math.max(hw, labelFrame.vw - hw));
    const r = anchor === "center"
      ? { x1: ax - w / 2, y1: y - h / 2, x2: ax + w / 2, y2: y + h / 2 }
      : { x1: ax - w / 2, y1: y - h, x2: ax + w / 2, y2: y };
    if (r.y1 < band.top || r.y2 > band.bottom + 8) return null;
    let shifted = 0;
    for (let iter = 0; iter < 10; iter++) {
      const probe = { x1: r.x1 - LABEL_PAD, y1: r.y1 - LABEL_PAD, x2: r.x2 + LABEL_PAD, y2: r.y2 + LABEL_PAD };
      let blockerTop = Infinity;
      if (labelFrame.head && rectsHit(probe, labelFrame.head)) blockerTop = Math.min(blockerTop, labelFrame.head.y1);
      for (let i = 0; i < labelFrame.rects.length; i++) {
        const o = labelFrame.rects[i];
        if (rectsHit(probe, o)) blockerTop = Math.min(blockerTop, o.y1);
      }
      if (!isFinite(blockerTop)) break;
      const delta = r.y2 - (blockerTop - LABEL_PAD);
      if (delta <= 0.01) break;
      shifted += delta;
      if (shifted > maxShift) return null;
      r.y1 -= delta; r.y2 -= delta;
      if (r.y1 < band.top + 2) return null;
    }
    const probe = { x1: r.x1 - LABEL_PAD, y1: r.y1 - LABEL_PAD, x2: r.x2 + LABEL_PAD, y2: r.y2 + LABEL_PAD };
    if (labelFrame.head && rectsHit(probe, labelFrame.head)) return null;
    for (let i = 0; i < labelFrame.rects.length; i++) if (rectsHit(probe, labelFrame.rects[i])) return null;
    labelFrame.rects.push(r);
    if (countAsFloating) labelFrame.floating += 1;
    const px = (r.x1 + r.x2) / 2;
    return { x: px, y: anchor === "center" ? (r.y1 + r.y2) / 2 : r.y2 };
  }
  /* UI 숨기기(2026-12-28 · 감상 모드) — 오버레이의 .is-ui-hidden 을 읽어 캔버스 라벨(이름표·온기 칩·빈 자리 힌트·발자국 문구·다른 여행자 이름표)을 건너뛰고 모두 숨깁니다.
     · CSS(.world3d-belong display:none)로도 가려지지만, 숨김 동안 라벨 배치 계산을 멈추고 상태도 비워 둬 복구 시 깔끔하게 다시 나타납니다. */
  function isWorldUiHidden() {
    const o = document.getElementById("forestWorldOverlay");
    return !!(o && o.classList.contains("is-ui-hidden"));
  }
  function hideBelongLabels() {
    for (const tr of realTrees) {
      const ui = tr.ui; if (!ui) continue;
      ui.tagA = 0; ui.chipA = 0;
      if (ui.chipVis) { ui.chip.style.visibility = "hidden"; ui.chipVis = false; }
      if (ui.tagVis) { ui.tag.style.visibility = "hidden"; ui.tagVis = false; }
    }
    belongState.hintA = 0;
    if (belongState.hintVis) { slotHintEl.style.visibility = "hidden"; belongState.hintVis = false; }
    footState.labelA = 0;
    if (footState.labelVis) { footLabelEl.style.visibility = "hidden"; footState.labelVis = false; }
    for (const v of remoteVisitors.values()) {
      v.tagA = 0;
      if (v.tagVis && v.tagEl) { v.tagEl.style.visibility = "hidden"; v.tagVis = false; }
    }
    belongState.chips = 0; belongState.tags = 0; belongState.hint = 0;
    belongState.snapshot = []; belongState.all = []; belongState.hintSnap = null;
    belongState.uiHidden = true;
  }
  function layoutLabels(t, dt) {
    if (isWorldUiHidden()) { hideBelongLabels(); return; }
    belongState.uiHidden = false;
    const { w: vw, h: vh } = viewportSize();
    const band = safeBand();
    const ease = reducedMotion ? 1 : Math.min(1, (dt || 0.016) * 9);
    const tagEase = reducedMotion ? 1 : Math.min(1, (dt || 0.016) * 10);
    labelFrame.vw = vw; labelFrame.vh = vh;
    labelFrame.rects.length = 0; labelFrame.floating = 0; labelFrame.head = playerHeadRect();
    const cands = belongState.tagCands || [];
    let chipsShown = 0, tagsShown = 0;

    /* ① 온기 칩 — 최우선. 겹치면 위로 밀고, 자리가 없으면 이번 프레임은 숨김. */
    for (const c of cands) {
      const { tr, ui } = c;
      let placed = null;
      if (c.chipPick && c.chipA > 0.02) {
        placed = labelPlace({ anchor: "bottom", x: c.chipPick.sx, y: c.chipPick.sy, w: ui.chip._w || 120, h: ui.chip._h || 32, band, maxShift: 76, countAsFloating: false });
      }
      const chipTarget = placed ? c.chipA : 0;
      ui.chipA += (chipTarget - ui.chipA) * ease;
      if (ui.chipA < 0.004) ui.chipA = 0;
      c._cx = -999; c._cy = -999;
      if (ui.chipA > 0.004 && placed) {
        const rise = reducedMotion ? 0 : (1 - ui.chipA) * 8 + Math.sin(t * 1.25 + (tr.phase || 0)) * 1.6;
        const str = "translate3d(" + placed.x.toFixed(1) + "px," + (placed.y + rise).toFixed(1) + "px,0) translate(-50%,-100%)";
        if (str !== ui.chipStr) { ui.chipStr = str; ui.chip.style.transform = str; }
        if (Math.abs(ui.chipA - ui.lastChipA) > 0.01) { ui.lastChipA = ui.chipA; ui.chip.style.opacity = ui.chipA.toFixed(2); }
        if (!ui.chipVis) { ui.chip.style.visibility = "visible"; ui.chipVis = true; }
        c._cx = placed.x; c._cy = placed.y;
        chipsShown++;
      } else if (ui.chipVis && ui.chipA <= 0.004) { ui.chip.style.visibility = "hidden"; ui.chipVis = false; }
    }

    /* 나무 이름표 하나를 배치·반영 */
    function applyTreeTag(c, maxShift) {
      const { tr, ui } = c;
      let tagTarget = c.tagTarget, tx = c.tx, ty = c.ty;
      if (tagTarget > 0.02) {
        const placed = labelPlace({ anchor: "center", x: tx, y: ty, w: ui.tag._w || 80, h: ui.tag._h || 22, band, maxShift, countAsFloating: true });
        if (placed) { tx = placed.x; ty = placed.y; } else tagTarget = 0;
      }
      ui.tagA += (tagTarget - ui.tagA) * ease;
      if (ui.tagA < 0.004) ui.tagA = 0;
      c._tx = tx; c._ty = ty;
      if (ui.tagA > 0.004 && tx > -900) {
        const ty2 = ty + (reducedMotion ? 0 : Math.sin(t * 0.9 + (tr.phase || 0)) * 0.8);
        const str = "translate3d(" + tx.toFixed(1) + "px," + ty2.toFixed(1) + "px,0) translate(-50%,-50%)";
        if (str !== ui.tagStr) { ui.tagStr = str; ui.tag.style.transform = str; }
        if (Math.abs(ui.tagA - ui.lastTagA) > 0.01) { ui.lastTagA = ui.tagA; ui.tag.style.opacity = ui.tagA.toFixed(2); }
        if (!ui.tagVis) { ui.tag.style.visibility = "visible"; ui.tagVis = true; }
        tagsShown++;
      } else if (ui.tagVis) { ui.tag.style.visibility = "hidden"; ui.tagVis = false; }
    }

    const byDist = cands.slice().sort((a, b) => a.dist - b.dist);
    const nearCands = byDist.filter((c) => c.dist < TAG_NEAR_DIST);
    const farCands = byDist.filter((c) => c.dist >= TAG_NEAR_DIST);

    /* ② 가까운 실제 나무 이름표 */
    for (const c of nearCands) applyTreeTag(c, 46);

    /* ③ 햇살 드는 빈 자리 힌트 */
    const hintPick = belongState.hintCand;
    let hintPlaced = null;
    if (hintPick) {
      hintPlaced = labelPlace({ anchor: "bottom", x: hintPick.sx, y: hintPick.sy, w: slotHintEl._w || 136, h: slotHintEl._h || 25, band, maxShift: 64, countAsFloating: true });
    }
    const hintTarget = hintPlaced ? hintPick.a : 0;
    belongState.hintA += (hintTarget - belongState.hintA) * ease;
    if (belongState.hintA < 0.004) belongState.hintA = 0;
    if (belongState.hintA > 0.004 && hintPlaced) {
      const bob = reducedMotion ? 0 : Math.sin(t * 1.5) * 2.0;
      const str = "translate3d(" + hintPlaced.x.toFixed(1) + "px," + (hintPlaced.y + bob).toFixed(1) + "px,0) translate(-50%,-100%)";
      if (str !== belongState.hintStr) { belongState.hintStr = str; slotHintEl.style.transform = str; }
      if (Math.abs(belongState.hintA - belongState.lastHintA) > 0.01) { belongState.lastHintA = belongState.hintA; slotHintEl.style.opacity = belongState.hintA.toFixed(2); }
      if (!belongState.hintVis) { slotHintEl.style.visibility = "visible"; belongState.hintVis = true; }
    } else if (belongState.hintVis) { slotHintEl.style.visibility = "hidden"; belongState.hintVis = false; }

    /* ④ 「누군가 …」 발자국 문구 */
    const fd = footState.desired;
    let footPlaced = null;
    if (fd && fd.a > 0.02) {
      if (fd.text !== footLabelEl._shown) setFootLabelText(fd.text);
      footPlaced = labelPlace({ anchor: "bottom", x: fd.sx, y: fd.sy, w: footLabelEl._w || 180, h: footLabelEl._h || 26, band, maxShift: 84, countAsFloating: true });
    }
    const footTarget = footPlaced ? fd.a : 0;
    footState.labelA += (footTarget - footState.labelA) * (reducedMotion ? 1 : Math.min(1, (dt || 0.016) * 8));
    if (footState.labelA < 0.004) footState.labelA = 0;
    if (footState.labelA > 0.004 && footPlaced) {
      const bob = reducedMotion ? 0 : Math.sin(t * 1.3) * 1.5;
      const str = "translate3d(" + footPlaced.x.toFixed(1) + "px," + (footPlaced.y + bob).toFixed(1) + "px,0) translate(-50%,-100%)";
      if (str !== footState.labelStr) { footState.labelStr = str; footLabelEl.style.transform = str; }
      if (Math.abs(footState.labelA - footState.labelLastA) > 0.01) { footState.labelLastA = footState.labelA; footLabelEl.style.opacity = footState.labelA.toFixed(2); }
      if (!footState.labelVis) { footLabelEl.style.visibility = "visible"; footState.labelVis = true; }
    } else if (footState.labelVis) { footLabelEl.style.visibility = "hidden"; footState.labelVis = false; }

    /* ⑤ 다른 여행자 이름표 (가까운 순) */
    const visitors = [];
    for (const v of remoteVisitors.values()) {
      if (!v.tagEl) continue;
      if (v.tagDes && v.tagDes.a > 0.02) visitors.push(v);
    }
    visitors.sort((a, b) => (a.tagDes.dist || 0) - (b.tagDes.dist || 0));
    for (const v of visitors) {
      const el = v.tagEl;
      const placed = labelPlace({ anchor: "bottom", x: v.tagDes.x, y: v.tagDes.y, w: el._w || 90, h: el._h || 22, band, maxShift: 60, countAsFloating: true });
      const target = placed ? v.tagDes.a : 0;
      v.tagA += (target - v.tagA) * tagEase;
      if (v.tagA < 0.004) v.tagA = 0;
      if (v.tagA > 0.004 && placed) {
        const bob = reducedMotion ? 0 : Math.sin(t * 1.1 + v.phase) * 0.9;
        const str = "translate3d(" + placed.x.toFixed(1) + "px," + (placed.y + bob).toFixed(1) + "px,0) translate(-50%,-100%)";
        if (str !== v.tagStr) { v.tagStr = str; el.style.transform = str; }
        if (Math.abs(v.tagA - v.tagLastA) > 0.01) { v.tagLastA = v.tagA; el.style.opacity = v.tagA.toFixed(2); }
        if (!v.tagVis) { el.style.visibility = "visible"; v.tagVis = true; }
      } else if (v.tagVis) { el.style.visibility = "hidden"; v.tagVis = false; }
    }
    for (const v of remoteVisitors.values()) {
      if (!v.tagEl || (v.tagDes && v.tagDes.a > 0.02)) continue;
      v.tagA += (0 - v.tagA) * tagEase;
      if (v.tagA < 0.004) v.tagA = 0;
      if (v.tagA <= 0.004 && v.tagVis) { v.tagEl.style.visibility = "hidden"; v.tagVis = false; }
    }

    /* ⑥ 원거리 나무 이름표 (가장 낮은 우선순위) */
    for (const c of farCands) applyTreeTag(c, 30);

    /* 디버그·검증용 스냅샷(기존 형식 유지) */
    const snapList = [];
    for (const c of cands) {
      const { tr, ui } = c;
      snapList.push({
        name: tr.garden_name, sub: ui.sub, tagA: Math.round(ui.tagA * 100) / 100, chipA: Math.round(ui.chipA * 100) / 100,
        tx: Math.round(c._tx ?? -999), ty: Math.round(c._ty ?? -999),
        cx: Math.round(c._cx ?? -999), cy: Math.round(c._cy ?? -999),
      });
    }
    belongState.chips = chipsShown; belongState.tags = tagsShown; belongState.hint = belongState.hintA > 0.05 ? 1 : 0;
    belongState.snapshot = snapList; belongState.all = snapList;
    belongState.hintSnap = hintPlaced ? { slot: hintPick.s.slotId, x: Math.round(hintPlaced.x), y: Math.round(hintPlaced.y), a: Math.round(belongState.hintA * 100) / 100 } : null;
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

  /* ============================================================
     6.6 함께 걷기 (2026-12-27) — 실시간 여행자 · 익명 발자국 · 모습 숨기기
       · 실시간 접속자: 섹터별 Supabase Realtime broadcast 채널로만 위치를 주고받습니다(서버 저장 0).
         보내는 값: k(페이지마다 새로 만드는 임시 세션 키) · n(공개 표시명, 손님은 빈 문자열) · v(색조 0~3) ·
         s(섹터) · x·z(좌표, 0.01m) · d(바라보는 방향) · w(걷는 중 1/0) — user_id·이메일·일기·마음·포인트 없음.
       · 받는 쪽: 같은 섹터 · 44m 안의 가까운 여행자 최대 12명 → 인스턴스 빌보드 1드로우콜(색조 4종 아틀라스).
         이름표는 기존 나무 이름표와 같은 2D canvas 라벨(강제 다크모드에서도 밝은 수채화 톤 유지).
       · 발자국: garden_world_footprints(5m 칸·30분 버킷·7일 보존)를 읽어 최근 흔적 칸 위에 은은한 발자국 빛(인스턴스 1드로우콜)
         + 가까이 가면 「누군가 …」 문구. 기록은 로그인한 보이는 사용자가 새 칸에 들어갔을 때 12초에 1회 RPC 1개로만.
         guestPreview=1 에서는 INSERT/UPDATE/RPC 0.
       · 모습 숨기기: 켜면 송신·bye·발자국 기록을 멈춥니다(localStorage 저장, 기본 보이기).
       · ?debug=1 검증 모드: 기본 관찰 전용(silent) — debug.together.configure({silent:false, channelSuffix, nameOverride}) 로만 송신,
         debug.together.inject()/injectFootprints() 로 로컬 더미 메시지를 수신부에 흘려보냅니다.
     ============================================================ */

  /* ---- A. 다른 여행자 색조 4종 아틀라스 — 기존 character_traveler.webp 를 캔버스에서 색조 변환(새 에셋 0) ---- */
  const TRAVELER_VARIANTS = [
    null,                                                          // 0: 원본 — 초록 모자 · 황토 망토
    { hat: [0.55, 0.9, 0.72], cloak: [0.60, 0.85, 0.60] },         // 1: 청록 모자 · 푸른 망토
    { hat: [0.92, 0.9, 0.70], cloak: [0.035, 0.8, 0.60] },         // 2: 장미빛 모자 · 살구 망토
    { hat: [0.76, 0.9, 0.72], cloak: [0.80, 0.8, 0.58] },          // 3: 보랏빛 모자 · 라일락 망토
  ];
  const travelerAtlasCanvas = document.createElement("canvas");
  const travelerAtlasTex = new THREE.CanvasTexture(travelerAtlasCanvas);
  travelerAtlasTex.colorSpace = THREE.SRGBColorSpace;
  travelerAtlasTex.premultiplyAlpha = true;
  travelerAtlasTex.minFilter = THREE.LinearMipmapLinearFilter; travelerAtlasTex.magFilter = THREE.LinearFilter;
  let travelerAtlasReady = false;
  function hueToward(h, target, blend) { const d = (((target - h + 0.5) % 1) + 1) % 1 - 0.5; return (((h + d * blend) % 1) + 1) % 1; }
  const _hsvOut = [0, 0, 0];
  function hsvToRgb(h, s, v, out) {
    const i = Math.floor(h * 6), f = h * 6 - i, p = v * (1 - s), q = v * (1 - f * s), t = v * (1 - (1 - f) * s);
    switch (i % 6) {
      case 0: out[0] = v; out[1] = t; out[2] = p; break;
      case 1: out[0] = q; out[1] = v; out[2] = p; break;
      case 2: out[0] = p; out[1] = v; out[2] = t; break;
      case 3: out[0] = p; out[1] = q; out[2] = v; break;
      case 4: out[0] = t; out[1] = p; out[2] = v; break;
      default: out[0] = v; out[1] = p; out[2] = q;
    }
  }
  function buildTravelerAtlas() {
    if (travelerAtlasReady) return true;
    const img = charTex.image;
    if (!img || !img.width || !img.height) return false;
    const W = img.width, H = img.height;
    travelerAtlasCanvas.width = W * 4; travelerAtlasCanvas.height = H;
    const g = travelerAtlasCanvas.getContext("2d");
    g.clearRect(0, 0, W * 4, H);
    g.drawImage(img, 0, 0);
    const tmp = document.createElement("canvas"); tmp.width = W; tmp.height = H;
    const tg = tmp.getContext("2d");
    for (let vi = 1; vi < 4; vi++) {
      const cfg = TRAVELER_VARIANTS[vi];
      tg.clearRect(0, 0, W, H); tg.drawImage(img, 0, 0);
      const id = tg.getImageData(0, 0, W, H), d = id.data;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 8) continue;
        const y = Math.floor(i / 4 / W);
        const r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255;
        const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), df = mx - mn;
        const ss = mx === 0 ? 0 : df / mx, vv = mx;
        let hh = 0;
        if (df > 0) {
          if (mx === r) hh = ((gg - b) / df + (gg < b ? 6 : 0)) / 6;
          else if (mx === gg) hh = ((b - r) / df + 2) / 6;
          else hh = ((r - gg) / df + 4) / 6;
        }
        const hd = hh * 360;
        let rule = null;
        if (y < 165 && hd >= 38 && hd <= 100 && ss >= 0.13 && vv >= 0.25) rule = cfg.hat;                          // 모자(초록 계열)
        else if (y >= 185 && y <= 474 && hd >= 27 && hd <= 58 && ss >= 0.30 && vv >= 0.3) rule = cfg.cloak;       // 망토(황토 계열)
        if (!rule) continue;
        const nh = hueToward(hh, rule[0], rule[1]), ns = Math.min(1, ss * rule[2] + 0.04), nv = Math.min(1, vv * 1.03);
        hsvToRgb(nh, ns, nv, _hsvOut);
        d[i] = Math.round(_hsvOut[0] * 255); d[i + 1] = Math.round(_hsvOut[1] * 255); d[i + 2] = Math.round(_hsvOut[2] * 255);
      }
      tg.putImageData(id, 0, 0);
      g.drawImage(tmp, W * vi, 0);
    }
    travelerAtlasTex.needsUpdate = true;
    travelerAtlasReady = true;
    return true;
  }

  /* ---- B. 다른 여행자 — 인스턴스 빌보드 1드로우콜(최대 12명 · 색조 4종 아틀라스 · 같은 아장아장/좌우 반전) ---- */
  const VISIT_CAP = TOGETHER_MAX_VISITORS;
  const VISIT_VS = `
    attribute vec3 aPos; attribute vec2 aScale; attribute float aVariant; attribute float aFlip; attribute float aHop; attribute float aTilt; attribute float aBreath; attribute float aAlpha;
    uniform vec3 uCam;
    varying vec2 vUv; varying float vFogDepth; varying float vAlpha;
    void main(){
      vUv = vec2((uv.x + aVariant) * 0.25, uv.y);
      float sy = aScale.y * (1.0 + aBreath * 0.016);
      float sx = aScale.x * (1.0 - aBreath * 0.010);
      float fx = (uv.x - 0.5) * aFlip;
      vec3 base = aPos;
      vec3 toCam = uCam - base; toCam.y = 0.0;
      toCam = normalize(toCam + vec3(0.0001, 0.0, 0.0001));
      vec3 right = vec3(toCam.z, 0.0, -toCam.x);
      float lean = uv.y * sy;
      float ct = cos(aTilt), st = sin(aTilt);
      vec3 wp = base + right * (fx * sx * ct + lean * st) + vec3(0.0, aHop + lean * ct, 0.0);
      vec4 mv = viewMatrix * vec4(wp, 1.0);
      vFogDepth = -mv.z;
      vAlpha = aAlpha;
      gl_Position = projectionMatrix * mv;
    }`;
  const VISIT_FS = `
    precision highp float;
    uniform sampler2D uMap; uniform vec3 uTint, uWarm, uFogColor; uniform float uFogDensity, uAlphaTest, uWarmAmt;
    varying vec2 vUv; varying float vFogDepth; varying float vAlpha;
    void main(){
      vec4 tx = texture2D(uMap, vUv);
      float ta = tx.a;
      if (ta < uAlphaTest) discard;
      float a = ta * vAlpha;
      vec3 col = tx.rgb * uTint;
      col += uWarm * a * uWarmAmt * 0.45;
      float fogF = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
      col = mix(col, uFogColor * a, fogF);
      gl_FragColor = vec4(col, a);
      #include <colorspace_fragment>
      gl_FragColor = vec4(gl_FragColor.rgb * vAlpha, gl_FragColor.a * vAlpha);
    }`;
  const visitMesh = (function () {
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = billBaseGeo.index;
    geo.setAttribute("position", billBaseGeo.attributes.position);
    geo.setAttribute("uv", billBaseGeo.attributes.uv);
    const aPos = new Float32Array(VISIT_CAP * 3), aScale = new Float32Array(VISIT_CAP * 2), aVariant = new Float32Array(VISIT_CAP),
      aFlip = new Float32Array(VISIT_CAP), aHop = new Float32Array(VISIT_CAP), aTilt = new Float32Array(VISIT_CAP),
      aBreath = new Float32Array(VISIT_CAP), aAlpha = new Float32Array(VISIT_CAP);
    geo.setAttribute("aPos", new THREE.InstancedBufferAttribute(aPos, 3));
    geo.setAttribute("aScale", new THREE.InstancedBufferAttribute(aScale, 2));
    geo.setAttribute("aVariant", new THREE.InstancedBufferAttribute(aVariant, 1));
    geo.setAttribute("aFlip", new THREE.InstancedBufferAttribute(aFlip, 1));
    geo.setAttribute("aHop", new THREE.InstancedBufferAttribute(aHop, 1));
    geo.setAttribute("aTilt", new THREE.InstancedBufferAttribute(aTilt, 1));
    geo.setAttribute("aBreath", new THREE.InstancedBufferAttribute(aBreath, 1));
    geo.setAttribute("aAlpha", new THREE.InstancedBufferAttribute(aAlpha, 1));
    geo.instanceCount = 0;
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: travelerAtlasTex }, uCam: { value: new THREE.Vector3() },
        uTint: { value: new THREE.Color(MOODS.day.tint) }, uWarm: { value: new THREE.Color(MOODS.day.warm) }, uWarmAmt: { value: MOODS.day.warmAmt },
        uFogColor: { value: new THREE.Color(MOODS.day.fog) }, uFogDensity: { value: MOODS.day.fogDensity }, uAlphaTest: { value: 0.1 },
      },
      vertexShader: VISIT_VS, fragmentShader: VISIT_FS,
      transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.name = "togetherTravelers"; mesh.visible = false; scene.add(mesh);
    return { geo, mat, mesh, aPos, aScale, aVariant, aFlip, aHop, aTilt, aBreath, aAlpha, count: 0,
      nPos: geo.attributes.aPos, nScale: geo.attributes.aScale, nVariant: geo.attributes.aVariant, nFlip: geo.attributes.aFlip,
      nHop: geo.attributes.aHop, nTilt: geo.attributes.aTilt, nBreath: geo.attributes.aBreath, nAlpha: geo.attributes.aAlpha };
  })();

  /* ---- C. 발자국 빛 — 5m 격자 칸 위에 은은하게 누운 작은 발자국 빛(인스턴스 1드로우콜 · Additive) ---- */
  const footTex = (function () {
    const S = 128, c = document.createElement("canvas"); c.width = c.height = S; const g = c.getContext("2d");
    g.clearRect(0, 0, S, S);
    const halo = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    halo.addColorStop(0, "rgba(255,248,206,0.30)"); halo.addColorStop(0.5, "rgba(255,238,176,0.11)"); halo.addColorStop(1, "rgba(255,232,160,0)");
    g.fillStyle = halo; g.fillRect(0, 0, S, S);
    function step(cx, cy, rot) {
      g.save(); g.translate(cx, cy); g.rotate(rot);
      const gr = g.createRadialGradient(0, 0, 2, 0, 1, 16);
      gr.addColorStop(0, "rgba(255,255,244,0.98)"); gr.addColorStop(0.62, "rgba(255,250,214,0.86)"); gr.addColorStop(1, "rgba(255,246,200,0)");
      g.fillStyle = gr; g.beginPath(); g.ellipse(0, 2, 8.5, 15.5, 0, 0, TWO_PI); g.fill();
      g.beginPath(); g.ellipse(0, -16, 6.2, 5.2, 0, 0, TWO_PI); g.fill();
      g.restore();
    }
    function stepPair(cx, cy, rot) {
      const px = Math.cos(rot) * 9.5, py = Math.sin(rot) * 9.5;
      step(cx - px, cy - py, rot - 0.08); step(cx + px, cy + py, rot + 0.06);
    }
    stepPair(44, 90, -0.34); stepPair(82, 44, -0.26);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.premultiplyAlpha = false; return t;
  })();
  const footBaseGeo = (function () { const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-PI / 2); return g; })();
  const footPool = (function () {
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = footBaseGeo.index;
    geo.setAttribute("position", footBaseGeo.attributes.position);
    geo.setAttribute("uv", footBaseGeo.attributes.uv);
    const aPos = new Float32Array(FOOT_MAX_CELLS * 3), aScale = new Float32Array(FOOT_MAX_CELLS * 2), aAlpha = new Float32Array(FOOT_MAX_CELLS), aPhase = new Float32Array(FOOT_MAX_CELLS);
    geo.setAttribute("aPos", new THREE.InstancedBufferAttribute(aPos, 3));
    geo.setAttribute("aScale", new THREE.InstancedBufferAttribute(aScale, 2));
    geo.setAttribute("aAlpha", new THREE.InstancedBufferAttribute(aAlpha, 1));
    geo.setAttribute("aPhase", new THREE.InstancedBufferAttribute(aPhase, 1));
    geo.instanceCount = 0;
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide, fog: false,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uMap: { value: footTex }, uTime: { value: 0 }, uColor: { value: new THREE.Color(0xfffbdf) } },
      vertexShader: `
        attribute vec3 aPos; attribute vec2 aScale; attribute float aAlpha; attribute float aPhase;
        varying vec2 vUv; varying float vAlpha; varying float vPhase;
        void main(){
          vUv = uv; vAlpha = aAlpha; vPhase = aPhase;
          vec3 wp = aPos + vec3(position.x * aScale.x, 0.0, position.z * aScale.y);
          gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
        }`,
      fragmentShader: `
        precision highp float; uniform sampler2D uMap; uniform vec3 uColor; uniform float uTime; varying vec2 vUv; varying float vAlpha; varying float vPhase;
        void main(){
          float a = texture2D(uMap, vUv).a;
          float tw = 0.80 + 0.20 * sin(uTime * 1.25 + vPhase * 6.283);
          float al = clamp(a * vAlpha * tw, 0.0, 1.0);
          gl_FragColor = vec4(uColor, al);
          #include <colorspace_fragment>
          gl_FragColor = vec4(gl_FragColor.rgb * al, al);
        }`,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false; mesh.renderOrder = 2; mesh.name = "togetherFootprints"; mesh.visible = false; scene.add(mesh);
    return { geo, mat, mesh, aPos, aScale, aAlpha, aPhase, count: 0, nPos: geo.attributes.aPos, nScale: geo.attributes.aScale, nAlpha: geo.attributes.aAlpha, nPhase: geo.attributes.aPhase };
  })();

  /* ---- D. 발자국 문구 — 나무 이름표와 같은 2D canvas 라벨(강제 다크모드 불변) ---- */
  function drawFootLabel(c) {
    const theme = labelTheme(), g = c.getContext("2d"), w = c._w, h = c._h;
    g.setTransform(LABEL_DPR, 0, 0, LABEL_DPR, 0, 0);
    g.clearRect(0, 0, w, h);
    roundRect(g, 0.5, 0.5, w - 1, h - 1, (h - 1) / 2);
    g.save(); g.shadowColor = theme.hintShadow; g.shadowBlur = 12; g.shadowOffsetY = 4;
    const grad = g.createLinearGradient(0, 0, 0, h); grad.addColorStop(0, theme.hintTop); grad.addColorStop(1, theme.hintBot);
    g.fillStyle = grad; g.fill(); g.restore();
    g.lineWidth = 1; g.strokeStyle = theme.hintBorder; g.stroke();
    g.save(); g.fillStyle = theme.hintText; g.globalAlpha = 0.78;
    g.beginPath(); g.ellipse(13.5, h / 2 + 3, 2.4, 4.0, -0.32, 0, TWO_PI); g.fill();
    g.beginPath(); g.ellipse(20.5, h / 2 - 2, 2.4, 4.0, 0.12, 0, TWO_PI); g.fill();
    g.restore();
    g.font = "800 11.5px " + LABEL_FONT; g.textBaseline = "middle"; g.textAlign = "left"; g.fillStyle = theme.hintText;
    g.fillText(c._shown || "", 29, h / 2 + 0.5);
  }
  const footLabelEl = makeLabelCanvas("world3d-slot-hint world3d-foot-hint", 190, 26, drawFootLabel);
  footLabelEl._shown = "";
  const _footMeasure = document.createElement("canvas").getContext("2d");
  function setFootLabelText(text) {
    if (footLabelEl._shown === text) return;
    _footMeasure.font = "800 11.5px " + LABEL_FONT;
    const tw = Math.ceil(_footMeasure.measureText(text).width);
    const w = 29 + tw + 12, h = 26;
    footLabelEl.width = Math.round(w * LABEL_DPR); footLabelEl.height = Math.round(h * LABEL_DPR);
    footLabelEl.style.width = w + "px"; footLabelEl.style.height = h + "px";
    footLabelEl._w = w; footLabelEl._h = h; footLabelEl._shown = text; footLabelEl.dataset.text = text;
    drawFootLabel(footLabelEl);
  }
  const footState = { labelA: 0, labelStr: "", labelLastA: -1, labelVis: false, desired: null };

  /* ---- E. 모습 숨기기 토글 (3D HUD · 기기 저장 · 기본 보이기) ---- */
  let hideMe = false;
  try { hideMe = window.localStorage.getItem(HIDE_STORE_KEY) === "1"; } catch (e) { hideMe = false; }
  const hideBtn = document.createElement("button");
  hideBtn.type = "button"; hideBtn.id = "world3dHideToggle"; hideBtn.className = "world3d-hide-toggle";
  (document.getElementById("worldShell") || host).appendChild(hideBtn);
  function updateHideButton() {
    hideBtn.setAttribute("aria-pressed", hideMe ? "true" : "false");
    hideBtn.dataset.hidden = hideMe ? "1" : "0";
    hideBtn.innerHTML = hideMe
      ? '<span class="world3d-hide-ico" aria-hidden="true">👀</span><b>모습 보이기</b>'
      : '<span class="world3d-hide-ico" aria-hidden="true">🙈</span><b>모습 숨기기</b>';
    hideBtn.setAttribute("aria-label", hideMe ? "모습 보이기 — 눌러서 다른 사람에게 내 여행자 모습을 다시 보이기" : "모습 숨기기 — 눌러서 다른 사람에게 내 여행자 모습을 보이지 않기");
    hideBtn.title = hideMe ? "모습 보이기" : "모습 숨기기";
  }
  updateHideButton();

  /* ---- F. 상태 · 신원 · 채널 ---- */
  let togetherClient = null, togetherChannel = null, togetherChannelName = "", togetherReady = false, togetherSector = -1;
  let togetherRetryTimer = 0, togetherRetryMs = 3000, togetherClosed = true;
  const togetherCfg = { silent: debugPanel, channelSuffix: "", nameOverride: "", variantOverride: -1 };
  const myKey = (function () {
    try { const a = new Uint8Array(6); (window.crypto || window.msCrypto).getRandomValues(a); return Array.from(a).map((x) => x.toString(16).padStart(2, "0")).join(""); }
    catch (e) { return Math.random().toString(36).slice(2, 10); }
  })();
  let myVariant = 0, myName = "", myGuest = true, myLoggedIn = false, guestPreviewMode = false;
  let lastTogetherSentAt = 0, lastTogetherInputAt = 0, togetherWalkingSent = false, autoHidden = false;
  let togetherLastPayload = null, togetherSentCount = 0, togetherByeCount = 0;
  const remoteVisitors = new Map();        // k → 방문자 상태(임시 세션 키별)
  function readSnapshotSafe() { try { return typeof window.__todayForestGetGardenSnapshot === "function" ? window.__todayForestGetGardenSnapshot() : null; } catch (e) { return null; } }
  function refreshIdentity() {
    const snap = readSnapshotSafe();
    const st = safeStates();
    const urlGuest = new URLSearchParams(window.location.search).get("guestPreview") === "1";
    guestPreviewMode = urlGuest || Boolean(snap && snap.guest) || Boolean(st && st.isGuest);
    const uid = snap && snap.userId ? String(snap.userId) : "";
    myLoggedIn = Boolean(uid) && !(snap && snap.guest) && !guestPreviewMode;
    if (togetherCfg.nameOverride) { myName = String(togetherCfg.nameOverride).slice(0, TOGETHER_NAME_MAX); myGuest = false; }
    else if (myLoggedIn) { myName = String((snap && (snap.treeName || snap.profileName)) || "").slice(0, TOGETHER_NAME_MAX); myGuest = !myName; }
    else { myName = ""; myGuest = true; }
    myVariant = togetherCfg.variantOverride >= 0 ? (togetherCfg.variantOverride | 0) % 4 : (myName ? hashString(myName) % 4 : hashString(myKey) % 4);
  }
  function canLeaveFootprint() {
    return active && !disposed && !hideMe && myLoggedIn && !guestPreviewMode && !document.hidden && interact && !togetherCfg.silent;
  }
  function togetherChannelNameFor(sector) { return TOGETHER_CHANNEL_PREFIX + sector + (togetherCfg.channelSuffix ? "-" + togetherCfg.channelSuffix : ""); }
  function sendTogether(event, payload) {
    if (togetherCfg.silent) return false;
    const ch = togetherChannel;
    if (!ch || !togetherReady) return false;
    try {
      const p = ch.send({ type: "broadcast", event, payload });
      if (p && typeof p.catch === "function") p.catch(() => {});
      return true;
    } catch (e) { return false; }
  }
  function buildTogetherPayload(walking) {
    return { k: myKey, n: myName, v: myVariant, s: currentSector,
      x: Math.round(player.x * 100) / 100, z: Math.round(player.z * 100) / 100, d: Math.round(player.yaw * 100) / 100, w: walking ? 1 : 0 };
  }
  function sendTogetherPos(walking) {
    if (hideMe) return false;
    const payload = buildTogetherPayload(walking);
    const ok = sendTogether("pos", payload);
    if (ok) { togetherLastPayload = payload; togetherSentCount += 1; }
    return ok;
  }
  function sendTogetherBye(force) {
    if (!togetherReady) { togetherWalkingSent = false; return false; }
    if (!force && togetherSentCount === 0) { togetherWalkingSent = false; return false; }
    const ok = sendTogether("bye", { k: myKey, s: currentSector });
    if (ok && !togetherCfg.silent) togetherByeCount += 1;
    togetherWalkingSent = false;
    return ok;
  }
  function scheduleTogetherRetry() {
    if (togetherRetryTimer || togetherClosed || disposed) return;
    togetherRetryTimer = window.setTimeout(() => {
      togetherRetryTimer = 0; togetherRetryMs = Math.min(15000, Math.round(togetherRetryMs * 1.6));
      if (!togetherClosed && !disposed && active) void joinTogetherChannel(currentSector);
    }, togetherRetryMs);
  }
  function leaveTogetherChannel(skipBye) {
    if (!skipBye && togetherReady && togetherSentCount > 0) sendTogetherBye(false);
    const ch = togetherChannel;
    togetherChannel = null; togetherReady = false; togetherChannelName = ""; togetherSector = -1;
    if (togetherRetryTimer) { window.clearTimeout(togetherRetryTimer); togetherRetryTimer = 0; }
    if (ch) { try { const c = togetherClient; if (c && typeof c.removeChannel === "function") { const p = c.removeChannel(ch); if (p && typeof p.catch === "function") p.catch(() => {}); } } catch (e) { /* ignore */ } }
  }
  async function joinTogetherChannel(sector) {
    if (disposed || togetherClosed || !active) return;
    const name = togetherChannelNameFor(sector);
    if (togetherChannel && togetherChannelName === name) return;
    let client;
    try { client = await getClient(); } catch (e) { scheduleTogetherRetry(); return; }
    if (disposed || togetherClosed || !active) return;
    if (togetherChannel && togetherChannelName === name) return;
    togetherClient = client;
    leaveTogetherChannel(false);
    togetherSector = sector; togetherChannelName = name;
    try {
      const ch = client.channel(name, { config: { broadcast: { self: false, ack: false } } });
      ch.on("broadcast", { event: "pos" }, (msg) => { if (msg && msg.payload) onTogetherMessage(msg.payload); });
      ch.on("broadcast", { event: "bye" }, (msg) => { if (msg && msg.payload) onTogetherMessage(Object.assign({ bye: 1 }, msg.payload)); });
      togetherChannel = ch;
      ch.subscribe((status) => {
        if (ch !== togetherChannel) return;
        if (status === "SUBSCRIBED") { togetherReady = true; togetherRetryMs = 3000; lastTogetherSentAt = 0; togetherWalkingSent = false; }
        else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") { togetherReady = false; scheduleTogetherRetry(); }
      });
    } catch (e) { scheduleTogetherRetry(); }
  }
  function sanitizeVisitorName(raw) {
    return String(raw == null ? "" : raw).replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, TOGETHER_NAME_MAX);
  }
  function makeTogetherTagEl(display) {
    const txt = belongText(display, TOGETHER_NAME_MAX) || "여행자";
    const m = document.createElement("canvas").getContext("2d"); m.font = "800 10.5px " + LABEL_FONT;
    const shown = ellipsize(m, txt, 72);
    const tw = Math.ceil(m.measureText(shown).width);
    const w = Math.ceil(6 + 6 + 4 + tw + 8), h = 22;
    const c = makeLabelCanvas("world3d-tag world3d-visitor-tag", w, h, drawTagLabel);
    c._shown = shown; c.dataset.text = txt; c.setAttribute("aria-label", txt + " 이름표");
    drawTagLabel(c);
    return c;
  }
  function removeVisitor(k) {
    const v = remoteVisitors.get(k);
    if (!v) return;
    if (v.tagEl && v.tagEl.parentNode) v.tagEl.parentNode.removeChild(v.tagEl);
    remoteVisitors.delete(k);
  }
  function onTogetherMessage(p) {
    if (disposed || !p || typeof p !== "object") return;
    const k = String(p.k || "").slice(0, 24);
    if (!k || k === myKey) return;
    if (p.bye) { removeVisitor(k); return; }
    const sector = Number(p.s);
    if (!Number.isFinite(sector) || sector !== currentSector) return;
    const x = Number(p.x), z = Number(p.z);
    if (!Number.isFinite(x) || !Number.isFinite(z) || Math.abs(x) > 46 || Math.abs(z) > 46) return;
    const now = perfNow();
    const nm = sanitizeVisitorName(p.n);
    const variant = clamp(Math.round(Number(p.v) || 0), 0, 3);
    let v = remoteVisitors.get(k);
    if (!v) {
      if (remoteVisitors.size >= 48) {
        let oldest = null; for (const it of remoteVisitors.values()) if (!oldest || it.lastAt < oldest.lastAt) oldest = it;
        if (oldest) removeVisitor(oldest.k);
      }
      const display = nm || "여행자";
      v = { k, name: nm, display, guest: !nm, variant, x, z, y: groundYAt(x, z), tx: x, tz: z, yaw: Number(p.d) || 0,
        walking: !!p.w, lastAt: now, bornAt: now, alpha: 0, leaving: false, flip: 1, flipTarget: 1, hopPhase: 0, stepAmp: 0,
        phase: (hashString(k) % 628) / 100, tagEl: makeTogetherTagEl(display), tagStr: "", tagA: 0, tagLastA: -1, tagVis: false, test: !!p.test };
      remoteVisitors.set(k, v);
      return;
    }
    const display = nm || "여행자";
    if (display !== v.display || nm !== v.name) {
      if (v.tagEl && v.tagEl.parentNode) v.tagEl.parentNode.removeChild(v.tagEl);
      v.tagEl = makeTogetherTagEl(display); v.tagStr = ""; v.tagA = 0; v.tagLastA = -1; v.tagVis = false;
      v.name = nm; v.display = display; v.guest = !nm;
    }
    v.tx = x; v.tz = z; v.variant = variant; v.walking = !!p.w; v.lastAt = now; v.leaving = false;
    if (Number.isFinite(Number(p.d))) v.yaw = Number(p.d);
    if (p.test) v.test = true;
  }
  function startTogether() {
    togetherClosed = false;
    refreshIdentity();
    updateHideButton();
    if (togetherRetryTimer) { window.clearTimeout(togetherRetryTimer); togetherRetryTimer = 0; }
    togetherRetryMs = 3000;
    lastTogetherSentAt = 0; lastTogetherInputAt = perfNow(); togetherWalkingSent = false; autoHidden = false; togetherSentCount = 0; togetherByeCount = 0;
    footLastCellKey = ""; footLastInsertAt = 0;
    if (!active || disposed) return;
    void joinTogetherChannel(currentSector);
    void fetchFootprints(currentSector, true);
  }
  function stopTogether() {
    togetherClosed = true;
    if (!hideMe && togetherReady && togetherSentCount > 0) sendTogetherBye(false);
    for (const k of Array.from(remoteVisitors.keys())) removeVisitor(k);
    leaveTogetherChannel(true);
    footState.labelA = 0; footState.labelVis = false; footLabelEl.style.visibility = "hidden";
  }
  function setHideMe(v, persist) {
    const nv = !!v;
    if (nv !== hideMe) {
      hideMe = nv;
      if (persist !== false) { try { window.localStorage.setItem(HIDE_STORE_KEY, hideMe ? "1" : "0"); } catch (e) { /* ignore */ } }
      if (hideMe) { if (togetherReady && togetherSentCount > 0) sendTogetherBye(true); autoHidden = true; }
      else { autoHidden = false; lastTogetherSentAt = 0; lastTogetherInputAt = perfNow(); }
    }
    updateHideButton();
    return hideMe;
  }
  hideBtn.addEventListener("click", (e) => { e.stopPropagation(); setHideMe(!hideMe, true); });
  hideBtn.addEventListener("pointerdown", (e) => e.stopPropagation());
  function onVisibilityTogether() {
    if (document.hidden) {
      if (!hideMe && togetherReady && togetherSentCount > 0) sendTogetherBye(false);
      togetherWalkingSent = false;
    } else { lastTogetherSentAt = 0; lastTogetherInputAt = perfNow(); autoHidden = false; }
  }
  function onPageHideTogether() { if (!hideMe && togetherReady && togetherSentCount > 0) sendTogetherBye(false); }
  document.addEventListener("visibilitychange", onVisibilityTogether);
  window.addEventListener("pagehide", onPageHideTogether);

  /* ---- G. 발자국 읽기 · 그리기 · 기록 ---- */
  const foot = { sector: -1, fetchedAt: 0, rows: [], cells: [], loading: false, disabled: false, error: "", injected: false };
  let footLastCellKey = "", footLastInsertAt = 0, footSending = false, footInsertedCount = 0, footRecordError = "";
  function footCellAnchor(cx, cz) {
    /* 칸 안의 위치는 저장하지 않은 채 — 오솔길이 이 칸을 지나면 그 길 위의 점(칸 중앙에 가장 가까운),
       아니면 칸 안에서 가장 가운데에 가까운 걸을 수 있는 땅 한 점만 칸 정보로 계산합니다. */
    const x0 = cx * FOOT_GRID, z0 = cz * FOOT_GRID;
    const mx = x0 + FOOT_GRID / 2, mz = z0 + FOOT_GRID / 2;
    let best = null, bd = 1e9;
    for (let k = 0; k < WALK_N; k += 8) {
      const x = walkPath.X[k], z = walkPath.Z[k];
      if (x < x0 || x >= x0 + FOOT_GRID || z < z0 || z >= z0 + FOOT_GRID) continue;
      const d = Math.hypot(x - mx, z - mz);
      if (d < bd) { bd = d; best = { x, z }; }
    }
    if (!best) {
      bd = 1e9;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const x = mx + i * 1.7, z = mz + j * 1.7;
        if (x < x0 + 0.6 || x > x0 + FOOT_GRID - 0.6 || z < z0 + 0.6 || z > z0 + FOOT_GRID - 0.6) continue;
        if (!walkableAt(x, z)) continue;
        const score = Math.abs(i) + Math.abs(j) + (i && j ? 0.4 : 0);
        if (score < bd) { bd = score; best = { x, z }; }
      }
    }
    if (!best) return null;
    return { x: best.x, z: best.z, y: groundYAt(best.x, best.z) };
  }
  function rebuildFootCells() {
    const map = new Map(), nowMs = Date.now();
    for (const r of foot.rows) {
      const cx = Math.round(Number(r.cell_x)), cz = Math.round(Number(r.cell_z));
      if (!Number.isFinite(cx) || !Number.isFinite(cz)) continue;
      const bt = Date.parse(r.bucket_at);
      if (!Number.isFinite(bt)) continue;
      if (nowMs - bt > FOOT_STORE_DAYS * 86400000 || bt > nowMs + 6 * 3600000) continue;
      const key = cx + ":" + cz;
      const cur = map.get(key);
      if (!cur || bt > cur.t) map.set(key, { key, cx, cz, t: bt });
    }
    const out = [];
    for (const c of map.values()) {
      const a = footCellAnchor(c.cx, c.cz);
      if (!a) continue;
      const age = nowMs - c.t;
      out.push({ key: c.key, cx: c.cx, cz: c.cz, t: c.t, x: a.x, z: a.z, y: a.y, weight: age < 86400000 ? 1 : (age < 3 * 86400000 ? 0.8 : 0.62) });
    }
    foot.cells = out;
  }
  async function fetchFootprints(sector, force) {
    if (foot.disabled || foot.loading) return;
    if (!force && foot.sector === sector && Date.now() - foot.fetchedAt < FOOT_REFRESH_MS) return;
    foot.loading = true;
    try {
      const client = await getClient();
      const since = new Date(Date.now() - FOOT_STORE_DAYS * 86400000).toISOString();
      const { data, error } = await client.from("garden_world_footprints").select("cell_x,cell_z,bucket_at").eq("sector", sector).gte("bucket_at", since).order("bucket_at", { ascending: false }).limit(500);
      if (error) { foot.error = String(error.message || error.code || error); foot.fetchedAt = Date.now(); if (error.code === "PGRST205" || error.code === "42P01") foot.disabled = true; return; }
      if (sector !== currentSector || foot.injected) return;   // 검증 주입 중에는 늦게 도착한 조회 응답이 덮어쓰지 않음
      foot.sector = sector; foot.fetchedAt = Date.now(); foot.error = ""; foot.injected = false;
      foot.rows = Array.isArray(data) ? data : [];
      rebuildFootCells();
    } catch (e) { foot.error = String((e && e.message) || e); foot.fetchedAt = Date.now(); }
    finally { foot.loading = false; }
  }
  function updateFootprintRecorder(now) {
    if (!canLeaveFootprint() || !player.moving) return;
    const cell = footprintCellOf(player.x, player.z);
    const key = cell.cx + ":" + cell.cz;
    if (key === footLastCellKey) return;
    if (now - footLastInsertAt < FOOT_RECORD_MIN_MS || footSending) return;
    footSending = true;
    const sector = currentSector, cx = cell.cx, cz = cell.cz;
    (async () => {
      try {
        const client = await getClient();
        const { error } = await client.rpc("world3d_leave_footprint", { p_sector: sector, p_cell_x: cx, p_cell_z: cz });
        if (!error) { footLastInsertAt = perfNow(); footLastCellKey = key; footInsertedCount += 1; footRecordError = ""; }
        else footRecordError = String(error.message || error.code || error);
      } catch (e) { footRecordError = String((e && e.message) || e); }
      footSending = false;
    })();
  }
  function onSectorBuiltTogether(sector, prevSector) {
    if (sector === prevSector) {
      if (active && !disposed && !togetherClosed && foot.sector !== sector) void fetchFootprints(sector, true);
      return;
    }
    for (const k of Array.from(remoteVisitors.keys())) removeVisitor(k);
    foot.rows = []; foot.cells = []; foot.sector = -1; foot.fetchedAt = 0; foot.injected = false; foot.error = "";
    footLastCellKey = "";
    if (active && !disposed && !togetherClosed) { void joinTogetherChannel(sector); void fetchFootprints(sector, true); }
  }

  /* ---- H. 매 프레임: 송신 · 다른 여행자 · 발자국 ---- */
  function updateTogetherSender(now) {
    if (!togetherReady || togetherClosed || disposed || togetherCfg.silent) return;
    if (hideMe) return;
    if (player.moving) {
      lastTogetherInputAt = now;
      autoHidden = false;
      if (lastTogetherSentAt === 0 || now - lastTogetherSentAt >= TOGETHER_SEND_MS) {
        if (sendTogetherPos(true)) { lastTogetherSentAt = now; togetherWalkingSent = true; }
      }
    } else if (togetherWalkingSent && now - lastTogetherSentAt >= 220) {
      if (sendTogetherPos(false)) { lastTogetherSentAt = now; togetherWalkingSent = false; }
    } else if (!autoHidden && now - lastTogetherInputAt > TOGETHER_IDLE_MS) {
      if (togetherSentCount > 0) sendTogetherBye(false);
      autoHidden = true; lastTogetherSentAt = 0;
    }
  }
  function updateTogetherVisitors(t, dt, now) {
    const px = player.x, pz = player.z;
    const anim = reducedMotion ? 0 : 1;
    const picks = [];
    for (const v of remoteVisitors.values()) {
      if (now - v.lastAt > TOGETHER_STALE_MS) v.leaving = true;
      const dPlayer = Math.hypot(v.tx - px, v.tz - pz);
      if (!v.leaving && dPlayer < TOGETHER_DRAW_MAX_DIST) picks.push({ v, d: dPlayer });
    }
    picks.sort((a, b) => a.d - b.d);
    const chosen = picks.slice(0, TOGETHER_MAX_VISITORS);
    const chosenSet = new Set(chosen.map((p) => p.v));
    /* 1) 상태·모션 */
    for (const v of Array.from(remoteVisitors.values())) {
      let target = 0;
      if (chosenSet.has(v) && !v.leaving) {
        const d = Math.hypot(v.tx - px, v.tz - pz);
        target = 1 - smooth(TOGETHER_FADE_FROM, TOGETHER_DRAW_MAX_DIST, d);
        if (target < 0.02) target = 0;
      }
      v.alpha += (target - v.alpha) * Math.min(1, dt * (v.leaving ? 6.5 : 3.5));
      if (v.leaving && v.alpha < 0.02) { removeVisitor(v.k); continue; }
      const dx = v.tx - v.x, dz = v.tz - v.z, dist = Math.hypot(dx, dz);
      if (dist > 0.012) {
        const kk = 1 - Math.exp(-dt * 3.6);
        v.x += dx * kk; v.z += dz * kk;
        if (Math.hypot(v.tx - v.x, v.tz - v.z) < 0.02) { v.x = v.tx; v.z = v.tz; }
        const side = -dx * Math.cos(cam.yaw) + dz * Math.sin(cam.yaw);
        if (Math.abs(side) > dist * 0.08) v.flipTarget = side >= 0 ? 1 : -1;
      }
      const movingNow = !v.leaving && v.walking && dist > 0.05;
      const ampTarget = movingNow ? 1 : 0;
      v.stepAmp += (ampTarget - v.stepAmp) * Math.min(1, dt * (movingNow ? 9 : 6));
      if (v.stepAmp < 0.002) v.stepAmp = 0;
      if (movingNow) v.hopPhase += dt * CHAR_STEP_RATE;
      v.flip += (v.flipTarget - v.flip) * Math.min(1, dt * 16);
      const gy = groundYAt(v.x, v.z);
      v.y += (gy - v.y) * Math.min(1, dt * 10);
    }
    /* 2) 인스턴스 기록(가까운 최대 12명) */
    let n = 0;
    for (const { v } of chosen) {
      if (v.alpha <= 0.01) continue;
      const i = n++;
      visitMesh.aPos[i * 3] = v.x; visitMesh.aPos[i * 3 + 1] = v.y + 0.02; visitMesh.aPos[i * 3 + 2] = v.z;
      visitMesh.aScale[i * 2] = CHAR_H * CHAR_ASPECT; visitMesh.aScale[i * 2 + 1] = CHAR_H;
      visitMesh.aVariant[i] = v.variant;
      visitMesh.aFlip[i] = Math.abs(v.flip) < 0.25 ? (v.flip < 0 ? -0.25 : 0.25) : v.flip;
      visitMesh.aHop[i] = anim ? Math.abs(Math.sin(v.hopPhase)) * CHAR_HOP_H * v.stepAmp : 0;
      visitMesh.aTilt[i] = anim ? (Math.sin(v.hopPhase) * 1.1 + v.flipTarget * 0.45) * CHAR_TILT * v.stepAmp : 0;
      visitMesh.aBreath[i] = anim ? Math.sin(t * CHAR_BREATH_RATE + v.phase) * (1 - v.stepAmp) : 0;
      visitMesh.aAlpha[i] = v.alpha;
    }
    if (visitMesh.count !== n || n > 0) {
      visitMesh.count = n; visitMesh.geo.instanceCount = n; visitMesh.mesh.visible = n > 0;
      visitMesh.nPos.needsUpdate = true; visitMesh.nScale.needsUpdate = true; visitMesh.nVariant.needsUpdate = true; visitMesh.nFlip.needsUpdate = true;
      visitMesh.nHop.needsUpdate = true; visitMesh.nTilt.needsUpdate = true; visitMesh.nBreath.needsUpdate = true; visitMesh.nAlpha.needsUpdate = true;
    }
    visitMesh.mat.uniforms.uCam.value.copy(camera.position);
    /* 3) 머리 위 이름표 — 위치·겹침 배치는 layoutLabels 가 우선순위에 따라 처리합니다(여기선 원하는 상태만 계산) */
    const { w: vw, h: vh } = viewportSize();
    const band = safeBand();
    for (const v of remoteVisitors.values()) {
      const el = v.tagEl; if (!el) continue;
      v.tagDes = null;
      if (v.alpha > 0.02 && !v.leaving && !cardOpen) {
        const s = toScreen(v.x, v.y + CHAR_H + 0.16, v.z);
        if (s && s.x > -80 && s.x < vw + 80 && s.y > -40 && s.y < vh + 40) {
          const cd = Math.hypot(v.x - camera.position.x, v.z - camera.position.z);
          const a = v.alpha * (1 - smooth(28, 40, cd)) * hudFade(s.y, band);
          const hw = el._w / 2 + 6;
          const sx = clamp(s.x, hw, Math.max(hw, vw - hw));
          const sy = clamp(s.y, band.top + el._h + 2, Math.max(band.top + el._h + 2, band.bottom - 6));
          if (a > 0.01) v.tagDes = { a, x: sx, y: sy, dist: cd };
        }
      }
    }
  }
  function updateTogetherFootprints(t, dt, now) {
    if (!foot.disabled && active && !foot.loading && !foot.injected && Date.now() - foot.fetchedAt >= FOOT_REFRESH_MS) void fetchFootprints(currentSector, false);
    const px = player.x, pz = player.z;
    const near = [];
    for (const c of foot.cells) {
      const d = Math.hypot(c.x - px, c.z - pz);
      if (d <= FOOT_DRAW_MAX_DIST) near.push({ c, d });
    }
    near.sort((a, b) => a.d - b.d);
    const shown = near.slice(0, FOOT_MAX_CELLS);
    let n = 0;
    for (const { c, d } of shown) {
      const i = n++;
      const fade = (1 - smooth(FOOT_FADE_FROM, FOOT_DRAW_MAX_DIST, d)) * c.weight;
      footPool.aPos[i * 3] = c.x; footPool.aPos[i * 3 + 1] = c.y + 0.2; footPool.aPos[i * 3 + 2] = c.z;
      const sc = 2.8 + ((hashString(c.key) % 100) / 100) * 0.5;
      footPool.aScale[i * 2] = sc; footPool.aScale[i * 2 + 1] = sc;
      footPool.aAlpha[i] = 0.8 * fade;
      footPool.aPhase[i] = (hashString(c.key) % 628) / 100;
    }
    if (footPool.count !== n || n > 0) {
      footPool.count = n; footPool.geo.instanceCount = n; footPool.mesh.visible = n > 0;
      footPool.nPos.needsUpdate = true; footPool.nScale.needsUpdate = true; footPool.nAlpha.needsUpdate = true; footPool.nPhase.needsUpdate = true;
    }
    footPool.mat.uniforms.uTime.value = reducedMotion ? 0 : t;
    /* 가장 가까운 흔적 칸에만 「누군가 …」 문구 — 실제 배치는 layoutLabels(캐릭터 머리·다른 라벨 회피)가 맡습니다. */
    const { w: vw, h: vh } = viewportSize();
    const band = safeBand();
    footState.desired = null;
    if (near.length && near[0].d <= FOOT_NEAR) {
      const pick = near[0];
      const s = toScreen(pick.c.x, pick.c.y + 0.95, pick.c.z);
      if (s && s.x > -60 && s.x < vw + 60 && s.y > -30 && s.y < vh + 30) {
        const text = footprintBucketText(pick.c.t, Date.now());
        const a = smooth(FOOT_NEAR, FOOT_FULL, pick.d) * hudFade(s.y, band) * (cardOpen ? 0 : 1);
        if (a > 0.01) {
          const w = Math.max(150, 29 + Math.ceil(text.length * 12) + 24);
          const hw = w / 2 + 6;
          const sx = clamp(s.x, hw, Math.max(hw, vw - hw));
          const sy = clamp(s.y, band.top + 34, Math.max(band.top + 34, band.bottom - 8));
          footState.desired = { a, sx, sy, text };
        }
      }
    }
  }
  function updateTogether(t, dt) {
    const now = perfNow();
    updateTogetherSender(now);
    updateTogetherVisitors(t, dt, now);
    updateTogetherFootprints(t, dt, now);
    updateFootprintRecorder(now);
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
        uMap: { value: speciesTextureFor(tree.tree_species) || treeTextures[tree.tree_stage] },
        uTime: { value: 0 }, uCam: { value: camera.position }, uWind: { value: 1.0 },
        uBreezeT: { value: 0 }, uBreezePeriod: { value: BREEZE_PERIOD }, uBreezeAmp: { value: BREEZE_AMP },
        uBreezeLag: { value: new THREE.Vector2(BREEZE_LAG_X, BREEZE_LAG_Z) },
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

  function normalizeTreeSpecies(v) {
    const s = String(v || "").trim();
    return (s === "classic" || s === "cherry_b" || s === "maple_b" || s === "pine_b" || s === "willow_b") ? s : "classic";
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
      tree_species: normalizeTreeSpecies(row.tree_species),   // 수종(2026-12-28): 실제 사람 나무 빌보드 텍스처 분기에 사용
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
      const spriteEl = el.querySelector(".world-tree-sprite");
      const src = spriteEl?.getAttribute("src") || spriteEl?.dataset?.spriteSrc || "";
      const m = src.match(/tree_stage(\d{2})\.webp/);
      const daysEl = el.querySelector(".world-tree-tag small");
      const days = Number((daysEl?.textContent || "").replace(/[^0-9]/g, "")) || 0;
      const cheerEl = el.querySelector("[data-tree-cheer]");
      const cheer = Number((cheerEl?.textContent || "").replace(/[^0-9]/g, "")) || 0;
      out.push({
        user_id: String(el.dataset.userId || ""), garden_name: name,
        tree_stage: m ? Number(m[1]) : 1, record_days: days, trait_key: el.dataset.trait || "sparkling_fruit",
        tree_species: normalizeTreeSpecies(el.dataset.treeSpecies),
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
      if (!decoPools[s]) decoPools[s] = makeBillPool(treeTextures[s], { name: "deco_" + s, alphaTest: 0.17, shadeBottom: 0.74, shadeTop: 0.985, renderOrder: 4, breeze: true });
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
    const prevSector = currentSector;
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
      const species = normalizeTreeSpecies(row.tree_species);
      if (SPECIES_TEX[species]) ensureSpeciesTexture(species);
      const meta = TREE_META[stage];
      const h = heightForStage(stage);
      const w = h * (SPECIES_TEX[species] ? SPECIES_TEX[species].aspect : meta[0] / meta[1]);
      const y = a.h;
      const tree = { ...row, tree_stage: stage, tree_species: species, x: a.x, z: a.z, y, h, w, slotKey: row.local_key, phase: hashString(row.user_id) % 628 / 100, bounce: 0, bv: 0, fade: 1, fadeTarget: 1 };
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
    onSectorBuiltTogether(sector, prevSector);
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

  /* ============================================================
     6.6 3인칭 숲 여행자 — 걸을 수 있는 땅 · 징검다리 경로 · 상태
     ============================================================ */
  function wrapAngle(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }
  /* 징검다리(STONES) 중심선: 첫 돌 → 마지막 돌 */
  const bridgeLine = (function () {
    const a = STONES[0], b = STONES[STONES.length - 1];
    const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz) || 1;
    const ux = dx / len, uz = dz / len;
    return {
      ax: a.x, az: a.z, ux, uz, len,
      bankA: { x: a.x - ux * BRIDGE_EXT, z: a.z - uz * BRIDGE_EXT },
      bankB: { x: b.x + ux * BRIDGE_EXT, z: b.z + uz * BRIDGE_EXT },
    };
  })();
  function onBridge(x, z) {
    const px = x - bridgeLine.ax, pz = z - bridgeLine.az;
    const s = px * bridgeLine.ux + pz * bridgeLine.uz;
    const perp = Math.abs(px * bridgeLine.uz - pz * bridgeLine.ux);
    return s >= -0.5 && s <= bridgeLine.len + 0.5 && perp <= BRIDGE_HALF;
  }
  function inBounds(x, z) { return x >= WALK_BOUND.xMin && x <= WALK_BOUND.xMax && z >= WALK_BOUND.zMin && z <= WALK_BOUND.zMax; }
  function walkableAt(x, z) {
    if (!inBounds(x, z)) return false;
    if (distRiver(x, z) < RIVER_WADE) return onBridge(x, z);      // 물 위는 징검다리 위만
    return getTerrainHeight(x, z) > WATER_Y + 0.02;
  }
  function groundYAt(x, z) {
    /* 징검다리 위는 돌 꼭대기(수면+0.74m)에 발을 렸음 */
    if (distRiver(x, z) < RIVER_WADE && onBridge(x, z)) return Math.max(getTerrainHeight(x, z), WATER_Y + 0.74);
    return Math.max(getTerrainHeight(x, z), WATER_FLOOR);
  }
  /* 탭한 좌표가 물·경계 밖이면 가장 가까운 걸을 수 있는 육지(강변)로 클램프 */
  function resolveWalkTarget(x, z) {
    const tx = clamp(x, WALK_BOUND.xMin, WALK_BOUND.xMax), tz = clamp(z, WALK_BOUND.zMin, WALK_BOUND.zMax);
    if (walkableAt(tx, tz)) return { x: tx, z: tz, clamped: tx !== x || tz !== z };
    let best = null, bd = 1e9;
    for (let r = 0.5; r <= 14; r += 0.5) {
      for (let k = 0; k < 32; k++) {
        const a = k / 32 * TWO_PI, px = tx + Math.cos(a) * r, pz = tz + Math.sin(a) * r;
        if (!walkableAt(px, pz)) continue;
        const d = Math.hypot(px - x, pz - z);
        if (d < bd) { bd = d; best = { x: px, z: pz }; }
      }
      if (best) break;
    }
    return best ? { x: best.x, z: best.z, clamped: true } : { x: tx, z: tz, clamped: true };
  }
  function segmentCrossesWater(ax, az, bx, bz) {
    const d = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(d / 0.5));
    for (let i = 1; i < n; i++) {
      const f = i / n;
      if (!walkableAt(lerp(ax, bx, f), lerp(az, bz, f))) return true;
    }
    return false;
  }
  /* 직선이 개울을 가로지르면 징검다리 입구 → 건너편 → 목적지 로 우회 */
  function planRoute(fromX, fromZ, toX, toZ) {
    if (!segmentCrossesWater(fromX, fromZ, toX, toZ)) return [{ x: toX, z: toZ }];
    const A = bridgeLine.bankA, B = bridgeLine.bankB;
    const da = Math.hypot(A.x - fromX, A.z - fromZ), db = Math.hypot(B.x - fromX, B.z - fromZ);
    const entry = da <= db ? A : B, exit = da <= db ? B : A;
    if (segmentCrossesWater(fromX, fromZ, entry.x, entry.z)) return [{ x: entry.x, z: entry.z }];
    if (segmentCrossesWater(exit.x, exit.z, toX, toZ)) return [{ x: entry.x, z: entry.z }, { x: exit.x, z: exit.z }];
    return [{ x: entry.x, z: entry.z }, { x: exit.x, z: exit.z }, { x: toX, z: toZ }];
  }
  /* 여행자 상태: 시작은 오솔길 시작점(돌길 뜰) */
  const player = (function () {
    const s0 = sampleWalk(0);
    return { x: s0.x, z: s0.z, y: groundYAt(s0.x, s0.z), yaw: Math.atan2(s0.fx, s0.fz),
      route: [], dest: null, moving: false, dashing: false, speed: 0, arrive: null,
      walkPhase: 0, stepAmp: 0, flip: 1, flipTarget: 1, movingX: 0, movingZ: 0 };
  })();
  function placePlayerAt(x, z, yaw) {
    player.x = x; player.z = z; player.y = groundYAt(x, z);
    if (typeof yaw === "number") player.yaw = yaw;
    player.route.length = 0; player.dest = null; player.moving = false; player.dashing = false;
    player.arrive = null; player.stepAmp = 0; player.walkPhase = 0;
  }
  function setPlayerRoute(route, opts = {}) {
    player.route = route.map((p) => ({ x: p.x, z: p.z }));
    player.dest = player.route.length ? player.route[player.route.length - 1] : null;
    player.dashing = !!opts.dash;
    player.speed = opts.dash ? CHAR_DASH_SPEED : CHAR_WALK_SPEED;
    player.arrive = opts.arrive || null;
    player.moving = player.route.length > 0;
    if (opts.ring !== false && player.dest) showDestRing(player.dest.x, player.dest.z);
  }
  function walkToPoint(x, z, opts = {}) {
    const target = resolveWalkTarget(x, z);
    setPlayerRoute(planRoute(player.x, player.z, target.x, target.z), opts);
    return target;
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
     3인칭 추적 카메라: cam.yaw(방위각)·pitch·zoom 목표를 부드럽게 추종하고
     카메라 위치·시선은 캐릭터를 따라 댐핑(lerp)합니다. 드래그는 시점만 회전(탭과 9px 로 구분).
     ============================================================ */
  const cam = { yaw: 0, pitch: CAM_PITCH_THIRD, zoom: 1, x: 0, y: 0, z: 0, lx: 0, ly: 0, lz: 0 };
  const camT = { yaw: 0, pitch: CAM_PITCH_THIRD, zoom: 1 };
  let camSnapped = false;
  let lastCamManualAt = -1e9;   // 마지막으로 사용자가 드래그·키보드로 시선을 돌린 시각(ms)
  let backAlignActive = false;  // 뒤로 걷기 자동 정렬 진행 중(히스테리시스: 110°에서 시작 → 18°에서 종료)
  let zoneSyncKey = "";      // 걷는 위치와 구역 버튼 하이라이트 동기화용
  let focusFrame = 0;        // 카드 열림 시 대상 나무를 화면 왼쪽/위로 비켜 두는 프레이밍 가중치(0..1)
  let cardOpen = false;
  let dragging = false, dragMoved = 0, dragAccX = 0, dragAccY = 0, downTime = 0, panOrbit = false, lastMoveAt = 0;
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
    if (seasonFx) seasonFx.mat.uniforms.uPR.value = Math.min(window.devicePixelRatio || 1, dprCap);
  }
  function narrowInfo() {
    const aspect = camera.aspect || 1.6;
    const narrow = aspect < 0.95 ? Math.min(1.45, Math.pow(0.95 / aspect, 0.55)) : 1;
    const fov = aspect < 0.95 ? Math.min(70, 48 + (0.95 - aspect) * 38) : 50;
    return { narrow, fov, aspect };
  }
  const _dir = new THREE.Vector3(), _right = new THREE.Vector3(), _camUp = new THREE.Vector3(), _look = new THREE.Vector3();
  const _camDes = { x: 0, y: 0, z: 0, lx: 0, ly: 0, lz: 0 };
  function cameraDesired(out) {
    const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    _dir.set(Math.sin(cam.yaw) * cp, sp, Math.cos(cam.yaw) * cp);
    const dist = CAM_DIST / cam.zoom;
    const fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw);
    /* 시선 기준점: 캐릭터 위 + 진행 방향으로 살짝 앞 — 캐릭터는 화면 중앙 아래, 앞쪽 숲이 시원하게 펼쳐짐 */
    const lx = player.x + fx * CAM_AHEAD, ly = player.y + CAM_LOOK_H, lz = player.z + fz * CAM_AHEAD;
    out.lx = lx; out.ly = ly; out.lz = lz;
    let px = lx - _dir.x * dist, py = ly - _dir.y * dist, pz = lz - _dir.z * dist;
    const gy = Math.max(getTerrainHeight(px, pz), WATER_Y);
    if (py < gy + CAM_MIN_CLEAR) py = gy + CAM_MIN_CLEAR;   // 언덕에 카메라가 파고들지 않게
    out.x = px; out.y = py; out.z = pz;
  }
  function snapCam() {
    cameraDesired(_camDes);
    cam.x = _camDes.x; cam.y = _camDes.y; cam.z = _camDes.z;
    cam.lx = _camDes.lx; cam.ly = _camDes.ly; cam.lz = _camDes.lz;
    camSnapped = true;
  }
  function applyCamera() {
    const { fov: baseFov, aspect } = narrowInfo();
    const fov = clamp(baseFov, 30, 72);
    if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
    camera.position.set(cam.x, cam.y, cam.z);
    _look.set(cam.lx, cam.ly, cam.lz);
    const cp = Math.cos(cam.pitch);
    _dir.set(Math.sin(cam.yaw) * cp, Math.sin(cam.pitch), Math.cos(cam.yaw) * cp);
    /* 카드가 열려 있으면 대상 나무가 카드에 가리지 않게 시선을 살짝 비켜 둡니다(2D openVisitCard 와 같은 결). */
    let shiftA = 0, shiftB = 0;
    if (focusFrame > 0.001) {
      const dist = Math.hypot(cam.lx - cam.x, cam.ly - cam.y, cam.lz - cam.z) || 1;
      const visH = 2 * dist * Math.tan(fov * PI / 360);
      const visW = visH * aspect;
      if (aspect >= 0.95) shiftA = 0.15 * visW * focusFrame;       // 넓은 화면: 나무를 왼쪽으로
      else shiftB = -0.17 * visH * focusFrame;                     // 좁은 화면: 나무를 위쪽으로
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
  function playerPathT() { return nearestWalkT(player.x, player.z); }

  /* ---- 여행자 이동 · 아장아장 애니메이션 (매 프레임) ---- */
  function updatePlayer(dt, t) {
    const x0 = player.x, z0 = player.z;
    let moved = 0;
    if (player.moving && player.route.length) {
      let remain = player.speed * dt, guard = 0;
      while (remain > 0 && player.route.length && guard < 8) {
        guard += 1;
        const wp = player.route[0];
        const dx = wp.x - player.x, dz = wp.z - player.z, d = Math.hypot(dx, dz);
        if (d <= remain + 1e-6) { player.x = wp.x; player.z = wp.z; remain -= d; player.route.shift(); }
        else { player.x += dx / d * remain; player.z += dz / d * remain; remain = 0; }
      }
      moved = Math.hypot(player.x - x0, player.z - z0);
      if (!player.route.length) {
        player.moving = false; player.dashing = false;
        const cb = player.arrive; player.arrive = null;
        if (cb) { try { cb(); } catch (e) { /* ignore */ } }
      }
    }
    /* 몸 방향: 실제 이동 방향을 향해 부드럽게 회전 */
    if (moved > 1e-4) {
      const hx = player.x - x0, hz = player.z - z0;
      const targetYaw = Math.atan2(hx, hz);
      player.yaw = wrapAngle(player.yaw + wrapAngle(targetYaw - player.yaw) * (1 - Math.exp(-dt * CHAR_TURN_RATE)));
      /* 화면 기준 좌우 반전: 이동 방향을 카메라 오른쪽 벡터(−cos yaw, sin yaw)에 투영 */
      const side = -hx * Math.cos(cam.yaw) + hz * Math.sin(cam.yaw);
      if (Math.abs(side) > moved * 0.08) player.flipTarget = side >= 0 ? 1 : -1;
      /* 뒤로 걷기: 진행 방향이 시선과 110° 넘게 벌어지면(정면 반대쪽으로 걸음) 시선을 아주 천천히
         진행 방향으로 돌려, 캐릭터가 화면 속으로 거꾸로 걸어오는 어색함을 줄입니다.
         · 한 번 시작하면 시선이 진행 방향과 18° 안으로 들어올 때까지 이어서 따라갑니다(천천히, 최대 ≈46°/s).
         · 드래그·키보드로 시선을 돌린 직후 2초 동안은 자동 정렬을 쉬고, 구역 빠른 이동(dashing)에는 쓰지 않습니다. */
      if (!player.dashing) {
        const diff = wrapAngle(targetYaw - camT.yaw);
        const absDiff = Math.abs(diff);
        if (!backAlignActive && absDiff > CAM_BACK_ALIGN_START) backAlignActive = true;
        if (backAlignActive) {
          if (absDiff <= CAM_BACK_ALIGN_STOP) backAlignActive = false;
          else if (perfNow() - lastCamManualAt > CAM_BACK_ALIGN_PAUSE_MS) {
            const step = Math.min(absDiff, CAM_BACK_ALIGN_RATE * clamp(absDiff, 0.15, 1) * dt);
            camT.yaw = wrapAngle(camT.yaw + Math.sign(diff) * step);
          }
        }
      }
    } else if (backAlignActive) {
      backAlignActive = false;   // 걸음을 멈추면 자동 정렬도 멈춥니다
    }
    player.flip += (player.flipTarget - player.flip) * Math.min(1, dt * 16);
    const movingNow = moved > 1e-4;
    const speedNow = dt > 0 ? moved / dt : 0;
    const ampTarget = movingNow ? clamp(speedNow / (player.dashing ? CHAR_DASH_SPEED * 0.6 : CHAR_WALK_SPEED * 0.55), 0.3, 1) : 0;
    player.stepAmp += (ampTarget - player.stepAmp) * Math.min(1, dt * (movingNow ? 10 : 7));
    if (player.stepAmp < 0.002) player.stepAmp = 0;
    if (movingNow) player.walkPhase += dt * CHAR_STEP_RATE * (player.dashing ? 1.7 : clamp(speedNow / CHAR_WALK_SPEED, 0.6, 1.25));
    /* 지면 높이 추종(징검다리는 수면 위 최저 높이) */
    const gy = groundYAt(player.x, player.z);
    player.y += (gy - player.y) * Math.min(1, dt * 12);
  }
  function updateCharacter(t) {
    charMat.uniforms.uTime.value = t;
    charMat.uniforms.uCam.value.copy(camera.position);
    charMat.uniforms.uPos.value.set(player.x, player.y + 0.02, player.z);
    charMat.uniforms.uScale.value.set(CHAR_H * CHAR_ASPECT, CHAR_H);
    charMat.uniforms.uFlip.value = Math.abs(player.flip) < 0.25 ? (player.flip < 0 ? -0.25 : 0.25) : player.flip;
    const anim = reducedMotion ? 0 : 1;
    charMat.uniforms.uHop.value = anim ? Math.abs(Math.sin(player.walkPhase)) * CHAR_HOP_H * player.stepAmp : 0;
    charMat.uniforms.uTilt.value = anim ? (Math.sin(player.walkPhase) * 1.1 + player.flipTarget * 0.45) * CHAR_TILT * player.stepAmp : 0;
    charMat.uniforms.uBreath.value = anim ? Math.sin(t * CHAR_BREATH_RATE) * (1 - player.stepAmp) : 0;
    /* 발밑 그림자 + 은은한 발밑 빛무리 (지면 기울기에 맞춰 누워 경사면에 묻히지 않게) */
    const gy = groundYAt(player.x, player.z);
    terrainNormal(player.x, player.z, _n);
    charGround.quaternion.setFromUnitVectors(_up, _n);
    charGround.position.set(player.x, gy + 0.085, player.z);
    const sc = CHAR_SHADOW_SIZE * (anim ? 1 + Math.sin(t * 1.7) * 0.025 : 1);
    charGround.scale.set(sc, 1, sc);
    charGroundMat.opacity = reducedMotion ? 0.9 : 0.86 + 0.14 * Math.sin(t * 1.9);
  }

  function resetWalk() {
    const s = sampleWalk(0);
    placePlayerAt(s.x, s.z, Math.atan2(s.fx, s.fz));
    camT.yaw = Math.atan2(s.fx, s.fz); camT.pitch = CAM_PITCH_THIRD; camT.zoom = 1;
    cam.yaw = camT.yaw; cam.pitch = camT.pitch; cam.zoom = camT.zoom;
    focusTree = null; focusFrame = 0; zoneSyncKey = "";
    snapCam();
  }
  function releaseFocus() { focusTree = null; camT.pitch = CAM_PITCH_THIRD; }
  function treePitchFor(tree) {
    return clamp(CAM_PITCH_THIRD + clamp((tree.h - 2.6) * 0.035, -0.04, 0.11), CAM_PITCH_MIN, CAM_PITCH_MAX);
  }
  function treeStandPoint(tree) {
    /* 나무 앞(현재 캐릭터 쪽) 적정 거리 — 캐릭터 뒤 카메라가 나무를 바라보는 구도 */
    let dx = player.x - tree.x, dz = player.z - tree.z, l = Math.hypot(dx, dz);
    if (l < 0.3) { dx = -Math.sin(cam.yaw); dz = -Math.cos(cam.yaw); l = 1; }
    return resolveWalkTarget(tree.x + dx / l * TREE_STAND_DIST, tree.z + dz / l * TREE_STAND_DIST);
  }
  function focusOnTree(tree, instant) {
    focusTree = tree;
    const sp = treeStandPoint(tree);
    const yawToTree = Math.atan2(tree.x - sp.x, tree.z - sp.z);
    focusFrame = cardOpen ? 1 : 0;
    if (instant) {
      placePlayerAt(sp.x, sp.z, yawToTree);
      camT.yaw = yawToTree; camT.pitch = treePitchFor(tree);
      cam.yaw = camT.yaw; cam.pitch = camT.pitch; focusFrame = cardOpen ? 1 : 0;
      snapCam();
    } else {
      setPlayerRoute(planRoute(player.x, player.z, sp.x, sp.z), { ring: false });
      camT.yaw = yawToTree; camT.pitch = treePitchFor(tree);
    }
    zoneSyncKey = "";
  }
  function snapToZone(zoneKey, instant) {
    const z = ZONE_WALK[zoneKey];
    if (!z) return false;
    focusTree = null;
    const s = sampleWalk(z.t);
    const yaw = headingAt(z.t) + (z.yaw || 0);
    if (instant) {
      placePlayerAt(s.x, s.z, yaw);
      camT.yaw = yaw; camT.pitch = CAM_PITCH_THIRD;
      cam.yaw = camT.yaw; cam.pitch = camT.pitch; cam.zoom = camT.zoom;
      snapCam();
    } else {
      const target = resolveWalkTarget(s.x, s.z);
      setPlayerRoute(planRoute(player.x, player.z, target.x, target.z), { dash: true });
      camT.yaw = yaw; camT.pitch = CAM_PITCH_THIRD;
    }
    zoneSyncKey = zoneKey;
    return true;
  }
  function clampCamTarget() {
    camT.yaw = wrapAngle(camT.yaw);
    camT.pitch = clamp(camT.pitch, CAM_PITCH_MIN, CAM_PITCH_MAX);
    camT.zoom = clamp(camT.zoom, ZOOM_MIN, ZOOM_MAX);
  }

  /* ---- Picking ---- */
  const ALPHA_MASKS = {};
  function alphaAt(key, u, v) {
    let mk = ALPHA_MASKS[key];
    if (!mk) {
      const spKey = typeof key === "string" && key.startsWith("sp:") ? key.slice(3) : "";
      const img = (spKey ? speciesTextures[spKey]?.image : treeTextures[key]?.image), S = 64;
      const c = document.createElement("canvas"); c.width = c.height = S; const g = c.getContext("2d");
      if (img && img.width) g.drawImage(img, 0, 0, S, S);
      const d = g.getImageData(0, 0, S, S).data, m = new Uint8Array(S * S);
      for (let i = 0; i < S * S; i++) m[i] = d[i * 4 + 3];
      mk = ALPHA_MASKS[key] = { m, S };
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
      if (uu > 0.03 && uu < 0.97 && vv > 0.02 && vv < 0.99 && alphaAt(tr.tree_species !== "classic" && speciesTexReady[tr.tree_species] ? "sp:" + tr.tree_species : tr.tree_stage, uu, vv) > 32) { best = { kind: "tree", tree: tr }; bestT = t; }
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
  /* 땅(지면) 탭: 화면 광선을 지형 높이와 대조하며 내려가 처음 만나는 지면 좌표(물 위면 수면 아래 지형) */
  function groundPick(clientX, clientY) {
    const { w, h } = viewportSize();
    const r = canvas.getBoundingClientRect();
    const px = clientX - r.left, py = clientY - r.top;
    _ndc.set((px / w) * 2 - 1, -(py / h) * 2 + 1);
    _ray.setFromCamera(_ndc, camera);
    const o = _ray.ray.origin, d = _ray.ray.direction;
    if (d.y > -0.015) return null;   // 하늘·수평선 쪽 광선은 지면과 만나지 않음
    let prev = 0.6;
    let prevDiff = (o.y + d.y * prev) - getTerrainHeight(o.x + d.x * prev, o.z + d.z * prev);
    for (let dist = 1.1; dist <= 75; dist += 0.55) {
      const x = o.x + d.x * dist, y = o.y + d.y * dist, z = o.z + d.z * dist;
      const diff = y - getTerrainHeight(x, z);
      if (diff <= 0 && prevDiff > 0) {
        let a = prev, b = dist;
        for (let i = 0; i < 10; i++) {
          const m = (a + b) * 0.5;
          const mm = (o.y + d.y * m) - getTerrainHeight(o.x + d.x * m, o.z + d.z * m);
          if (mm > 0) a = m; else b = m;
        }
        const th = (a + b) * 0.5, hx = o.x + d.x * th, hz = o.z + d.z * th;
        return { x: hx, y: getTerrainHeight(hx, hz), z: hz };
      }
      prev = dist; prevDiff = diff;
    }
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
  function yawPerPx() { return YAW_LIMIT / Math.max(220, YAW_DRAG_FRAC * viewportSize().w); }   // 화면 폭의 80% 드래그 = ±90° (기존 어지러움 완화 값 유지)
  function onPointerDown(e) {
    e.stopPropagation();
    if (e.pointerType === "mouse" && e.button !== 0 && e.button !== 2) return;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      dragMoved = 0; dragAccX = 0; dragAccY = 0; downTime = performance.now(); lastMoveAt = downTime; dragging = true; panOrbit = (e.button === 2) || e.shiftKey;
      canvas.classList.add("is-dragging");
    } else if (pointers.size === 2) {
      const p = [...pointers.values()]; pinchDist = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
      dragging = false;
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
      if (pinchDist > 0 && d > 1) camT.zoom = clamp(camT.zoom * d / pinchDist, ZOOM_MIN, ZOOM_MAX);   // 두 손가락 벌리면 줌인(카메라 거리)
      pinchDist = d; dragMoved += Math.abs(dx) + Math.abs(dy);
      return;
    }
    if (!dragging) return;
    dragMoved += Math.abs(dx) + Math.abs(dy);
    /* 탭과 드래그 구분(9px): 아주 작은 흔들림은 시점을 건드리지 않아 탭 이동이 안정적 */
    if (dragMoved < TAP_MOVE_PX) { dragAccX += dx; dragAccY += dy; return; }
    if (focusTree) { focusTree = null; camT.pitch = CAM_PITCH_THIRD; }   // 직접 움직이면 선택 나무 고정만 풀림(카드는 그대로)
    const mx = dx + dragAccX, my = dy + dragAccY; dragAccX = 0; dragAccY = 0;
    if (panOrbit) {
      /* 우클릭/Shift: 시선만 좌우로 */
      camT.yaw = wrapAngle(camT.yaw - mx * yawPerPx());
      lastCamManualAt = perfNow();
      clampCamTarget();
      return;
    }
    /* 좌/우 드래그: 캐릭터 둘레로 시점만 부드럽게 회전(손을 떼면 그 자리에 머묾 — 튕김 없음) */
    camT.yaw = wrapAngle(camT.yaw - mx * yawPerPx());
    lastCamManualAt = perfNow();
    /* 위/아래 드래그: 시선 기울기 미세 조절 */
    camT.pitch = clamp(camT.pitch - my * PITCH_PER_PX, CAM_PITCH_MIN, CAM_PITCH_MAX);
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
      if (wasDragging && wasSingle && dragMoved < TAP_MOVE_PX && performance.now() - downTime < 650) {
        handleTap(e.clientX, e.clientY);
      }
    }
  }
  function handleTap(clientX, clientY) {
    /* 온기 칩을 탭하면 그 나무의 관찰 카드를 엽니다 — 그 외에는 나무/빈 자리 픽, 아니면 땅 탭 이동 */
    const chipTree = chipTapAt(clientX, clientY);
    if (chipTree) { tapTree(chipTree); return; }
    const hit = pickAt(clientX, clientY);
    if (hit && hit.kind === "tree") { tapTree(hit.tree); return; }
    if (hit && hit.kind === "slot") { tapSlot(hit.slot); return; }
    /* 장식 나무·그 외 — 그 뒤의 땅 좌표로 걸어갑니다(장식 나무 자체는 반응 없음) */
    const g = groundPick(clientX, clientY);
    if (g) walkToPoint(g.x, g.z);
  }
  function tapSlot(s) {
    const m = slotMarkers.find((x) => x.slotId === s.slotId);
    if (m) { m.pulse = T; }
    let dx = player.x - s.x, dz = player.z - s.z, l = Math.hypot(dx, dz);
    if (l < 0.3) { dx = -Math.sin(cam.yaw); dz = -Math.cos(cam.yaw); l = 1; }
    const sp = resolveWalkTarget(s.x + dx / l * SLOT_STAND_DIST, s.z + dz / l * SLOT_STAND_DIST);
    setPlayerRoute(planRoute(player.x, player.z, sp.x, sp.z), { ring: true });
    clickSlotVia2D(s.slotId);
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
      /* 트랙패드 핀치 → 카메라 거리 줌 */
      camT.zoom = clamp(camT.zoom * Math.exp(-e.deltaY * 0.01), ZOOM_MIN, ZOOM_MAX);
      clampCamTarget();
      return;
    }
    if (focusTree) { focusTree = null; camT.pitch = CAM_PITCH_THIRD; }
    /* 휠: 캐릭터와 카메라 거리 조절(위로 굴리면 가까이) */
    camT.zoom = clamp(camT.zoom * Math.exp(-e.deltaY * 0.0012), ZOOM_MIN, ZOOM_MAX);
    clampCamTarget();
  }
  function onContextMenu(e) { e.preventDefault(); e.stopPropagation(); }
  function onKeyDown(e) {
    if (!active || !isOpen()) return;
    const tag = (e.target && e.target.tagName) || "";
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(tag) || (e.target && e.target.isContentEditable)) return;
    const k = e.key;
    const fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw);
    if (k === "w" || k === "W" || k === "ArrowUp") { if (focusTree) { focusTree = null; camT.pitch = CAM_PITCH_THIRD; } walkToPoint(player.x + fx * 2.4, player.z + fz * 2.4); }
    else if (k === "s" || k === "S" || k === "ArrowDown") { if (focusTree) { focusTree = null; camT.pitch = CAM_PITCH_THIRD; } walkToPoint(player.x - fx * 2.4, player.z - fz * 2.4); }
    else if (k === "a" || k === "A" || k === "ArrowLeft") { camT.yaw = wrapAngle(camT.yaw + 0.11); lastCamManualAt = perfNow(); clampCamTarget(); }
    else if (k === "d" || k === "D" || k === "ArrowRight") { camT.yaw = wrapAngle(camT.yaw - 0.11); lastCamManualAt = perfNow(); clampCamTarget(); }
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
        /* 카메라 바로 앞을 스치거나, 카메라–여행자 시선을 가로막는 나무만 옅게(캐릭터가 나무 뒤로 숨지 않게) */
        let want = 1;
        const dc = Math.hypot(camera.position.x - t.x, camera.position.z - t.z);
        if (dc < 2.4) want = smooth(0.8, 2.4, dc);
        const ax = camera.position.x - player.x, az = camera.position.z - player.z;
        const l2 = ax * ax + az * az || 1;
        const s = ((t.x - player.x) * ax + (t.z - player.z) * az) / l2;      // 0=여행자, 1=카메라
        if (s > 0.06 && s < 0.94) {
          const px = player.x + ax * s, pz = player.z + az * s;
          const d = Math.hypot(t.x - px, t.z - pz), r = Math.max(0.9, t.w * 0.42);
          if (d < r) want = Math.min(want, smooth(r * 0.45, r, d));
        }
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
  const MOOD_NUM_KEYS = ["fogDensity", "sunI", "hemiI", "warmAmt", "godOp", "cloudMul"];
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
    const changed = key !== timeSlot;
    timeSlot = key;
    moodTarget = MOODS[key] || MOODS.day;
    moodAnimating = true;
    updateSeasonFxMode();                  // 여름: 낮 빛가루 ↔ 밤 반딧불
    if (changed) refreshLabelTheme();      // 라벨(캔버스)도 밤 팔레트로 다시 그림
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
    /* 2027-01-01 계절 색조: 시간대 팔레트(cur)를 기준으로 계절 색을 은은하게 섞습니다.
       밤에는 달빛을 해치지 않도록 아주 약하게만 섞습니다. */
    const seasonK = seasonTint ? seasonTint.strength * (timeSlot === "night" ? 0.22 : timeSlot === "sunset" ? 0.68 : 1) : 0;
    const mix = (key, dst) => {
      dst.copy(cur["c_" + key]);
      if (seasonK > 0 && seasonTint[key]) dst.lerp(seasonTint[key], seasonK);
      return dst;
    };
    mix("fog", _seasonMix);
    scene.fog.color.copy(_seasonMix);
    scene.fog.density = cur.fogDensity * (seasonTint ? seasonTint.densityMul : 1);
    renderer.setClearColor(scene.fog.color, 1);
    mix("hemiSky", hemi.color); mix("hemiGround", hemi.groundColor); hemi.intensity = cur.hemiI;
    mix("sun", sun.color); sun.intensity = cur.sunI;
    sun.position.copy(cur.vSunDir).multiplyScalar(45);
    mix("skyTop", skyMat.uniforms.uTop.value); mix("skyMid", skyMat.uniforms.uMid.value); mix("skyHorizon", skyMat.uniforms.uHorizon.value);
    skyMat.uniforms.uFog.value.copy(scene.fog.color);
    skyMat.uniforms.uSunColor.value.copy(sun.color);
    skyMat.uniforms.uSunDir.value.copy(cur.vSunDir);
    skyMat.uniforms.uDusk.value = timeSlot === "sunset" ? 1 : 0;
    skyMat.uniforms.uCloudMul.value = cur.cloudMul;
    ridges.forEach((rm, i) => { rm.uniforms.uTop.value.copy(cur.cRidge[i]); rm.uniforms.uBottom.value.copy(scene.fog.color); rm.uniforms.uMist.value.copy(scene.fog.color); });
    waterUniforms.uDeep.value.copy(cur.c_waterDeep); waterUniforms.uShallow.value.copy(cur.c_waterShallow);
    waterUniforms.uFoamC.value.copy(cur.c_foam); waterUniforms.uSunC.value.copy(cur.c_waterSun);
    waterUniforms.uSunDir.value.copy(cur.vSunDir); waterUniforms.uFogColor.value.copy(scene.fog.color); waterUniforms.uFogDensity.value = scene.fog.density;
    mix("warm", groundUniforms.uWarm.value); groundUniforms.uWarmAmt.value = cur.warmAmt; groundUniforms.uDusk.value = timeSlot === "sunset" ? 1 : 0;
    for (const m of billMaterials) {
      m.uniforms.uTint.value.copy(cur.c_tint); mix("warm", m.uniforms.uWarm.value); m.uniforms.uWarmAmt.value = cur.warmAmt;
      m.uniforms.uFogColor.value.copy(scene.fog.color); m.uniforms.uFogDensity.value = scene.fog.density;
    }
    for (const m of treeMaterials) {
      m.uniforms.uTint.value.copy(cur.c_tint); mix("warm", m.uniforms.uWarm.value); m.uniforms.uWarmAmt.value = cur.warmAmt;
      m.uniforms.uFogColor.value.copy(scene.fog.color); m.uniforms.uFogDensity.value = scene.fog.density;
    }
    charMat.uniforms.uTint.value.copy(cur.c_tint); mix("warm", charMat.uniforms.uWarm.value); charMat.uniforms.uWarmAmt.value = cur.warmAmt;
    charMat.uniforms.uFogColor.value.copy(scene.fog.color); charMat.uniforms.uFogDensity.value = scene.fog.density;
    visitMesh.mat.uniforms.uTint.value.copy(cur.c_tint); mix("warm", visitMesh.mat.uniforms.uWarm.value); visitMesh.mat.uniforms.uWarmAmt.value = cur.warmAmt;
    visitMesh.mat.uniforms.uFogColor.value.copy(scene.fog.color); visitMesh.mat.uniforms.uFogDensity.value = scene.fog.density;
    if (godRayMat) { godRayMat.uniforms.uColor.value.copy(cur.c_god); godRayMat.uniforms.uGodOp.value = cur.godOp; }
    if (pollen) { mix("pollen", pollen.mat.uniforms.uColor.value); pollen.mat.uniforms.uFogColor.value.copy(scene.fog.color); pollen.mat.uniforms.uFogDensity.value = scene.fog.density; }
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
    /* 1) 여행자 이동 · 아장아장 애니메이션 */
    updatePlayer(dt, t);
    /* 2) 3인칭 추적 카메라: 시선 목표(yaw·pitch·zoom) 추종 → 위치·시선을 캐릭터에 맞춰 댐핑 */
    const kRot = 1 - Math.exp(-dt * (focusTree ? 2.8 : CAM_YAW_FOLLOW));
    cam.yaw = wrapAngle(cam.yaw + wrapAngle(camT.yaw - cam.yaw) * kRot);
    cam.pitch += (camT.pitch - cam.pitch) * kRot;
    cam.zoom += (camT.zoom - cam.zoom) * Math.min(1, dt * 10);
    cameraDesired(_camDes);
    if (!camSnapped) {
      cam.x = _camDes.x; cam.y = _camDes.y; cam.z = _camDes.z;
      cam.lx = _camDes.lx; cam.ly = _camDes.ly; cam.lz = _camDes.lz;
      camSnapped = true;
    } else {
      const kPos = 1 - Math.exp(-dt * (focusTree ? 5.0 : CAM_POS_FOLLOW));
      const kLook = 1 - Math.exp(-dt * (focusTree ? 5.5 : CAM_LOOK_FOLLOW));
      cam.x += (_camDes.x - cam.x) * kPos; cam.y += (_camDes.y - cam.y) * kPos; cam.z += (_camDes.z - cam.z) * kPos;
      cam.lx += (_camDes.lx - cam.lx) * kLook; cam.ly += (_camDes.ly - cam.ly) * kLook; cam.lz += (_camDes.lz - cam.lz) * kLook;
    }
    const frameTarget = (focusTree && cardOpen) ? 1 : 0;
    focusFrame += (frameTarget - focusFrame) * Math.min(1, dt * 5.5);
    if (Math.abs(focusFrame - frameTarget) < 0.002) focusFrame = frameTarget;
    applyCamera();
    sky.position.copy(camera.position);
    updateCharacter(t);
    updateDestRing(t);

    waterUniforms.uTime.value = t; waterUniforms.uCam.value.copy(camera.position);
    groundUniforms.uTime.value = t;
    if (pollen) pollen.mat.uniforms.uTime.value = t;
    if (seasonFx) seasonFx.mat.uniforms.uTime.value = reducedMotion ? 0 : t;
    skyMat.uniforms.uTime.value = t;
    for (const k2 in propPools) { const u = propPools[k2].mat.uniforms; u.uTime.value = t; u.uCam.value.copy(camera.position); }
    for (const s in decoPools) { const u = decoPools[s].mat.uniforms; u.uTime.value = t; u.uCam.value.copy(camera.position); }
    /* 모두의 숲 산들바람(A 방식): 장식 나무·사람 나무 빌보드에만 한 방향(+X) 파도 시간을 흘려보냄 */
    const breezeT = reducedMotion ? 0 : t;
    for (const m of billMaterials) { if (m.uniforms.uBreezeT) m.uniforms.uBreezeT.value = breezeT; }
    for (const m of treeMaterials) { m.uniforms.uTime.value = t; m.uniforms.uCam.value.copy(camera.position); if (m.uniforms.uBreezeT) m.uniforms.uBreezeT.value = breezeT; }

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
    updateTogether(t, dt);
    layoutLabels(t, dt);
    /* WebGL 스프라이트 「＋ 빈 자리」:
       · UI 숨기기(감상 모드)에서는 DOM 라벨과 함께 완전히 숨깁니다.
       · 상단 HUD safeBand 위로 라벨 윗부분이 넘어가면(데스크톱에서 HUD 뒤에 걸려 절반 잘림) 부드럽게 감춥니다.
       · 좁은(모바일) 화면에서는 최대 배율을 낮춰 화면 절반을 차지하지 않게 합니다. */
    const markersHidden = isWorldUiHidden();
    const mView = viewportSize(), mBand = safeBand();
    const markerMaxScale = (mobileLike || mView.w < 620) ? 2.2 : 4.6;
    slotMarkers.forEach((m, i) => {
      if (!m.tr) { if (m.sprite.visible) m.sprite.visible = false; return; }
      if (markersHidden) { if (m.sprite.visible) m.sprite.visible = false; return; }
      const bob = reducedMotion ? 0 : Math.sin(t * 1.6 + m.phase) * 0.08;
      const my = m.tr.y + 1.42 + bob;
      m.sprite.position.set(m.tr.x, my, m.tr.z);
      /* 빈 자리 이름표: 가까운 산책 시점에서도 화면에서 적당한 크기가 되도록 거리에 비례해 조절 */
      const sdist = clamp(Math.hypot(m.tr.x - camera.position.x, m.tr.z - camera.position.z), 2.5, 40);
      const sc = clamp(0.19 * sdist, 0.95, markerMaxScale);
      m.sprite.scale.set(sc, sc * 0.44, 1);
      /* 라벨 상단이 HUD 안전 영역 안으로 내려왔는지·화면 옆으로 잘리지 않는지 확인 */
      const pBot = toScreen(m.tr.x, my, m.tr.z), pTop = toScreen(m.tr.x, my + sc * 0.44, m.tr.z);
      let clipA = 1;
      if (!pBot || !pTop) clipA = 0;
      else {
        const hPx = Math.max(1, pBot.y - pTop.y);
        const halfW = hPx * (0.5 / 0.44);
        /* 상단 HUD safeBand 위로 윗부분이 넘으면 부드럽게 감춥니다. */
        clipA = clamp((pTop.y - (mBand.top + 2)) / 14, 0, 1);
        /* 좌우 화면 가장자리에서 반쯤 잘릴 라벨은 감춥니다(나무 위치는 그대로 두고 라벨만). */
        clipA = Math.min(clipA, clamp((pBot.x + halfW - 2) / 14, 0, 1), clamp((mView.w - pBot.x + halfW - 2) / 14, 0, 1));
      }
      const op = 0.94 * (m.hintDim === undefined ? 1 : m.hintDim) * clipA;
      m.sprite.material.opacity = op;
      m.sprite.visible = op > 0.02;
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
    if (disposed || !active || dragging || focusTree || cardOpen || player.moving) return;
    const key = zoneKeyAtT(playerPathT());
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
      startLoop();
      startTogether();
      later(applyHintText3D, 120);
    }
  }
  function onWorldClosed() { active = false; stopLoop(); stopTogether(); releaseFocus(); }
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
    const tN = playerPathT();
    const yawOff = wrapAngle(cam.yaw - headingAt(tN));
    dbgText.textContent = `fps ${fpsAvg.toFixed(0)} · frame ${frameMsAvg.toFixed(1)}ms · tier ${tier}${softwareGL ? " (sw)" : ""}\n`
      + `call ${renderer.info.render.calls} · tri ${renderer.info.render.triangles}\n`
      + `sector ${currentSector} · trees ${b.trees} · empty ${b.empty} · deco ${b.deco || 0} · props ${b.props}\n`
      + `pathT ${tN.toFixed(3)} (${(tN * walkPath.total).toFixed(1)}m/${walkPath.total.toFixed(0)}m) · yaw ${(cam.yaw * 180 / PI).toFixed(0)}° (길 기준 ${(yawOff * 180 / PI).toFixed(0)}°) · zoom ${cam.zoom.toFixed(2)}\n`
      + `player x ${player.x.toFixed(1)} z ${player.z.toFixed(1)} y ${player.y.toFixed(1)} · yaw ${(player.yaw * 180 / PI).toFixed(0)}° · ${player.moving ? (player.dashing ? "돌진" : "걷는 중") : "정지"}\n`
      + `cam x ${camera.position.x.toFixed(1)} y ${camera.position.y.toFixed(1)} z ${camera.position.z.toFixed(1)} · dist ${(Math.hypot(camera.position.x - player.x, camera.position.y - player.y, camera.position.z - player.z)).toFixed(1)}m\n`
      + `focus ${focusTree ? focusTree.garden_name : "-"} · fade [${blockerIds.map((id) => { const t = realTrees.find((x) => x.user_id === id); return t ? t.garden_name + " " + t.fade.toFixed(2) : id; }).join(", ")}]\n`
      + `함께 ${remoteVisitors.size}명(그림 ${visitMesh.count}) · 발자국 ${foot.cells.length}칸(그림 ${footPool.count})${hideMe ? " · 모습 숨김" : ""} · ${togetherReady ? "채널" + togetherChannelName : "채널 연결 중"}${togetherCfg.silent ? "(관찰 전용)" : ""}\n`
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
      buildTravelerAtlas();      // 다른 여행자 색조 4종 아틀라스(기존 캐릭터 이미지 재사용)
      /* 정적 씬 (1회) */
      scene.add(buildTerrain());
      buildWater();
      buildStones();
      buildGodRays();
      buildPollen();
      buildSeasonFx();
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
      if (!camSnapped) snapCam();
      applyCamera();
      updateScene(0, 0.016);
      render();
      active = true;
      startLoop();
      startTogether();
      mirrorTimer = window.setInterval(mirrorTick, 250);
      later(applyHintText3D, 80);
      later(applyHintText3D, 420);
      return controller;
    },
    refresh() { sectorCache.delete(currentSector); return loadSector(currentSector, { resetView: false }); },
    setTime,
    pause() { stopLoop(); stopTogether(); },
    resume() { if (active && !running) { startLoop(); startTogether(); } },
    isActive() { return active && !disposed; },
    stats() {
      const tN = playerPathT();
      const yawOff = wrapAngle(cam.yaw - headingAt(tN));
      return {
        version: VERSION, tier, softwareGL, sector: currentSector, time: timeSlot,
        season: seasonStat(),
        trees: realTrees.length, speciesTexReady: Object.keys(speciesTexReady), speciesTex: Object.keys(speciesTextures), emptySlots: emptySlots.length, built: lastBuilt,
        deco: lastBuilt.deco, decoLayers: lastBuilt.decoLayers,
        calls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
        fps: Math.round(fpsAvg), frameMs: Math.round(frameMsAvg * 10) / 10,
        cam: {
          pathT: Math.round(tN * 10000) / 10000, yaw: Math.round(cam.yaw * 1000) / 1000, yawDeg: Math.round(cam.yaw * 180 / PI * 10) / 10,
          yawOffset: Math.round(yawOff * 1000) / 1000, pitch: Math.round(cam.pitch * 1000) / 1000, zoom: Math.round(cam.zoom * 100) / 100,
          x: Math.round(camera.position.x * 100) / 100, y: Math.round(camera.position.y * 100) / 100, z: Math.round(camera.position.z * 100) / 100,
          dist: Math.round(Math.hypot(camera.position.x - player.x, camera.position.y - player.y, camera.position.z - player.z) * 100) / 100,
          headingDeg: Math.round(player.yaw * 180 / PI * 10) / 10, pathLen: Math.round(walkPath.total * 10) / 10,
        },
        character: {
          x: Math.round(player.x * 100) / 100, y: Math.round(player.y * 100) / 100, z: Math.round(player.z * 100) / 100,
          yawDeg: Math.round(player.yaw * 180 / PI * 10) / 10, moving: player.moving, dashing: player.dashing,
          flip: Math.round(player.flip * 100) / 100, stepAmp: Math.round(player.stepAmp * 100) / 100,
          hop: Math.round(charMat.uniforms.uHop.value * 1000) / 1000, tilt: Math.round(charMat.uniforms.uTilt.value * 1000) / 1000,
          size: [Math.round(CHAR_H * CHAR_ASPECT * 100) / 100, CHAR_H],
        },
        dest: player.dest ? { x: Math.round(player.dest.x * 100) / 100, z: Math.round(player.dest.z * 100) / 100, left: player.route.length } : null,
        ring: { active: destRing.active, x: destRing.x, z: destRing.z, opacity: Math.round(destRing.mat.opacity * 100) / 100 },
        focus: focusTree ? { user: focusTree.user_id, name: focusTree.garden_name, slot: focusTree.slotKey, x: focusTree.x, z: focusTree.z } : null,
        fades: realTrees.map((t) => ({ user: t.user_id, name: t.garden_name, slot: t.slotKey, fade: Math.round(t.fade * 100) / 100, target: Math.round(t.fadeTarget * 100) / 100 })),
        blockers: blockerIds.slice(), clickCount, textureFailures: texFailures.slice(),
        belonging: { glowSpots: belongState.glow, fireflies: belongState.fireflies, beams: belongState.beams, sprouts: belongState.sprouts, chips: belongState.chips, tags: belongState.tags, hint: belongState.hint },
        together: { hidden: hideMe, channelReady: togetherReady, channel: togetherChannelName, visitors: remoteVisitors.size, drawn: visitMesh.count, sent: togetherSentCount, byes: togetherByeCount, footprintCells: foot.cells.length, footprintsDrawn: footPool.count, footprintLabel: footState.labelVis ? footLabelEl._shown : null, guestPreview: guestPreviewMode, silent: togetherCfg.silent },
        perf: { dpr: Math.round(renderer.getPixelRatio() * 100) / 100, antialias: antialiasOn, canvas: [canvas.width, canvas.height], pixels: canvas.width * canvas.height, lowTier: tier === "low", mobileLike, qualityStep, propCount: lastBuilt.props },
      };
    },
    /* 테스트·캡처용 제어(숨김 모드 검증 전용, 화면 UI 없음) */
    debug: {
      season() { return seasonStat(); },
      listTrees() {
        return realTrees.map((t) => {
          _pr.set(t.x, t.y + t.h * 0.5, t.z).project(camera);
          const { w, h } = viewportSize();
          return { user: t.user_id, name: t.garden_name, slot: t.slotKey, stage: t.tree_stage, species: t.tree_species, tex: (t.mat && t.mat.uniforms.uMap.value === speciesTextures[t.tree_species]) ? SPECIES_TEX[t.tree_species].file : ("../v2/tree_" + String(t.tree_stage).padStart(2, "0") + ".webp"), x: t.x, z: t.z, h: t.h, w: t.w, fade: Math.round(t.fade * 100) / 100, screen: [Math.round((_pr.x + 1) * 0.5 * w), Math.round((1 - _pr.y) * 0.5 * h)], visible: _pr.z < 1 };
        });
      },
      listSlots() {
        const { w, h } = viewportSize();
        return emptySlots.map((s) => {
          _pr.set(s.x, s.y + 1.1, s.z).project(camera);
          return { slot: s.slotId, key: s.key, x: s.x, z: s.z, screen: [Math.round((_pr.x + 1) * 0.5 * w), Math.round((1 - _pr.y) * 0.5 * h)] };
        });
      },
      /* 「＋ 빈 자리」 WebGL 스프라이트 상태(UI 숨기기·HUD 가림 검증용) */
      slotMarkers() {
        const band = safeBand();
        return slotMarkers.map((m) => {
          let screen = null, top = null;
          if (m.tr) {
            const my = m.sprite.position.y;
            const p = toScreen(m.tr.x, my, m.tr.z), q = toScreen(m.tr.x, my + m.sprite.scale.y, m.tr.z);
            screen = p ? [Math.round(p.x), Math.round(p.y)] : null;
            top = q ? Math.round(q.y) : null;
          }
          return { slot: m.slotId || null, visible: m.sprite.visible, opacity: Math.round(m.sprite.material.opacity * 100) / 100, scale: Math.round(m.sprite.scale.x * 100) / 100, screen, top, bandTop: Math.round(band.top) };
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
          uiHidden: !!belongState.uiHidden,
          glowSpots: belongState.glow, fireflies: belongState.fireflies, beams: belongState.beams, sprouts: belongState.sprouts,
          chipsShown: snap.filter((x) => x.chipA > 0.05), tagsShown: snap.filter((x) => x.tagA > 0.05), all: snap,
          dom: { tags: belongLayer.querySelectorAll(".world3d-tag").length, chips: belongLayer.querySelectorAll(".world3d-chip").length, hint: !!belongLayer.querySelector(".world3d-slot-hint") },
          constants: { WARM_NEAR, WARM_FULL, WARM_MAX_CHIPS, TAG_FAR, SLOT_HINT_NEAR, SLOT_HINT_FULL, LABEL_MAX_FLOATING, TAG_NEAR_DIST },
          /* 라벨 겹침 정리 검증용: 현재 보이는 라벨 상자·캐릭터 머리 위 영역·동시 라벨 수 */
          labels() {
            const out = [];
            for (const el of belongLayer.querySelectorAll(".world3d-tag,.world3d-chip,.world3d-slot-hint,.world3d-foot-hint")) {
              if (el.style.visibility === "hidden") continue;
              const r = el.getBoundingClientRect();
              out.push({ cls: String(el.className), text: el.dataset.text || el._shown || "", x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) });
            }
            const h = labelFrame.head;
            return { list: out, floating: labelFrame.floating, head: h ? { x1: Math.round(h.x1), y1: Math.round(h.y1), x2: Math.round(h.x2), y2: Math.round(h.y2) } : null, viewport: { w: labelFrame.vw, h: labelFrame.vh } };
          },
        };
      },
      /* 함께 걷기 검증 전용(숨김 모드 · ?debug=1 에서만) — 가짜 메시지 주입 · 채널 격리 · 상태 읽기
         · ?debug=1 기본은 silent(관찰 전용): 실시간 채널에 송신하지 않고 발자국 RPC 도 부르지 않습니다.
         · 실제 송수신 E2E 는 configure({silent:false, channelSuffix:'e2e-…', nameOverride:'테스트 여행자'}) 로
           전용 채널 이름을 붙여서만 합니다(운영 채널·운영 DB 에 테스트 데이터 0). */
      together: {
        inject(p) {
          const o = Object.assign({ k: (p && p.k) || "test-1", s: currentSector, test: 1 }, p || {});
          onTogetherMessage(o);
          return remoteVisitors.size;
        },
        injectFootprints(rows) {
          foot.injected = true;
          foot.rows = (rows || []).map((r) => ({ cell_x: r.cell_x, cell_z: r.cell_z, bucket_at: typeof r.bucket_at === "number" ? new Date(r.bucket_at).toISOString() : r.bucket_at }));
          foot.sector = currentSector; foot.fetchedAt = Date.now(); foot.error = "";
          rebuildFootCells();
          updateTogether(T, 0.016); render();
          return foot.cells.length;
        },
        remove(k) { removeVisitor(k); return remoteVisitors.size; },
        clear() {
          for (const k of Array.from(remoteVisitors.keys())) removeVisitor(k);
          foot.rows = []; foot.cells = []; foot.sector = -1; foot.fetchedAt = 0; foot.injected = false;
          return true;
        },
        setHidden(v) { return setHideMe(!!v, false); },
        toggle() { hideBtn.click(); return hideMe; },
        footProbe() {
          return { visible: footPool.mesh.visible, count: footPool.count, inst: footPool.geo.instanceCount, parent: !!footPool.mesh.parent,
            pos: Array.from(footPool.aPos.slice(0, 9)).map((v) => Math.round(v * 100) / 100), scale: Array.from(footPool.aScale.slice(0, 6)).map((v) => Math.round(v * 100) / 100),
            alpha: Array.from(footPool.aAlpha.slice(0, 6)).map((v) => Math.round(v * 100) / 100), phase: Array.from(footPool.aPhase.slice(0, 4)).map((v) => Math.round(v * 100) / 100),
            cells: foot.cells.map((c) => ({ x: Math.round(c.x * 100) / 100, z: Math.round(c.z * 100) / 100, y: Math.round(c.y * 100) / 100, screen: (() => { const s = toScreen(c.x, c.y + 0.2, c.z); return s ? [Math.round(s.x), Math.round(s.y)] : null; })() })),
            cam: [Math.round(camera.position.x * 100) / 100, Math.round(camera.position.y * 100) / 100, Math.round(camera.position.z * 100) / 100],
            calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
        },
        configure(cfg) {
          Object.assign(togetherCfg, cfg || {});
          refreshIdentity();
          leaveTogetherChannel(true);
          void joinTogetherChannel(currentSector);
          return { silent: togetherCfg.silent, channelSuffix: togetherCfg.channelSuffix, nameOverride: togetherCfg.nameOverride, name: myName || "여행자", variant: myVariant };
        },
        state() {
          return {
            guestPreview: guestPreviewMode, loggedIn: myLoggedIn, name: myName || "여행자", guest: myGuest, variant: myVariant, key: myKey,
            hidden: hideMe, autoHidden, silent: togetherCfg.silent, channel: togetherChannelName, sector: togetherSector, ready: togetherReady,
            sent: togetherSentCount, byes: togetherByeCount, lastPayload: togetherLastPayload,
            lastSentAgoMs: togetherSentCount ? Math.round(perfNow() - lastTogetherSentAt) : null,
            visitors: Array.from(remoteVisitors.values()).map((v) => ({ k: v.k, name: v.display, guest: v.guest, variant: v.variant,
              x: Math.round(v.x * 100) / 100, z: Math.round(v.z * 100) / 100, tx: v.tx, tz: v.tz, walking: v.walking, leaving: !!v.leaving,
              alpha: Math.round(v.alpha * 100) / 100, stepAmp: Math.round(v.stepAmp * 100) / 100, flip: Math.round(v.flip * 100) / 100,
              tag: v.tagEl ? v.tagEl.dataset.text : null, tagVisible: !!v.tagVis, tagOpacity: Math.round(v.tagA * 100) / 100,
              tagRect: v.tagEl && v.tagVis ? (() => { const r = v.tagEl.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; })() : null, test: !!v.test })),
            drawn: visitMesh.count,
            motionSample: { hop: Math.round(visitMesh.aHop[0] * 1000) / 1000, tilt: Math.round(visitMesh.aTilt[0] * 1000) / 1000, breath: Math.round(visitMesh.aBreath[0] * 1000) / 1000 },
            footprints: { sector: foot.sector, rows: foot.rows.length, cells: foot.cells.length, drawn: footPool.count, injected: foot.injected, disabled: foot.disabled, error: foot.error || null,
              label: footState.labelVis ? footLabelEl._shown : null, labelOpacity: Math.round(footState.labelA * 100) / 100,
              labelRect: footState.labelVis ? (() => { const r = footLabelEl.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; })() : null,
              cellsList: foot.cells.slice(0, 6).map((c) => ({ cx: c.cx, cz: c.cz, x: Math.round(c.x * 100) / 100, z: Math.round(c.z * 100) / 100, t: c.t })) },
            recorder: { canWrite: canLeaveFootprint(), inserted: footInsertedCount, lastCell: footLastCellKey, sending: footSending, error: footRecordError || null },
            toggle: { text: hideBtn.textContent, pressed: hideBtn.getAttribute("aria-pressed"), hidden: hideBtn.dataset.hidden,
              rect: (() => { const r = hideBtn.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; })() },
          };
        },
      },
      getCam() {
        const tN = playerPathT();
        const yawOff = wrapAngle(cam.yaw - headingAt(tN));
        return {
          pathT: tN, yaw: cam.yaw, yawDeg: Math.round(cam.yaw * 180 / PI * 10) / 10, yawOffset: Math.round(yawOff * 10000) / 10000, yawOffsetDeg: Math.round(yawOff * 180 / PI * 10) / 10,
          pitch: cam.pitch, zoom: cam.zoom, dist: Math.round((CAM_DIST / cam.zoom) * 100) / 100,
          x: Math.round(player.x * 100) / 100, y: Math.round(camera.position.y * 100) / 100, z: Math.round(player.z * 100) / 100, ground: Math.round(player.y * 100) / 100,
          camX: Math.round(camera.position.x * 100) / 100, camY: Math.round(camera.position.y * 100) / 100, camZ: Math.round(camera.position.z * 100) / 100,
          headingDeg: Math.round(player.yaw * 180 / PI * 10) / 10, pathLen: Math.round(walkPath.total * 10) / 10,
          moving: player.moving, dashing: player.dashing, flip: Math.round(player.flip * 100) / 100,
          hop: Math.round(charMat.uniforms.uHop.value * 1000) / 1000, tilt: Math.round(charMat.uniforms.uTilt.value * 1000) / 1000,
          ring: { active: destRing.active, x: Math.round(destRing.x * 100) / 100, z: Math.round(destRing.z * 100) / 100 },
          dest: player.dest ? { x: Math.round(player.dest.x * 100) / 100, z: Math.round(player.dest.z * 100) / 100, left: player.route.length } : null,
        };
      },
      setCam(extra, instant = true) {
        if (extra && typeof extra.pathT === "number") {
          const s = sampleWalk(clamp(extra.pathT, 0, 1));
          placePlayerAt(s.x, s.z, Math.atan2(s.fx, s.fz));
          camT.yaw = Math.atan2(s.fx, s.fz);
        }
        if (extra && typeof extra.yaw === "number") camT.yaw = extra.yaw;
        else if (extra && typeof extra.yawOffset === "number") camT.yaw = headingAt(playerPathT()) + extra.yawOffset;
        if (extra && typeof extra.pitch === "number") camT.pitch = extra.pitch;
        if (extra && typeof extra.zoom === "number") camT.zoom = extra.zoom;
        clampCamTarget();
        if (instant) {
          cam.yaw = camT.yaw; cam.pitch = camT.pitch; cam.zoom = camT.zoom;
          snapCam();
        }
        updateScene(T, 0.016); render();
      },
      /* 오솔길 위 위치(pathT)와 시선(yawOffset rad)으로 바로 옮기기(검증 전용) */
      walk(t, instant = true) {
        const p = clamp(t, 0, 1), s = sampleWalk(p);
        placePlayerAt(s.x, s.z, Math.atan2(s.fx, s.fz));
        camT.yaw = Math.atan2(s.fx, s.fz); camT.pitch = CAM_PITCH_THIRD;
        if (instant) { cam.yaw = camT.yaw; cam.pitch = camT.pitch; snapCam(); }
        updateScene(T, 0.016); render();
      },
      look(rad, instant = true) {
        camT.yaw = wrapAngle(headingAt(playerPathT()) + clamp(rad, -PI, PI));
        if (instant) cam.yaw = camT.yaw;
        updateScene(T, 0.016); render();
      },
      zone(zoneKey, instant = true) { const ok = snapToZone(zoneKey, instant); return ok ? { ...ZONE_WALK[zoneKey] } : null; },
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
      groundPick,
      /* 땅 탭 이동 검증용: 좌표로 걸어가기 · 목적지 클램프/경로 계획 · 현재 여행자 상태 */
      walkTo(x, z, opts) { return walkToPoint(x, z, opts || {}); },
      resolveTarget(x, z) { return resolveWalkTarget(x, z); },
      planRoute(x, z) { return planRoute(player.x, player.z, x, z); },
      walkableAt,
      getPlayer() { return { x: player.x, z: player.z, y: player.y, yaw: player.yaw, moving: player.moving, dashing: player.dashing, route: player.route.map((p) => [p.x, p.z]), dest: player.dest, flip: player.flip, stepAmp: player.stepAmp, hop: charMat.uniforms.uHop.value, tilt: charMat.uniforms.uTilt.value }; },
      /* 목적지 링 검증용: 메시 상태·정점 월드좌표·화면 투영 */
      ringStyle(opt) {
        if (opt && typeof opt.depthTest === "boolean") destRing.mat.depthTest = opt.depthTest;
        if (opt && typeof opt.vertexColors === "boolean") destRing.mat.vertexColors = opt.vertexColors;
        if (opt && typeof opt.opacity === "number") destRing.mat.opacity = opt.opacity;
        if (opt && opt.color !== undefined) destRing.mat.color.set(opt.color);
        if (opt && typeof opt.scale === "number") destRing.mesh.scale.set(opt.scale, 1, opt.scale);
        if (opt && opt.freeze) destRing.freeze = true;
        destRing.mat.needsUpdate = true;
        return true;
      },
      ringProbe() {
        const pos = destRing.geo.attributes.position.array;
        const out = { visible: destRing.mesh.visible, inScene: !!destRing.mesh.parent, active: destRing.active, pos: destRing.mesh.position.toArray(), scale: destRing.mesh.scale.toArray(), opacity: Math.round(destRing.mat.opacity * 100) / 100, t0: Math.round(destRing.t0 * 100) / 100, T: Math.round(T * 100) / 100, pts: [] };
        for (const k of [0, 9, 18, 27]) {
          const i = k * 4 + 1, o = i * 3;
          const wx = pos[o] * destRing.mesh.scale.x + destRing.mesh.position.x, wy = pos[o + 1] + destRing.mesh.position.y, wz = pos[o + 2] * destRing.mesh.scale.z + destRing.mesh.position.z;
          const s = toScreen(wx, wy, wz);
          out.pts.push({ w: [Math.round(wx * 100) / 100, Math.round(wy * 100) / 100, Math.round(wz * 100) / 100], s: s ? [Math.round(s.x), Math.round(s.y)] : null, terrain: Math.round(getTerrainHeight(wx, wz) * 100) / 100 });
        }
        return out;
      },
      setPlayer(x, z, yaw) { placePlayerAt(x, z, typeof yaw === "number" ? yaw : undefined); snapCam(); updateScene(T, 0.016); render(); return true; },
      charInfo() { return { size: [CHAR_H * CHAR_ASPECT, CHAR_H], uPos: charMat.uniforms.uPos.value.toArray(), flip: charMat.uniforms.uFlip.value, hop: charMat.uniforms.uHop.value, tilt: charMat.uniforms.uTilt.value, breath: charMat.uniforms.uBreath.value, ground: charGround.position.toArray(), visible: charMesh.visible, texFailures: texFailures.slice() }; },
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
      breezeAt(x, z) { return breezeGustAt(T, Number(x) || 0, Number(z) || 0); },
      breeze() {
        const mats = [];
        for (const s in decoPools) mats.push({ name: "deco_" + s, count: decoPools[s].count, breeze: decoPools[s].mat.uniforms.uBreeze ? decoPools[s].mat.uniforms.uBreeze.value : 0, t: decoPools[s].mat.uniforms.uBreezeT ? decoPools[s].mat.uniforms.uBreezeT.value : null });
        for (const tr of realTrees) if (tr.mat) mats.push({ name: "tree_" + tr.slotKey, count: 1, breeze: 1, t: tr.mat.uniforms.uBreezeT ? tr.mat.uniforms.uBreezeT.value : null });
        return { T: Math.round(T * 1000) / 1000, period: BREEZE_PERIOD, amp: reducedMotion ? 0 : BREEZE_AMP, lagX: BREEZE_LAG_X, lagZ: BREEZE_LAG_Z, gustOrigin: Math.round(breezeGustAt(T, 0, 0) * 1000) / 1000, gustPlus10: Math.round(breezeGustAt(T, 10, 0) * 1000) / 1000, gustMinus10: Math.round(breezeGustAt(T, -10, 0) * 1000) / 1000, mats };
      },
      constants: { EYE_H, PITCH_BASE, YAW_LIMIT, WALK_M_PER_PX, WALK_INERTIA, ZOOM_MIN, ZOOM_MAX, FADE_ALPHA, WATER_FLOOR, pathLen: walkPath.total, ZONE_WALK,
        YAW_DRAG_FRAC, YAW_FOLLOW, WALK_FOLLOW, PATH_TURN_FOLLOW, PATH_TURN_MAX, BOB_AMP, BOB_RATE, WARM_NEAR, WARM_FULL, WARM_MAX_CHIPS, TAG_FAR, SLOT_HINT_NEAR, SLOT_HINT_FULL,
        CHAR_ASPECT, CHAR_H, CHAR_WALK_SPEED, CHAR_DASH_SPEED, CHAR_TURN_RATE, CHAR_STEP_RATE, CHAR_HOP_H, CHAR_TILT, CHAR_BREATH_RATE, CHAR_SHADOW_SIZE,
        TREE_STAND_DIST, SLOT_STAND_DIST, DEST_RING_LIFE, TAP_MOVE_PX, RIVER_WADE, BRIDGE_HALF, BRIDGE_EXT, WALK_BOUND,
        CAM_DIST, CAM_PITCH_THIRD, CAM_PITCH_MIN, CAM_PITCH_MAX, CAM_LOOK_H, CAM_AHEAD, CAM_POS_FOLLOW, CAM_LOOK_FOLLOW, CAM_YAW_FOLLOW, CAM_MIN_CLEAR, PITCH_PER_PX,
        TOGETHER_MAX_VISITORS, TOGETHER_DRAW_MAX_DIST, TOGETHER_FADE_FROM, TOGETHER_SEND_MS, TOGETHER_IDLE_MS, TOGETHER_STALE_MS, TOGETHER_CHANNEL_PREFIX, TOGETHER_NAME_MAX,
        FOOT_GRID, FOOT_BUCKET_MIN, FOOT_STORE_DAYS, FOOT_MAX_CELLS, FOOT_DRAW_MAX_DIST, FOOT_FADE_FROM, FOOT_NEAR, FOOT_FULL, FOOT_RECORD_MIN_MS, FOOT_REFRESH_MS, HIDE_STORE_KEY,
        bridge: { bankA: bridgeLine.bankA, bankB: bridgeLine.bankB, len: bridgeLine.len } },
    },
    dispose() {
      if (disposed) return;
      disposed = true; alive = false;
      try { stopTogether(); } catch (e) { /* ignore */ }
      active = false;
      stopLoop();
      if (togetherRetryTimer) { window.clearTimeout(togetherRetryTimer); togetherRetryTimer = 0; }
      document.removeEventListener("visibilitychange", onVisibilityTogether);
      window.removeEventListener("pagehide", onPageHideTogether);
      for (const k of Array.from(remoteVisitors.keys())) removeVisitor(k);
      if (hideBtn && hideBtn.parentNode) hideBtn.parentNode.removeChild(hideBtn);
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
      try { beamTex.dispose(); sproutTex.dispose(); charTex.dispose(); charGroundTex.dispose(); destRingTex.dispose(); travelerAtlasTex.dispose(); footTex.dispose(); footBaseGeo.dispose(); } catch (e) { /* ignore */ }
    },
  };

  return controller;
}

/* ============================================================
   Palettes (아침·낮·노을·밤) — 3D 데모의 day/dusk + 설계서의 morning/night
   ============================================================ */
/* 2027-01-01 사계절 효과 정의 — 파티클 1레이어(봄 꽃잎 · 여름 빛가루/밤 반딧불 · 가을 낙엽 · 겨울 눈송이)와
   안개·햇살 색조. 점 개수는 모바일(low) 60~64 · 데스크톱(high) 80~96으로 100개를 넘지 않습니다. */
const SEASON_FX_DEFS = {
  spring: { name: "petal", mode: 0, modeNight: 0, low: 60, high: 90, colors: [0xffe0ea, 0xffb0c8], size: [10, 18], fall: 0.75, op: 0.92, additive: false },
  summer: { name: "glint", mode: 1, modeNight: 4, low: 60, high: 80, colors: [0xfff6cc, 0xffe28a], size: [7, 15], fall: 0, op: 0.95, additive: true },
  autumn: { name: "leaf", mode: 2, modeNight: 2, low: 60, high: 90, colors: [0xf7b24a, 0xe2672a], size: [12, 22], fall: 0.6, op: 0.95, additive: false },
  winter: { name: "snow", mode: 3, modeNight: 3, low: 64, high: 96, colors: [0xffffff, 0xdcebff], size: [8, 17], fall: 0.85, op: 0.92, additive: false },
};
const SEASON_TINTS = {
  spring: { strength: 0.42, densityMul: 1.0, fog: 0xf6e2e8, sun: 0xfff0e2, hemiSky: 0xfff1f4, hemiGround: 0x94b684, skyTop: 0x84b8e6, skyMid: 0xf0d4e0, skyHorizon: 0xffe6ea, warm: 0xffe0e8, pollen: 0xffd6e4 },
  summer: { strength: 0.40, densityMul: 0.92, fog: 0xcdeee6, sun: 0xfff6d2, hemiSky: 0xeafcee, hemiGround: 0x7fb27b, skyTop: 0x3f9fe0, skyMid: 0x9fe0ea, skyHorizon: 0xf2f6cf, warm: 0xfff0a8, pollen: 0xfff2a8 },
  autumn: { strength: 0.46, densityMul: 1.06, fog: 0xf4dcc2, sun: 0xffd29a, hemiSky: 0xffe8cf, hemiGround: 0x9c8a68, skyTop: 0x7694c8, skyMid: 0xe9c4a6, skyHorizon: 0xffd1a0, warm: 0xffb566, pollen: 0xffc27a },
  winter: { strength: 0.46, densityMul: 1.14, fog: 0xdbe7f4, sun: 0xeef4ff, hemiSky: 0xeef4ff, hemiGround: 0x9fb4c4, skyTop: 0x6d92c4, skyMid: 0xc6daee, skyHorizon: 0xf0f4fa, warm: 0xffe6c8, pollen: 0xffffff },
};
function resolveSeasonKey3() {
  try {
    const api = window.TodayForestSeason;
    if (api && typeof api.current === "function") {
      const info = api.current();
      if (info && ["spring", "summer", "autumn", "winter"].includes(info.key)) return info.key;
    }
  } catch (e) { /* 아래 직접 판정 */ }
  let param = "";
  try { param = String(new URL(window.location.href).searchParams.get("season") || "").toLowerCase(); } catch (e) { param = ""; }
  if (["spring", "summer", "autumn", "winter"].includes(param)) return param;
  const m = new Date().getMonth() + 1;
  if (m === 12 || m <= 2) return "winter";
  if (m <= 5) return "spring";
  if (m <= 8) return "summer";
  return "autumn";
}
function buildMoods(THREE) {
  const defs = {
    day: {
      fog: 0xd8ede4, fogDensity: 0.0105,
      skyTop: 0x58a9e6, skyMid: 0xb2dbf3, skyHorizon: 0xfff2cf,
      sun: 0xfff1c4, sunI: 2.6, hemiSky: 0xfff9e4, hemiGround: 0x8fae70, hemiI: 1.7,
      tint: 0xfffcf3, warm: 0xffefb0, warmAmt: 0.16,
      waterDeep: 0x21758f, waterShallow: 0x9fe0d2, foam: 0xfbfffb, waterSun: 0xfff3c2,
      god: 0xffefb5, godOp: 0.16, cloudMul: 1, pollen: 0xffe9a0,
      ridge: [0xa9c8b4, 0xbfd9c6, 0xd3e5d5],
      sunDir: [-0.42, 0.62, -0.66],
    },
    morning: {
      fog: 0xe6f2e6, fogDensity: 0.0118,
      skyTop: 0x74b6e6, skyMid: 0xbfe0f2, skyHorizon: 0xfff0d2,
      sun: 0xffe7b8, sunI: 2.35, hemiSky: 0xfff4dc, hemiGround: 0x8fae70, hemiI: 1.65,
      tint: 0xfff7ea, warm: 0xffe6a8, warmAmt: 0.24,
      waterDeep: 0x2a7b98, waterShallow: 0xa8e3da, foam: 0xfbfffb, waterSun: 0xffeec0,
      god: 0xffeab8, godOp: 0.20, cloudMul: 1, pollen: 0xffe9a0,
      ridge: [0xb2cdbd, 0xc6dccd, 0xd8e8da],
      sunDir: [-0.55, 0.42, -0.62],
    },
    sunset: {
      fog: 0xf1c6a6, fogDensity: 0.0125,
      skyTop: 0x5d6ab0, skyMid: 0xe39a98, skyHorizon: 0xffd59a,
      sun: 0xff9a5e, sunI: 2.7, hemiSky: 0xffc9a8, hemiGround: 0x6e5d70, hemiI: 1.6,
      tint: 0xffe3cc, warm: 0xff9a58, warmAmt: 0.30,
      waterDeep: 0x3c4f80, waterShallow: 0xf0a888, foam: 0xffe8d6, waterSun: 0xffb066,
      god: 0xff9d64, godOp: 0.24, cloudMul: 1, pollen: 0xffb070,
      ridge: [0xa98fb0, 0xc79fa4, 0xe8bca6],
      sunDir: [-0.72, 0.24, -0.55],
    },
    night: {
      fog: 0x22345c, fogDensity: 0.0118,
      skyTop: 0x12214a, skyMid: 0x1e3260, skyHorizon: 0x3e5384,
      sun: 0xd7e0ff, sunI: 1.50, hemiSky: 0x8ea6e8, hemiGround: 0x39436a, hemiI: 1.30,
      tint: 0xeee9ee, warm: 0xffe3b0, warmAmt: 0.18,
      waterDeep: 0x122a52, waterShallow: 0x3d6c9a, foam: 0xdce8ff, waterSun: 0xbfd2ff,
      god: 0xbcd0ff, godOp: 0.10, cloudMul: 0.38, pollen: 0xbcd0ff,
      ridge: [0x2e426f, 0x3a5284, 0x4c6698],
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
