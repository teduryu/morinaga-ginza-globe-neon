import { createRenderPipeline } from './core/renderer.js';
import { createMaterials } from './core/materials.js';
import { createNeonTubeHelper, buildHardwareInstances } from './core/geometry.js';
import { buildLowerTrussAndMaintenance } from './builders/truss.js';
import { buildGlobeAndSpire } from './builders/globe.js';
import { buildRotatingLetteringBand } from './builders/lettering.js';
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
  const { scene, camera, renderer, envMaps, lights, roofGrid } = pipeline;
  const matSys = createMaterials();
  const { mats, applyWeathering, makeNeonMaterial, applyPaletteMode } = matSys;

  // Scene layer groups
  const gRoot = new THREE.Group();
  scene.add(gRoot);
  const gBuilding = new THREE.Group();
  const gTruss = new THREE.Group();
  const gSphere = new THREE.Group();
  const gShell = new THREE.Group();
  const gStars = new THREE.Group();
  const gBand = new THREE.Group();
  const gSpire = new THREE.Group();
  const gNeon = new THREE.Group();
  const gHW = new THREE.Group();
  const gMaint = new THREE.Group();
  gRoot.add(gBuilding, gTruss, gSphere, gShell, gStars, gBand, gSpire, gNeon, gHW, gMaint);

  const meridianNeonGroups = [];
  const latitudeNeonGroups = [];
  const starNeonGroups = [];
  const bandNeonMeshes = [];
  const bandHWMeshes = [];
  const instInsulators = [];
  const instBolts = [];
  const instBoots = [];
  let totalNeonMeters = 0;

  const addNeonTube = createNeonTubeHelper((len) => { totalNeonMeters += len; });

  const ctx = {
    scene,
    renderer,
    gBuilding, gTruss, gSphere, gShell, gStars, gBand, gSpire, gNeon, gHW, gMaint,
    mats, makeNeonMaterial, addNeonTube,
    meridianNeonGroups, latitudeNeonGroups, starNeonGroups, bandNeonMeshes, bandHWMeshes,
    instInsulators, instBolts, instBoots,
  };

  // Build modular 3D assemblies
  const { gPinion } = buildLowerTrussAndMaintenance(ctx);
  const { spireWhite, spireYellow } = buildGlobeAndSpire(ctx);
  const {
    gBandNeon, gBandHW, bandInsulators, bandBolts, bandBoots,
    rimRed, letterWhite, letterYellow,
  } = buildRotatingLetteringBand(ctx, glyphPaths);
  const buildingCtrl = buildFujikoshiBuilding(ctx);

  // Instanced ultra-close-up hardware (porcelain insulators, hex bolts, electrode boots)
  buildHardwareInstances(gHW, instInsulators, instBolts, instBoots, mats);
  buildHardwareInstances(gBandHW, bandInsulators, bandBolts, bandBoots, mats);

  // Update hardware statistics HUD
  document.getElementById('stat-ins').textContent = (instInsulators.length + bandInsulators.length).toLocaleString();
  document.getElementById('stat-blt').textContent = (instBolts.length + bandBolts.length).toLocaleString();
  document.getElementById('stat-boot').textContent = (instBoots.length + bandBoots.length).toLocaleString();
  document.getElementById('stat-neon').textContent = Math.round(totalNeonMeters).toLocaleString() + ' m';

  // Camera & flasher controllers
  const camCtrl = createCameraController(camera, renderer);
  const flasherCtrl = createFlasherController({
    meridianNeonGroups,
    latitudeNeonGroups,
    starNeonGroups,
    rimRed,
    letterWhite,
    letterYellow,
    spireWhite,
    spireYellow,
    neonCoolBounce: lights.neonCoolBounce,
    neonWarmBounce: lights.neonWarmBounce,
  });

  let rotateOn = true;
  let rotSpeed = 1.0;

  function applyEnv(mode) {
    pipeline.setEnvMode(mode);
    if (envMaps[mode]) scene.environment = envMaps[mode];
    if (mode === 'night') {
      scene.background.setHex(0x050814);
      scene.fog.color.setHex(0x050814);
      lights.hemiLight.intensity = 0.26;
      lights.sunLight.intensity = 0.32;
      lights.sunLight.color.setHex(0xa8c4ff);
      lights.neonCoreLight.intensity = 0.95;
      lights.neonCoolBounce.intensity = 0.55;
      lights.neonWarmBounce.intensity = 0.45;
      renderer.toneMappingExposure = 1.02;
      roofGrid.visible = true;
    } else if (mode === 'dusk') {
      scene.background.setHex(0x1f1936);
      scene.fog.color.setHex(0x1f1936);
      lights.hemiLight.intensity = 0.85;
      lights.sunLight.intensity = 1.25;
      lights.sunLight.color.setHex(0xffb478);
      lights.neonCoreLight.intensity = 1.8;
      lights.neonCoolBounce.intensity = 0.9;
      lights.neonWarmBounce.intensity = 0.85;
      renderer.toneMappingExposure = 1.15;
      roofGrid.visible = true;
    } else {
      scene.background.setHex(0xd8e4f0);
      scene.fog.color.setHex(0xd8e4f0);
      lights.hemiLight.intensity = 1.35;
      lights.sunLight.intensity = 1.95;
      lights.sunLight.color.setHex(0xffffff);
      lights.neonCoreLight.intensity = 0.25;
      lights.neonCoolBounce.intensity = 0.1;
      lights.neonWarmBounce.intensity = 0.1;
      renderer.toneMappingExposure = 1.05;
      roofGrid.visible = true;
    }
    buildingCtrl.updateEnv(mode);
    document.querySelectorAll('.env-btn').forEach((b) => b.classList.toggle('active', b.dataset.env === mode));
  }

  // Bind UI controls
  document.querySelectorAll('.env-btn').forEach((b) => {
    b.addEventListener('click', () => applyEnv(b.dataset.env));
  });
  document.querySelectorAll('.cam-btn').forEach((b) => {
    b.addEventListener('click', () => {
      if (!camCtrl.setPreset(b.dataset.cam)) return;
      document.querySelectorAll('.cam-btn').forEach((x) => x.classList.toggle('active', x === b));
    });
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
    ['lyr-sphere', () => { gSphere.visible = document.getElementById('lyr-sphere').checked; }],
    ['lyr-shell', () => { gShell.visible = document.getElementById('lyr-shell').checked; }],
    ['lyr-stars', () => { gStars.visible = document.getElementById('lyr-stars').checked; }],
    ['lyr-band', () => { gBand.visible = document.getElementById('lyr-band').checked; }],
    ['lyr-spire', () => { gSpire.visible = document.getElementById('lyr-spire').checked; }],
    ['lyr-neon', () => {
      const v = document.getElementById('lyr-neon').checked;
      gNeon.visible = v;
      gBandNeon.visible = v;
    }],
    ['lyr-hw', () => {
      const v = document.getElementById('lyr-hw').checked;
      gHW.visible = v;
      gBandHW.visible = v;
    }],
    ['lyr-maint', () => { gMaint.visible = document.getElementById('lyr-maint').checked; }],
    ['lyr-wire', () => {
      const w = document.getElementById('lyr-wire').checked;
      Object.values(mats).forEach((m) => { if ('wireframe' in m) m.wireframe = w; });
    }],
    ['lyr-weather', () => {
      applyWeathering(document.getElementById('lyr-weather').checked);
    }],
  ];
  layerMap.forEach(([id, fn]) => document.getElementById(id).addEventListener('change', fn));

  const panel = document.getElementById('control-panel');
  document.getElementById('btn-toggle-panel').addEventListener('click', () => {
    panel.classList.toggle('hidden');
  });

  window.addEventListener('resize', () => pipeline.resize());

  // Main animation loop
  const clock = new THREE.Clock();
  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;

    if (rotateOn) {
      const dAng = dt * (Math.PI * 2 / 24) * rotSpeed;
      gBand.rotation.y -= dAng;
      if (gPinion) gPinion.rotation.y += dAng * (48 / 12);
    }

    flasherCtrl.update(dt, t, pipeline.getEnvMode());
    const radius = camCtrl.update();
    buildingCtrl.updateLOD(radius);
    pipeline.renderFrame();
  }

  applyEnv('night');
  animate();
}

init().catch((err) => {
  console.error('Viewer initialization failed:', err);
});
