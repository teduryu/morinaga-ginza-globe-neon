import { NEON_PALETTE } from '../constants.js';

/**
 * Creates shared PBR materials, procedural weathering maps, and the dynamic
 * neon glass/emissive material pool supporting 1953 & 1960s-1983 palettes.
 */
export function createMaterials() {
  const mats = {
    steelDark: new THREE.MeshStandardMaterial({ color: 0x323740, metalness: 0.20, roughness: 0.84, envMapIntensity: 0.14 }),
    // ADR-004: 1953年は明るい塗装（建築写真文庫75）。色は applyEra で時代ごとに切り替える
    trussSteel: new THREE.MeshStandardMaterial({ color: 0x323740, metalness: 0.14, roughness: 0.84, envMapIntensity: 0.14 }),
    steelPainted: new THREE.MeshStandardMaterial({ color: 0x6f7782, metalness: 0.14, roughness: 0.84, envMapIntensity: 0.14 }),
    letterBox: new THREE.MeshStandardMaterial({ color: 0x9ea2a6, metalness: 0.14, roughness: 0.78, envMapIntensity: 0.15, side: THREE.DoubleSide }),
    letterFace: new THREE.MeshStandardMaterial({ color: 0x8e1a14, metalness: 0.04, roughness: 0.62, envMapIntensity: 0.10, emissive: 0xff0e06, emissiveIntensity: 0.0, side: THREE.DoubleSide }),
    letterEdge: new THREE.MeshStandardMaterial({ color: 0xe4dfd2, metalness: 0.06, roughness: 0.55, envMapIntensity: 0.20 }),
    sphereShell: new THREE.MeshStandardMaterial({ color: 0xa9adad, metalness: 0.30, roughness: 0.62, envMapIntensity: 0.40 }),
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

    // 1960s-1983 Remodeled Version materials (小津『秋刀魚の味』1962年昼間カラー & 1971年夜景準拠)
    stripeWhite1960s: new THREE.MeshStandardMaterial({
      color: 0xdce0d8, metalness: 0.12, roughness: 0.62, envMapIntensity: 0.22,
      emissive: 0x76e8b8, emissiveIntensity: 0.38, side: THREE.DoubleSide,
    }),
    stripeTeal1960s: new THREE.MeshStandardMaterial({
      color: 0x3b6766, metalness: 0.16, roughness: 0.68, envMapIntensity: 0.18,
      emissive: 0x092422, emissiveIntensity: 0.10, side: THREE.DoubleSide,
    }),
    bandDrumWhite1960s: new THREE.MeshStandardMaterial({
      color: 0xebede8, metalness: 0.08, roughness: 0.55, envMapIntensity: 0.20,
      emissive: 0xd6eeff, emissiveIntensity: 0.78, side: THREE.DoubleSide,
    }),
    // ADR-005: 暗い縞の塗りは青緑と赤茶が1つおき（解体中の写真に残る板の色から。並びは推測）
    stripeOlive1960s: new THREE.MeshStandardMaterial({
      color: 0x7d5a4a, metalness: 0.14, roughness: 0.68, envMapIntensity: 0.18,
      emissive: 0x2a1c0c, emissiveIntensity: 0.10, side: THREE.DoubleSide,
    }),
    bandDrumRed1960s: new THREE.MeshStandardMaterial({
      color: 0xb8383c, metalness: 0.06, roughness: 0.56, envMapIntensity: 0.16,
      emissive: 0xf0204a, emissiveIntensity: 0.60, side: THREE.DoubleSide,
    }),
    // 板と板のすき間。塗りは同じ色で、光らない
    bandGapWhite1960s: new THREE.MeshStandardMaterial({
      color: 0x8d9094, metalness: 0.08, roughness: 0.66, envMapIntensity: 0.14, side: THREE.DoubleSide,
    }),
    bandGapRed1960s: new THREE.MeshStandardMaterial({
      color: 0x6e2426, metalness: 0.08, roughness: 0.66, envMapIntensity: 0.12, side: THREE.DoubleSide,
    }),
    letterBoxWhite1960s: new THREE.MeshStandardMaterial({
      color: 0xd6dade, metalness: 0.10, roughness: 0.52, envMapIntensity: 0.18,
      emissive: 0x2c3034, emissiveIntensity: 0.22, side: THREE.DoubleSide,
    }),
    letterFaceWhite1960s: new THREE.MeshStandardMaterial({
      color: 0xf0f2ee, metalness: 0.06, roughness: 0.48, envMapIntensity: 0.18,
      emissive: 0xeef6ff, emissiveIntensity: 0.92, side: THREE.DoubleSide,
    }),
    bandFlangeDark1960s: new THREE.MeshStandardMaterial({
      color: 0x232830, metalness: 0.28, roughness: 0.76, envMapIntensity: 0.15, side: THREE.DoubleSide,
    }),
    letterBoxRed1960s: new THREE.MeshStandardMaterial({
      color: 0x9c0a0c, metalness: 0.12, roughness: 0.50, envMapIntensity: 0.16,
      emissive: 0x380204, emissiveIntensity: 0.22, side: THREE.DoubleSide,
    }),
    letterFaceRed1960s: new THREE.MeshStandardMaterial({
      color: 0xc20a0e, metalness: 0.08, roughness: 0.46, envMapIntensity: 0.12,
      emissive: 0xd80408, emissiveIntensity: 0.92, side: THREE.DoubleSide,
    }),
    angelPlateWhite1960s: new THREE.MeshStandardMaterial({
      color: 0xf4f5f0, metalness: 0.06, roughness: 0.45, envMapIntensity: 0.20,
      emissive: 0xe6f4ff, emissiveIntensity: 0.85, side: THREE.DoubleSide,
    }),
    crownFrameWhite1960s: new THREE.MeshStandardMaterial({
      color: 0xd8dce0, metalness: 0.24, roughness: 0.56, envMapIntensity: 0.22,
    }),
  };

  // Procedural Weathering Textures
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
    // 遠くで管を描かないときの、縦の管の絵柄（ADR-005）。1枚に8本
    function makeTubeStripeTex(drawJoints) {
      const size = 256;
      const c = document.createElement('canvas');
      c.width = size; c.height = size;
      const ctx = c.getContext('2d');
      const n = drawJoints ? 6 : 8; // 縞は1条に6本、帯は1枚に8本
      const pitch = size / n;
      for (let b = 0; b < n; b++) {
        const g = ctx.createLinearGradient(b * pitch, 0, (b + 1) * pitch, 0);
        g.addColorStop(0.00, '#505050');
        g.addColorStop(0.26, '#949494');
        g.addColorStop(0.50, '#ffffff');
        g.addColorStop(0.74, '#949494');
        g.addColorStop(1.00, '#505050');
        ctx.fillStyle = g;
        ctx.fillRect(b * pitch, 0, pitch + 1, size);
      }
      if (drawJoints) {
        // 左右の面で半段ずれた継ぎ目
        ctx.fillStyle = 'rgba(16,16,16,0.72)';
        ctx.fillRect(0, size * 0.5 - 9, size * 0.5, 18);
        ctx.fillRect(size * 0.5, 0, size * 0.5, 9);
        ctx.fillRect(size * 0.5, size - 9, size * 0.5, 9);
      }
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(3, 3); // 塗りの絵柄と同じ繰り返し。形の側の uv はこれを見込んである
      tex.anisotropy = 4;
      return tex;
    }
    const stripeTubeTex = makeTubeStripeTex(true);
    const bandTubeTex = makeTubeStripeTex(false);

    return { steelRough, steelPatina, letterRain, stripeTubeTex, bandTubeTex };
  }
  const weatherTex = buildProceduralWeatherTextures();
  mats.stripeWhite1960s.emissiveMap = weatherTex.stripeTubeTex;
  mats.bandDrumWhite1960s.emissiveMap = weatherTex.bandTubeTex;
  mats.bandDrumRed1960s.emissiveMap = weatherTex.bandTubeTex;

  // 文字ごとに点灯できるよう、文字の面の材質を1文字ずつ複製する（1953年版「文字書」）
  const letterFaceClones = [];
  function makeLetterFaceMaterial() {
    const m = mats.letterFace.clone();
    letterFaceClones.push(m);
    return m;
  }

  function applyWeathering(enabled) {
    const steelTargets = [
      mats.steelDark, mats.trussSteel, mats.steelPainted, mats.sphereShell,
      mats.transformer, mats.cabinet, mats.grating,
      mats.stripeWhite1960s, mats.stripeTeal1960s, mats.stripeOlive1960s, mats.bandFlangeDark1960s,
    ];
    steelTargets.forEach((m) => {
      m.roughnessMap = enabled ? weatherTex.steelRough : null;
      m.map = enabled ? weatherTex.steelPatina : null;
      m.needsUpdate = true;
    });
    // Keep concretePier authentically matte (do not halve roughness with steelRough)
    mats.concretePier.map = enabled ? weatherTex.steelPatina : null;
    mats.concretePier.roughnessMap = null;
    mats.concretePier.needsUpdate = true;
    [mats.letterBox, mats.letterFace, ...letterFaceClones, mats.bandDrumWhite1960s, mats.bandDrumRed1960s,
      mats.letterBoxRed1960s, mats.letterFaceRed1960s, mats.letterBoxWhite1960s, mats.letterFaceWhite1960s].forEach((m) => {
      m.map = enabled ? weatherTex.letterRain : null;
      m.roughnessMap = enabled ? weatherTex.steelRough : null;
      m.needsUpdate = true;
    });
  }
  applyWeathering(true);

  // Table 2.2 Authentic Unlit Glass Physics (透明管 LO vs 蛍光管 FW/FB/FG vs 着色蛍光管 CRD/CYY/CBB)
  function getUnlitGlassSpec(hex) {
    if (hex === NEON_PALETTE.red)      return { unlit: 0xcfdbe6, clear: true };   // LO: Clear Lead Glass
    if (hex === NEON_PALETTE.deepRed || hex === NEON_PALETTE.crimson) return { unlit: 0x8f181a, clear: false };  // CRD: Colored Red Phosphor
    if (hex === NEON_PALETTE.yellow)   return { unlit: 0xc7a32c, clear: false };  // CYY: Colored Yellow Phosphor
    if (hex === NEON_PALETTE.deepBlue) return { unlit: 0x203a8f, clear: false };  // CBB: Cobalt Colored Phosphor
    return { unlit: 0xe6e4dc, clear: false };                                     // FW/FB/FG: Milky-White Phosphor
  }

  const neonMatPool = [];
  function attachNeonFresnelShader(mat, uNeonLit, uIsClear) {
    mat.customProgramCacheKey = () => 'morinaga-neon-fresnel-v1';
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uNeonLit = uNeonLit;
      shader.uniforms.uIsClear = uIsClear;
      shader.fragmentShader =
        'uniform float uNeonLit;\nuniform float uIsClear;\n' +
        shader.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          {
            float neonNdotV = clamp(abs(dot(normalize(vNormal), normalize(vViewPosition))), 0.0, 1.0);
            float plasmaCore = pow(neonNdotV, 2.25);
            float wallProfile = 0.66 + 0.48 * neonNdotV;
            float peakCh = max(totalEmissiveRadiance.r, max(totalEmissiveRadiance.g, totalEmissiveRadiance.b));
            vec3 hotCore = vec3(peakCh * 1.38);
            totalEmissiveRadiance = mix(totalEmissiveRadiance * wallProfile, hotCore, plasmaCore * 0.40 * uNeonLit);
            // Subtle glossy Fresnel rim contrast on unlit clear lead glass
            float unlitFresnel = pow(1.0 - neonNdotV, 3.0) * (1.0 - uNeonLit) * uIsClear;
            diffuseColor.rgb += vec3(0.16, 0.20, 0.26) * unlitFresnel;
          }`
        );
    };
  }

  // unlitScale: 消えたガラス管の明るさ。1953年の昼の写真では管が暗く見えるため、格子と文字では下げる
  function makeNeonMaterial(photoHex, sevenHex = photoHex, unlitScale = 1.0) {
    const spec = getUnlitGlassSpec(photoHex);
    const uNeonLit = { value: 1.0 };
    const uIsClear = { value: spec.clear ? 1.0 : 0.0 };
    const m = new THREE.MeshPhysicalMaterial({
      color: photoHex,
      emissive: photoHex,
      emissiveIntensity: 2.2,
      roughness: spec.clear ? 0.05 : 0.11,
      metalness: 0.03,
      clearcoat: 1.0,
      clearcoatRoughness: spec.clear ? 0.04 : 0.10,
      reflectivity: 0.92,
      transparent: spec.clear,
      opacity: spec.clear ? 0.96 : 1.0,
      depthWrite: true,
    });
    attachNeonFresnelShader(m, uNeonLit, uIsClear);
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
      unlitColor: new THREE.Color(spec.unlit).multiplyScalar(unlitScale),
      unlitScale,
      isClear: spec.clear,
      uNeonLit,
      uIsClear,
      microVar,
      phaseSeed: (idx * 1.73) % 6.28,
    };
    neonMatPool.push(pair);
    return pair;
  }

  let paletteMode = 'photo';
  function applyPaletteMode(mode) {
    paletteMode = mode;
    neonMatPool.forEach((pair) => {
      const hex = (mode === 'photo') ? pair.photoHex : pair.sevenHex;
      const spec = getUnlitGlassSpec(hex);
      pair.baseHex = hex;
      pair.litColor.setHex(hex);
      pair.unlitColor.setHex(spec.unlit).multiplyScalar(pair.unlitScale);
      pair.isClear = spec.clear;
      if (pair.uIsClear) pair.uIsClear.value = spec.clear ? 1.0 : 0.0;
      pair.core.emissive.setHex(hex);
      pair.core.color.setHex(hex);
      pair.core.roughness = spec.clear ? 0.06 : 0.12;
      pair.core.transparent = spec.clear;
      pair.core.opacity = spec.clear ? 0.96 : 1.0;
      pair.core.depthWrite = true;
      pair.core.needsUpdate = true;
      pair.glow.color.setHex(hex);
    });
  }

  return {
    mats,
    weatherTex,
    neonMatPool,
    applyWeathering,
    getUnlitGlassSpec,
    makeNeonMaterial,
    makeLetterFaceMaterial,
    applyPaletteMode,
    getPaletteMode: () => paletteMode,
  };
}
