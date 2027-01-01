/* TODAYFOREST FOREST FRIEND LETTER V1
 *
 * 친구가 없어도 숲 동물 친구(작은 새 · 부엉이 · 다람쥐 · 고슴도치)가
 * 오늘의 안부 편지를 물고 와서 작은 선택형 답장을 받아가는 싱글 친화형 편지 루프입니다.
 *
 * - 하루 1통, 답장하지 않은 편지는 다음 편이 오기 전까지 그대로 기다립니다.
 * - 답장하면 보유하지 않은 기본 장식 1개(또는 숲의 기념 조각 — 추억처럼 모아 두는 조각, 조합 재료 아님)를 선물로 물어다 줍니다.
 *   선물은 브라우저 localStorage에만 남고, 로그인 사용자의 DB에는 어떤 쓰기도 하지 않습니다.
 * - 답장 순간 window에 todayforest:garden-letter-sent 이벤트를 보내
 *   작업실 포인트 연동(+5P, blog-points-link.js)이 기존 편지와 같은 방식으로 적립됩니다.
 * - ?welcomePreview / ?firstDayQa / ?tutorialPreview / ?adPreview / ?qa=1 같은
 *   검수·미리보기 주소에서는 전혀 동작하지 않습니다.
 */
(function () {
  "use strict";

  var STORAGE_PREFIX = "todayforest-animal-letter-v1";
  var FRIEND_ORDER = ["bird", "owl", "squirrel", "hedgehog"];

  var FRIENDS = {
    bird: {
      kind: "bird",
      name: "작은 새",
      icon: "🐦",
      asset: "assets/visitors/forest-bird-idle.svg",
      greeting: "가느다란 가지에 앉아 안부를 물어왔어요.",
    },
    owl: {
      kind: "owl",
      name: "부엉이",
      icon: "🦉",
      asset: "assets/visitors/forest-owl-idle.svg",
      greeting: "달빛 같은 눈으로 조용히 엽서를 물고 왔어요.",
    },
    squirrel: {
      kind: "squirrel",
      name: "다람쥐",
      icon: "🐿️",
      asset: "assets/visitors/forest-squirrel-ground-idle.svg",
      greeting: "도토리를 두고 봉투를 부지런히 물고 왔어요.",
    },
    hedgehog: {
      kind: "hedgehog",
      name: "고슴도치",
      icon: "🦔",
      asset: "assets/visitors/forest-hedgehog-idle.svg",
      greeting: "낙엽을 사각사각 밟으며 천천히 편지를 물고 왔어요.",
    },
  };

  // 12통의 안부 질문 편지. 날짜와 사용자로 고르게 돌아갑니다.
  var QUESTIONS = [
    {
      id: "today-sky",
      title: "오늘의 하늘은 어떤 색이었어?",
      body: "바쁘게 걷다 보면 하늘을 올려다볼 틈이 잘 없지. 오늘 문득 고개를 들었을 때의 하늘을 기억하고 있어?",
      options: [
        { id: "clear", label: "맑고 환했어", reply: "맑은 하늘을 봤구나. 그 빛을 오늘 마음에도 조금 담아둘게." },
        { id: "cloudy", label: "구름이 많았어", reply: "구름 많은 하늘도 나름 편안하지. 천천히 걷기 좋은 날이었겠다." },
        { id: "rainy", label: "비가 내렸어", reply: "비 오는 날엔 나뭇잎이 반짝여. 우산 잘 챙겼길 바라." },
        { id: "missed", label: "미처 못 봤어", reply: "괜찮아. 내일 아침에 내가 대신 하늘을 보여줄게." },
      ],
    },
    {
      id: "small-joy",
      title: "오늘 작게 기뻤던 순간이 있었어?",
      body: "아주 작은 것도 괜찮아. 따뜻한 차 한 모금, 길가에 핀 꽃처럼 작은 기쁨은 마음을 오래 데워주거든.",
      options: [
        { id: "yes", label: "있었어", reply: "좋아! 작은 기쁨을 알아차리는 건 마음을 돌보는 첫걸음이야." },
        { id: "maybe", label: "잘 모르겠어", reply: "괜찮아. 오늘 하루를 지나온 것만으로도 충분히 애썼어." },
        { id: "hard", label: "오늘은 힘들었어", reply: "힘든 날도 있어. 그런 날에는 숲이 조용히 곁에 있어줄게." },
      ],
    },
    {
      id: "good-work",
      title: "오늘 수고한 일이 하나 있다면 뭐야?",
      body: "아무리 사소해도 괜찮아. 밥을 챙겨 먹은 일도, 답장을 미룬 숙제를 끝낸 일도 다 수고한 일이야.",
      options: [
        { id: "daily", label: "하루를 무사히 보낸 일", reply: "무사히 보내는 일이 제일 어려운 법이야. 정말 잘했어." },
        { id: "focus", label: "집중해서 해낸 일", reply: "삐뚤빼뚤해도 한 걸음 나아갔네. 나뭇잎에 꼭 적어둘게." },
        { id: "rest", label: "제대로 쉰 일", reply: "잘 쉬는 것도 중요한 일이야. 숲도 그렇게 숨을 고르거든." },
      ],
    },
    {
      id: "mood-temp",
      title: "지금 마음의 온도는 몇 도쯤 될까?",
      body: "뜨겁지도 차갑지도 않은 그대로의 온도를 느껴봐도 좋아. 정확하지 않아도 괜찮아.",
      options: [
        { id: "warm", label: "따뜻하고 포근해", reply: "포근한 온도구나. 오늘의 나무도 그 온기를 닮아 있을 거야." },
        { id: "cool", label: "조금 차분해", reply: "차분한 온도도 좋아. 잎 끝이 사르르 가라앉는 느낌이겠다." },
        { id: "hot", label: "뜨겁게 부글부글해", reply: "마음이 뜨거우면 잠시 바람을 쐬어도 좋아. 내가 옆에서 불어줄게." },
        { id: "cold", label: "차갑게 가라앉아 있어", reply: "차가운 마음엔 작은 불빛 하나면 충분해. 내가 곁에 머물러 있을게." },
      ],
    },
    {
      id: "laughed",
      title: "최근에 소리 내어 웃었던 순간이 있어?",
      body: "떠올리기만 해도 입꼬리가 올라가는 일이 있다면, 그건 마음의 작은 보물이야.",
      options: [
        { id: "with-people", label: "누군가와 웃었어", reply: "함께 웃는 순간은 오래 기억에 남지. 그 사람에게도 고마운 하루였을 거야." },
        { id: "alone", label: "혼자 웃었어", reply: "혼자 피식 웃은 하루라니, 나도 궁금해졌어." },
        { id: "not-yet", label: "요즘은 많이 못 웃었어", reply: "그럼 오늘은 내가 작은 웃음 하나 선물할게. 봐, 도토리만 한 미소!" },
      ],
    },
    {
      id: "forest-spot",
      title: "내 정원에서 제일 먼저 눈에 들어오는 곳은 어디야?",
      body: "누군가에게는 나무 아래 풀숲이, 누군가에게는 나뭇가지에 걸린 봉투가 먼저 보인대.",
      options: [
        { id: "tree", label: "한가운데 나무", reply: "나무는 숲의 심장이지. 나도 가끔 그 곁에 앉아 있어." },
        { id: "flowers", label: "꽃과 작은 장식들", reply: "작은 것들이 모여 정원의 표정을 만들어. 나에게도 꼭 보여줘." },
        { id: "sky", label: "하늘과 구름", reply: "하늘을 오래 보면 마음이 넓어져. 좋은 시선이야." },
      ],
    },
    {
      id: "window-sound",
      title: "지금 창밖(또는 주변)에서 들리는 소리는 뭐야?",
      body: "잠시 귀를 기울여봐. 세상이 조용히 너에게 보내는 소리가 있을지도 몰라.",
      options: [
        { id: "nature", label: "바람·새소리 같은 자연 소리", reply: "숲의 소리를 들었구나. 나도 그 소리를 좋아해." },
        { id: "city", label: "사람들·차 소리 같은 생활 소리", reply: "분주한 소리 속에서도 너는 잘 지내고 있구나." },
        { id: "quiet", label: "아주 조용해", reply: "조용함도 좋은 소리야. 그 안에서 마음이 편히 숨을 쉬어." },
      ],
    },
    {
      id: "kind-word",
      title: "오늘의 나에게 해주고 싶은 말이 있어?",
      body: "누군가에게 건네듯 다정하게 한마디 해봐도 좋아. 숲이 대신 기억해둘게.",
      options: [
        { id: "cheer", label: "정말 수고했어", reply: "그 말, 오늘의 너에게 꼭 들려주었으면 좋겠어." },
        { id: "rest", label: "오늘은 푹 쉬어도 돼", reply: "맞아. 쉬는 것도 마음을 키우는 소중한 돌봄이야." },
        { id: "tomorrow", label: "내일도 천천히 가보자", reply: "천천히 가는 길도 숲길이니까. 나도 옆에서 같이 걸을게." },
      ],
    },
    {
      id: "waiting",
      title: "이번 주에 기다려지는 일이 있어?",
      body: "큰 일이 아니어도 좋아. 주말의 늦잠, 맛있는 저녁처럼 작은 기다림도 하루를 살게 해.",
      options: [
        { id: "yes-big", label: "설레는 일정이 있어", reply: "와, 벌써부터 마음이 들뜨겠다. 좋은 시간이 되길 바랄게." },
        { id: "yes-small", label: "작은 기다림이 있어", reply: "작은 기다림이 제일 달콤하지. 나도 기다려질 것 같아." },
        { id: "no", label: "아직 없어", reply: "그럼 오늘 내가 편지 한 통을 기다림으로 선물할게." },
      ],
    },
    {
      id: "lingering",
      title: "오늘 하루 중 자꾸 생각나는 장면이 있어?",
      body: "길을 걷다가, 밥을 먹다가 문득 스쳐 지나간 장면 말이야. 마음이 그 장면에 머물러 있는 걸 수도 있어.",
      options: [
        { id: "person", label: "누군가의 얼굴이나 말", reply: "사람의 온기가 남은 날이구나. 좋은 마음이 오래 머물길." },
        { id: "scene", label: "풍경이나 빛", reply: "빛을 기억하는 사람은 마음이 맑아. 멋진 장면을 봤네." },
        { id: "worry", label: "걱정되는 일", reply: "그 걱정을 잠시 내려놓고 숨을 크게 한 번 쉬어봐. 혼자 품지 않아도 돼." },
      ],
    },
    {
      id: "comfort",
      title: "지친 마음을 토닥여줄 작은 습관이 있어?",
      body: "따뜻한 물 한 잔, 좋아하는 노래 한 곡, 창문 열기처럼 작은 습관이 마음을 쉬게 해줘.",
      options: [
        { id: "tea", label: "따뜻한 걸 마셔", reply: "손끝부터 따뜻해지는 느낌, 참 좋지. 오늘도 챙겨 마시길." },
        { id: "music", label: "노래를 들어", reply: "좋아하는 노래 한 곡이면 마음이 한결 가벼워지지." },
        { id: "walk", label: "잠깐 걸어 다녀", reply: "바람을 맞으며 걷는 것만으로도 생각이 정리되곤 해." },
        { id: "none", label: "아직 잘 모르겠어", reply: "그럼 오늘부터 '숲 들여다보기'를 하나 추가해보는 건 어때?" },
      ],
    },
    {
      id: "leaf-message",
      title: "숲에 한마디를 남길 수 있다면 뭐라고 할래?",
      body: "나뭇잎에 살짝 적어 바람에 보내는 마음이야. 짧아도 괜찮아.",
      options: [
        { id: "thanks", label: "고마워", reply: "고마운 마음은 숲을 더 푸르게 해. 나도 고마워." },
        { id: "cheer", label: "힘내자", reply: "좋아, 힘내자! 작은 목소리도 나무를 키우는 물방울이 돼." },
        { id: "hello", label: "안녕", reply: "안녕! 오늘도 숲이 너를 반겨." },
      ],
    },
  ];

  // 기본 장식 16종 (decoration-recipes.js BASIC_DECORATION_ITEM_KEYS와 같은 순서·배치 슬롯입니다).
  var BASIC_GIFTS = [
    { itemKey: "pink_wildflower", name: "분홍 들꽃", asset: "assets/decorations/pink-wildflower-wc.webp", slot: "front_bed_left", detail: "작은 들꽃이 나무 가까이에 피었어요." },
    { itemKey: "white_daisies", name: "하얀 데이지", asset: "assets/decorations/white-daisies-wc.webp", slot: "front_bed_right", detail: "하얀 데이지가 풀밭에 조용히 머물러요." },
    { itemKey: "mushroom_pair", name: "작은 버섯 두 개", asset: "assets/decorations/mushroom-pair-wc.webp", slot: "tree_base_left", detail: "작은 버섯 두 개가 나무 아래에 자랐어요." },
    { itemKey: "mossy_round_rock", name: "이끼 낀 둥근 돌", asset: "assets/decorations/mossy-round-rock-wc.webp", slot: "tree_base_right", detail: "이끼 낀 둥근 돌이 숲길 곁에 놓였어요." },
    { itemKey: "amber_mushroom", name: "주황 버섯", asset: "assets/decorations/amber-mushroom-wc.webp", slot: "meadow_left", detail: "햇살빛 주황 버섯이 풀숲에서 고개를 내밀었어요." },
    { itemKey: "leafy_pile", name: "낙엽 더미", asset: "assets/decorations/leafy-pile-wc.webp", slot: "meadow_right", detail: "바람이 모아둔 낙엽이 포근하게 쌓였어요." },
    { itemKey: "tiny_hedgehog", name: "작은 고슴도치", asset: "assets/decorations/tiny-hedgehog.webp", slot: "path_left", detail: "작은 고슴도치가 잠시 정원 가장자리에 쉬어가요." },
    { itemKey: "tiny_squirrel", name: "작은 다람쥐", asset: "assets/decorations/tiny-squirrel.webp", slot: "path_right", detail: "작은 다람쥐가 도토리를 꼭 안고 앉았어요." },
    { itemKey: "branch_letter", name: "낮은 가지의 봉투", asset: "assets/decorations/branch-letter-wc.webp", slot: "low_branch_left", detail: "낮은 가지에 작은 봉투 하나가 살며시 걸렸어요." },
    { itemKey: "forest_ribbon", name: "숲 리본", asset: "assets/decorations/forest-ribbon-wc.webp", slot: "low_branch_right", detail: "바람에 살랑이는 리본이 정원을 꾸며줘요." },
    { itemKey: "firefly_jar", name: "반딧불 병", asset: "assets/decorations/firefly-jar-wc.webp", slot: "back_garden_left", detail: "작은 빛들이 유리병 안에서 조용히 반짝여요." },
    { itemKey: "little_sign", name: "작은 표지판", asset: "assets/decorations/little-sign-wc.webp", slot: "back_garden_right", detail: "숲길을 가리키는 작은 표지판이 세워졌어요." },
    // V3(2027-01-01): 매일 기본 장식 4종 추가 (12 → 16종)
    { itemKey: "acorn_mug", name: "도토리 찻잔", asset: "assets/decorations/acorn-mug-wc.webp", slot: "back_garden_left", detail: "따뜻한 차가 담긴 도토리 찻잔이 숲 티타임을 기다려요." },
    { itemKey: "stone_stepping", name: "조약돌 디딤돌", asset: "assets/decorations/stone-stepping-wc.webp", slot: "path_left", detail: "조약돌 디딤돌이 정원 길을 조용히 이어 줘요." },
    { itemKey: "paper_windmill", name: "종이 바람개비", asset: "assets/decorations/paper-windmill-wc.webp", slot: "back_garden_right", detail: "바람이 불 때마다 종이 바람개비가 빙글 돌아요." },
    { itemKey: "mini_bench", name: "작은 나무 벤치", asset: "assets/decorations/mini-bench-wc.webp", slot: "meadow_right", detail: "잠시 쉬어 가는 작은 나무 벤치가 놓였어요." },
  ];

  var state = {
    carrier: null,
    card: null,
    modal: null,
    modalLetterId: "",
    selectedOptionId: "",
    activeScopeKey: "",
  };

  function safeGet(key) {
    try { return window.localStorage.getItem(key) || ""; } catch (e) { return ""; }
  }
  function safeSet(key, value) {
    try { window.localStorage.setItem(key, value); } catch (e) { /* 저장소가 막혀도 편지는 화면에서 동작합니다. */ }
  }
  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }
  function hashString(value) {
    var hash = 2166136261;
    var text = String(value || "");
    for (var i = 0; i < text.length; i += 1) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
  }
  function kstDateKey(date) {
    var d = date instanceof Date ? date : new Date();
    try {
      return new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
      }).format(d);
    } catch (e) {
      return d.toISOString().slice(0, 10);
    }
  }
  function formatKoreanDate(iso) {
    var d = new Date(iso || Date.now());
    if (isNaN(d.getTime())) return "";
    try {
      return new Intl.DateTimeFormat("ko-KR", {
        timeZone: "Asia/Seoul", month: "long", day: "numeric", weekday: "short",
      }).format(d);
    } catch (e) {
      return "";
    }
  }
  function isPreviewQuery() {
    try {
      var q = new URLSearchParams(window.location.search);
      return q.get("qa") === "1" || q.has("welcomePreview") || q.has("firstDayQa") || q.has("tutorialPreview") || q.has("adPreview");
    } catch (e) {
      return false;
    }
  }

  function bridgeSnapshot() {
    try {
      if (typeof window.__todayForestGetGardenSnapshot === "function") {
        return window.__todayForestGetGardenSnapshot() || null;
      }
    } catch (e) { /* 앱 상태를 아직 읽지 못하면 다음 동기화에서 다시 시도합니다. */ }
    return null;
  }

  function currentScope() {
    var snapshot = bridgeSnapshot();
    if (!snapshot) return null;
    if (snapshot.guest) return { key: "guest", guest: true, snapshot: snapshot };
    if (snapshot.userId) return { key: "u-" + snapshot.userId, guest: false, snapshot: snapshot };
    return null;
  }

  function storageKeyFor(scopeKey) {
    return STORAGE_PREFIX + ":" + scopeKey;
  }

  function loadStore(scopeKey) {
    var fallback = { version: 1, letters: [], rewards: [], fragments: 0 };
    var raw = safeGet(storageKeyFor(scopeKey));
    if (!raw) return fallback;
    try {
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return fallback;
      return {
        version: 1,
        letters: Array.isArray(parsed.letters) ? parsed.letters.filter(function (l) { return l && l.id && l.dateKey; }) : [],
        rewards: Array.isArray(parsed.rewards) ? parsed.rewards.filter(function (r) { return r && r.itemKey; }) : [],
        fragments: Math.max(0, Number(parsed.fragments) || 0),
      };
    } catch (e) {
      return fallback;
    }
  }
  function saveStore(scopeKey, store) {
    store.letters = (store.letters || []).slice(-21);
    safeSet(storageKeyFor(scopeKey), JSON.stringify(store));
  }

  function questionById(id) {
    for (var i = 0; i < QUESTIONS.length; i += 1) {
      if (QUESTIONS[i].id === id) return QUESTIONS[i];
    }
    return QUESTIONS[0];
  }

  // 오늘의 편지를 준비합니다. 답장하지 않은 편지가 있으면 그 편지가 계속 기다립니다.
  function ensureLetter(scopeKey, snapshot, store) {
    var todayKey = kstDateKey(new Date());
    var pending = null;
    for (var i = store.letters.length - 1; i >= 0; i -= 1) {
      if (!store.letters[i].repliedAt) { pending = store.letters[i]; break; }
    }
    if (pending) return pending;

    // 하루 1통: 오늘 이미 답장한 편지가 있으면(어제 편지를 오늘 답장한 경우 포함) 오늘은 새 편지를 만들지 않습니다.
    var repliedToday = false;
    for (var j = 0; j < store.letters.length; j += 1) {
      var repliedAt = store.letters[j].repliedAt;
      if (repliedAt && kstDateKey(new Date(repliedAt)) === todayKey) { repliedToday = true; break; }
    }
    if (repliedToday) return null;

    var seed = (snapshot.userId || "guest") + ":" + todayKey;
    var question = QUESTIONS[hashString(seed + ":question") % QUESTIONS.length];
    var animalKind = FRIEND_ORDER[hashString(seed + ":friend") % FRIEND_ORDER.length];
    var letter = {
      id: "npc-forest-letter-" + todayKey + "-" + animalKind,
      dateKey: todayKey,
      animalKind: animalKind,
      questionId: question.id,
      createdAt: new Date().toISOString(),
      readAt: null,
      repliedAt: null,
      answerOptionId: "",
      answerLabel: "",
      answerText: "",
      reward: null,
    };
    store.letters.push(letter);
    saveStore(scopeKey, store);
    return letter;
  }

  function pickReward(snapshot, store) {
    var owned = {};
    (snapshot.foundItemKeys || []).forEach(function (key) { owned[key] = true; });
    (store.rewards || []).forEach(function (reward) { if (reward && reward.itemKey) owned[reward.itemKey] = true; });
    for (var i = 0; i < BASIC_GIFTS.length; i += 1) {
      if (!owned[BASIC_GIFTS[i].itemKey]) return BASIC_GIFTS[i];
    }
    return null;
  }

  function rewardFoundItems(scopeKey, store) {
    var seen = {};
    var items = [];
    (store.rewards || []).forEach(function (reward, index) {
      if (!reward || !reward.itemKey || seen[reward.itemKey]) return;
      var gift = null;
      for (var i = 0; i < BASIC_GIFTS.length; i += 1) {
        if (BASIC_GIFTS[i].itemKey === reward.itemKey) { gift = BASIC_GIFTS[i]; break; }
      }
      if (!gift) return;
      seen[reward.itemKey] = true;
      items.push({
        id: "npc-letter-reward-" + (reward.id || index),
        recordId: null,
        itemKey: gift.itemKey,
        placementSlot: gift.slot,
        storageState: "placed",
        foundAt: reward.grantedAt || new Date().toISOString(),
        isLetterGift: true,
      });
    });
    return items;
  }

  function showToast(message) {
    try {
      if (typeof window.__todayForestShowToast === "function") {
        window.__todayForestShowToast(message, 4200);
        return;
      }
    } catch (e) { /* 토스트를 못 보여줘도 편지 루프는 계속됩니다. */ }
  }

  function objectParticle(word) {
    var text = String(word || "").trim();
    var last = text.slice(-1);
    var code = last.charCodeAt(0);
    var hasBatchim = code >= 0xAC00 && code <= 0xD7A3 && (code - 0xAC00) % 28 !== 0;
    return hasBatchim ? "\uc744" : "\ub97c";
  }

  function isGardenVisible() {
    var app = document.getElementById("gardenApp");
    return Boolean(app && !app.classList.contains("hidden"));
  }

  function ensureCarrier() {
    if (state.carrier) return state.carrier;
    var stage = document.getElementById("gardenStage");
    if (!stage) return null;
    var button = document.createElement("button");
    button.type = "button";
    button.id = "animalLetterCarrier";
    button.className = "animal-letter-carrier";
    button.hidden = true;
    button.setAttribute("aria-label", "숲친구가 물고 온 오늘의 안부 편지 열기");
    button.innerHTML =
      '<span class="animal-letter-carrier-bubble" id="animalLetterCarrierBubble">오늘의 안부 편지</span>' +
      '<img class="animal-letter-carrier-art" id="animalLetterCarrierArt" src="" alt="" />' +
      '<span class="animal-letter-carrier-envelope" aria-hidden="true">✉</span>';
    button.addEventListener("click", function (event) {
      event.preventDefault();
      event.stopPropagation();
      var scope = currentScope();
      if (!scope) return;
      var store = loadStore(scope.key);
      var letter = ensureLetter(scope.key, scope.snapshot, store);
      if (!letter) return;
      openLetterModal(letter.id);
    });
    stage.appendChild(button);
    state.carrier = button;
    return button;
  }

  function ensureLettersCard() {
    if (state.card && document.body.contains(state.card)) return state.card;
    var sheet = document.getElementById("lettersSheet");
    if (!sheet) return null;
    var section = document.createElement("section");
    section.id = "animalLetterCard";
    section.className = "animal-letter-card";
    section.setAttribute("aria-label", "숲친구의 안부 편지");
    var anchor = sheet.querySelector(".write-letter-box");
    if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(section, anchor);
    else sheet.appendChild(section);
    section.addEventListener("click", function (event) {
      var button = event.target && event.target.closest ? event.target.closest("[data-animal-letter-open]") : null;
      if (!button) return;
      var letterId = button.getAttribute("data-animal-letter-open");
      if (letterId) openLetterModal(letterId);
    });
    state.card = section;
    return section;
  }

  function renderCard(letter, scope) {
    var card = ensureLettersCard();
    if (!card) return;
    if (!letter) {
      card.innerHTML =
        '<div class="animal-letter-card-art" aria-hidden="true">🌿</div>' +
        '<div class="animal-letter-card-copy">' +
          '<p class="animal-letter-card-kicker">FOREST FRIEND LETTER</p>' +
          '<b>오늘의 안부 편지는 다 전했어요</b>' +
          '<small>내일 다시 숲친구가 편지를 물고 올게요.</small>' +
        '</div>';
      return;
    }
    var friend = FRIENDS[letter.animalKind] || FRIENDS.bird;
    var question = questionById(letter.questionId);
    var pending = !letter.repliedAt;
    card.innerHTML =
      '<div class="animal-letter-card-art" aria-hidden="true"><img src="' + escapeHtml(friend.asset) + '" alt="" /><i>✉</i></div>' +
      '<div class="animal-letter-card-copy">' +
        '<p class="animal-letter-card-kicker">FOREST FRIEND LETTER</p>' +
        '<b>' + escapeHtml(friend.name) + '가 물고 온 ' + (pending ? '오늘의 안부 편지' : '안부 편지') + '</b>' +
        '<small>' + (pending ? escapeHtml(question.title) : (scope.guest ? '맛보기 답장을 남겼어요. 카카오로 시작하면 선물이 내 정원에 남아요.' : '답장을 보냈어요. 내일 다시 안부를 물어올게요.')) + '</small>' +
      '</div>' +
      '<button class="animal-letter-card-button" type="button" data-animal-letter-open="' + escapeHtml(letter.id) + '">' +
        (pending ? '편지 열어보기' : '다시 보기') +
      '</button>';
  }

  function ensureModal() {
    if (state.modal) return state.modal;
    var backdrop = document.createElement("div");
    backdrop.id = "animalLetterModal";
    backdrop.className = "animal-letter-backdrop";
    backdrop.hidden = true;
    backdrop.innerHTML =
      '<section class="animal-letter-dialog" role="dialog" aria-modal="true" aria-labelledby="animalLetterTitle">' +
        '<button class="animal-letter-close" type="button" aria-label="안부 편지 닫기">×</button>' +
        '<div class="animal-letter-view" data-animal-letter-view></div>' +
      '</section>';
    document.body.appendChild(backdrop);
    backdrop.addEventListener("click", function (event) {
      if (event.target === backdrop || (event.target && event.target.closest && event.target.closest(".animal-letter-close"))) {
        closeLetterModal();
      }
    });
    backdrop.addEventListener("click", handleModalClick);
    backdrop.addEventListener("change", handleModalChange);
    backdrop.addEventListener("input", handleModalInput);
    state.modal = backdrop;
    return backdrop;
  }

  function modalView() {
    return state.modal ? state.modal.querySelector("[data-animal-letter-view]") : null;
  }

  function closeLetterModal() {
    if (!state.modal || state.modal.hidden) return;
    state.modal.hidden = true;
    document.body.classList.remove("animal-letter-open");
    state.modalLetterId = "";
    state.selectedOptionId = "";
    var carrier = state.carrier;
    if (carrier && !carrier.hidden) carrier.focus({ preventScroll: true });
  }

  function renderLetterView(letter, scope) {
    var view = modalView();
    if (!view) return;
    var friend = FRIENDS[letter.animalKind] || FRIENDS.bird;
    var question = questionById(letter.questionId);
    var answered = Boolean(letter.repliedAt);
    if (answered) {
      renderRewardView(letter, scope);
      return;
    }
    state.selectedOptionId = "";
    view.innerHTML =
      '<div class="animal-letter-head">' +
        '<img class="animal-letter-friend-art" src="' + escapeHtml(friend.asset) + '" alt="' + escapeHtml(friend.name) + '" />' +
        '<div>' +
          '<p class="animal-letter-kicker">FOREST FRIEND LETTER · ' + escapeHtml(formatKoreanDate(letter.createdAt)) + '</p>' +
          '<p class="animal-letter-from">' + escapeHtml(friend.greeting) + '</p>' +
        '</div>' +
      '</div>' +
      '<h2 id="animalLetterTitle" class="animal-letter-title">' + escapeHtml(question.title) + '</h2>' +
      '<p class="animal-letter-body">' + escapeHtml(question.body) + '</p>' +
      '<fieldset class="animal-letter-options">' +
        '<legend>따뜻한 답장을 골라볼까?</legend>' +
        question.options.map(function (option) {
          return '<button type="button" class="animal-letter-option" data-letter-option="' + escapeHtml(option.id) + '" aria-pressed="false">' + escapeHtml(option.label) + '</button>';
        }).join("") +
      '</fieldset>' +
      '<label class="animal-letter-text-label" for="animalLetterText">한 줄 덧붙이기 <small>(선택)</small></label>' +
      '<textarea id="animalLetterText" class="animal-letter-text" maxlength="80" rows="2" placeholder="하고 싶은 말을 한 줄만 남겨도 좋아요.">' + escapeHtml(letter.answerText || "") + '</textarea>' +
      '<p class="animal-letter-reply-note">답장을 보내면 ' + escapeHtml(friend.name) + '가 작은 선물을 하나 물어다 줄 거예요.</p>' +
      '<button type="button" class="animal-letter-submit" data-letter-submit disabled>답장 보내기</button>' +
      '<p class="animal-letter-footnote">' + (scope.guest ? '맛보기에서는 편지 답장과 선물이 저장되지 않아요.' : '편지 답장은 이 기기에 조용히 남아요.') + '</p>';
  }

  function renderRewardView(letter, scope) {
    var view = modalView();
    if (!view) return;
    var friend = FRIENDS[letter.animalKind] || FRIENDS.bird;
    var question = questionById(letter.questionId);
    var chosen = null;
    (question.options || []).forEach(function (option) {
      if (option.id === letter.answerOptionId) chosen = option;
    });
    var reward = letter.reward || {};
    var isFragment = reward.type === "fragment";
    var rewardMarkup = isFragment
      ? '<div class="animal-letter-reward-art is-fragment" aria-hidden="true">🍃</div>' +
        '<strong class="animal-letter-reward-name">숲의 기념 조각 +1</strong>' +
        '<p class="animal-letter-reward-detail">기본 장식을 모두 모아, 작은 숲의 기념 조각을 선물로 챙겨왔어요. 기념 조각은 추억처럼 모아 두는 조각이에요. (모은 기념 조각 ' + Number(reward.fragmentTotal || 1) + '개)</p>'
      : '<div class="animal-letter-reward-art" aria-hidden="true"><img src="' + escapeHtml(reward.asset || "") + '" alt="" /></div>' +
        '<strong class="animal-letter-reward-name">' + escapeHtml(reward.name || "작은 선물") + '</strong>' +
        '<p class="animal-letter-reward-detail">' + escapeHtml(reward.detail || "정원에 살며시 자리를 잡았어요.") + '</p>';
    view.innerHTML =
      '<div class="animal-letter-reward-view">' +
        '<p class="animal-letter-kicker">FOREST FRIEND LETTER · 답장 보냄</p>' +
        '<div class="animal-letter-reward-friend">' +
          '<img src="' + escapeHtml(friend.asset) + '" alt="" />' +
          '<p>' + escapeHtml(chosen ? chosen.reply : "답장을 잘 받았어! 고마워.") + '</p>' +
        '</div>' +
        (letter.answerLabel || letter.answerText
          ? '<p class="animal-letter-reward-answer">내 답장 · ' + escapeHtml(letter.answerLabel || "") + (letter.answerText ? (letter.answerLabel ? ' / ' : '') + escapeHtml(letter.answerText) : "") + '</p>'
          : "") +
        '<div class="animal-letter-reward-card">' +
          '<span class="animal-letter-reward-kicker">' + escapeHtml(friend.name) + '가 물어다 준 작은 선물</span>' +
          rewardMarkup +
          '<small class="animal-letter-reward-destination">' + (
            scope.guest
              ? '맛보기 정원에 살며시 놓았어요. 카카오로 시작하면 내 정원에 남아요.'
              : '정원에 살며시 놓았어요.'
          ) + '</small>' +
          (isFragment || scope.guest ? '' : '<small class="animal-letter-reward-point">작업실 포인트 연동 중이면 +5P도 함께 적립돼요.</small>') +
        '</div>' +
        (scope.guest
          ? '<button type="button" class="animal-letter-submit" data-letter-guest-cta>카카오로 시작하고 내 정원에 받기</button>' +
            '<button type="button" class="animal-letter-secondary" data-letter-close>맛보기 계속 보기</button>'
          : '<button type="button" class="animal-letter-submit" data-letter-close>정원으로 돌아가기</button>') +
      '</div>';
  }

  function refreshSubmitState() {
    if (!state.modal) return;
    var submit = state.modal.querySelector("[data-letter-submit]");
    if (!submit) return;
    var text = state.modal.querySelector("#animalLetterText");
    var hasText = Boolean(text && String(text.value || "").trim());
    submit.disabled = !(state.selectedOptionId || hasText);
  }

  function handleModalClick(event) {
    var target = event.target;
    if (!target || !target.closest) return;
    var optionButton = target.closest("[data-letter-option]");
    if (optionButton) {
      state.selectedOptionId = optionButton.getAttribute("data-letter-option") || "";
      state.modal.querySelectorAll("[data-letter-option]").forEach(function (button) {
        var selected = button === optionButton;
        button.classList.toggle("is-selected", selected);
        button.setAttribute("aria-pressed", String(selected));
      });
      refreshSubmitState();
      return;
    }
    if (target.closest("[data-letter-submit]")) {
      submitReply();
      return;
    }
    if (target.closest("[data-letter-close]")) {
      closeLetterModal();
      return;
    }
    if (target.closest("[data-letter-guest-cta]")) {
      closeLetterModal();
      var kakao = document.getElementById("guestPreviewKakao");
      if (kakao) kakao.click();
    }
  }

  function handleModalChange() { refreshSubmitState(); }
  function handleModalInput() { refreshSubmitState(); }

  function submitReply() {
    var scope = currentScope();
    if (!scope || !state.modalLetterId) return;
    var store = loadStore(scope.key);
    var letter = null;
    for (var i = store.letters.length - 1; i >= 0; i -= 1) {
      if (store.letters[i].id === state.modalLetterId) { letter = store.letters[i]; break; }
    }
    if (!letter || letter.repliedAt) return;
    var question = questionById(letter.questionId);
    var chosen = null;
    (question.options || []).forEach(function (option) {
      if (option.id === state.selectedOptionId) chosen = option;
    });
    var textarea = state.modal.querySelector("#animalLetterText");
    var answerText = textarea ? String(textarea.value || "").trim().slice(0, 80) : "";
    if (!chosen && !answerText) return;

    var gift = pickReward(scope.snapshot, store);
    var reward;
    if (gift) {
      reward = {
        type: "decoration",
        itemKey: gift.itemKey,
        name: gift.name,
        detail: gift.detail,
        asset: gift.asset,
      };
      store.rewards.push({
        id: letter.id + "-gift",
        itemKey: gift.itemKey,
        grantedAt: new Date().toISOString(),
        dateKey: letter.dateKey,
        letterId: letter.id,
      });
    } else {
      store.fragments = Math.max(0, Number(store.fragments) || 0) + 1;
      reward = { type: "fragment", fragmentTotal: store.fragments };
    }

    letter.repliedAt = new Date().toISOString();
    letter.answerOptionId = chosen ? chosen.id : "";
    letter.answerLabel = chosen ? chosen.label : "";
    letter.answerText = answerText;
    letter.reward = reward;
    saveStore(scope.key, store);

    // 작업실 포인트 연동(blog-points-link.js)은 기존 숲 편지와 같은 이벤트로 +5P를 적립합니다.
    if (!scope.guest) {
      try {
        window.dispatchEvent(new CustomEvent("todayforest:garden-letter-sent", {
          detail: { letterId: letter.id, source: "animal_letter", animalKind: letter.animalKind },
        }));
      } catch (e) { /* 포인트 이벤트를 보내지 못해도 답장·선물은 이미 저장됐습니다. */ }
    }
    try {
      window.dispatchEvent(new CustomEvent("todayforest:animal-letter-reward", {
        detail: { letterId: letter.id, itemKey: reward.itemKey || "", type: reward.type },
      }));
    } catch (e) { /* 정원 다시 그리기 요청은 실패해도 위험하지 않습니다. */ }

    renderRewardView(letter, scope);
    showToast(
      reward.type === "decoration"
        ? "🌿 " + (FRIENDS[letter.animalKind] || FRIENDS.bird).name + "가 「" + reward.name + "」" + objectParticle(reward.name) + " 물어다 줬어요!"
        : "🌿 " + (FRIENDS[letter.animalKind] || FRIENDS.bird).name + "가 숲의 기념 조각을 물어다 줬어요!"
    );
    sync();
  }

  function openLetterModal(letterId) {
    var scope = currentScope();
    if (!scope) return;
    var store = loadStore(scope.key);
    var letter = null;
    for (var i = store.letters.length - 1; i >= 0; i -= 1) {
      if (store.letters[i].id === letterId) { letter = store.letters[i]; break; }
    }
    if (!letter) letter = ensureLetter(scope.key, scope.snapshot, store);
    if (!letter) return;
    if (!letter.readAt) {
      letter.readAt = new Date().toISOString();
      saveStore(scope.key, store);
    }
    var modal = ensureModal();
    state.modalLetterId = letter.id;
    state.selectedOptionId = "";
    modal.hidden = false;
    document.body.classList.add("animal-letter-open");
    renderLetterView(letter, scope);
    var focusTarget = modal.querySelector("[data-letter-option]") || modal.querySelector(".animal-letter-close");
    if (focusTarget) window.setTimeout(function () { focusTarget.focus({ preventScroll: true }); }, 40);
  }

  function sync() {
    if (isPreviewQuery()) return;
    var scope = currentScope();
    var carrier = ensureCarrier();
    if (!scope || !isGardenVisible()) {
      if (carrier) carrier.hidden = true;
      state.activeScopeKey = "";
      return;
    }
    var store = loadStore(scope.key);
    var letter = ensureLetter(scope.key, scope.snapshot, store);
    var pending = letter && !letter.repliedAt;
    state.activeScopeKey = scope.key;

    if (carrier) {
      if (pending) {
        var friend = FRIENDS[letter.animalKind] || FRIENDS.bird;
        var bubble = carrier.querySelector("#animalLetterCarrierBubble");
        var art = carrier.querySelector("#animalLetterCarrierArt");
        if (art) {
          art.src = friend.asset;
          art.alt = friend.name;
        }
        if (bubble) bubble.textContent = letter.dateKey === kstDateKey(new Date()) ? "오늘의 안부 편지" : "기다리는 답장";
        carrier.dataset.animal = friend.kind;
        carrier.dataset.letterId = letter.id;
        carrier.setAttribute("aria-label", friend.name + "가 물고 온 안부 편지 열기 · " + questionById(letter.questionId).title);
        carrier.hidden = false;
      } else {
        carrier.hidden = true;
      }
    }
    renderCard(letter, scope);
  }

  function getRewardFoundItems() {
    if (isPreviewQuery()) return [];
    var scope = currentScope();
    if (!scope) return [];
    var store = loadStore(scope.key);
    return rewardFoundItems(scope.key, store);
  }

  window.TodayForestAnimalLetters = {
    sync: sync,
    openTodayLetter: function () {
      var scope = currentScope();
      if (!scope) return;
      var store = loadStore(scope.key);
      var letter = ensureLetter(scope.key, scope.snapshot, store);
      if (letter) openLetterModal(letter.id);
    },
    getRewardFoundItems: getRewardFoundItems,
    // 검수용: 저장소 초기화 없이 상태만 확인합니다.
    debugState: function () {
      var scope = currentScope();
      if (!scope) return null;
      var store = loadStore(scope.key);
      return { scopeKey: scope.key, letters: store.letters.slice(-3), rewards: store.rewards, fragments: store.fragments };
    },
  };

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") closeLetterModal();
  });
  window.addEventListener("todayforest:garden-session-ready", function () {
    window.setTimeout(sync, 120);
  });
  window.addEventListener("todayforest:garden-record-saved", function () {
    window.setTimeout(sync, 60);
  });
  window.addEventListener("todayforest:animal-letter-reward", function () {
    window.setTimeout(sync, 30);
  });
  window.addEventListener("pageshow", function () { sync(); });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () { window.setTimeout(sync, 80); }, { once: true });
  } else {
    window.setTimeout(sync, 80);
  }
  // 날짜가 바뀌거나 자정을 넘겼을 때 새 편지를 준비합니다.
  window.setInterval(function () {
    if (!document.hidden) sync();
  }, 60000);
})();
