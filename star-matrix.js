(() => {
  const DATA = window.STAR_DATA;
  if (!DATA) {
    console.error("STAR_DATA not found. Ensure star-data.js is loaded.");
    return;
  }

  const TOTAL_DURATION = 14.0; // 10.5s wave loading + 3.5s settled background hold
  const TRAIL_COPIES = 5;

  const stage = document.getElementById("stage");
  const hud = document.getElementById("hud");
  const hintPill = document.getElementById("hintPill");
  const loaderOverlay = document.getElementById("loaderOverlay");
  const loaderFill = document.getElementById("loaderFill");
  const loaderText = document.getElementById("loaderText");
  const sceneLabel = document.getElementById("sceneLabel");
  const timeReadout = document.getElementById("timeReadout");
  const playPauseBtn = document.getElementById("playPauseBtn");
  const replayBtn = document.getElementById("replayBtn");
  const recordBtn = document.getElementById("recordBtn");
  const scrubber = document.getElementById("scrubber");

  // --- Renderer & Scene ---
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: "high-performance",
    preserveDrawingBuffer: true
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setClearColor(0x000000, 1);
  stage.appendChild(renderer.domElement);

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
    const halfH = 1.0;
    const zForH = halfH / Math.tan(fovRad * 0.5);
    const zForW = DATA.aspect / (Math.tan(fovRad * 0.5) * camera.aspect);
    return Math.max(zForH, zForW) * 1.02;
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

  // --- Particle Attributes ---
  const count = DATA.count;
  const origPos = new Float32Array(count * 3);
  const waveParam = new Float32Array(count * 4); // xCoord, ribbonIdx (0..4), phase, ampMul
  const metaData = new Float32Array(count * 3);  // brightness, isInitial, snapDelay

  for (let i = 0; i < count; i++) {
    const ox = DATA.x[i];
    const oy = DATA.y[i];
    const b = DATA.b[i];

    origPos[i * 3 + 0] = ox;
    origPos[i * 3 + 1] = oy;
    origPos[i * 3 + 2] = 0.0;

    // Distribute stars across 5 harmonic wave ribbons spanning [-aspect, aspect]
    const xCoord = (rng() * 2.0 - 1.0) * DATA.aspect * 1.05;
    const ribbonIdx = i % 5;
    const phase = rng() * Math.PI * 2.0;
    const ampMul = 0.7 + rng() * 0.6;

    waveParam[i * 4 + 0] = xCoord;
    waveParam[i * 4 + 1] = ribbonIdx;
    waveParam[i * 4 + 2] = phase;
    waveParam[i * 4 + 3] = ampMul;

    // ~2,400 stars form the wave ribbons; ~300 sparse, natural ambient sky stars drift in 3D depth
    const isBgStar = (i >= count - 1200 && i % 4 === 0) ? 1.0 : 0.0;
    const isWaveStar = (i < count - 1200 && i % 8 === 0) ? 1.0 : 0.0;

    metaData[i * 3 + 0] = b;
    metaData[i * 3 + 1] = isBgStar > 0.5 ? 2.0 : isWaveStar; // 2.0 = ambient sky, 1.0 = wave ribbon, 0.0 = silhouette reveal
    // Left-to-right cascade delay based on final X position for a cohesive magnetic snap
    metaData[i * 3 + 2] = Math.max(0, Math.min(1, (ox / (DATA.aspect * 2.0)) + 0.5)) * 0.55;
  }

  const uniforms = {
    uTime: { value: 0.0 },
    uPixelRatio: { value: renderer.getPixelRatio() },
    uTrailFade: { value: 0.0 }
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
      float wx = aWave.x;
      float ribbon = aWave.y;
      float phase = aWave.z;
      float ampMul = aWave.w;

      float baseBright = aMeta.x;
      float starRole = aMeta.y; // 2.0 = ambient sky, 1.0 = wave ribbon, 0.0 = silhouette reveal
      float snapDelay = aMeta.z;

      float trailLag = aTrail * 0.085;
      float t = max(0.0, uTime - trailLag);

      // Act 1 (0.0 - 2.5s): Full horizontal line of stars already across the screen
      float xPos = wx;

      // Act 2 (2.5 - 6.5s): Split into 5 harmonic 3D sine-wave ribbons
      float wSplit = smoothstep01(1.2, 4.8, t);
      float freq = 2.4 + ribbon * 0.55;
      float speed = 2.8 + ribbon * 0.45;
      float amp = mix(0.012, 0.34, wSplit) * ampMul;

      float wy = sin(xPos * freq - t * speed + ribbon * 1.1) * amp
               + cos(xPos * 4.5 + t * 1.8) * 0.05 * wSplit;
      float wz = cos(xPos * freq * 0.8 + t * speed * 0.7 + ribbon * 1.5) * 0.38 * wSplit;

      vec3 wavePos = vec3(xPos, wy, wz);

      // Act 3 (6.5 - 10.5s): Left-to-right magnetic cascade into exact website background
      float snapStart = 6.3 + snapDelay * 2.2;
      float wSnap = smoothstep01(snapStart, 10.3, t);
      vec3 bgDrift = position + vec3(
        sin(t * 0.18 + phase) * 0.04 * (1.0 - wSnap),
        cos(t * 0.14 + phase * 1.3) * 0.03 * (1.0 - wSnap),
        (phase - 3.14) * 0.25 * (1.0 - wSnap)
      );
      vec3 finalPos = starRole > 1.5 ? bgDrift : mix(wavePos, position, wSnap);

      vec4 mvPosition = modelViewMatrix * vec4(finalPos, 1.0);
      gl_Position = projectionMatrix * mvPosition;

      float visWave = 1.0;
      float visRest = smoothstep01(6.6 + snapDelay * 1.6, 10.0, t);
      float vis = starRole > 1.5 ? 1.0 : mix(visRest, visWave, starRole);

      float isWave = step(0.5, starRole) * (1.0 - step(1.5, starRole));
      float bgBright = pow(baseBright, 1.6) * 0.85;
      float baseSize = starRole > 1.5
        ? mix(1.1, 2.5, bgBright)
        : (mix(1.6, 3.6, baseBright) + isWave * (1.0 - wSnap) * 0.75);
      float trailShrink = 1.0 - aTrail * 0.45;

      gl_PointSize = clamp((baseSize * trailShrink * uPixelRatio * 2.5) / max(0.4, -mvPosition.z), 1.0, 18.0) * step(0.01, vis);

      vBrightness = starRole > 1.5 ? bgBright : mix(0.85, baseBright, wSnap);
      vTrail = starRole > 1.5 ? 0.0 : aTrail;
      vVisibility = vis;
      vTwinkle = 0.82 + 0.18 * sin(uTime * 3.8 + phase * 4.0);
      vSnap = starRole > 1.5 ? wSnap : wSnap;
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

      // Subtle 4-point optical diffraction spikes on brighter stars
      float spikeH = exp(-abs(uv.y) * 16.0) * exp(-abs(uv.x) * 3.0);
      float spikeV = exp(-abs(uv.x) * 16.0) * exp(-abs(uv.y) * 3.0);
      float spikes = (spikeH + spikeV) * 0.35 * smoothstep(0.45, 1.0, vBrightness);

      float alpha = (core + halo + spikes) * mix(0.35, 1.0, vBrightness) * vVisibility * vTwinkle;

      // Cool ice-blue starlight tint on the waves, settling to pure white on the final image
      vec3 starColor = mix(vec3(0.84, 0.93, 1.0), vec3(1.0), vSnap);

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

  // --- Playback & Timeline ---
  let simTime = 0.0;
  let isPlaying = true;
  let lastFrameMs = performance.now();

  function smoothstep(edge0, edge1, x) {
    const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
  }

  function updateCamera(t) {
    const baseZ = getBaseCamZ();
    // Subtle 3/4 tilt/orbit during the harmonic ribbon phase, leveling to (0, 0, baseZ) on snap
    const tilt = smoothstep(2.0, 5.5, t) * (1.0 - smoothstep(6.5, 10.2, t));
    camera.position.z = THREE.MathUtils.lerp(baseZ, baseZ * 0.88, tilt);
    camera.position.y = 0.22 * tilt;
    camera.position.x = 0.14 * tilt;
    camera.lookAt(0, 0, 0);
  }

  function getSceneTitle(t) {
    if (t < 2.5) return "1. Quantum Horizon";
    if (t < 6.5) return "2. Harmonic Ribbons";
    if (t < 10.5) return "3. Magnetic Snap";
    return "4. Background Ready";
  }

  function renderAtTime(t) {
    uniforms.uTime.value = t;

    const trailActivity = smoothstep(0.2, 1.0, t) * (1.0 - smoothstep(9.2, 10.4, t));
    uniforms.uTrailFade.value = trailActivity;

    updateCamera(t);
    renderer.render(scene, camera);

    const pct = Math.min(100, Math.round((t / 10.5) * 100));
    loaderFill.style.width = `${pct}%`;
    loaderText.textContent = pct >= 100 ? "LOADED 100%" : `LOADING ${pct}%`;
    loaderOverlay.style.opacity = t > 11.2 ? Math.max(0, 1 - (t - 11.2) / 0.8) : 1;

    sceneLabel.textContent = getSceneTitle(t);
    timeReadout.textContent = `${t.toFixed(1).padStart(4, "0")}s / ${TOTAL_DURATION.toFixed(1)}s`;
    scrubber.value = t.toFixed(2);
  }

  function animate(now) {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - lastFrameMs) / 1000);
    lastFrameMs = now;

    if (isPlaying) {
      simTime += dt;
      if (simTime >= TOTAL_DURATION) {
        simTime = TOTAL_DURATION;
        isPlaying = false;
        playPauseBtn.textContent = "Play";
        stopRecordingIfActive();
      }
      renderAtTime(simTime);
    }
  }

  // --- Controls ---
  playPauseBtn.addEventListener("click", () => {
    if (simTime >= TOTAL_DURATION) simTime = 0;
    isPlaying = !isPlaying;
    playPauseBtn.textContent = isPlaying ? "Pause" : "Play";
    lastFrameMs = performance.now();
  });

  replayBtn.addEventListener("click", () => {
    simTime = 0;
    isPlaying = true;
    playPauseBtn.textContent = "Pause";
    lastFrameMs = performance.now();
    renderAtTime(0);
  });

  scrubber.addEventListener("input", (e) => {
    simTime = parseFloat(e.target.value);
    isPlaying = false;
    playPauseBtn.textContent = "Play";
    renderAtTime(simTime);
  });

  window.addEventListener("keydown", (e) => {
    if (e.code === "Space") {
      e.preventDefault();
      playPauseBtn.click();
    } else if (e.key === "h" || e.key === "H") {
      hud.classList.toggle("hidden");
      hintPill.classList.toggle("hidden");
    }
  });

  window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    uniforms.uPixelRatio.value = renderer.getPixelRatio();
    renderAtTime(simTime);
  });

  // --- Built-in Video Recording (WebM) ---
  let mediaRecorder = null;
  let recordedChunks = [];

  function stopRecordingIfActive() {
    if (mediaRecorder && mediaRecorder.state === "recording") {
      mediaRecorder.stop();
    }
  }

  recordBtn.addEventListener("click", () => {
    if (mediaRecorder && mediaRecorder.state === "recording") {
      mediaRecorder.stop();
      return;
    }

    const canvas = renderer.domElement;
    if (!canvas.captureStream) {
      alert("Canvas captureStream is not supported in this browser.");
      return;
    }

    const stream = canvas.captureStream(60);
    const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
      ? "video/webm;codecs=vp9"
      : "video/webm";

    recordedChunks = [];
    mediaRecorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: 12_000_000
    });

    mediaRecorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) recordedChunks.push(e.data);
    };

    mediaRecorder.onstop = () => {
      recordBtn.textContent = "Record & Download (.webm)";
      recordBtn.classList.remove("recording");
      const blob = new Blob(recordedChunks, { type: mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "quantum-wave-loading.webm";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    };

    simTime = 0;
    isPlaying = true;
    playPauseBtn.textContent = "Pause";
    recordBtn.textContent = "Recording... (Click to Stop)";
    recordBtn.classList.add("recording");
    lastFrameMs = performance.now();
    mediaRecorder.start();
  });

  renderAtTime(0);
  requestAnimationFrame(animate);
})();
