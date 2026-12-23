/* =========================================================
 * 오늘의숲 · 숲 사운드 & 나무 쓰다듬기 (forest-ambience-sfx.js)
 *
 * - 외부 오디오 파일 없이 Web Audio API만으로 만드는 은은한 숲 환경음과
 *   맑은 목금·마림바 느낌의 상호작용 효과음 (에셋 0KB)
 * - 정원 상단 HUD의 작은 사운드 토글(🔇/🔊). 기본 OFF, 켜면 localStorage에 기억합니다.
 * - 정원 나무를 클릭/탭하면 나무가 살랑 흔들리고, 작은 하트·잎사귀 파티클과
 *   따뜻한 한마디 말풍선이 떠요. (오늘의 숲 미션 1번과 todayforest:tree-petted 이벤트로 연결)
 * ========================================================= */
(function () {
  "use strict";

  var SOUND_STORAGE_KEY = "todayforest-forest-sound-v1";
  var PET_LINE_STORAGE_KEY = "todayforest-tree-pet-lines-v1";
  var TIME_SLOTS = ["morning", "day", "sunset", "night"];

  var PET_LINES = [
    "오늘도 천천히 잘 자라고 있어요 🌱",
    "따뜻한 손길이 느껴져요 🍃",
    "당신의 하루가 포근하길 바라요 ☀️",
    "잎끝이 살랑, 기분이 좋아졌어요 🌿",
    "여기서 잠깐 쉬어가도 괜찮아요 🍀",
    "오늘 남긴 마음이 고스란히 스며들고 있어요 💚",
    "하루만큼 조금 더 자랐어요 ✨",
    "바람이 나뭇잎에 안부를 전했어요 🍂",
  ];
  var PET_PARTICLE_ICONS = ["💚", "🍃", "✨", "🌿", "💛", "🌱"];

  // 목금·마림바 느낌의 펜타토닉 음계(Hz)
  var NOTES = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

  var state = {
    enabled: false,
    slot: "day",
    worldMode: false,
    noteIndex: 0,
    lineIndex: 0,
    lastClickNoteAt: 0,
    bubbleTimer: 0,
    bubbleHideTimer: 0,
    petClassTimer: 0,
    hintTimer: 0,
    particlesTimer: 0,
  };

  var els = {
    toggle: null,
    stage: null,
    treeWrap: null,
    bubble: null,
    particleLayer: null,
  };

  var audio = {
    ctx: null,
    master: null,
    ambienceBus: null,
    wind: null,
    timers: [],
    nodes: [],
  };

  /* ---------- 저장소 도우미 ---------- */
  function safeGet(key) {
    try { return window.localStorage.getItem(key) || ""; } catch (e) { return ""; }
  }
  function safeSet(key, value) {
    try { window.localStorage.setItem(key, value); } catch (e) { /* 저장이 막혀도 이번 화면에서는 동작합니다. */ }
  }
  function readEnabled() {
    return safeGet(SOUND_STORAGE_KEY) === "on";
  }
  function kstDateKey() {
    try {
      return new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
      }).format(new Date());
    } catch (e) {
      return new Date().toISOString().slice(0, 10);
    }
  }
  function scopeKey() {
    try {
      if (typeof window.__todayForestGetGardenSnapshot === "function") {
        var snap = window.__todayForestGetGardenSnapshot();
        if (snap && snap.guest) return "guest";
        if (snap && snap.userId) return "u-" + snap.userId;
      }
    } catch (e) { /* 앱 상태를 읽지 못해도 연출은 동작합니다. */ }
    return "guest";
  }
  function isPreviewQuery() {
    try {
      var q = new URLSearchParams(window.location.search);
      return q.get("qa") === "1" || q.has("welcomePreview") || q.has("firstDayQa") || q.has("tutorialPreview") || q.has("adPreview");
    } catch (e) {
      return false;
    }
  }

  /* ---------- 정원 요소 ---------- */
  function bindElements() {
    els.stage = document.getElementById("gardenStage");
    els.treeWrap = document.getElementById("treeWrap");
  }

  function injectToggle() {
    if (document.getElementById("forestSoundToggle")) {
      els.toggle = document.getElementById("forestSoundToggle");
      return;
    }
    var header = document.querySelector("#gardenApp .garden-header");
    if (!header) return;
    var tools = document.createElement("div");
    tools.className = "forest-hud-tools";
    tools.id = "forestHudTools";
    var button = document.createElement("button");
    button.type = "button";
    button.id = "forestSoundToggle";
    button.className = "forest-sound-toggle";
    button.setAttribute("aria-pressed", "false");
    button.setAttribute("aria-label", "숲 소리 켜기");
    button.title = "숲 소리 켜기";
    button.innerHTML = '<span class="forest-sound-icon" aria-hidden="true">🔇</span>';
    tools.appendChild(button);
    var actions = header.querySelector(".header-actions");
    if (actions) actions.appendChild(tools);
    else header.appendChild(tools);
    els.toggle = button;
    button.addEventListener("click", function () {
      toggleSound();
    });
  }

  function renderToggle() {
    if (!els.toggle) return;
    var icon = els.toggle.querySelector(".forest-sound-icon");
    if (icon) icon.textContent = state.enabled ? "🔊" : "🔇";
    els.toggle.classList.toggle("is-on", state.enabled);
    els.toggle.dataset.soundState = state.enabled ? "on" : "off";
    els.toggle.setAttribute("aria-pressed", String(state.enabled));
    els.toggle.setAttribute("aria-label", state.enabled ? "숲 소리 끄기" : "숲 소리 켜기");
    els.toggle.title = state.enabled ? "숲 소리 끄기" : "숲 소리 켜기";
  }

  function currentTimeSlot() {
    var stage = document.getElementById("gardenStage");
    var slot = stage && stage.dataset ? stage.dataset.timeOfDay : "";
    if (TIME_SLOTS.indexOf(slot) === -1) slot = "day";
    state.slot = slot;
    return slot;
  }

  /* ---------- Web Audio 합성 ---------- */
  function ensureContext() {
    if (audio.ctx) return audio.ctx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      audio.ctx = new AC();
    } catch (e) {
      return null;
    }
    audio.master = audio.ctx.createGain();
    audio.master.gain.value = 0.55;
    audio.master.connect(audio.ctx.destination);
    audio.ambienceBus = audio.ctx.createGain();
    audio.ambienceBus.gain.value = 0.0;
    audio.ambienceBus.connect(audio.master);
    return audio.ctx;
  }

  function createNoiseBuffer(ctx) {
    var seconds = 2.4;
    var length = Math.floor(ctx.sampleRate * seconds);
    var buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    var data = buffer.getChannelData(0);
    var lastOut = 0;
    for (var i = 0; i < length; i += 1) {
      var white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.02 * white) / 1.02;
      data[i] = lastOut * 3.2;
    }
    // 이음새가 들리지 않도록 시작과 끝을 짧게 부드럽게 이어 줍니다.
    var edge = Math.min(2200, Math.floor(length / 4));
    for (var j = 0; j < edge; j += 1) {
      var fade = j / edge;
      data[j] *= fade;
      data[length - 1 - j] *= fade;
    }
    return buffer;
  }

  function startWind(ctx) {
    if (audio.wind) return;
    var source = ctx.createBufferSource();
    source.buffer = createNoiseBuffer(ctx);
    source.loop = true;
    var filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = state.slot === "night" ? 360 : 520;
    filter.Q.value = 0.4;
    var gain = ctx.createGain();
    gain.gain.value = 0.0;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(audio.ambienceBus);
    // 아주 느린 숨결처럼 바람의 세기가 오르내립니다.
    var lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07 + Math.random() * 0.03;
    var lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.035;
    var base = ctx.createConstantSource ? ctx.createConstantSource() : null;
    if (base) {
      base.offset.value = state.slot === "night" ? 0.05 : 0.075;
      base.connect(gain.gain);
      base.start();
      audio.nodes.push(base);
    } else {
      gain.gain.value = 0.06;
    }
    lfo.connect(lfoGain);
    lfoGain.connect(gain.gain);
    try { source.start(); } catch (e) {}
    try { lfo.start(); } catch (e) {}
    audio.wind = { source: source, filter: filter, gain: gain, lfo: lfo, lfoGain: lfoGain };
  }

  function voiceTone(freq, opts) {
    var ctx = ensureContext();
    if (!ctx) return;
    if (audio.ctx.state === "suspended" && state.enabled) {
      audio.ctx.resume().catch(function () {});
    }
    var options = opts || {};
    var now = ctx.currentTime + (options.delay || 0);
    var duration = options.duration || 0.5;
    var peak = options.gain == null ? 0.16 : options.gain;
    var dest = options.ambience ? audio.ambienceBus : audio.master;
    if (!dest) return;

    var osc = ctx.createOscillator();
    osc.type = options.type || "sine";
    osc.frequency.setValueAtTime(freq, now);
    if (options.sweepTo) osc.frequency.exponentialRampToValueAtTime(options.sweepTo, now + duration * 0.85);

    var gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + duration + 0.05);

    // 마림바처럼 맑게 울리는 은은한 배음
    if (options.overtone) {
      var osc2 = ctx.createOscillator();
      osc2.type = "sine";
      osc2.frequency.setValueAtTime(freq * 2, now);
      var gain2 = ctx.createGain();
      gain2.gain.setValueAtTime(0.0001, now);
      gain2.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak * 0.28), now + 0.008);
      gain2.gain.exponentialRampToValueAtTime(0.0001, now + duration * 0.55);
      osc2.connect(gain2);
      gain2.connect(dest);
      osc2.start(now);
      osc2.stop(now + duration * 0.6 + 0.05);
    }
  }

  function playClickNote(forceIndex) {
    if (!state.enabled) return;
    var now = Date.now();
    if (now - state.lastClickNoteAt < 55) return;
    state.lastClickNoteAt = now;
    var index = forceIndex == null ? state.noteIndex : forceIndex;
    state.noteIndex = (state.noteIndex + 1) % NOTES.length;
    voiceTone(NOTES[index % NOTES.length], { duration: 0.42, gain: 0.11, overtone: true });
  }

  function playSparkle() {
    if (!state.enabled) return;
    voiceTone(NOTES[2], { duration: 0.3, gain: 0.08, overtone: true, delay: 0 });
    voiceTone(NOTES[4], { duration: 0.34, gain: 0.075, overtone: true, delay: 0.07 });
    voiceTone(NOTES[5], { duration: 0.4, gain: 0.07, overtone: true, delay: 0.14 });
  }

  function playPetChime() {
    if (!state.enabled) return;
    voiceTone(NOTES[1], { duration: 0.46, gain: 0.1, overtone: true, delay: 0 });
    voiceTone(NOTES[3], { duration: 0.54, gain: 0.09, overtone: true, delay: 0.1 });
    voiceTone(NOTES[5], { duration: 0.5, gain: 0.06, overtone: true, delay: 0.2 });
  }

  /* ---------- 다람쥐·마음 효과음 ---------- */
  function playSquirrelChirp() {
    if (!state.enabled) return;
    // 통통 튀는 혀 굴림 같은 두 번의 짧은 지저귐 + 포근한 목금 한 음
    voiceTone(1480, { type: "triangle", duration: 0.07, gain: 0.06, sweepTo: 1820 });
    voiceTone(1740, { type: "triangle", duration: 0.085, gain: 0.075, sweepTo: 2320, delay: 0.085 });
    voiceTone(NOTES[4], { duration: 0.42, gain: 0.07, overtone: true, delay: 0.19 });
  }

  function playHeartChime() {
    if (!state.enabled) return;
    // 마음을 남기거나 열매가 도착했을 때 울리는 따뜻한 세 음
    voiceTone(NOTES[0], { duration: 0.62, gain: 0.075, overtone: true, delay: 0 });
    voiceTone(NOTES[2], { duration: 0.66, gain: 0.07, overtone: true, delay: 0.11 });
    voiceTone(NOTES[4], { duration: 0.74, gain: 0.06, overtone: true, delay: 0.22 });
  }

  /* ---------- 시간대별 은은한 숲 환경음 ---------- */
  function randomBetween(min, max) {
    return min + Math.random() * (max - min);
  }

  function scheduleAmbienceEvent(kind) {
    var ctx = audio.ctx;
    if (!ctx || !state.enabled) return;
    var slot = state.slot;
    if (kind === "chirp") {
      // 아침의 작은 새 소리: 짧게 올라가는 두어 번의 지저귐
      var baseChirp = randomBetween(1900, 2600);
      var repeats = Math.random() < 0.5 ? 2 : 3;
      for (var i = 0; i < repeats; i += 1) {
        voiceTone(baseChirp, {
          ambience: true, type: "sine", duration: 0.09, gain: 0.035,
          sweepTo: baseChirp + randomBetween(380, 700), delay: i * 0.13,
        });
      }
    } else if (kind === "drop") {
      // 풀잎의 이슬 한 방울: 동그랗게 맺혔다가 사라지는 물방울 소리
      var dropFreq = randomBetween(880, 1420);
      voiceTone(dropFreq, { ambience: true, type: "sine", duration: 0.3, gain: 0.05, sweepTo: dropFreq * 1.28 });
      voiceTone(dropFreq * 1.5, { ambience: true, type: "sine", duration: 0.22, gain: 0.018, delay: 0.055 });
    } else if (kind === "chime") {
      // 노을의 따뜻한 목금 한 음
      voiceTone(NOTES[Math.floor(Math.random() * 4)], { ambience: true, duration: 0.9, gain: 0.045, overtone: true });
    } else if (kind === "cricket") {
      // 밤의 귀뚜라미: 높고 여린 울림을 여러 번 나누어 냅니다.
      var cricketFreq = randomBetween(3700, 4400);
      var pulses = 6 + Math.floor(Math.random() * 4);
      for (var p = 0; p < pulses; p += 1) {
        voiceTone(cricketFreq, { ambience: true, type: "sine", duration: 0.055, gain: 0.017, delay: p * 0.085 });
      }
    } else if (kind === "gust") {
      // 겨울·모두의 숲의 잔잔한 바람 한 줄기: 낮은 여과음을 통과한 숨결이 천천히 지나갑니다.
      var now = ctx.currentTime;
      var src = ctx.createBufferSource();
      src.buffer = createNoiseBuffer(ctx);
      var band = ctx.createBiquadFilter();
      band.type = "bandpass";
      band.frequency.value = randomBetween(420, 900);
      band.Q.value = 0.55;
      var sw = ctx.createGain();
      sw.gain.setValueAtTime(0.0001, now);
      sw.gain.linearRampToValueAtTime(0.05, now + 0.9);
      sw.gain.exponentialRampToValueAtTime(0.0001, now + 2.5);
      src.connect(band);
      band.connect(sw);
      sw.connect(audio.ambienceBus);
      try { src.start(now); src.stop(now + 2.6); } catch (e) {}
    } else if (kind === "shimmer") {
      // 반딧불·별이 반짝이는 밤/겨울의 아주 여린 종소리
      voiceTone(randomBetween(1560, 2100), { ambience: true, duration: 0.5, gain: 0.022, overtone: true });
      voiceTone(randomBetween(1560, 2100), { ambience: true, duration: 0.6, gain: 0.014, delay: 0.22, overtone: true });
    }
  }

  function isWinterSeason() {
    try {
      var month = new Date().toLocaleString("en-US", { timeZone: "Asia/Seoul", month: "numeric" });
      var m = Number(month);
      return m === 12 || m === 1 || m === 2;
    } catch (e) {
      var mm = new Date().getMonth() + 1;
      return mm === 12 || mm === 1 || mm === 2;
    }
  }

  function queueAmbienceTimers() {
    clearAmbienceTimers();
    var slot = state.slot;
    var winter = isWinterSeason();
    var kinds = [];
    var minGap = 5200;
    var maxGap = 9400;
    if (state.worldMode) {
      // 모두의 숲: 바람결·멀리서 들리는 종소리·작은 새소리가 어우러지는 넓은 숲 공기
      kinds = slot === "night"
        ? ["cricket", "gust", "shimmer", "chime", "cricket"]
        : ["chime", "gust", "chirp", "shimmer", "gust"];
      minGap = 3800;
      maxGap = 7600;
      if (winter && slot !== "night") kinds.splice(3, 0, "gust");
    } else if (slot === "morning") {
      kinds = winter ? ["chirp", "gust", "chirp", "chime"] : ["chirp", "chirp", "drop", "chirp"];
      minGap = 4200; maxGap = 8200;
    } else if (slot === "day") {
      kinds = winter ? ["gust", "chirp", "chime", "drop"] : ["drop", "chirp", "drop", "chime"];
      minGap = 5000; maxGap = 9000;
    } else if (slot === "sunset") {
      kinds = winter ? ["chime", "gust", "chime", "shimmer"] : ["chime", "drop", "chime"];
      minGap = 5600; maxGap = 9800;
    } else {
      kinds = winter ? ["cricket", "gust", "shimmer", "cricket"] : ["cricket", "drop", "cricket"];
      minGap = 4200; maxGap = 8000;
    }
    var counter = 0;
    function next() {
      if (!state.enabled || !audio.ctx) return;
      var kind = kinds[counter % kinds.length];
      counter += 1;
      try { scheduleAmbienceEvent(kind); } catch (e) { /* 소리가 잠시 나지 않아도 화면은 그대로예요. */ }
      var wait = randomBetween(minGap, maxGap);
      var timer = window.setTimeout(next, wait);
      audio.timers.push(timer);
    }
    var first = window.setTimeout(next, randomBetween(900, 2000));
    audio.timers.push(first);
  }

  function clearAmbienceTimers() {
    audio.timers.forEach(function (timer) { window.clearTimeout(timer); });
    audio.timers = [];
  }

  function startAmbience() {
    var ctx = ensureContext();
    if (!ctx) return;
    if (ctx.state === "suspended") ctx.resume().catch(function () {});
    currentTimeSlot();
    startWind(ctx);
    if (audio.wind) {
      audio.wind.filter.frequency.setTargetAtTime(state.slot === "night" ? 360 : 520, ctx.currentTime, 0.6);
    }
    if (audio.ambienceBus) {
      audio.ambienceBus.gain.cancelScheduledValues(ctx.currentTime);
      audio.ambienceBus.gain.setValueAtTime(audio.ambienceBus.gain.value, ctx.currentTime);
      audio.ambienceBus.gain.linearRampToValueAtTime(1, ctx.currentTime + 1.4);
    }
    queueAmbienceTimers();
  }

  function stopAmbience() {
    clearAmbienceTimers();
    var ctx = audio.ctx;
    if (ctx && audio.ambienceBus) {
      audio.ambienceBus.gain.cancelScheduledValues(ctx.currentTime);
      audio.ambienceBus.gain.setValueAtTime(audio.ambienceBus.gain.value, ctx.currentTime);
      audio.ambienceBus.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + 0.4);
    }
  }

  function setEnabled(next, options) {
    var opts = options || {};
    state.enabled = Boolean(next);
    safeSet(SOUND_STORAGE_KEY, state.enabled ? "on" : "off");
    renderToggle();
    if (state.enabled) {
      startAmbience();
      if (!opts.silent) playClickNote(3);
    } else {
      stopAmbience();
    }
  }

  function toggleSound() {
    setEnabled(!state.enabled);
  }

  /* ---------- 나무 쓰다듬기 연출 ---------- */
  function nextPetLine() {
    var raw = safeGet(PET_LINE_STORAGE_KEY);
    var today = kstDateKey();
    var parsed = null;
    try { parsed = raw ? JSON.parse(raw) : null; } catch (e) { parsed = null; }
    if (!parsed || parsed.dateKey !== today) parsed = { dateKey: today, index: 0 };
    var line = PET_LINES[parsed.index % PET_LINES.length];
    parsed.index = (parsed.index + 1) % PET_LINES.length;
    safeSet(PET_LINE_STORAGE_KEY, JSON.stringify(parsed));
    return line;
  }

  function ensureParticleLayer() {
    if (els.particleLayer && document.body.contains(els.particleLayer)) return els.particleLayer;
    if (!els.stage) return null;
    var layer = document.createElement("div");
    layer.className = "forest-pet-particles";
    layer.id = "forestPetParticles";
    layer.setAttribute("aria-hidden", "true");
    els.stage.appendChild(layer);
    els.particleLayer = layer;
    return layer;
  }

  function spawnPetParticles() {
    var layer = ensureParticleLayer();
    if (!layer || !els.treeWrap || !els.stage) return;
    var stageRect = els.stage.getBoundingClientRect();
    var treeRect = els.treeWrap.getBoundingClientRect();
    var centerX = treeRect.left - stageRect.left + treeRect.width / 2;
    var centerY = treeRect.top - stageRect.top + treeRect.height * 0.42;
    var reduceMotion = false;
    try { reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) {}
    var count = reduceMotion ? 4 : 8;
    layer.innerHTML = "";
    for (var i = 0; i < count; i += 1) {
      var particle = document.createElement("span");
      particle.className = "forest-pet-particle";
      particle.textContent = PET_PARTICLE_ICONS[Math.floor(Math.random() * PET_PARTICLE_ICONS.length)];
      var offsetX = randomBetween(-treeRect.width * 0.3, treeRect.width * 0.3);
      var offsetY = randomBetween(-treeRect.height * 0.32, treeRect.height * 0.12);
      particle.style.left = (centerX + offsetX) + "px";
      particle.style.top = (centerY + offsetY) + "px";
      particle.style.setProperty("--fp-size", Math.round(randomBetween(15, 24)) + "px");
      particle.style.setProperty("--fp-dx", Math.round(randomBetween(-26, 26)) + "px");
      particle.style.setProperty("--fp-rise", Math.round(randomBetween(70, 132)) + "px");
      particle.style.setProperty("--fp-dur", (randomBetween(1.15, 1.55)).toFixed(2) + "s");
      particle.style.setProperty("--fp-delay", (i * 0.045).toFixed(2) + "s");
      particle.style.setProperty("--fp-rot-a", Math.round(randomBetween(-18, 18)) + "deg");
      particle.style.setProperty("--fp-rot-b", Math.round(randomBetween(-30, 30)) + "deg");
      layer.appendChild(particle);
    }
    window.clearTimeout(state.particlesTimer);
    state.particlesTimer = window.setTimeout(function () {
      if (els.particleLayer) els.particleLayer.innerHTML = "";
    }, 1900);
  }

  function ensureBubble() {
    if (els.bubble && document.body.contains(els.bubble)) return els.bubble;
    if (!els.stage) return null;
    var bubble = document.createElement("div");
    bubble.className = "forest-pet-bubble";
    bubble.id = "forestPetBubble";
    bubble.setAttribute("role", "status");
    bubble.setAttribute("aria-live", "polite");
    els.stage.appendChild(bubble);
    els.bubble = bubble;
    return bubble;
  }

  function positionBubble(bubble) {
    if (!els.stage || !els.treeWrap) return;
    var stageRect = els.stage.getBoundingClientRect();
    var treeRect = els.treeWrap.getBoundingClientRect();
    var left = treeRect.left - stageRect.left + treeRect.width / 2;
    var maxLeft = Math.max(110, stageRect.width - 110);
    left = Math.min(Math.max(100, left), maxLeft);
    var top = treeRect.top - stageRect.top + treeRect.height * 0.2;
    top = Math.max(86, top);
    bubble.style.left = left + "px";
    bubble.style.top = top + "px";
  }

  function showPetBubble(text, options) {
    var opts = options || {};
    var bubble = ensureBubble();
    if (!bubble) return;
    var safeText = String(text || PET_LINES[0]);
    bubble.innerHTML = '<small>숲이 건네는 말</small>' + escapeHtml(safeText);
    positionBubble(bubble);
    bubble.classList.remove("is-visible");
    // 같은 프레임에 다시 붙여도 전환이 보이도록 살짝 시간을 둡니다.
    window.requestAnimationFrame(function () {
      bubble.classList.add("is-visible");
    });
    window.clearTimeout(state.bubbleHideTimer);
    state.bubbleHideTimer = window.setTimeout(function () {
      bubble.classList.remove("is-visible");
    }, opts.duration || 3200);
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, function (ch) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch];
    });
  }

  function petTree(options) {
    var opts = options || {};
    var treeWrap = document.getElementById("treeWrap");
    if (!treeWrap) return "";
    els.treeWrap = treeWrap;
    treeWrap.classList.remove("is-forest-petted");
    void treeWrap.offsetWidth;
    treeWrap.classList.add("is-forest-petted");
    window.clearTimeout(state.petClassTimer);
    state.petClassTimer = window.setTimeout(function () {
      treeWrap.classList.remove("is-forest-petted");
    }, 1000);

    var line = opts.line || nextPetLine();
    spawnPetParticles();
    showPetBubble(line);
    playPetChime();

    try {
      window.dispatchEvent(new CustomEvent("todayforest:tree-petted", {
        detail: { at: Date.now(), line: line, guest: isPreviewQuery() || scopeKey() === "guest" },
      }));
    } catch (e) { /* 이벤트를 보내지 못해도 연출은 남습니다. */ }
    return line;
  }

  function showPetHint() {
    var treeWrap = document.getElementById("treeWrap");
    if (!treeWrap) return;
    els.treeWrap = treeWrap;
    treeWrap.classList.remove("is-forest-pet-hint");
    void treeWrap.offsetWidth;
    treeWrap.classList.add("is-forest-pet-hint");
    window.clearTimeout(state.hintTimer);
    state.hintTimer = window.setTimeout(function () {
      treeWrap.classList.remove("is-forest-pet-hint");
    }, 2300);
    showPetBubble("나무를 살며시 쓰다듬어 주세요 🌱", { duration: 2600 });
  }

  /* ---------- 입력 연결 ---------- */
  // 로그인 전(맛보기)에는 기존 나무 호출 버튼이 disabled라 클릭을 받지 못합니다.
  // 그때만 같은 자리에 나무 쓰다듬기 전용 투명 클릭 영역을 올립니다.
  function ensurePetHitbox() {
    var treeWrap = document.getElementById("treeWrap");
    if (!treeWrap) return;
    var callHitbox = treeWrap.querySelector("#treeCallHitbox");
    var existing = treeWrap.querySelector("#forestPetHitbox");
    var needsOverlay = !callHitbox || Boolean(callHitbox.disabled);
    if (needsOverlay && !existing) {
      var overlay = document.createElement("button");
      overlay.type = "button";
      overlay.id = "forestPetHitbox";
      overlay.className = "forest-pet-hitbox";
      overlay.setAttribute("aria-label", "나무 쓰다듬기");
      overlay.title = "나무 쓰다듬기";
      // 나무와 함께 숨 쉬는 .tree-sway-body 안에서 편지·열매보다 아래 층으로 둡니다.
      var host = treeWrap.querySelector(".tree-sway-body") || treeWrap;
      var letters = host.querySelector("#branchLetters");
      host.insertBefore(overlay, letters && letters.parentElement === host ? letters : null);
    } else if (!needsOverlay && existing) {
      existing.remove();
    }
  }

  function handleTreeClick(event) {
    var target = event.target;
    if (!target || !target.closest) return;
    if (target.closest("#branchLetters, .branch-letter")) return;
    var hit = target.closest("#treeCallHitbox, #treeImage, #forestPetHitbox");
    var treeWrap = target.closest("#treeWrap");
    if (!hit && treeWrap !== target) return;
    petTree();
  }

  function isInteractiveForSfx(target) {
    if (!target || !target.closest) return null;
    var found = target.closest(".found-item, [data-found-item-id], .garden-decoration-item");
    if (found) return "sparkle";
    var button = target.closest("button, [role=\"menuitem\"], [data-more-action], a.secondary-action");
    if (button) return "button";
    return null;
  }

  function handleDocumentClick(event) {
    if (!state.enabled) return;
    var target = event.target;
    if (!target || !target.closest) return;
    if (target.closest("#forestSoundToggle")) return;
    if (target.closest("#treeCallHitbox, #treeImage, #forestPetHitbox")) return;
    var kind = isInteractiveForSfx(target);
    if (kind === "sparkle") playSparkle();
    else if (kind === "button") playClickNote();
  }

  function bindEvents() {
    var treeWrap = document.getElementById("treeWrap");
    if (treeWrap && !treeWrap.dataset.forestSfxBound) {
      treeWrap.dataset.forestSfxBound = "1";
      treeWrap.addEventListener("click", handleTreeClick);
    }
    els.treeWrap = treeWrap || els.treeWrap;
    ensurePetHitbox();
    if (!document.body.dataset.forestSfxDocBound) {
      document.body.dataset.forestSfxDocBound = "1";
      document.addEventListener("click", handleDocumentClick);
      // 완성된 나무는 마음 열매 레이어가 클릭을 받아 app.js가 나무 손길 요청 이벤트를 보냅니다.
      window.addEventListener("todayforest:tree-tap-request", function () {
        petTree();
      });
    }
    var stage = document.getElementById("gardenStage");
    if (stage && !stage.dataset.forestSfxTimeBound) {
      stage.dataset.forestSfxTimeBound = "1";
      stage.addEventListener("todayforest:garden-time-changed", function (event) {
        var slot = event && event.detail && event.detail.slot;
        if (!slot || TIME_SLOTS.indexOf(slot) === -1) return;
        state.slot = slot;
        if (state.enabled) {
          if (audio.wind && audio.ctx) {
            audio.wind.filter.frequency.setTargetAtTime(slot === "night" ? 360 : 520, audio.ctx.currentTime, 0.5);
          }
          queueAmbienceTimers();
        }
      });
    }
    if (!document.body.dataset.forestSfxWorldBound) {
      document.body.dataset.forestSfxWorldBound = "1";
      window.addEventListener("todayforest:world-opened", function () {
        state.worldMode = true;
        if (state.enabled) queueAmbienceTimers();
      });
      window.addEventListener("todayforest:world-closed", function () {
        state.worldMode = false;
        if (state.enabled) queueAmbienceTimers();
      });
      window.addEventListener("todayforest:garden-record-saved", function () {
        playHeartChime();
      });
      window.addEventListener("todayforest:garden-letter-sent", function () {
        if (state.enabled) playSparkle();
      });
    }
    document.addEventListener("visibilitychange", function () {
      if (!audio.ctx) return;
      if (document.hidden) {
        if (audio.ctx.state === "running") audio.ctx.suspend().catch(function () {});
      } else if (state.enabled) {
        if (audio.ctx.state === "suspended") audio.ctx.resume().catch(function () {});
        if (!audio.timers.length) queueAmbienceTimers();
      }
    });
  }

  function init() {
    bindElements();
    state.enabled = readEnabled();
    state.slot = currentTimeSlot();
    injectToggle();
    renderToggle();
    bindEvents();
    // 나무 호출 버튼의 잠금 상태(로그인/맛보기 전환)가 늦게 정해질 수 있어 조금 뒤 한 번 더 맞춥니다.
    window.setTimeout(ensurePetHitbox, 600);
    window.setTimeout(ensurePetHitbox, 1800);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
  // 늦게 붙은 정원(로그인 후 화면 전환)에도 토글을 한 번 더 확인합니다.
  window.addEventListener("todayforest:garden-session-ready", function () {
    injectToggle();
    renderToggle();
    bindEvents();
    window.setTimeout(ensurePetHitbox, 500);
  });

  window.TodayForestAmbience = {
    isEnabled: function () { return state.enabled; },
    setEnabled: setEnabled,
    toggle: toggleSound,
    playNote: function (index) {
      if (!state.enabled) return;
      voiceTone(NOTES[(index == null ? 0 : index) % NOTES.length], { duration: 0.45, gain: 0.12, overtone: true });
    },
    playClickNote: playClickNote,
    playSparkle: playSparkle,
    playPetChime: playPetChime,
    playSquirrelChirp: playSquirrelChirp,
    playHeartChime: playHeartChime,
    petTree: petTree,
    showPetHint: showPetHint,
    getTimeSlot: currentTimeSlot,
    debugState: function () {
      return {
        enabled: state.enabled,
        slot: state.slot,
        ctxState: audio.ctx ? audio.ctx.state : "none",
        timers: audio.timers.length,
        windStarted: Boolean(audio.wind),
      };
    },
  };
})();
