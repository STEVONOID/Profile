(() => {
  // =========================================================
  // 1. Core Website Functions (Tabs, Hash, Mobile, Copy Email)
  // =========================================================
  const navToggle = document.getElementById("navToggle");
  const sidebar = document.getElementById("sidebar");
  const tabButtons = Array.from(document.querySelectorAll('[role="tab"]'));
  const tabPanels = Array.from(document.querySelectorAll('[role="tabpanel"]'));
  const tabTriggers = Array.from(document.querySelectorAll("[data-tab-target]"));
  const stageContainer = document.querySelector(".stage-container");

  function activateTab(tabName, { updateHash = true, focusTab = false } = {}) {
    const targetBtn = tabButtons.find((btn) => btn.dataset.tab === tabName);
    const targetPanel = document.getElementById(`panel-${tabName}`);
    if (!targetBtn || !targetPanel) return;

    tabButtons.forEach((btn) => {
      const isSelected = btn === targetBtn;
      btn.classList.toggle("active", isSelected);
      btn.setAttribute("aria-selected", String(isSelected));
      btn.tabIndex = isSelected ? 0 : -1;
    });

    tabPanels.forEach((panel) => {
      const isTarget = panel === targetPanel;
      panel.classList.toggle("active", isTarget);
      panel.hidden = !isTarget;
    });

    if (stageContainer) {
      stageContainer.scrollTop = 0;
    }

    if (sidebar && navToggle) {
      sidebar.classList.remove("open");
      navToggle.setAttribute("aria-expanded", "false");
    }

    if (updateHash) {
      history.replaceState(null, "", `#${tabName}`);
    }

    if (focusTab) {
      targetBtn.focus();
    }
  }

  tabButtons.forEach((btn, index) => {
    btn.addEventListener("click", () => {
      activateTab(btn.dataset.tab);
    });

    btn.addEventListener("keydown", (e) => {
      const isNext = e.key === "ArrowDown" || e.key === "ArrowRight";
      const isPrev = e.key === "ArrowUp" || e.key === "ArrowLeft";
      if (!isNext && !isPrev) return;

      e.preventDefault();
      const dir = isNext ? 1 : -1;
      const nextIndex = (index + dir + tabButtons.length) % tabButtons.length;
      activateTab(tabButtons[nextIndex].dataset.tab, { focusTab: true });
    });
  });

  tabTriggers.forEach((trigger) => {
    trigger.addEventListener("click", (e) => {
      e.preventDefault();
      const target = trigger.dataset.tabTarget;
      if (target) activateTab(target);
    });
  });

  if (navToggle && sidebar) {
    navToggle.addEventListener("click", () => {
      const isOpen = sidebar.classList.toggle("open");
      navToggle.setAttribute("aria-expanded", String(isOpen));
    });
  }

  const initialHash = window.location.hash.replace("#", "");
  if (initialHash && tabButtons.some((btn) => btn.dataset.tab === initialHash)) {
    activateTab(initialHash, { updateHash: false });
  } else {
    activateTab("home", { updateHash: false });
  }

  const yearEl = document.getElementById("year");
  if (yearEl) {
    yearEl.textContent = String(new Date().getFullYear());
  }

  const copyEmailBtn = document.getElementById("copyEmailBtn");
  if (copyEmailBtn) {
    const defaultLabel = copyEmailBtn.textContent.trim();
    copyEmailBtn.addEventListener("click", async () => {
      const email = copyEmailBtn.dataset.email || "";
      if (!email) return;

      try {
        await navigator.clipboard.writeText(email);
        copyEmailBtn.textContent = "Copied!";
      } catch {
        copyEmailBtn.textContent = email;
      }

      window.setTimeout(() => {
        copyEmailBtn.textContent = defaultLabel;
      }, 2000);
    });
  }

  // =========================================================
  // 2. Quantum Starlight Wave Preloader & Live Background
  // =========================================================
  const DATA = window.STAR_DATA;
  const starStage = document.getElementById("starStage");
  const loaderOverlay = document.getElementById("loaderOverlay");
  const loaderFill = document.getElementById("loaderFill");
  const loaderText = document.getElementById("loaderText");
  const gamesBtn = document.getElementById("gamesBtn");
  const gamesModal = document.getElementById("gamesModal");
  const gamesCloseBtn = document.getElementById("gamesCloseBtn");

  function finishLoading() {
    document.body.classList.remove("is-loading");
    if (loaderOverlay) loaderOverlay.classList.add("is-hidden");
  }

  if (!DATA || !window.THREE || !starStage) {
    finishLoading();
    return;
  }

  const START_OFFSET = 7.0; // Skip first 7s; start directly at the constellation snap
  const LOAD_DURATION = 3.5; // 3.5s snappy loading screen (7.0s -> 10.5s)
  const TRAIL_COPIES = 5;

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: "high-performance"
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setClearColor(0x000000, 1);
  starStage.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);

  const camera = new THREE.PerspectiveCamera(
    45,
    window.innerWidth / window.innerHeight,
    0.05,
    100
  );

  function getBaseCamZ() {
    const fovRad = THREE.MathUtils.degToRad(camera.fov);
    // Keep vertical span [-1, 1] filling 100% of viewport height at all aspect ratios
    return 1.0 / Math.tan(fovRad * 0.5);
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const rng = mulberry32(4242);

  const count = DATA.count;
  const origPos = new Float32Array(count * 3);
  const waveParam = new Float32Array(count * 4);
  const metaData = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    const ox = DATA.x[i];
    const oy = DATA.y[i];
    const b = DATA.b[i];

    origPos[i * 3 + 0] = ox;
    origPos[i * 3 + 1] = oy;
    origPos[i * 3 + 2] = 0.0;

    waveParam[i * 4 + 0] = (rng() * 2.0 - 1.0) * DATA.aspect * 1.05;
    waveParam[i * 4 + 1] = i % 5;
    waveParam[i * 4 + 2] = rng() * Math.PI * 2.0;
    waveParam[i * 4 + 3] = 0.7 + rng() * 0.6;

    const isBgStar = (i >= count - 1200 && i % 2 === 0) ? 1.0 : 0.0;
    const isWaveStar = (i < count - 1200 && i % 8 === 0) ? 1.0 : 0.0;

    metaData[i * 3 + 0] = b;
    metaData[i * 3 + 1] = isBgStar > 0.5 ? 2.0 : isWaveStar;
    metaData[i * 3 + 2] = Math.max(0, Math.min(1, (ox / (DATA.aspect * 2.0)) + 0.5)) * 0.55;
  }

  const uniforms = {
    uTime: { value: 0.0 },
    uPixelRatio: { value: renderer.getPixelRatio() },
    uTrailFade: { value: 0.0 },
    uViewAspect: { value: window.innerWidth / window.innerHeight },
    uDataAspect: { value: DATA.aspect },
    uMouseWorld: { value: new THREE.Vector2(99.0, 99.0) },
    uMouseRadius: { value: (20.0 / window.innerHeight) * 2.0 }
  };

  function createStarGeometry(withTrails) {
    const copies = withTrails ? TRAIL_COPIES : 1;
    const total = count * copies;

    const pos = new Float32Array(total * 3);
    const aWave = new Float32Array(total * 4);
    const aMeta = new Float32Array(total * 3);
    const aTrail = new Float32Array(total);

    for (let c = 0; c < copies; c++) {
      const offset = c * count;
      pos.set(origPos, offset * 3);
      aWave.set(waveParam, offset * 4);
      aMeta.set(metaData, offset * 3);
      const trailVal = withTrails ? (c + 1) / TRAIL_COPIES : 0.0;
      for (let i = 0; i < count; i++) {
        aTrail[offset + i] = trailVal;
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("aWave", new THREE.BufferAttribute(aWave, 4));
    geo.setAttribute("aMeta", new THREE.BufferAttribute(aMeta, 3));
    geo.setAttribute("aTrail", new THREE.BufferAttribute(aTrail, 1));
    return geo;
  }

  const vertexShader = /* glsl */ `
    attribute vec4 aWave;
    attribute vec3 aMeta;
    attribute float aTrail;

    uniform float uTime;
    uniform float uPixelRatio;
    uniform float uViewAspect;
    uniform float uDataAspect;
    uniform vec2 uMouseWorld;
    uniform float uMouseRadius;

    varying float vBrightness;
    varying float vTrail;
    varying float vVisibility;
    varying float vTwinkle;
    varying float vSnap;

    float smoothstep01(float edge0, float edge1, float x) {
      float t = clamp((x - edge0) / (edge1 - edge0), 0.0, 1.0);
      return t * t * (3.0 - 2.0 * t);
    }

    void main() {
      float wx = aWave.x * (uViewAspect / uDataAspect);
      float ribbon = aWave.y;
      float phase = aWave.z;
      float ampMul = aWave.w;

      float baseBright = aMeta.x;
      float starRole = aMeta.y;
      float snapDelay = aMeta.z;

      float trailLag = aTrail * 0.085;
      float t = max(0.0, uTime - trailLag);

      float xPos = wx;
      float wSplit = smoothstep01(1.2, 4.8, t);
      float freq = 2.4 + ribbon * 0.55;
      float speed = 2.8 + ribbon * 0.45;
      float amp = mix(0.012, 0.34, wSplit) * ampMul;

      float wy = sin(xPos * freq - t * speed + ribbon * 1.1) * amp
               + cos(xPos * 4.5 + t * 1.8) * 0.05 * wSplit;
      float wz = cos(xPos * freq * 0.8 + t * speed * 0.7 + ribbon * 1.5) * 0.38 * wSplit;

      vec3 wavePos = vec3(xPos, wy, wz);

      // Responsive target position:
      // - Ambient sky stars stretch to fill the exact viewport width [-uViewAspect, uViewAspect]
      // - Person constellation stays anchored flush to bottom-right (uViewAspect, -1.0)
      //   and scales down smoothly on narrow/mobile viewports so it never clips
      float personScale = clamp(uViewAspect / 1.10, 0.48, 1.0);
      vec3 personTarget = vec3(
        uViewAspect - (uDataAspect - position.x) * personScale,
        -1.0 + (position.y + 1.0) * personScale,
        position.z
      );
      vec3 skyTarget = vec3(
        position.x * (uViewAspect / uDataAspect),
        position.y,
        position.z
      );
      vec3 targetPos = starRole > 1.5 ? skyTarget : personTarget;

      float snapStart = 6.3 + snapDelay * 2.2;
      float wSnap = smoothstep01(snapStart, 10.3, t);

      // Continuous slow drift for background sky stars only (never affects or overlaps person)
      float skyWrapX = mod(targetPos.x + uTime * (0.005 + ampMul * 0.005) + uViewAspect, uViewAspect * 2.0) - uViewAspect;
      float skyFloatY = targetPos.y + sin(uTime * 0.10 + phase) * 0.025;
      vec3 bgAnimated = vec3(skyWrapX, skyFloatY, (phase - 3.14) * 0.18);

      // Keep animated sky stars from overlapping the person silhouette bounds
      float personMinX = uViewAspect - (uDataAspect - 0.471) * personScale;
      float personMaxY = -1.0 + 1.593 * personScale;
      float inPersonX = smoothstep01(personMinX - 0.12, personMinX + 0.04, skyWrapX);
      float inPersonY = 1.0 - smoothstep01(personMaxY - 0.04, personMaxY + 0.12, skyFloatY);
      float skyMask = 1.0 - (inPersonX * inPersonY);

      // Keep animated sky stars outside ~1 cm diameter (radius ~20px) of the pointer
      float distToMouse = distance(bgAnimated.xy, uMouseWorld);
      float mouseClear = smoothstep01(uMouseRadius * 0.85, uMouseRadius * 1.25, distToMouse);
      skyMask *= mouseClear;

      float isWave = step(0.5, starRole) * (1.0 - step(1.5, starRole));
      float visWave = 1.0;
      float visRest = smoothstep01(6.6 + snapDelay * 1.6, 10.0, t);
      float vis = starRole > 1.5 ? skyMask : mix(visRest, visWave, starRole);

      vec3 finalPos = starRole > 1.5 ? bgAnimated : mix(wavePos, targetPos, wSnap);

      vec4 mvPosition = modelViewMatrix * vec4(finalPos, 1.0);
      gl_Position = projectionMatrix * mvPosition;
      float bgBright = pow(baseBright, 1.6) * 0.85;
      float baseSize = starRole > 1.5
        ? mix(1.1, 2.5, bgBright)
        : (mix(1.6, 3.6, baseBright) + isWave * (1.0 - wSnap) * 0.75);
      float trailShrink = 1.0 - aTrail * 0.45;

      gl_PointSize = clamp((baseSize * trailShrink * uPixelRatio * 2.5) / max(0.4, -mvPosition.z), 1.0, 18.0) * step(0.01, vis);

      vBrightness = starRole > 1.5 ? bgBright : mix(0.85, baseBright, wSnap);
      vTrail = starRole > 1.5 ? 0.0 : aTrail;
      vVisibility = vis;
      // Slow asymmetric blink: stays visible for a long time, then disappears briefly & quickly
      float blinkCycle = sin(uTime * 0.48 + phase * 6.283);
      float slowBlink = 0.12 + 0.88 * smoothstep01(-0.82, -0.22, blinkCycle);
      vTwinkle = starRole > 1.5
        ? slowBlink
        : (0.86 + 0.14 * sin(uTime * 1.2 + phase * 4.0));
      vSnap = wSnap;
    }
  `;

  const fragmentShader = /* glsl */ `
    uniform float uTrailFade;

    varying float vBrightness;
    varying float vTrail;
    varying float vVisibility;
    varying float vTwinkle;
    varying float vSnap;

    void main() {
      if (vVisibility <= 0.01) discard;
      vec2 uv = gl_PointCoord * 2.0 - 1.0;
      float r2 = dot(uv, uv);
      if (r2 > 1.0) discard;

      float r = sqrt(r2);
      float core = exp(-r2 * 8.0);
      float halo = pow(max(0.0, 1.0 - r), 2.5) * 0.45;

      float spikeH = exp(-abs(uv.y) * 16.0) * exp(-abs(uv.x) * 3.0);
      float spikeV = exp(-abs(uv.x) * 16.0) * exp(-abs(uv.y) * 3.0);
      float spikes = (spikeH + spikeV) * 0.35 * smoothstep(0.45, 1.0, vBrightness);

      float alpha = (core + halo + spikes) * mix(0.35, 1.0, vBrightness) * vVisibility * vTwinkle;
      vec3 starColor = vec3(1.0);

      if (vTrail > 0.0) {
        alpha *= (1.0 - vTrail) * 0.42 * uTrailFade;
      }

      gl_FragColor = vec4(starColor, clamp(alpha, 0.0, 1.0));
    }
  `;

  const mainMaterial = new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });

  const mainPoints = new THREE.Points(createStarGeometry(false), mainMaterial);
  const trailPoints = new THREE.Points(createStarGeometry(true), mainMaterial);
  scene.add(trailPoints);
  scene.add(mainPoints);

  // --- Mouse-Emitted Starry Particles Overlay (0.9s - 1.5s fadeout, overlaps everything) ---
  const cursorCanvas = document.getElementById("cursorStarCanvas");
  const cursorCtx = cursorCanvas ? cursorCanvas.getContext("2d") : null;
  const cursorParticles = [];

  // --- Random Shooting Stars (2-4 stars every 5-10s after loading, clear of person) ---
  const shootCanvas = document.getElementById("shootingStarCanvas");
  const shootCtx = shootCanvas ? shootCanvas.getContext("2d") : null;
  const shootStars = [];
  let nextShootDelay = 5.0 + Math.random() * 5.0; // 5-10 seconds
  let shootWaitTimer = 0.0;

  function resizeCursorCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (cursorCanvas && cursorCtx) {
      cursorCanvas.width = Math.floor(window.innerWidth * dpr);
      cursorCanvas.height = Math.floor(window.innerHeight * dpr);
      cursorCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    if (shootCanvas && shootCtx) {
      shootCanvas.width = Math.floor(window.innerWidth * dpr);
      shootCanvas.height = Math.floor(window.innerHeight * dpr);
      shootCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }
  resizeCursorCanvas();

  function spawnShootingStars() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const burstCount = 1 + Math.floor(Math.random() * 2); // 1 to 2 shooting stars at a time
    const baseAngle = (Math.PI * 0.72) + (Math.random() - 0.5) * 0.35;

    for (let i = 0; i < burstCount; i++) {
      // Keep trajectories in the upper/left open sky so they stay clear of the bottom-right person
      const startX = w * (0.18 + Math.random() * 0.62);
      const startY = h * (0.04 + Math.random() * 0.28);
      const angle = baseAngle + (Math.random() - 0.5) * 0.16;
      const isFast = Math.random() < 0.5;
      const speed = isFast
        ? (850 + Math.random() * 400)   // fast streak
        : (260 + Math.random() * 160);  // slow glide

      shootStars.push({
        x: startX,
        y: startY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        delay: i * (0.16 + Math.random() * 0.25),
        age: 0.0,
        duration: isFast ? (0.45 + Math.random() * 0.22) : (0.95 + Math.random() * 0.35),
        tailLen: isFast ? (115 + Math.random() * 55) : (70 + Math.random() * 40)
      });
    }
  }

  function updateAndDrawShootingStar(dt) {
    if (!shootCtx || !shootCanvas) return;
    shootCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);

    if (!siteRevealed) {
      shootStars.length = 0;
      shootWaitTimer = 0.0;
      return;
    }

    shootWaitTimer += dt;
    if (shootWaitTimer >= nextShootDelay) {
      shootWaitTimer = 0.0;
      nextShootDelay = 5.0 + Math.random() * 5.0; // every 5-10 seconds
      spawnShootingStars();
    }

    shootCtx.globalCompositeOperation = "lighter";

    for (let i = shootStars.length - 1; i >= 0; i--) {
      const s = shootStars[i];
      if (s.delay > 0.0) {
        s.delay -= dt;
        continue;
      }

      s.age += dt;
      if (s.age >= s.duration) {
        shootStars.splice(i, 1);
        continue;
      }

      s.x += s.vx * dt;
      s.y += s.vy * dt;

      const progress = s.age / s.duration;
      const fade = Math.sin(progress * Math.PI);
      const speed = Math.hypot(s.vx, s.vy);
      const dx = -s.vx / speed;
      const dy = -s.vy / speed;
      const tailX = s.x + dx * s.tailLen * (0.6 + 0.4 * fade);
      const tailY = s.y + dy * s.tailLen * (0.6 + 0.4 * fade);

      const grad = shootCtx.createLinearGradient(s.x, s.y, tailX, tailY);
      grad.addColorStop(0, `rgba(255, 255, 255, ${0.58 * fade})`);
      grad.addColorStop(0.28, `rgba(255, 255, 255, ${0.28 * fade})`);
      grad.addColorStop(1, "rgba(255, 255, 255, 0)");

      // Subtle outer glow streak
      shootCtx.strokeStyle = `rgba(255, 255, 255, ${0.10 * fade})`;
      shootCtx.lineWidth = 3.5;
      shootCtx.lineCap = "round";
      shootCtx.beginPath();
      shootCtx.moveTo(s.x, s.y);
      shootCtx.lineTo(tailX, tailY);
      shootCtx.stroke();

      // Thin core streak
      shootCtx.strokeStyle = grad;
      shootCtx.lineWidth = 1.6;
      shootCtx.beginPath();
      shootCtx.moveTo(s.x, s.y);
      shootCtx.lineTo(tailX, tailY);
      shootCtx.stroke();

      // Subtle shooting star head
      const headGrad = shootCtx.createRadialGradient(s.x, s.y, 0, s.x, s.y, 6.0);
      headGrad.addColorStop(0, `rgba(255, 255, 255, ${0.62 * fade})`);
      headGrad.addColorStop(0.4, `rgba(255, 255, 255, ${0.28 * fade})`);
      headGrad.addColorStop(1, "rgba(255, 255, 255, 0)");
      shootCtx.fillStyle = headGrad;
      shootCtx.beginPath();
      shootCtx.arc(s.x, s.y, 6.0, 0, Math.PI * 2);
      shootCtx.fill();
    }
  }

  const CLEAR_RADIUS_PX = 20.0; // ~1 cm diameter (40px) clear zone around pointer
  let lastMouseX = -9999;
  let lastMouseY = -9999;
  let lastSpawnMs = 0;

  function spawnCursorStars(clientX, clientY) {
    if (!cursorCtx) return;
    const now = performance.now();
    if (now - lastSpawnMs < 24) return;
    lastSpawnMs = now;

    // Spawn outside the ~1 cm diameter clear zone (20px - 32px from pointer)
    const jitterAngle = Math.random() * Math.PI * 2.0;
    const jitterDist = CLEAR_RADIUS_PX + 2.0 + Math.random() * 10.0;
    const driftAngle = jitterAngle + (Math.random() - 0.5) * 0.8;
    const driftSpeed = 6.0 + Math.random() * 12.0;

    cursorParticles.push({
      x: clientX + Math.cos(jitterAngle) * jitterDist,
      y: clientY + Math.sin(jitterAngle) * jitterDist,
      vx: Math.cos(driftAngle) * driftSpeed,
      vy: Math.sin(driftAngle) * driftSpeed - 4.0,
      age: 0.0,
      maxLife: 0.9 + Math.random() * 0.6,
      size: 3.2 + Math.random() * 3.8
    });

    if (cursorParticles.length > 110) {
      cursorParticles.splice(0, cursorParticles.length - 110);
    }
  }

  function updateAndDrawCursorStars(dt) {
    if (!cursorCtx || !cursorCanvas) return;
    cursorCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    cursorCtx.globalCompositeOperation = "lighter";

    for (let i = cursorParticles.length - 1; i >= 0; i--) {
      const p = cursorParticles[i];
      p.age += dt;
      if (p.age >= p.maxLife) {
        cursorParticles.splice(i, 1);
        continue;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      // Skip drawing any particle inside the 1 cm diameter clear zone of the pointer
      const dx = p.x - lastMouseX;
      const dy = p.y - lastMouseY;
      const dist = Math.hypot(dx, dy);
      if (dist < CLEAR_RADIUS_PX) continue;

      const life = 1.0 - p.age / p.maxLife;
      const alpha = life * life * Math.min(1.0, (dist - CLEAR_RADIUS_PX) / 6.0);
      const r = p.size * (0.45 + 0.55 * life);

      // Soft starlight halo
      const grad = cursorCtx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      grad.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
      grad.addColorStop(0.28, `rgba(255, 255, 255, ${alpha * 0.55})`);
      grad.addColorStop(1, "rgba(255, 255, 255, 0)");

      cursorCtx.fillStyle = grad;
      cursorCtx.beginPath();
      cursorCtx.arc(p.x, p.y, r, 0, Math.PI * 2);
      cursorCtx.fill();

      // Crisp 4-point diffraction star spikes
      const spikeLen = r * 1.45;
      cursorCtx.strokeStyle = `rgba(255, 255, 255, ${alpha * 0.85})`;
      cursorCtx.lineWidth = Math.max(0.8, r * 0.12);
      cursorCtx.beginPath();
      cursorCtx.moveTo(p.x - spikeLen, p.y);
      cursorCtx.lineTo(p.x + spikeLen, p.y);
      cursorCtx.moveTo(p.x, p.y - spikeLen);
      cursorCtx.lineTo(p.x, p.y + spikeLen);
      cursorCtx.stroke();
    }
  }

  window.addEventListener("pointermove", (e) => {
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
    const ndcX = (e.clientX / window.innerWidth) * 2.0 - 1.0;
    const ndcY = -((e.clientY / window.innerHeight) * 2.0 - 1.0);
    uniforms.uMouseWorld.value.set(ndcX * camera.aspect, ndcY);
    spawnCursorStars(e.clientX, e.clientY);
  });

  let simTime = 0.0;
  let lastMs = performance.now();
  let siteRevealed = false;

  function smoothstep(edge0, edge1, x) {
    const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
  }

  // =========================================================
  // 3. Windows-Style Context Menu (Applications & Websites)
  // =========================================================
  const winContextMenu = document.getElementById("winContextMenu");
  const contextTriggers = Array.from(document.querySelectorAll("[data-context-type]"));

  const CONTEXT_MENUS = {
    applications: {
      title: "Applications",
      items: [
        { label: "Option 1", hint: "Soon", disabled: true },
        { label: "Option 2", hint: "Soon", disabled: true }
      ]
    },
    websites: {
      title: "Websites",
      items: [
        { label: "Option 1", hint: "Soon", disabled: true },
        { label: "Option 2", hint: "Soon", disabled: true }
      ]
    }
  };

  function closeContextMenu() {
    if (!winContextMenu) return;
    winContextMenu.hidden = true;
    contextTriggers.forEach((btn) => btn.setAttribute("aria-expanded", "false"));
  }

  function openContextMenu(type, clientX, clientY, triggerBtn) {
    const config = CONTEXT_MENUS[type];
    if (!winContextMenu || !config) return;

    winContextMenu.innerHTML = "";
    const header = document.createElement("div");
    header.className = "win-menu-header";
    header.textContent = config.title;
    winContextMenu.appendChild(header);

    config.items.forEach((item) => {
      if (item.sep) {
        const sep = document.createElement("div");
        sep.className = "win-menu-sep";
        winContextMenu.appendChild(sep);
        return;
      }

      const el = item.href ? document.createElement("a") : document.createElement("button");
      el.className = "win-menu-item";
      el.setAttribute("role", "menuitem");

      if (item.href) {
        el.href = item.href;
        if (item.download) el.setAttribute("download", "");
        if (item.external) {
          el.target = "_blank";
          el.rel = "noopener noreferrer";
        }
        el.addEventListener("click", () => closeContextMenu());
      } else {
        el.type = "button";
        if (item.disabled) {
          el.disabled = true;
        } else if (item.action) {
          el.addEventListener("click", () => {
            item.action();
            closeContextMenu();
          });
        }
      }

      const labelSpan = document.createElement("span");
      labelSpan.textContent = item.label;
      const hintSpan = document.createElement("span");
      hintSpan.className = "win-menu-hint";
      hintSpan.textContent = item.hint || "";

      el.appendChild(labelSpan);
      el.appendChild(hintSpan);
      winContextMenu.appendChild(el);
    });

    winContextMenu.hidden = false;
    contextTriggers.forEach((btn) => btn.setAttribute("aria-expanded", String(btn === triggerBtn)));

    const rect = winContextMenu.getBoundingClientRect();
    const x = Math.min(clientX, window.innerWidth - rect.width - 12);
    const y = Math.min(clientY, window.innerHeight - rect.height - 12);
    winContextMenu.style.left = `${Math.max(12, x)}px`;
    winContextMenu.style.top = `${Math.max(12, y)}px`;
  }

  contextTriggers.forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const type = btn.dataset.contextType;
      const isSameOpen = !winContextMenu.hidden && winContextMenu.dataset.activeType === type;
      if (isSameOpen) {
        closeContextMenu();
        return;
      }
      winContextMenu.dataset.activeType = type;
      const rect = btn.getBoundingClientRect();
      const clickX = e.clientX || rect.right + 6;
      const clickY = e.clientY || rect.top;
      openContextMenu(type, clickX, clickY, btn);
    });
  });

  document.addEventListener("click", (e) => {
    if (winContextMenu && !winContextMenu.hidden && !winContextMenu.contains(e.target)) {
      closeContextMenu();
    }
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeContextMenu();
    }
  });

  // =========================================================
  // 4. Background Music (Low Volume, On/Off & Volume Slider)
  // =========================================================
  const bgMusic = document.getElementById("bgMusic");
  const musicToggleBtn = document.getElementById("musicToggleBtn");
  const musicVolumeSlider = document.getElementById("musicVolumeSlider");
  const musicVolumeLabel = document.getElementById("musicVolumeLabel");
  let musicEnabled = true;

  function syncMusicUI() {
    if (!musicToggleBtn) return;
    musicToggleBtn.textContent = musicEnabled ? "Music: On" : "Music: Off";
    musicToggleBtn.setAttribute("aria-pressed", String(musicEnabled));
    musicToggleBtn.classList.toggle("is-off", !musicEnabled);
  }

  function tryPlayMusic() {
    if (!bgMusic || !musicEnabled) return;
    const playPromise = bgMusic.play();
    if (playPromise && typeof playPromise.then === "function") {
      playPromise.then(() => {
        // Playback started; remove gesture fallback listeners
        window.removeEventListener("click", resumeOnGesture);
        window.removeEventListener("pointerdown", resumeOnGesture);
        window.removeEventListener("touchend", resumeOnGesture);
        window.removeEventListener("keydown", resumeOnGesture);
      }).catch(() => {
        // Autoplay blocked until first user gesture
      });
    }
  }

  function resumeOnGesture() {
    if (musicEnabled && bgMusic && bgMusic.paused) {
      tryPlayMusic();
    }
  }

  if (bgMusic) {
    bgMusic.volume = musicVolumeSlider ? parseFloat(musicVolumeSlider.value) : 0.18;
    tryPlayMusic();

    window.addEventListener("click", resumeOnGesture);
    window.addEventListener("pointerdown", resumeOnGesture);
    window.addEventListener("touchend", resumeOnGesture);
    window.addEventListener("keydown", resumeOnGesture);
  }

  if (musicToggleBtn && bgMusic) {
    musicToggleBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (musicEnabled && bgMusic.paused) {
        tryPlayMusic();
        return;
      }
      musicEnabled = !musicEnabled;
      syncMusicUI();
      if (musicEnabled) {
        tryPlayMusic();
      } else {
        bgMusic.pause();
      }
    });
  }

  if (musicVolumeSlider && bgMusic) {
    const updateVolume = () => {
      const vol = Math.max(0, Math.min(1, parseFloat(musicVolumeSlider.value)));
      bgMusic.volume = vol;
      if (musicVolumeLabel) {
        musicVolumeLabel.textContent = `${Math.round(vol * 100)}%`;
      }
    };
    musicVolumeSlider.addEventListener("input", updateVolume);
    musicVolumeSlider.addEventListener("change", updateVolume);
  }

  if (gamesBtn && gamesModal) {
    gamesBtn.addEventListener("click", () => {
      gamesModal.hidden = false;
    });
  }

  if (gamesCloseBtn && gamesModal) {
    gamesCloseBtn.addEventListener("click", () => {
      gamesModal.hidden = true;
    });
  }

  if (gamesModal) {
    gamesModal.addEventListener("click", (e) => {
      if (e.target === gamesModal) gamesModal.hidden = true;
    });
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !gamesModal.hidden) {
        gamesModal.hidden = true;
      }
    });
  }

  window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    uniforms.uPixelRatio.value = renderer.getPixelRatio();
    uniforms.uViewAspect.value = camera.aspect;
    uniforms.uMouseRadius.value = (CLEAR_RADIUS_PX / window.innerHeight) * 2.0;
    resizeCursorCanvas();
  });

  function animate(now) {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - lastMs) / 1000);
    lastMs = now;
    simTime += dt;

    const animTime = START_OFFSET + simTime;
    uniforms.uTime.value = animTime;
    let trailActivity = smoothstep(0.2, 1.0, animTime) * (1.0 - smoothstep(9.2, 10.4, animTime));

    const baseZ = getBaseCamZ();
    const tilt = smoothstep(2.0, 5.5, animTime) * (1.0 - smoothstep(6.5, 10.2, animTime));

    uniforms.uTrailFade.value = trailActivity;
    camera.position.z = THREE.MathUtils.lerp(baseZ, baseZ * 0.88, tilt);
    camera.position.y = 0.22 * tilt;
    camera.position.x = 0.14 * tilt;
    camera.lookAt(0, 0, 0);

    renderer.render(scene, camera);
    updateAndDrawShootingStar(dt);
    updateAndDrawCursorStars(dt);

    if (!siteRevealed) {
      const pct = Math.min(100, Math.round((simTime / LOAD_DURATION) * 100));
      if (loaderFill) loaderFill.style.width = `${pct}%`;
      if (loaderText) loaderText.textContent = pct >= 100 ? "LOADED 100%" : `LOADING ${pct}%`;

      if (simTime >= LOAD_DURATION) {
        siteRevealed = true;
        finishLoading();
      }
    }
  }

  requestAnimationFrame(animate);
})();
