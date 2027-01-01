import { createRenderPipeline } from './core/renderer.js';
import { createMaterials } from './core/materials.js';
import { createNeonTubeHelper, buildHardwareInstances } from './core/geometry.js';
import { buildLowerTrussAndMaintenance } from './builders/truss.js';
import { buildGlobeAndSpire } from './builders/globe.js';
import { buildRotatingLetteringBand } from './builders/lettering.js';
import { buildGlobe1960s } from './builders/globe1960s.js';
import { buildRotatingLetteringBand1960s } from './builders/lettering1960s.js';
import { buildFujikoshiBuilding } from './builders/building.js';
import { createCameraController } from './controls/camera.js';
import { createFlasherController } from './controls/flasher.js';

async function init() {
  const glyphResp = await fetch('./data/glyph_paths.json');
  if (!glyphResp.ok) {
    throw new Error(`Failed to load glyph_paths.json: ${glyphResp.status}`);
  }
  const glyphPaths = await glyphResp.json();

  const pipeline = createRenderPipeline();
  const { scene, camera, renderer, envMaps, lights } = pipeline;
  const matSys = createMaterials();
  const { mats, applyWeathering, makeNeonMaterial, makeLetterFaceMaterial, applyPaletteMode: setMaterialPalette, getPaletteMode } = matSys;
  function applyPaletteMode(mode) {
    setMaterialPalette(mode);
    document.querySelectorAll('.palette-btn').forEach((b) => b.classList.toggle('active', b.dataset.palette === mode));
  }

  // Shared scene layer groups (building, lower truss, maintenance, rotor hub, shared hardware)
  const gRoot = new THREE.Group();
  scene.add(gRoot);
  const gBuilding = new THREE.Group();
  const gTruss = new THREE.Group();
  const gMaint = new THREE.Group();
  const gBandRotor = new THREE.Group();
  const gHWShared = new THREE.Group();
  const gSphereShared = new THREE.Group();

  // Era-specific root containers
  const gEra1953 = new THREE.Group();
  const gEra1960s = new THREE.Group();
  gRoot.add(gBuilding, gTruss, gMaint, gBandRotor, gHWShared, gSphereShared, gEra1953, gEra1960s);

  // 1953 Original sub-groups
  const gSphere = new THREE.Group();
  const gShell = new THREE.Group();
  const gStars = new THREE.Group();
  const gBand = new THREE.Group();
  const gSpire = new THREE.Group();
  const gNeon = new THREE.Group();
  const gHW = new THREE.Group();
  const gMaint1953 = new THREE.Group();
  const gMaint1960s = new THREE.Group();
  gEra1953.add(gSphere, gShell, gStars, gBand, gSpire, gNeon, gHW, gMaint1953);

  // 1960s-1983 Remodeled sub-groups
  const gSphere1960s = new THREE.Group();
  const gShell1960s = new THREE.Group();
  const gBand1960s = new THREE.Group();
  const gSpire1960s = new THREE.Group();
  const gNeon1960s = new THREE.Group();
  const gHW1960s = new THREE.Group();
  gEra1960s.add(gSphere1960s, gShell1960s, gBand1960s, gSpire1960s, gNeon1960s, gHW1960s, gMaint1960s);

  // Shared hardware lists (from lower truss & building)
  const sharedInsulators = [];
  const sharedBolts = [];
  const sharedBoots = [];

  // 1953 state & counters
  const meridianNeonGroups = [];
  const latitudeNeonGroups = [];
  const starNeonGroups = [];
  const instInsulators = [];
  const instBolts = [];
  const instBoots = [];
  let totalNeonMeters1953 = 0;

  // 1960s state & counters
  const stripeBrightGroups = [];
  const stripeDarkGroups = [];
  const instInsulators1960s = [];
  const instBolts1960s = [];
  const instBoots1960s = [];
  let totalNeonMeters1960s = 0;

  const addNeonTube1953 = createNeonTubeHelper((len) => { totalNeonMeters1953 += len; });
  const addNeonTube1960s = createNeonTubeHelper((len) => { totalNeonMeters1960s += len; });

  // Build shared lower truss (including rotating slip-ring & ring gear) & Ginza Fujikoshi Building
  const sharedCtx = {
    scene, renderer,
    gBuilding, gTruss, gMaint,
    gBand: gBandRotor,
    gHW: gHWShared,
    gSphere1953: gSphere,
    gMaint1953,
    gMaint1960s,
    mats,
    instInsulators: sharedInsulators,
    instBolts: sharedBolts,
    instBoots: sharedBoots,
  };
  const { setEra: setTrussEra, gPinion, gWeatherCovers, trussRivetCount, sphereRivetCount1953, transformerCount } = buildLowerTrussAndMaintenance(sharedCtx);
  const buildingCtrl = buildFujikoshiBuilding(sharedCtx);
  buildHardwareInstances(gHWShared, sharedInsulators, sharedBolts, sharedBoots, mats);

  // Build 1953 Original Globe & Rotating Lettering Band
  const ctx1953 = {
    scene, renderer,
    gSphere, gShell, gStars, gBand, gSpire, gNeon, gHW,
    mats, makeNeonMaterial, makeLetterFaceMaterial, addNeonTube: addNeonTube1953,
    meridianNeonGroups, latitudeNeonGroups, starNeonGroups,
    instInsulators, instBolts, instBoots,
  };
  const { spireWhite, globeLamp, gAvLight1953 } = buildGlobeAndSpire(ctx1953);
  const {
    gBandNeon, gBandHW, bandInsList, bandBoltList, bandBootList,
    letterWhite, letterYellow, letterCharGroups,
  } = buildRotatingLetteringBand(ctx1953, glyphPaths);

  buildHardwareInstances(gHW, instInsulators, instBolts, instBoots, mats);
  buildHardwareInstances(gBandHW, bandInsList, bandBoltList, bandBootList, mats);

  // Build 1960s-1983 Remodeled Globe & Equatorial White-Neon Band
  const ctx1960s = {
    scene, renderer,
    gSphere1960s, gShell1960s, gBand1960s, gSpire1960s, gNeon1960s, gHW1960s,
    mats, makeNeonMaterial,
    addNeonTube: addNeonTube1960s,
    addMeters1960s: (len) => { totalNeonMeters1960s += len; },
    stripeBrightGroups, stripeDarkGroups,
    instInsulators1960s, instBolts1960s, instBoots1960s,
  };
  const { crownRed, crownWhite, crownWarm, legLamp, gAvLight1960s } = buildGlobe1960s(ctx1960s);
  const {
    gBandNeon1960s, gBandWhiteRows1960s, gBandDetail1960s, gBandHW1960s, bandInsList1960s, bandBoltList1960s, bandBootList1960s,
    bandGroundWhite, bandGroundRed, bandRimWhite1960s, bandRimRed1960s,
    letterRed1960s, letterWhite1960s, angelRed1960s, angelFaceMat1960s,
  } = buildRotatingLetteringBand1960s(ctx1960s, glyphPaths);

  buildHardwareInstances(gHW1960s, instInsulators1960s, instBolts1960s, instBoots1960s, mats);
  buildHardwareInstances(gBandHW1960s, bandInsList1960s, bandBoltList1960s, bandBootList1960s, mats);

  // Era state (supports ?era=1960s or ?era=1953 query param; defaults to 1960s)
  const urlParams = new URLSearchParams(window.location.search);
  const initialEra = (urlParams.get('era') === '1953') ? '1953' : '1960s';
  let currentEra = initialEra;

  const setStat = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };

  function applyEra(era) {
    currentEra = (era === '1953') ? '1953' : '1960s';
    const is53 = (currentEra === '1953');
    gEra1953.visible = is53;
    gEra1960s.visible = !is53;
    setTrussEra(currentEra);
    if (buildingCtrl && buildingCtrl.setEra) buildingCtrl.setEra(currentEra);
    // ADR-004, ADR-005: 1953年の架台は明るい塗装。にじみはどちらの年代も写真に合わせて弱くする
    mats.trussSteel.color.setHex(is53 ? 0xb6bab2 : 0x323740);
    pipeline.setBloomScale(is53 ? 0.55 : 0.7);

    // Update HUD title & subtitle
    setStat(
      'hud-main-title',
      is53 ? '銀座・森永地球儀ネオン（1953年初代）' : '銀座・森永地球儀ネオン（1960年代〜1983年 改修版）'
    );
    setStat(
      'hud-sub-title',
      is53
        ? '球体直径 40尺(12.12m) / 36×17格子ネオン＋切り抜き回転文字 / 横山操デザイン'
        : '球体直径 40尺(12.12m) / 白と緑の縦縞＋赤白の帯＋6代目エンゼルマーク / 日東広告工業改修'
    );

    // Update live hardware telemetry (T4-12: dynamic transformer count per era)
    setStat('stat-tx', transformerCount.toLocaleString());
    if (is53) {
      setStat('stat-ins', (sharedInsulators.length + instInsulators.length + bandInsList.length).toLocaleString());
      setStat('stat-blt', (sharedBolts.length + instBolts.length + bandBoltList.length + trussRivetCount + sphereRivetCount1953).toLocaleString());
      setStat('stat-boot', (sharedBoots.length + instBoots.length + bandBootList.length).toLocaleString());
      setStat('stat-neon-m', Math.round(totalNeonMeters1953).toLocaleString() + ' m');
    } else {
      setStat('stat-ins', (sharedInsulators.length + instInsulators1960s.length + bandInsList1960s.length).toLocaleString());
      setStat('stat-blt', (sharedBolts.length + instBolts1960s.length + bandBoltList1960s.length + trussRivetCount).toLocaleString());
      setStat('stat-boot', (sharedBoots.length + instBoots1960s.length + bandBootList1960s.length).toLocaleString());
      setStat('stat-neon-m', Math.round(totalNeonMeters1960s).toLocaleString() + ' m');
    }

    // Update palette button labels & historical specs panel
    const btnPhoto = document.querySelector('.palette-btn[data-palette="photo"]');
    const btnSeven = document.querySelector('.palette-btn[data-palette="seven"]');
    if (btnPhoto) btnPhoto.textContent = is53 ? '公式写真準拠' : '写真準拠（緑）';
    if (btnSeven) btnSeven.textContent = is53 ? '1954年7色考証' : '琥珀色の説';

    const specs1953 = document.getElementById('specs-1953');
    const specs1960s = document.getElementById('specs-1960s');
    const specsSummary = document.getElementById('specs-summary');
    if (specs1953) specs1953.classList.toggle('hidden', !is53);
    if (specs1960s) specs1960s.classList.toggle('hidden', is53);
    if (specsSummary) specsSummary.textContent = is53 ? '一次資料 諸元（1953年初代）' : '一次資料 諸元（1960年代〜1983年 改修版）';

    document.querySelectorAll('.era-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.era === currentEra);
    });
  }

  // Camera & flasher controllers
  const camCtrl = createCameraController(camera, renderer);
  const flasherCtrl = createFlasherController({
    meridianNeonGroups,
    latitudeNeonGroups,
    starNeonGroups,
    letterWhite,
    letterYellow,
    letterCharGroups,
    spireWhite,
    globeLamp,
    stripeBrightGroups,
    stripeDarkGroups,
    gBandWhiteRows1960s,
    bandGroundWhite,
    bandGroundRed,
    bandRimWhite1960s,
    bandRimRed1960s,
    letterRed1960s,
    letterWhite1960s,
    angelRed1960s,
    crownRed,
    crownWhite,
    crownWarm,
    legLamp,
    stripeWhiteMat1960s: mats.stripeWhite1960s,
    stripeTealMat1960s: mats.stripeTeal1960s,
    stripeOliveMat1960s: mats.stripeOlive1960s,
    bandDrumWhiteMat1960s: mats.bandDrumWhite1960s,
    bandDrumRedMat1960s: mats.bandDrumRed1960s,
    letterFaceRedMat1960s: mats.letterFaceRed1960s,
    letterFaceWhiteMat1960s: mats.letterFaceWhite1960s,
    angelFaceMat1960s,
    neonCoolBounce: lights.neonCoolBounce,
    neonWarmBounce: lights.neonWarmBounce,
    neonRoofSpill: lights.neonRoofSpill,
    getEra: () => currentEra,
    getPaletteMode,
  });

  let rotateOn = true;
  let rotSpeed = 1.0;
  let timeOverride = null;
  let loopPaused = false;

  function applyDistanceLOD(radius) {
    buildingCtrl.updateLOD(radius);
    const hwCheckbox = document.getElementById('lyr-hw');
    const hwAllowed = !hwCheckbox || hwCheckbox.checked;
    const showMicroHW = hwAllowed && (radius < 46.0);
    gHWShared.visible = showMicroHW;
    gHW.visible = showMicroHW;
    gBandHW.visible = showMicroHW;
    gHW1960s.visible = showMicroHW;
    gBandHW1960s.visible = showMicroHW;
    if (gBandDetail1960s) gBandDetail1960s.visible = (radius < 42.0);
  }

  function applyEnv(mode) {
    pipeline.setEnvMode(mode);
    if (envMaps[mode]) scene.environment = envMaps[mode];
    else if (envMaps.night) scene.environment = envMaps.night;
    if (mode === 'night') {
      scene.background.setHex(0x050814);
      scene.fog.color.setHex(0x050814);
      lights.hemiLight.intensity = 0.26;
      lights.sunLight.intensity = 0.32;
      lights.sunLight.color.setHex(0xa8c4ff);
      lights.neonCoreLight.intensity = 0.95;
      renderer.toneMappingExposure = 1.02;
    } else if (mode === 'rain') {
      scene.background.setHex(0x040710);
      scene.fog.color.setHex(0x050812);
      lights.hemiLight.intensity = 0.22;
      lights.sunLight.intensity = 0.24;
      lights.sunLight.color.setHex(0x88a8e6);
      lights.neonCoreLight.intensity = 1.12;
      renderer.toneMappingExposure = 1.06;
    } else if (mode === 'dusk') {
      scene.background.setHex(0x1f1936);
      scene.fog.color.setHex(0x1f1936);
      lights.hemiLight.intensity = 0.85;
      lights.sunLight.intensity = 1.25;
      lights.sunLight.color.setHex(0xffb478);
      lights.neonCoreLight.intensity = 1.8;
      renderer.toneMappingExposure = 1.15;
    } else {
      scene.background.setHex(0xd8e4f0);
      scene.fog.color.setHex(0xd8e4f0);
      lights.hemiLight.intensity = 1.35;
      lights.sunLight.intensity = 1.95;
      lights.sunLight.color.setHex(0xffffff);
      lights.neonCoreLight.intensity = 0.25;
      renderer.toneMappingExposure = 1.05;
    }
    buildingCtrl.updateEnv(mode);
    document.querySelectorAll('.env-btn').forEach((b) => b.classList.toggle('active', b.dataset.env === mode));
  }

  // Bind UI controls
  document.querySelectorAll('.era-btn').forEach((b) => {
    b.addEventListener('click', () => applyEra(b.dataset.era));
  });
  document.querySelectorAll('.env-btn').forEach((b) => {
    b.addEventListener('click', () => applyEnv(b.dataset.env));
  });
  document.querySelectorAll('.palette-btn').forEach((b) => {
    b.addEventListener('click', () => applyPaletteMode(b.dataset.palette));
  });
  document.querySelectorAll('.flash-btn').forEach((b) => {
    b.addEventListener('click', () => {
      flasherCtrl.setMode(b.dataset.flash);
      document.querySelectorAll('.flash-btn').forEach((x) => x.classList.toggle('active', x === b));
    });
  });
  document.querySelectorAll('.preset-btn').forEach((b) => {
    b.addEventListener('click', () => {
      if (camCtrl.setPreset(b.dataset.preset)) {
        document.querySelectorAll('.preset-btn').forEach((x) => x.classList.toggle('active', x === b));
      }
    });
  });

  document.getElementById('chk-rotate').addEventListener('change', (e) => { rotateOn = e.target.checked; });
  document.getElementById('rng-speed').addEventListener('input', (e) => {
    rotSpeed = parseFloat(e.target.value);
    document.getElementById('lbl-speed').textContent = rotSpeed.toFixed(1) + 'x';
  });
  document.getElementById('rng-bloom').addEventListener('input', (e) => {
    const val = parseFloat(e.target.value);
    pipeline.setBloomStrength(val);
    document.getElementById('lbl-bloom').textContent = val.toFixed(2);
  });

  const layerMap = [
    ['lyr-building', () => { gBuilding.visible = document.getElementById('lyr-building').checked; }],
    ['lyr-truss', () => { gTruss.visible = document.getElementById('lyr-truss').checked; }],
    ['lyr-sphere', () => {
      const v = document.getElementById('lyr-sphere').checked;
      gSphereShared.visible = v;
      gSphere.visible = v;
      gSphere1960s.visible = v;
    }],
    ['lyr-shell', () => {
      const v = document.getElementById('lyr-shell').checked;
      gShell.visible = v;
      gShell1960s.visible = v;
    }],
    ['lyr-stars', () => { gStars.visible = document.getElementById('lyr-stars').checked; }],
    ['lyr-band', () => {
      const v = document.getElementById('lyr-band').checked;
      gBandRotor.visible = v;
      gBand.visible = v;
      gBand1960s.visible = v;
    }],
    ['lyr-spire', () => {
      const v = document.getElementById('lyr-spire').checked;
      gSpire.visible = v;
      gSpire1960s.visible = v;
    }],
    ['lyr-neon', () => {
      const v = document.getElementById('lyr-neon').checked;
      gNeon.visible = v;
      gBandNeon.visible = v;
      gNeon1960s.visible = v;
      gBandNeon1960s.visible = v;
    }],
    ['lyr-hw', () => {
      const v = document.getElementById('lyr-hw').checked;
      gHWShared.visible = v;
      gHW.visible = v;
      gBandHW.visible = v;
      gHW1960s.visible = v;
      gBandHW1960s.visible = v;
    }],
    ['lyr-maint', () => { const v = document.getElementById('lyr-maint').checked; gMaint.visible = v; gMaint1953.visible = v; gMaint1960s.visible = v; }],
    ['lyr-covers', () => { gWeatherCovers.visible = document.getElementById('lyr-covers').checked; }],
    ['lyr-avlight', () => {
      const v = document.getElementById('lyr-avlight').checked;
      gAvLight1953.visible = v;
      gAvLight1960s.visible = v;
    }],
    ['lyr-wire', () => {
      const w = document.getElementById('lyr-wire').checked;
      Object.values(mats).forEach((m) => { if (m && 'wireframe' in m) m.wireframe = w; });
      gRoot.traverse((obj) => {
        if (!obj.isMesh || !obj.material) return;
        const list = Array.isArray(obj.material) ? obj.material : [obj.material];
        list.forEach((mat) => { if (mat && 'wireframe' in mat) mat.wireframe = w; });
      });
    }],
    ['lyr-weather', () => {
      applyWeathering(document.getElementById('lyr-weather').checked);
    }],
  ];
  layerMap.forEach(([id, fn]) => document.getElementById(id).addEventListener('change', fn));

  const panel = document.getElementById('control-panel');
  const btnTogglePanel = document.getElementById('btn-toggle-panel');
  const mobileMq = window.matchMedia ? window.matchMedia('(max-width: 767px)') : null;
  function setPanelOpen(open) {
    panel.classList.toggle('hidden', !open);
    if (btnTogglePanel) btnTogglePanel.setAttribute('aria-expanded', String(open));
  }
  setPanelOpen(!(mobileMq && mobileMq.matches));
  if (btnTogglePanel) {
    btnTogglePanel.addEventListener('click', () => {
      setPanelOpen(panel.classList.contains('hidden'));
    });
  }
  if (mobileMq) {
    const onMqChange = (e) => setPanelOpen(!e.matches);
    if (mobileMq.addEventListener) mobileMq.addEventListener('change', onMqChange);
    else if (mobileMq.addListener) mobileMq.addListener(onMqChange);
  }

  window.addEventListener('resize', () => pipeline.resize());

  const envParam = urlParams.get('env');
  const initialEnv = (envParam === 'day' || envParam === 'dusk' || envParam === 'night' || envParam === 'rain') ? envParam : 'night';
  const flashParam = urlParams.get('flash');
  if (flashParam === 'all' || flashParam === 'cam' || flashParam === 'off') {
    flasherCtrl.setMode(flashParam);
    document.querySelectorAll('.flash-btn').forEach((x) => x.classList.toggle('active', x.dataset.flash === flashParam));
  }
  if (urlParams.get('t') !== null) {
    const tv = parseFloat(urlParams.get('t'));
    if (Number.isFinite(tv)) timeOverride = tv;
  }
  if (urlParams.get('rot') === '0') {
    rotateOn = false;
    const chk = document.getElementById('chk-rotate');
    if (chk) chk.checked = false;
  }
  const paletteParam = urlParams.get('palette');
  if (paletteParam === 'photo' || paletteParam === 'seven') {
    applyPaletteMode(paletteParam);
  }
  function setBandAngle(ang) {
    if (!Number.isFinite(ang)) return;
    gBandRotor.rotation.y = ang;
    gBand.rotation.y = ang;
    gBand1960s.rotation.y = ang;
    if (gPinion) gPinion.rotation.y = -ang * (48 / 12);
  }
  if (urlParams.get('bandAngle') !== null) {
    const ang = parseFloat(urlParams.get('bandAngle'));
    setBandAngle(ang);
  }
  const presetParam = urlParams.get('preset');
  if (presetParam && camCtrl.snapToPreset(presetParam)) {
    document.querySelectorAll('.preset-btn').forEach((x) => x.classList.toggle('active', x.dataset.preset === presetParam));
  }

  window.__MORINAGA_VIEWER__ = {
    applyEra,
    applyEnv,
    applyPaletteMode,
    setFlashMode: (m) => {
      flasherCtrl.setMode(m);
      document.querySelectorAll('.flash-btn').forEach((x) => x.classList.toggle('active', x.dataset.flash === m));
    },
    setTimeOverride: (sec) => {
      timeOverride = sec;
      if (sec !== null) {
        const radius = camCtrl.update(0.016);
        flasherCtrl.update(0.016, sec, pipeline.getEnvMode(), true, radius);
        applyDistanceLOD(radius);
        buildingCtrl.updateRain(0.016, sec);
        pipeline.renderFrame();
      }
    },
    setPaused: (v) => { loopPaused = Boolean(v); },
    setBandAngle,
    setRotate: (v) => { rotateOn = v; },
    snapToPreset: (name) => {
      if (camCtrl.snapToPreset(name)) {
        document.querySelectorAll('.preset-btn').forEach((x) => x.classList.toggle('active', x.dataset.preset === name));
        return true;
      }
      return false;
    },
    isHDR: pipeline.isHDR,
    camCtrl,
    getDebugState: () => ({
      era: currentEra,
      env: pipeline.getEnvMode(),
      palette: getPaletteMode(),
      flashMode: flasherCtrl.getMode(),
      bandAngle: gBandRotor.rotation.y,
      cameraPos: [camera.position.x, camera.position.y, camera.position.z],
      coversVisible: gWeatherCovers.visible,
      avLight1953Visible: gAvLight1953.visible,
      avLight1960sVisible: gAvLight1960s.visible,
      hw1960sVisible: gHW1960s.visible,
      bandDetail1960sVisible: gBandDetail1960s ? gBandDetail1960s.visible : null,
      bandWhiteRows1960sVisible: gBandWhiteRows1960s ? gBandWhiteRows1960s.visible : null,
      stripeBrightVisible: stripeBrightGroups[0]?.group ? stripeBrightGroups[0].group.visible : null,
      letterCharEmissives1953: letterCharGroups.map((cg) => cg.pair.core.emissiveIntensity),
      emissives1960s: {
        stripeWhite: mats.stripeWhite1960s?.emissiveIntensity ?? 0,
        stripeTeal: mats.stripeTeal1960s?.emissiveIntensity ?? 0,
        bandDrumWhite: mats.bandDrumWhite1960s?.emissiveIntensity ?? 0,
        letterFaceRed: mats.letterFaceRed1960s?.emissiveIntensity ?? 0,
        angelFace: angelFaceMat1960s?.emissiveIntensity ?? 0,
      },
    }),
  };

  const clock = new THREE.Clock();
  function animate() {
    requestAnimationFrame(animate);
    if (loopPaused) return;
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = (timeOverride !== null) ? timeOverride : clock.elapsedTime;

    if (rotateOn) {
      const dAng = dt * (Math.PI * 2 / 32) * rotSpeed;
      gBandRotor.rotation.y -= dAng;
      gBand.rotation.y -= dAng;
      gBand1960s.rotation.y -= dAng;
      if (gPinion) gPinion.rotation.y += dAng * (48 / 12);
    }

    const radius = camCtrl.update(dt);
    flasherCtrl.update(dt, t, pipeline.getEnvMode(), timeOverride !== null, radius);
    applyDistanceLOD(radius);
    buildingCtrl.updateRain(dt, t);
    pipeline.renderFrame();
  }

  // Selective shadow casting/receiving on primary architectural & structural meshes (M-11)
  function enableShadows(group, cast, receive) {
    group.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      if (mat.blending === THREE.AdditiveBlending || mat.transparent) return;
      if (cast && !obj.userData.noShadowCast) obj.castShadow = true;
      if (receive) obj.receiveShadow = true;
    });
  }
  enableShadows(gBuilding, true, true);
  enableShadows(gTruss, true, true);
  enableShadows(gMaint, false, true);
  enableShadows(gMaint1953, false, true);
  enableShadows(gMaint1960s, false, true);
  enableShadows(gShell, true, true);
  enableShadows(gShell1960s, true, true);
  enableShadows(gBand, true, true);
  enableShadows(gBand1960s, true, true);

  applyEra(initialEra);
  applyEnv(initialEnv);
  animate();
}

init().catch((err) => {
  console.error('Viewer initialization failed:', err);
});
