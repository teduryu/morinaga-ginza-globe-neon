import { NEON_PALETTE } from '../constants.js';

/**
 * Creates shared PBR materials, procedural weathering maps, and the dynamic
 * neon glass/emissive material pool supporting photo-accurate & 1954 7-color palettes.
 */
export function createMaterials() {
// Materials
  const mats = {
    steelDark: new THREE.MeshStandardMaterial({ color: 0x323740, metalness: 0.20, roughness: 0.84, envMapIntensity: 0.14 }),
    steelPainted: new THREE.MeshStandardMaterial({ color: 0x6f7782, metalness: 0.14, roughness: 0.84, envMapIntensity: 0.14 }),
    letterBox: new THREE.MeshStandardMaterial({ color: 0x9ea2a6, metalness: 0.14, roughness: 0.78, envMapIntensity: 0.15, side: THREE.DoubleSide }),
    letterFace: new THREE.MeshStandardMaterial({ color: 0x280606, metalness: 0.10, roughness: 0.68, envMapIntensity: 0.12, emissive: 0x3a0402, emissiveIntensity: 0.45, side: THREE.DoubleSide }),
    sphereShell: new THREE.MeshStandardMaterial({ color: 0x464e57, metalness: 0.18, roughness: 0.86, envMapIntensity: 0.10 }),
    concretePier: new THREE.MeshStandardMaterial({ color: 0x686a6d, metalness: 0.00, roughness: 0.98, envMapIntensity: 0.05 }),
    transformer: new THREE.MeshStandardMaterial({ color: 0x45535c, metalness: 0.65, roughness: 0.54 }),
    bolt: new THREE.MeshStandardMaterial({ color: 0xc8cfd6, metalness: 0.88, roughness: 0.28 }),
    porcelain: new THREE.MeshStandardMaterial({ color: 0xf4f2eb, metalness: 0.04, roughness: 0.16 }),
    brass: new THREE.MeshStandardMaterial({ color: 0xc9a048, metalness: 0.85, roughness: 0.32 }),
    rubberBoot: new THREE.MeshStandardMaterial({ color: 0x141518, metalness: 0.06, roughness: 0.82 }),
    hvWire: new THREE.MeshStandardMaterial({ color: 0x1b1d22, metalness: 0.12, roughness: 0.68 }),
    copper: new THREE.MeshStandardMaterial({ color: 0xe08442, metalness: 0.92, roughness: 0.24 }),
    motor: new THREE.MeshStandardMaterial({ color: 0x2d4d48, metalness: 0.62, roughness: 0.45 }),
    cabinet: new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.55, roughness: 0.44 }),
    conduit: new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.80, roughness: 0.34 }),
    grating: new THREE.MeshStandardMaterial({ color: 0x525c68, metalness: 0.72, roughness: 0.55 }),
    safetyYellow: new THREE.MeshStandardMaterial({ color: 0xd4a017, metalness: 0.25, roughness: 0.50 }),
    electrodeDark: new THREE.MeshStandardMaterial({ color: 0x22262e, metalness: 0.35, roughness: 0.14 }),
  };

  // 7 Authentic 1953 Neon Colors (濃赤, 赤, 青, 濃青, 白, 黄, 緑)
  /* NEON_PALETTE imported from constants.js */ const _UNUSED_PALETTE = {
    deepRed:  0xff0e06,
    red:      0xff200c,
    blue:     0x33b8ff,
    deepBlue: 0x1d52ff,
    white:    0xfff8e8,
    yellow:   0xffdc2e,
    green:    0x24ff66,
  };

  // Procedural Weathering Textures (Item #6: Ginza sea-breeze patina, steel mottling & letter rain streaks)
  function buildProceduralWeatherTextures() {
    function makeTex(size, drawFn) {
      const c = document.createElement('canvas');
      c.width = size; c.height = size;
      const ctx = c.getContext('2d');
      drawFn(ctx, size);
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(3, 3);
      return tex;
    }
    let seed = 19530411;
    function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }

    const steelRough = makeTex(256, (ctx, s) => {
      ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 650; i++) {
        const x = rnd() * s, y = rnd() * s, r = 3 + rnd() * 18;
        const v = Math.floor(85 + rnd() * 115);
        ctx.fillStyle = `rgba(${v},${v},${v},0.16)`;
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      }
      for (let i = 0; i < 90; i++) {
        const x = rnd() * s, y = rnd() * s, h = 15 + rnd() * 55;
        ctx.fillStyle = 'rgba(195,195,195,0.14)';
        ctx.fillRect(x, y, 1.5 + rnd() * 2.5, h);
      }
    });

    const steelPatina = makeTex(256, (ctx, s) => {
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 500; i++) {
        const x = rnd() * s, y = rnd() * s, r = 2 + rnd() * 14;
        const isRust = rnd() < 0.24;
        ctx.fillStyle = isRust ? 'rgba(135,88,62,0.16)' : 'rgba(180,188,198,0.14)';
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      }
    });

    const letterRain = makeTex(256, (ctx, s) => {
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, s, s);
      const grad = ctx.createLinearGradient(0, 0, 0, s);
      grad.addColorStop(0.0, 'rgba(115,105,92,0.22)');
      grad.addColorStop(0.18, 'rgba(140,130,115,0.06)');
      grad.addColorStop(1.0, 'rgba(120,110,98,0.12)');
      ctx.fillStyle = grad; ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 120; i++) {
        const x = rnd() * s, y = rnd() * s * 0.4, h = 30 + rnd() * 140;
        ctx.fillStyle = 'rgba(118,108,95,0.13)';
        ctx.fillRect(x, y, 1.0 + rnd() * 2.2, h);
      }
    });
    return { steelRough, steelPatina, letterRain };
  }
  const weatherTex = buildProceduralWeatherTextures();

  function applyWeathering(enabled) {
    const steelTargets = [mats.steelDark, mats.steelPainted, mats.sphereShell, mats.concretePier, mats.transformer, mats.cabinet, mats.grating];
    steelTargets.forEach((m) => {
      m.roughnessMap = enabled ? weatherTex.steelRough : null;
      m.map = enabled ? weatherTex.steelPatina : null;
      m.needsUpdate = true;
    });
    [mats.letterBox, mats.letterFace].forEach((m) => {
      m.map = enabled ? weatherTex.letterRain : null;
      m.roughnessMap = enabled ? weatherTex.steelRough : null;
      m.needsUpdate = true;
    });
  }
  applyWeathering(true);

  // Table 2.2 Authentic Unlit Glass Physics (透明管 LO vs 蛍光管 FW/FB/FG vs 着色蛍光管 CRD/CYY/CBB)
  function getUnlitGlassSpec(hex) {
    if (hex === NEON_PALETTE.red)      return { unlit: 0xcfdbe6, clear: true };   // LO: Clear Lead Glass
    if (hex === NEON_PALETTE.deepRed)  return { unlit: 0x8f221c, clear: false };  // CRD: Colored Red Phosphor
    if (hex === NEON_PALETTE.yellow)   return { unlit: 0xc7a32c, clear: false };  // CYY: Colored Yellow Phosphor
    if (hex === NEON_PALETTE.deepBlue) return { unlit: 0x203a8f, clear: false };  // CBB: Cobalt Colored Phosphor
    return { unlit: 0xe6e4dc, clear: false };                                     // FW/FB/FG: Milky-White Phosphor
  }

  const neonMatPool = [];
  function makeNeonMaterial(photoHex, sevenHex = photoHex) {
    const spec = getUnlitGlassSpec(photoHex);
    const m = new THREE.MeshStandardMaterial({
      color: photoHex,
      emissive: photoHex,
      emissiveIntensity: 2.2,
      roughness: spec.clear ? 0.06 : 0.12,
      metalness: 0.04,
      transparent: spec.clear,
      opacity: 1.0,
    });
    const glow = new THREE.MeshBasicMaterial({
      color: photoHex,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const idx = neonMatPool.length;
    const microVar = 0.94 + ((idx * 37) % 13) * 0.01;
    const pair = {
      core: m,
      glow,
      photoHex,
      sevenHex,
      baseHex: photoHex,
      litColor: new THREE.Color(photoHex),
      unlitColor: new THREE.Color(spec.unlit),
      isClear: spec.clear,
      microVar,
      phaseSeed: (idx * 1.73) % 6.28,
    };
    neonMatPool.push(pair);
    return pair;
  }

  let paletteMode = 'photo';
  function applyPaletteMode(mode) {
    paletteMode = mode;
    neonMatPool.forEach(pair => {
      const hex = (mode === 'photo') ? pair.photoHex : pair.sevenHex;
      const spec = getUnlitGlassSpec(hex);
      pair.baseHex = hex;
      pair.litColor.setHex(hex);
      pair.unlitColor.setHex(spec.unlit);
      pair.isClear = spec.clear;
      pair.core.emissive.setHex(hex);
      pair.core.color.setHex(hex);
      pair.core.roughness = spec.clear ? 0.06 : 0.12;
      pair.core.transparent = spec.clear;
      pair.core.opacity = 1.0;
      pair.core.needsUpdate = true;
      pair.glow.color.setHex(hex);
    });
    document.querySelectorAll('.palette-btn').forEach(b => b.classList.toggle('active', b.dataset.palette === mode));
  }

  return {
    mats,
    weatherTex,
    neonMatPool,
    applyWeathering,
    getUnlitGlassSpec,
    makeNeonMaterial,
    applyPaletteMode,
    getPaletteMode: () => paletteMode,
  };
}
