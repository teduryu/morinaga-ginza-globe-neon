/**
 * Builds the 8-story Ginza Fujikoshi Building (1953, height 91 shaku / 27.6 m)
 * grounded in archival daytime & nighttime photographs of Ginza 5-5-4.
 */
export function buildFujikoshiBuilding(ctx) {
  const { gBuilding, renderer } = ctx;

// =========================================================================
  // GINZA FUJIKOSHI BUILDING (銀座不二越ビル — 一次資料準拠・干渉解消＆ちらつき根絶版)
  // ビル中心 (+2.0, -2.0) に配置し、右奥2段塔屋と地球儀・回転ネオンの干渉を完全解消
  // =========================================================================
  // Smooth mipmap-friendly 1950s architectural concrete/tile texture (zero moiré shimmer!)
  const tileCan = document.createElement('canvas');
  tileCan.width = 512; tileCan.height = 512;
  const tctx = tileCan.getContext('2d');
  tctx.fillStyle = '#c8c2b6';
  tctx.fillRect(0, 0, 512, 512);
  // Soft, low-contrast horizontal architectural course bands & subtle concrete tonal variation
  const tw = 64, th = 32;
  for (let row = 0; row < 512 / th; row++) {
    const off = (row % 2) * (tw * 0.5);
    for (let col = -1; col < 512 / tw + 1; col++) {
      const v = 194 + ((row * 13 + col * 23) % 9) - 4;
      tctx.fillStyle = `rgb(${v + 3},${v},${v - 7})`;
      tctx.fillRect(col * tw + off + 2, row * th + 2, tw - 3, th - 3);
    }
  }
  for (let i = 0; i < 24; i++) {
    const gx = (i * 71) % 512;
    const grd = tctx.createLinearGradient(gx, 0, gx, 512);
    grd.addColorStop(0, 'rgba(68,62,54,0.06)');
    grd.addColorStop(0.5, 'rgba(68,62,54,0.015)');
    grd.addColorStop(1, 'rgba(68,62,54,0.05)');
    tctx.fillStyle = grd;
    tctx.fillRect(gx, 0, 14 + (i % 10), 512);
  }
  const tileTex = new THREE.CanvasTexture(tileCan);
  tileTex.wrapS = tileTex.wrapT = THREE.RepeatWrapping;
  tileTex.repeat.set(2, 3);
  tileTex.generateMipmaps = true;
  tileTex.minFilter = THREE.LinearMipmapLinearFilter;
  tileTex.magFilter = THREE.LinearFilter;
  tileTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  // Mipmapped architectural window textures with baked mullions (zero sub-pixel line blinking when zoomed out!)
  function makeWinTex(cols, rows, isLit) {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 256;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    if (isLit) {
      g.addColorStop(0.0, '#726046');
      g.addColorStop(0.20, '#ffeab8');
      g.addColorStop(0.58, '#ffd68e');
      g.addColorStop(0.86, '#c4985e');
      g.addColorStop(1.0, '#5a4834');
    } else {
      g.addColorStop(0.0, '#141d2e');
      g.addColorStop(0.5, '#0c1320');
      g.addColorStop(1.0, '#090e18');
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = '#1b2028';
    const mw = 10;
    for (let i = 0; i <= cols; i++) {
      const x = Math.round((512 - mw) * (i / cols));
      ctx.fillRect(x, 0, mw, 256);
    }
    for (let j = 0; j <= rows; j++) {
      const y = Math.round((256 - mw) * (j / rows));
      ctx.fillRect(0, y, 512, mw);
    }
    const tx = new THREE.CanvasTexture(c);
    tx.generateMipmaps = true;
    tx.minFilter = THREE.LinearMipmapLinearFilter;
    tx.magFilter = THREE.LinearFilter;
    tx.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return tx;
  }
  const frontWinLitTex = makeWinTex(4, 3, true);
  const frontWinDarkTex = makeWinTex(4, 3, false);
  const sideWinLitTex = makeWinTex(6, 2, true);
  const sideWinDarkTex = makeWinTex(6, 2, false);

  // 1F white marble fascia horizontal sign texture (山一證券 銀座営業所)
  const fasCan = document.createElement('canvas');
  fasCan.width = 1024; fasCan.height = 128;
  const fctx = fasCan.getContext('2d');
  fctx.fillStyle = '#eae5da';
  fctx.fillRect(0, 0, 1024, 128);
  fctx.fillStyle = '#252a33';
  fctx.textAlign = 'center';
  fctx.textBaseline = 'middle';
  fctx.font = 'bold 58px "Hiragino Mincho ProN", "Yu Mincho", serif';
  fctx.fillText('山 一 證 券   銀 座 営 業 所', 512, 66);
  const fasTex = new THREE.CanvasTexture(fasCan);
  fasTex.generateMipmaps = true;
  fasTex.minFilter = THREE.LinearMipmapLinearFilter;
  fasTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  // Iconic corner arch-topped vertical sign texture (山一證券銀座営業所)
  const signCan = document.createElement('canvas');
  signCan.width = 256; signCan.height = 2048;
  const sctx = signCan.getContext('2d');
  sctx.fillStyle = '#2b3038';
  sctx.fillRect(0, 0, 256, 2048);
  sctx.fillStyle = '#d4cec2';
  sctx.textAlign = 'center';
  sctx.textBaseline = 'middle';
  sctx.font = 'bold 138px "Hiragino Mincho ProN", "Yu Mincho", serif';
  ['山', '一', '證', '券'].forEach((ch, idx) => {
    sctx.fillText(ch, 128, 220 + idx * 245);
  });
  sctx.font = 'bold 94px "Hiragino Kaku Gothic ProN", "Yu Gothic", sans-serif';
  ['銀', '座', '営', '業', '所'].forEach((ch, idx) => {
    sctx.fillText(ch, 128, 1245 + idx * 155);
  });
  const signTex = new THREE.CanvasTexture(signCan);
  signTex.generateMipmaps = true;
  signTex.minFilter = THREE.LinearMipmapLinearFilter;
  signTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const bldgWallMat = new THREE.MeshStandardMaterial({
    map: tileTex,
    color: 0xd0c9bc, roughness: 0.90, metalness: 0.02, envMapIntensity: 0.16
  });
  const bldgStoneMat = new THREE.MeshStandardMaterial({
    color: 0x3b4048, roughness: 0.86, metalness: 0.06, envMapIntensity: 0.22
  });
  // M-26: Procedural waterproof roof slab texture (防水目地・雨染み・煤汚れ・サビ垂れ)
  const roofCan = document.createElement('canvas');
  roofCan.width = 512; roofCan.height = 512;
  const rctx = roofCan.getContext('2d');
  rctx.fillStyle = '#5c6066';
  rctx.fillRect(0, 0, 512, 512);
  // Subtle concrete/asphalt aggregate variation
  for (let i = 0; i < 600; i++) {
    const rx = (i * 97) % 512;
    const ry = (i * 151) % 512;
    const v = 82 + (i % 24);
    rctx.fillStyle = `rgba(${v},${v + 2},${v + 5},0.16)`;
    rctx.fillRect(rx, ry, 10 + (i % 18), 8 + (i % 14));
  }
  // Waterproof expansion joint grid (防水目地)
  rctx.strokeStyle = 'rgba(26,28,32,0.55)';
  rctx.lineWidth = 3;
  for (let g = 0; g <= 512; g += 64) {
    rctx.beginPath(); rctx.moveTo(g, 0); rctx.lineTo(g, 512); rctx.stroke();
    rctx.beginPath(); rctx.moveTo(0, g); rctx.lineTo(512, g); rctx.stroke();
  }
  // Soot & rust-streak stains near drainage/parapet margins
  for (let i = 0; i < 12; i++) {
    const sx = 32 + ((i * 89) % 448);
    const sy = 32 + ((i * 137) % 448);
    const rg = rctx.createRadialGradient(sx, sy, 4, sx, sy, 36 + (i % 22));
    rg.addColorStop(0.0, i % 3 === 0 ? 'rgba(92,58,38,0.22)' : 'rgba(32,36,42,0.24)');
    rg.addColorStop(1.0, 'rgba(0,0,0,0.0)');
    rctx.fillStyle = rg;
    rctx.fillRect(sx - 60, sy - 60, 120, 120);
  }
  const roofTex = new THREE.CanvasTexture(roofCan);
  roofTex.wrapS = roofTex.wrapT = THREE.RepeatWrapping;
  roofTex.repeat.set(3, 3);
  roofTex.generateMipmaps = true;
  roofTex.minFilter = THREE.LinearMipmapLinearFilter;
  roofTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const bldgRoofMat = new THREE.MeshStandardMaterial({
    map: roofTex, color: 0xffffff, roughness: 0.90, metalness: 0.04, envMapIntensity: 0.16
  });
  const bldgWhiteSpandrelMat = new THREE.MeshStandardMaterial({
    map: tileTex, color: 0xeeebe2, roughness: 0.72, metalness: 0.04, envMapIntensity: 0.22
  });
  const bldgMullionAlumMat = new THREE.MeshStandardMaterial({
    color: 0x9aa3ad, roughness: 0.36, metalness: 0.74, envMapIntensity: 0.55
  });
  const bldgDuctMat = new THREE.MeshStandardMaterial({
    color: 0x8d969f, roughness: 0.44, metalness: 0.70, envMapIntensity: 0.45
  });
  const bldgTankMat = new THREE.MeshStandardMaterial({
    color: 0xc8ccd0, roughness: 0.58, metalness: 0.18, envMapIntensity: 0.26
  });
  const bldgRustMat = new THREE.MeshStandardMaterial({
    color: 0x5d3926, roughness: 0.88, metalness: 0.22, envMapIntensity: 0.14
  });
  const bldgSpandrelMat = new THREE.MeshStandardMaterial({
    color: 0x1a1f27, roughness: 0.42, metalness: 0.18, envMapIntensity: 0.35
  });
  const bldgSashMat = new THREE.MeshStandardMaterial({
    color: 0x1e232b, roughness: 0.68, metalness: 0.48, envMapIntensity: 0.28
  });
  const bldgWinDarkMat = new THREE.MeshStandardMaterial({
    map: frontWinDarkTex, color: 0xffffff, roughness: 0.22, metalness: 0.22, envMapIntensity: 0.40
  });
  const bldgWinLitMat = new THREE.MeshStandardMaterial({
    map: frontWinLitTex, emissiveMap: frontWinLitTex, emissive: 0xffd796, emissiveIntensity: 0.72,
    roughness: 0.28, metalness: 0.04, envMapIntensity: 0.18
  });
  const bldgSideWinDarkMat = new THREE.MeshStandardMaterial({
    map: sideWinDarkTex, color: 0xffffff, roughness: 0.22, metalness: 0.22, envMapIntensity: 0.40
  });
  const bldgSideWinLitMat = new THREE.MeshStandardMaterial({
    map: sideWinLitTex, emissiveMap: sideWinLitTex, emissive: 0xffd796, emissiveIntensity: 0.72,
    roughness: 0.28, metalness: 0.04, envMapIntensity: 0.18
  });
  const bldgFasciaMat = new THREE.MeshStandardMaterial({
    map: fasTex, emissiveMap: fasTex, emissive: 0xffeacc, emissiveIntensity: 0.28,
    roughness: 0.58, metalness: 0.03, envMapIntensity: 0.16
  });
  const bldgFasciaPlainMat = new THREE.MeshStandardMaterial({
    color: 0xe6e0d4, roughness: 0.62, metalness: 0.03, envMapIntensity: 0.16
  });
  const bldgSignFaceMat = new THREE.MeshStandardMaterial({
    map: signTex, emissiveMap: signTex, emissive: 0xffe6bd, emissiveIntensity: 0.38,
    roughness: 0.64, metalness: 0.06, envMapIntensity: 0.15
  });
  const bldgSignBodyMat = new THREE.MeshStandardMaterial({
    color: 0x262b33, roughness: 0.76, metalness: 0.14, envMapIntensity: 0.18
  });
  const bldgSignNeonMat = new THREE.MeshStandardMaterial({
    color: 0xfffcf2, emissive: 0xfff4d6, emissiveIntensity: 0.86,
    roughness: 0.15, metalness: 0.0
  });
  const bldgWalkMat = new THREE.MeshStandardMaterial({
    color: 0x282d35, roughness: 0.95, metalness: 0.02, envMapIntensity: 0.10
  });
  const bldgSteelMat = new THREE.MeshStandardMaterial({
    color: 0x2b313b, roughness: 0.72, metalness: 0.62, envMapIntensity: 0.30
  });

  let gBldgFineSash;
  const gBldgShared = new THREE.Group();
  const gBldg1953 = new THREE.Group();
  const gBldg1960s = new THREE.Group();
  gBuilding.add(gBldgShared, gBldg1953, gBldg1960s);

  (function buildFujikoshiBuilding() {
    const BX = 2.0, BZ = -2.0;
    const BLDG_W = 18.0, BLDG_D = 17.6, BLDG_H = 27.6;

    gBldgFineSash = new THREE.Group();
    gBldg1953.add(gBldgFineSash);

    function addBBox(w, h, d, x, y, z, mat, parentGrp = gBldg1953) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      parentGrp.add(m);
      return m;
    }
    function addBCyl(p0, p1, r, mat, segs = 6, parentGrp = gBldg1953) {
      const v0 = new THREE.Vector3(p0[0], p0[1], p0[2]);
      const v1 = new THREE.Vector3(p1[0], p1[1], p1[2]);
      const dir = new THREE.Vector3().subVectors(v1, v0);
      const len = dir.length();
      if (len < 1e-4) return;
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, segs), mat);
      m.position.copy(v0).addScaledVector(dir, 0.5);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      parentGrp.add(m);
      return m;
    }

    // Core mass stops at y = -0.10 so roof slab (y = -0.10..-0.005) has zero coplanarity
    addBBox(BLDG_W, BLDG_H - 0.10, BLDG_D, BX, -13.85, BZ, bldgWallMat);
    addBBox(BLDG_W - 0.72, 0.095, BLDG_D - 0.72, BX, -0.052, BZ, bldgRoofMat, gBldgShared);
    addBBox(BLDG_W + 0.16, 3.60, BLDG_D + 0.16, BX, -25.80, BZ, bldgStoneMat);
    addBBox(30.0, 0.50, 28.0, BX, -BLDG_H - 0.25, BZ, bldgWalkMat, gBldgShared);

    // 1F bright white marble fascia band (y = -24.0..-22.65, zero overlap with stone plinth)
    const fasMats = [bldgFasciaMat, bldgFasciaPlainMat, bldgFasciaPlainMat, bldgFasciaPlainMat, bldgFasciaMat, bldgFasciaPlainMat];
    const fasMesh = new THREE.Mesh(new THREE.BoxGeometry(BLDG_W + 0.28, 1.35, BLDG_D + 0.28), fasMats);
    fasMesh.position.set(BX, -23.325, BZ);
    gBldg1953.add(fasMesh);

    // Non-overlapping parapet walls (y = 0..1.10) + coping (y = 1.10..1.24) + drip cornice (y = -0.30..-0.14)
    const parT = 0.36;
    addBBox(BLDG_W, 1.10, parT, BX, 0.55, BZ + BLDG_D * 0.5 - parT * 0.5, bldgWallMat);
    addBBox(BLDG_W, 1.10, parT, BX, 0.55, BZ - BLDG_D * 0.5 + parT * 0.5, bldgWallMat);
    addBBox(parT, 1.10, BLDG_D - 2 * parT - 0.02, BX + BLDG_W * 0.5 - parT * 0.5, 0.55, BZ, bldgWallMat);
    addBBox(parT, 1.10, BLDG_D - 2 * parT - 0.02, BX - BLDG_W * 0.5 + parT * 0.5, 0.55, BZ, bldgWallMat);
    addBBox(BLDG_W + 0.26, 0.14, BLDG_D + 0.26, BX, 1.17, BZ, bldgWallMat);
    addBBox(BLDG_W + 0.20, 0.16, BLDG_D + 0.20, BX, -0.22, BZ, bldgWallMat);

    // 3-bar tubular rooftop parapet safety guardrail
    const rxP = BLDG_W * 0.5 - 0.18, rzP = BLDG_D * 0.5 - 0.18;
    const perim = [[BX - rxP, BZ + rzP], [BX + rxP, BZ + rzP], [BX + rxP, BZ - rzP], [BX - rxP, BZ - rzP]];
    [1.46, 1.76, 2.06].forEach(yrH => {
      for (let ci = 0; ci < 4; ci++) {
        const c0 = perim[ci], c1 = perim[(ci + 1) % 4];
        addBCyl([c0[0], yrH, c0[1]], [c1[0], yrH, c1[1]], 0.032, bldgSteelMat, 6, gBldgShared);
      }
    });
    for (let ci = 0; ci < 4; ci++) {
      const c0 = perim[ci], c1 = perim[(ci + 1) % 4];
      for (let k = 0; k < 11; k++) {
        const u = k / 10;
        const px = c0[0] * (1 - u) + c1[0] * u;
        const pz = c0[1] * (1 - u) + c1[1] * u;
        addBCyl([px, 1.24, pz], [px, 2.08, pz], 0.032, bldgSteelMat, 6, gBldgShared);
      }
    }

    // ---- FRONT (+Z, Harumi-dori): 3-bay dark modernist curtain-wall glazing ----
    const z0F = BZ + BLDG_D * 0.5;
    const frontBayX = [BX - 5.05, BX, BX + 5.05];
    const frontBayW = 4.50;
    addBBox(15.4, 22.1, 0.06, BX, -11.45, z0F + 0.06, bldgSpandrelMat);
    [-8.30, -2.52, 2.52, 8.30].forEach(pxOff => {
      const pw = Math.abs(pxOff) > 5.0 ? 1.40 : 0.52;
      addBBox(pw, 22.1, 0.22, BX + pxOff, -11.45, z0F + 0.15, bldgWallMat);
    });
    const frontLit = new Set([
      '0,0','0,1','0,2','1,1','2,0','2,1','3,0','3,1','3,2',
      '4,0','4,1','4,2','5,1','5,2','6,0'
    ]);
    for (let fl = 0; fl < 7; fl++) {
      const yc = -20.95 + fl * 3.16;
      const wh = 2.24;
      frontBayX.forEach((xc, bi) => {
        const isLit = frontLit.has(fl + ',' + bi);
        addBBox(frontBayW, wh, 0.04, xc, yc, z0F + 0.14, isLit ? bldgWinLitMat : bldgWinDarkMat);
        [-frontBayW * 0.5, -frontBayW * 0.25, 0, frontBayW * 0.25, frontBayW * 0.5].forEach(mx => {
          addBBox(0.065, wh, 0.06, xc + mx, yc, z0F + 0.21, bldgSashMat, gBldgFineSash);
        });
        [-wh * 0.5, -wh * 0.22, wh * 0.24, wh * 0.5].forEach(my => {
          addBBox(frontBayW, 0.065, 0.06, xc, yc + my, z0F + 0.21, bldgSashMat, gBldgFineSash);
        });
      });
    }

    // ---- RIGHT (+X, Suzuran-dori): Solid tiled wall + 2 columns of recessed 6-pane ribbon windows ----
    const x0R = BX + BLDG_W * 0.5;
    const sideBayZ = [BZ + 3.05, BZ - 2.65];
    const sideBayW = 4.40;
    const sideLit = new Set([
      '0,0','0,1','1,0','1,1','2,1','3,0','3,1','4,0','4,1','5,0','5,1','6,1'
    ]);
    for (let fl = 0; fl < 7; fl++) {
      const yc = -20.95 + fl * 3.16;
      const wh = 1.36;
      sideBayZ.forEach((zc, bi) => {
        addBBox(0.06, wh + 0.14, sideBayW + 0.14, x0R + 0.05, yc, zc, bldgSashMat);
        addBBox(0.22, 0.10, sideBayW + 0.24, x0R + 0.14, yc - wh * 0.5 - 0.12, zc, bldgWallMat);
        const isLit = sideLit.has(fl + ',' + bi);
        addBBox(0.04, wh, sideBayW, x0R + 0.12, yc, zc, isLit ? bldgSideWinLitMat : bldgSideWinDarkMat);
        for (let k = 1; k < 6; k++) {
          const mz = -sideBayW * 0.5 + sideBayW * (k / 6);
          addBBox(0.05, wh, 0.055, x0R + 0.18, yc, zc + mz, bldgSashMat, gBldgFineSash);
        }
        addBBox(0.05, 0.055, sideBayW, x0R + 0.18, yc + 0.22, zc, bldgSashMat, gBldgFineSash);
      });
      // Small square stairwell landing window near rear-right edge
      addBBox(0.06, 0.88, 0.88, x0R + 0.05, yc, BZ - 6.45, bldgSashMat);
      addBBox(0.04, 0.72, 0.72, x0R + 0.12, yc, BZ - 6.45, (fl % 2 === 0) ? bldgWinLitMat : bldgWinDarkMat);
    }

    // ---- REAR (-Z) & LEFT (-X): Tiled masonry with recessed ribbon windows ----
    const z0B = BZ - BLDG_D * 0.5;
    const x0L = BX - BLDG_W * 0.5;
    for (let fl = 0; fl < 7; fl++) {
      const yc = -20.95 + fl * 3.16;
      const wh = 1.45;
      for (let bi = 0; bi < 4; bi++) {
        const xc = BX - 6.15 + bi * 4.10;
        addBBox(3.30, wh + 0.14, 0.06, xc, yc, z0B - 0.05, bldgSashMat);
        addBBox(3.16, wh, 0.04, xc, yc, z0B - 0.12, ((fl + bi) % 3 === 0) ? bldgSideWinLitMat : bldgSideWinDarkMat);
      }
      sideBayZ.forEach((zc, bi) => {
        addBBox(0.06, wh + 0.14, 4.40, x0L - 0.05, yc, zc, bldgSashMat);
        addBBox(0.04, wh, 4.26, x0L - 0.12, yc, zc, ((fl + bi) % 2 === 0) ? bldgSideWinLitMat : bldgSideWinDarkMat);
      });
    }

    // 1F Storefront glazing & cantilevered entrance canopy
    frontBayX.forEach(xc => {
      addBBox(4.20, 3.00, 0.04, xc, -25.80, z0F + 0.14, bldgWinLitMat);
      addBBox(0.08, 3.00, 0.05, xc, -25.80, z0F + 0.20, bldgSashMat);
    });
    addBBox(12.8, 0.24, 1.40, BX, -24.12, z0F + 0.78, bldgStoneMat);

    // ---- TWO-TIERED STEPPED ROOFTOP PENTHOUSE (r_min = 8.35 m, 100% clear of globe & rotating neon!) ----
    addBBox(4.80, 5.20, 2.40, 8.20, 2.60, -7.20, bldgWallMat);
    addBBox(5.08, 0.18, 2.68, 8.20, 5.29, -7.20, bldgWallMat);
    addBBox(3.60, 0.68, 0.08, 8.20, 4.05, -5.94, bldgWinDarkMat);
    addBBox(0.08, 0.68, 0.95, 10.66, 4.05, -7.20, bldgWinDarkMat);
    // Upper elevator machine-room tower (non-overlapping behind lower volume)
    addBBox(3.60, 6.80, 2.06, 8.70, 3.40, -9.47, bldgStoneMat);
    addBBox(3.84, 0.18, 2.30, 8.70, 6.89, -9.47, bldgWallMat);

    // ---- EXTERIOR STEEL FIRE-ESCAPE STAIRCASE (rear-right +X edge) ----
    for (let fl = 0; fl < 8; fl++) {
      const yf = -22.55 + fl * 3.16;
      addBBox(1.30, 0.12, 2.30, x0R + 0.68, yf, BZ - 6.85, bldgSteelMat);
      addBCyl([x0R + 1.28, yf, BZ - 7.90], [x0R + 1.28, yf + 1.05, BZ - 7.90], 0.025, bldgSteelMat, 5);
      addBCyl([x0R + 1.28, yf, BZ - 5.80], [x0R + 1.28, yf + 1.05, BZ - 5.80], 0.025, bldgSteelMat, 5);
      addBCyl([x0R + 1.28, yf + 1.05, BZ - 7.90], [x0R + 1.28, yf + 1.05, BZ - 5.80], 0.032, bldgSteelMat, 6);
      if (fl < 7) {
        addBCyl([x0R + 0.98, yf, BZ - 5.90], [x0R + 0.98, yf + 3.16, BZ - 7.75], 0.045, bldgSteelMat, 5);
        addBCyl([x0R + 0.38, yf, BZ - 5.90], [x0R + 0.38, yf + 3.16, BZ - 7.75], 0.045, bldgSteelMat, 5);
      }
    }

    // ---- ICONIC CORNER ARCH-TOPPED VERTICAL SIGN (山一證券) + WHITE NEON BORDER ----
    const sxSign = x0R + 0.22;
    const szSign = z0F - 0.95;
    const signMats = [bldgSignFaceMat, bldgSignBodyMat, bldgSignBodyMat, bldgSignBodyMat, bldgSignBodyMat, bldgSignBodyMat];
    const signBox = new THREE.Mesh(new THREE.BoxGeometry(0.34, 23.6, 1.56), signMats);
    signBox.position.set(sxSign, -10.45, szSign);
    gBldg1953.add(signBox);
    const signCap = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.78, 0.34, 24), bldgSignBodyMat);
    signCap.rotation.z = Math.PI * 0.5;
    signCap.position.set(sxSign, 1.35, szSign);
    gBldg1953.add(signCap);
    addBCyl([sxSign + 0.21, -22.2, szSign + 0.74], [sxSign + 0.21, 1.35, szSign + 0.74], 0.032, bldgSignNeonMat, 6);
    addBCyl([sxSign + 0.21, -22.2, szSign - 0.74], [sxSign + 0.21, 1.35, szSign - 0.74], 0.032, bldgSignNeonMat, 6);
    for (let k = 0; k < 16; k++) {
      const a0 = Math.PI * (k / 16);
      const a1 = Math.PI * ((k + 1) / 16);
      addBCyl(
        [sxSign + 0.21, 1.35 + 0.74 * Math.sin(a0), szSign + 0.74 * Math.cos(a0)],
        [sxSign + 0.21, 1.35 + 0.74 * Math.sin(a1), szSign + 0.74 * Math.cos(a1)],
        0.032, bldgSignNeonMat, 6
      );
    }


    // =========================================================================
    // M-25 (ADR-003): 1960–1961 REBUILT GINZA FUJIKOSHI BUILDING (SRC 9F / B3F)
    // Crisp white horizontal precast spandrels + continuous dark ribbon windows
    // grounded in 1967 & 1971 Ginza 5-chome archival photographs.
    // =========================================================================
    addBBox(BLDG_W, BLDG_H - 0.10, BLDG_D, BX, -13.85, BZ, bldgSpandrelMat, gBldg1960s);
    // White parapet walls & coping for 1960s rebuilt building
    addBBox(BLDG_W, 1.10, parT, BX, 0.55, BZ + BLDG_D * 0.5 - parT * 0.5, bldgWhiteSpandrelMat, gBldg1960s);
    addBBox(BLDG_W, 1.10, parT, BX, 0.55, BZ - BLDG_D * 0.5 + parT * 0.5, bldgWhiteSpandrelMat, gBldg1960s);
    addBBox(parT, 1.10, BLDG_D - 2 * parT - 0.02, BX + BLDG_W * 0.5 - parT * 0.5, 0.55, BZ, bldgWhiteSpandrelMat, gBldg1960s);
    addBBox(parT, 1.10, BLDG_D - 2 * parT - 0.02, BX - BLDG_W * 0.5 + parT * 0.5, 0.55, BZ, bldgWhiteSpandrelMat, gBldg1960s);
    addBBox(BLDG_W + 0.28, 0.16, BLDG_D + 0.28, BX, 1.17, BZ, bldgWhiteSpandrelMat, gBldg1960s);

    // 1F Modernist dark-granite colonnade & recessed display windows (y = -27.6..-24.3)
    addBBox(BLDG_W + 0.14, 3.30, BLDG_D + 0.14, BX, -25.95, BZ, bldgStoneMat, gBldg1960s);
    for (let bi = -2; bi <= 2; bi++) {
      const px = BX + bi * 3.45;
      addBBox(0.54, 3.30, 0.42, px, -25.95, z0F + 0.16, bldgWhiteSpandrelMat, gBldg1960s);
      if (bi < 2) {
        addBBox(2.75, 2.55, 0.06, px + 1.725, -26.15, z0F + 0.10, bldgWinLitMat, gBldg1960s);
      }
    }
    // Cantilevered stainless-trimmed entrance marquee
    addBBox(14.8, 0.24, 1.45, BX, -24.42, z0F + 0.78, bldgMullionAlumMat, gBldg1960s);

    // 8 upper modernist floors (2F..9F, 9 stories total, floor pitch 2.95 m)
    // Bright white horizontal spandrel bands wrapping all 4 elevations + continuous ribbon windows
    const nUpper1960s = 8;
    const flPitch60 = 2.95;
    for (let fl = 0; fl < nUpper1960s; fl++) {
      const yFl = -22.85 + fl * flPitch60;
      const ySpandrel = yFl - 0.88;
      // Continuous wrap-around white horizontal precast spandrel band
      addBBox(BLDG_W + 0.28, 1.08, BLDG_D + 0.28, BX, ySpandrel, BZ, bldgWhiteSpandrelMat, gBldg1960s);

      // Front (+Z) & Rear (-Z) continuous ribbon glazing (5 bays)
      const winH = 1.66;
      for (let bi = 0; bi < 5; bi++) {
        const xc = BX - 6.60 + bi * 3.30;
        const litF = ((fl * 5 + bi * 3) % 4 !== 0);
        const litB = ((fl * 3 + bi * 2) % 3 === 0);
        addBBox(3.12, winH, 0.06, xc, yFl + 0.42, z0F + 0.10, litF ? bldgWinLitMat : bldgWinDarkMat, gBldg1960s);
        addBBox(3.12, winH, 0.06, xc, yFl + 0.42, z0B - 0.10, litB ? bldgSideWinLitMat : bldgSideWinDarkMat, gBldg1960s);
        // Vertical anodized aluminum mullions
        addBBox(0.08, winH + 0.10, 0.14, xc - 1.62, yFl + 0.42, z0F + 0.14, bldgMullionAlumMat, gBldg1960s);
      }
      // Right (+X, Suzuran-dori) & Left (-X) continuous ribbon glazing (4 bays)
      for (let bi = 0; bi < 4; bi++) {
        const zc = BZ - 5.70 + bi * 3.80;
        const litR = ((fl * 4 + bi) % 3 !== 0);
        const litL = ((fl + bi * 2) % 3 === 0);
        addBBox(0.06, winH, 3.60, x0R + 0.10, yFl + 0.42, zc, litR ? bldgSideWinLitMat : bldgSideWinDarkMat, gBldg1960s);
        addBBox(0.06, winH, 3.60, x0L - 0.10, yFl + 0.42, zc, litL ? bldgSideWinLitMat : bldgSideWinDarkMat, gBldg1960s);
        addBBox(0.14, winH + 0.10, 0.08, x0R + 0.14, yFl + 0.42, zc - 1.85, bldgMullionAlumMat, gBldg1960s);
      }
    }
    // Top roof cornice band on 9F
    addBBox(BLDG_W + 0.34, 0.36, BLDG_D + 0.34, BX, -0.18, BZ, bldgWhiteSpandrelMat, gBldg1960s);
    // Corner white structural piers framing the modernist curtain wall
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addBBox(0.88, BLDG_H - 3.30, 0.88, BX + sx * (BLDG_W * 0.5 - 0.35), -12.15, BZ + sz * (BLDG_D * 0.5 - 0.35), bldgWhiteSpandrelMat, gBldg1960s);
      }
    }
    // 1960s modernized 2-tier white-tiled penthouse (identical clearance r_min = 8.35 m)
    addBBox(4.80, 5.20, 2.40, 8.20, 2.60, -7.20, bldgWhiteSpandrelMat, gBldg1960s);
    addBBox(5.08, 0.18, 2.68, 8.20, 5.29, -7.20, bldgWhiteSpandrelMat, gBldg1960s);
    addBBox(3.60, 0.72, 0.08, 8.20, 4.05, -5.94, bldgWinDarkMat, gBldg1960s);
    addBBox(3.60, 6.80, 2.06, 8.70, 3.40, -9.47, bldgWhiteSpandrelMat, gBldg1960s);
    addBBox(3.84, 0.18, 2.30, 8.70, 6.89, -9.47, bldgMullionAlumMat, gBldg1960s);
    // 1960s vertical Yamaichi / tenant sign on the +X/+Z corner
    const signBox60 = new THREE.Mesh(new THREE.BoxGeometry(0.34, 23.6, 1.56), signMats);
    signBox60.position.set(sxSign, -10.45, szSign);
    gBldg1960s.add(signBox60);
    const signCap60 = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.78, 0.34, 24), bldgMullionAlumMat);
    signCap60.rotation.z = Math.PI * 0.5;
    signCap60.position.set(sxSign, 1.35, szSign);
    gBldg1960s.add(signCap60);
    addBCyl([sxSign + 0.21, -22.2, szSign + 0.74], [sxSign + 0.21, 1.35, szSign + 0.74], 0.032, bldgSignNeonMat, 6, gBldg1960s);
    addBCyl([sxSign + 0.21, -22.2, szSign - 0.74], [sxSign + 0.21, 1.35, szSign - 0.74], 0.032, bldgSignNeonMat, 6, gBldg1960s);
    // T3-12: Top semicircular neon arch framing 1960s corner sign cap
    for (let k = 0; k < 16; k++) {
      const a0 = Math.PI * (k / 16);
      const a1 = Math.PI * ((k + 1) / 16);
      addBCyl(
        [sxSign + 0.21, 1.35 + 0.74 * Math.sin(a0), szSign + 0.74 * Math.cos(a0)],
        [sxSign + 0.21, 1.35 + 0.74 * Math.sin(a1), szSign + 0.74 * Math.cos(a1)],
        0.032, bldgSignNeonMat, 6, gBldg1960s
      );
    }

    // =========================================================================
    // M-26: SHARED ROOFTOP EQUIPMENT & WEATHERING
    // Roof drains (ルーフドレン), HVAC ducts (換気ダクト), elevated water tank (高架水槽),
    // and penthouse steel access door with rain hood & rust apron (ペントハウス扉)
    // =========================================================================
    // 1) 4 Cast-iron roof drains (ルーフドレン) near parapet corners
    for (const [dx, dz] of [[-6.1, 5.9], [10.1, 5.9], [10.1, -9.9], [-6.1, -9.9]]) {
      addBBox(0.36, 0.03, 0.36, dx, 0.015, dz, bldgSteelMat, gBldgShared);
      addBBox(0.26, 0.05, 0.26, dx, 0.03, dz, bldgRustMat, gBldgShared);
    }

    // 2) Penthouse steel access door (ペントハウス扉) + rain hood + concrete step + rust apron
    addBBox(0.96, 1.98, 0.08, 6.75, 1.02, -5.98, bldgSteelMat, gBldgShared);
    addBBox(0.05, 0.18, 0.08, 7.12, 1.00, -5.91, bldgMullionAlumMat, gBldgShared);
    addBBox(1.24, 0.08, 0.42, 6.75, 2.08, -5.80, bldgDuctMat, gBldgShared);
    addBBox(1.16, 0.14, 0.48, 6.75, 0.07, -5.74, bldgStoneMat, gBldgShared);
    addBBox(0.92, 0.02, 0.55, 6.75, 0.01, -5.42, bldgRustMat, gBldgShared);

    // 3) Galvanized HVAC ventilation ducts (換気ダクト) along east/rear roof
    addBBox(3.40, 0.44, 0.46, 7.90, 0.48, -4.60, bldgDuctMat, gBldgShared);
    addBBox(0.46, 0.44, 2.20, 9.38, 0.48, -3.50, bldgDuctMat, gBldgShared);
    addBBox(0.46, 0.92, 0.46, 6.20, 0.72, -4.60, bldgDuctMat, gBldgShared);
    // Duct support cradles & flange seams
    for (const dx of [6.6, 7.6, 8.6, 9.38]) {
      addBBox(0.06, 0.50, 0.52, dx, 0.25, -4.60, bldgSteelMat, gBldgShared);
    }
    addBBox(0.52, 0.50, 0.06, 9.38, 0.25, -2.80, bldgSteelMat, gBldgShared);

    // 4) Elevated rooftop water tank (高架水槽) on braced steel legs beside penthouse (x=4.2, z=-8.6)
    const txW = 4.20, tzW = -8.60;
    for (const sx of [-0.72, 0.72]) {
      for (const sz of [-0.72, 0.72]) {
        addBCyl([txW + sx, 0.0, tzW + sz], [txW + sx, 1.85, tzW + sz], 0.055, bldgSteelMat, 6, gBldgShared);
      }
    }
    // Cross-bracing on water tank tower
    addBCyl([txW - 0.72, 0.15, tzW + 0.72], [txW + 0.72, 1.75, tzW + 0.72], 0.025, bldgSteelMat, 5, gBldgShared);
    addBCyl([txW + 0.72, 0.15, tzW + 0.72], [txW - 0.72, 1.75, tzW + 0.72], 0.025, bldgSteelMat, 5, gBldgShared);
    // Steel platform & FRP/panel water tank cube
    addBBox(1.86, 0.12, 1.86, txW, 1.88, tzW, bldgSteelMat, gBldgShared);
    addBBox(1.68, 1.72, 1.68, txW, 2.80, tzW, bldgTankMat, gBldgShared);
    addBBox(1.76, 0.08, 1.76, txW, 3.68, tzW, bldgDuctMat, gBldgShared);
    // Tank top inspection hatch + supply & overflow standpipes + rust stain under overflow
    addBBox(0.48, 0.12, 0.48, txW - 0.32, 3.74, tzW + 0.25, bldgSteelMat, gBldgShared);
    addBCyl([txW + 0.96, 0.0, tzW + 0.35], [txW + 0.96, 3.45, tzW + 0.35], 0.042, bldgDuctMat, 6, gBldgShared);
    addBCyl([txW + 0.96, 3.45, tzW + 0.35], [txW + 0.80, 3.45, tzW + 0.35], 0.042, bldgDuctMat, 6, gBldgShared);
    addBBox(0.46, 0.02, 0.46, txW + 0.96, 0.01, tzW + 0.35, bldgRustMat, gBldgShared);
  })();

  // =========================================================================
  // M-27: GINZA 5-CHOME STREETSCAPE, SURROUNDING CONTEXT & RAINY NIGHT FX
  // Replaces debug GridHelper with Harumi-dori & Suzuran-dori asphalt roadbed,
  // granite sidewalks, vintage Ginza globe streetlamps, surrounding Ginza 4–5
  // chome landmark silhouettes (Wako, 1960s San-ai Dream Center & Sony Bldg),
  // and Rainy Night ('rain') wet neon reflections + falling rain streaks.
  // =========================================================================
  const gStreetscape = new THREE.Group();
  const gStreet1960s = new THREE.Group();
  const gRainFX = new THREE.Group();
  gBuilding.add(gStreetscape, gStreet1960s, gRainFX);

  // 1) Procedural Harumi-dori & Suzuran-dori asphalt roadbed texture (1024x1024)
  const roadCan = document.createElement('canvas');
  roadCan.width = 1024; roadCan.height = 1024;
  const rdCtx = roadCan.getContext('2d');
  rdCtx.fillStyle = '#1b1f27';
  rdCtx.fillRect(0, 0, 1024, 1024);
  // Subtle asphalt aggregate mottling
  for (let i = 0; i < 2400; i++) {
    const rx = (i * 197) % 1024;
    const ry = (i * 353) % 1024;
    const v = 22 + ((i * 29) % 18);
    rdCtx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    rdCtx.fillRect(rx, ry, 4 + (i % 5), 4 + (i % 5));
  }
  // Map 180m x 180m plane centered at (0, 0): world x -> u=(x+90)/180*1024, world z -> v=(z+90)/180*1024
  const wxToPx = (wx) => ((wx + 90) / 180) * 1024;
  const wzToPy = (wz) => ((wz + 90) / 180) * 1024;
  // Darker roadbed corridors for Harumi-dori (z in [9.5, 27.5]) & Suzuran-dori (x in [13.5, 23.5])
  rdCtx.fillStyle = '#151820';
  rdCtx.fillRect(0, wzToPy(9.5), 1024, wzToPy(27.5) - wzToPy(9.5));
  rdCtx.fillRect(wxToPx(13.5), 0, wxToPx(23.5) - wxToPx(13.5), 1024);
  // Harumi-dori double yellow center line (z = 18.5)
  rdCtx.fillStyle = '#b9933c';
  rdCtx.fillRect(0, wzToPy(18.25), 1024, 2.2);
  rdCtx.fillRect(0, wzToPy(18.75), 1024, 2.2);
  // Dashed white lane dividers on Harumi-dori (z = 13.8 and z = 23.2)
  rdCtx.fillStyle = '#9aa4b2';
  for (let wx = -86; wx < 86; wx += 8.5) {
    if (wx > 10 && wx < 27) continue; // clear intersection box
    rdCtx.fillRect(wxToPx(wx), wzToPy(13.8), 22, 1.8);
    rdCtx.fillRect(wxToPx(wx), wzToPy(23.2), 22, 1.8);
  }
  // Zebra crosswalk across Harumi-dori (x = 9..13) & Suzuran-dori (z = 5..9)
  rdCtx.fillStyle = '#aeb6c2';
  for (let wz = 10.6; wz < 26.8; wz += 1.45) {
    rdCtx.fillRect(wxToPx(9.2), wzToPy(wz), wxToPx(12.6) - wxToPx(9.2), 4.2);
  }
  for (let wx = 14.3; wx < 22.8; wx += 1.35) {
    rdCtx.fillRect(wxToPx(wx), wzToPy(5.8), 3.6, wzToPy(9.0) - wzToPy(5.8));
  }
  const roadTex = new THREE.CanvasTexture(roadCan);
  roadTex.generateMipmaps = true;
  roadTex.minFilter = THREE.LinearMipmapLinearFilter;
  roadTex.magFilter = THREE.LinearFilter;
  roadTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const roadMat = new THREE.MeshStandardMaterial({
    map: roadTex,
    color: 0xffffff,
    roughness: 0.78,
    metalness: 0.08,
  });
  const roadMesh = new THREE.Mesh(new THREE.PlaneGeometry(180, 180), roadMat);
  roadMesh.rotation.x = -Math.PI * 0.5;
  roadMesh.position.y = -27.62;
  roadMesh.userData.noShadowCast = true;
  gStreetscape.add(roadMesh);

  // Granite sidewalk plinths & curbs around Ginza Fujikoshi block and opposite avenues
  const sidewalkMat = new THREE.MeshStandardMaterial({ color: 0x3b4049, roughness: 0.84, metalness: 0.06 });
  const curbMat = new THREE.MeshStandardMaterial({ color: 0x5c626d, roughness: 0.76, metalness: 0.08 });
  const addWalk = (w, h, d, x, y, z, mat) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.userData.noShadowCast = true;
    gStreetscape.add(m);
  };
  // Fujikoshi block sidewalk apron (bottom at -27.615, 5 mm above roadMesh -27.62 to prevent Z-fighting, T3-16)
  addWalk(23.2, 0.18, 22.8, 2.0, -27.525, -2.0, sidewalkMat);
  addWalk(23.4, 0.20, 0.28, 2.0, -27.515, 9.40, curbMat);
  addWalk(0.28, 0.20, 22.8, 13.60, -27.515, -2.0, curbMat);
  // Opposite Harumi-dori south sidewalk & east Suzuran-dori sidewalk
  addWalk(120.0, 0.18, 10.0, 0.0, -27.525, 32.5, sidewalkMat);
  addWalk(120.0, 0.20, 0.28, 0.0, -27.515, 27.5, curbMat);
  addWalk(14.0, 0.18, 70.0, 30.5, -27.525, -26.0, sidewalkMat);
  addWalk(0.28, 0.20, 70.0, 23.5, -27.515, -26.0, curbMat);

  // 2) Vintage Ginza opal-glass globe streetlamps along Harumi-dori & Suzuran-dori
  const lampPostMat = new THREE.MeshStandardMaterial({ color: 0x1e252e, roughness: 0.45, metalness: 0.78 });
  const lampGlobeMat = new THREE.MeshStandardMaterial({
    color: 0xfff0d0,
    emissive: 0xffc872,
    emissiveIntensity: 1.45,
    roughness: 0.22,
    metalness: 0.05,
  });
  const lampCoords = [
    [-7.2, 8.95], [-0.4, 8.95], [6.4, 8.95], [12.9, 8.95],
    [13.1, 2.2], [13.1, -4.8], [13.1, -11.6],
    [-8.0, 28.1], [6.0, 28.1], [20.0, 28.1],
  ];
  for (const [lx, lz] of lampCoords) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.11, 5.4, 8), lampPostMat);
    post.position.set(lx, -27.44 + 2.7, lz);
    gStreetscape.add(post);
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), lampGlobeMat);
    globe.position.set(lx, -27.44 + 5.55, lz);
    globe.userData.noShadowCast = true;
    gStreetscape.add(globe);
  }

  // 3) Procedural night-lit context building window facade texture
  const ctxWinCan = document.createElement('canvas');
  ctxWinCan.width = 256; ctxWinCan.height = 512;
  const cw = ctxWinCan.getContext('2d');
  cw.fillStyle = '#141923';
  cw.fillRect(0, 0, 256, 512);
  for (let row = 0; row < 16; row++) {
    for (let col = 0; col < 8; col++) {
      const h = (row * 31 + col * 17) % 11;
      if (h < 5) {
        cw.fillStyle = h % 2 === 0 ? '#ffd898' : '#cfe4ff';
      } else {
        cw.fillStyle = '#1b2333';
      }
      cw.fillRect(col * 32 + 5, row * 32 + 8, 22, 16);
    }
  }
  const ctxWinTex = new THREE.CanvasTexture(ctxWinCan);
  ctxWinTex.wrapS = ctxWinTex.wrapT = THREE.RepeatWrapping;
  ctxWinTex.generateMipmaps = true;
  ctxWinTex.minFilter = THREE.LinearMipmapLinearFilter;

  const ctxBldgMat = new THREE.MeshStandardMaterial({
    map: ctxWinTex,
    emissiveMap: ctxWinTex,
    emissive: 0xffe4b8,
    emissiveIntensity: 0.42,
    color: 0x2a3140,
    roughness: 0.82,
    metalness: 0.14,
  });
  const ctxRoofMat = new THREE.MeshStandardMaterial({ color: 0x1a1f29, roughness: 0.90, metalness: 0.06 });

  const addContextBlock = (w, h, d, x, z, parent = gStreetscape) => {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      [ctxBldgMat, ctxBldgMat, ctxRoofMat, ctxRoofMat, ctxBldgMat, ctxBldgMat]
    );
    m.position.set(x, -27.62 + h * 0.5, z);
    m.userData.noShadowCast = true;
    parent.add(m);
  };
  // Surrounding Ginza 5-chome commercial blocks (placed outside +X/+Z camera sightlines)
  addContextBlock(14, 24, 16, -21, -3);    // West neighbor along Harumi-dori
  addContextBlock(20, 26, 16, -12, -34);   // North-west rear Ginza 4-5 chome block
  addContextBlock(22, 25, 16, 16, -34);    // North-east rear Ginza 5-chome block
  addContextBlock(16, 23, 18, 34, -16);    // East neighbor across Suzuran-dori
  addContextBlock(22, 29, 18, 42, -42);    // Far east-north skyline block

  // Ginza Wako Clock Tower silhouette (銀座和光, 1932) — Ginza 4-chome direction (-X/-Z)
  const wakoMat = new THREE.MeshStandardMaterial({ color: 0x4b4843, roughness: 0.84, metalness: 0.08 });
  const wakoClockMat = new THREE.MeshStandardMaterial({
    color: 0xfff6dc,
    emissive: 0xffd78c,
    emissiveIntensity: 1.15,
    roughness: 0.3,
  });
  const wakoBase = new THREE.Mesh(new THREE.BoxGeometry(18, 27, 16), wakoMat);
  wakoBase.position.set(-52, -27.62 + 13.5, -42);
  wakoBase.userData.noShadowCast = true;
  gStreetscape.add(wakoBase);
  const wakoTurret = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.6, 11, 16), wakoMat);
  wakoTurret.position.set(-52, -27.62 + 32.5, -42);
  wakoTurret.userData.noShadowCast = true;
  gStreetscape.add(wakoTurret);
  const wakoClock = new THREE.Mesh(new THREE.CircleGeometry(1.75, 20), wakoClockMat);
  wakoClock.position.set(-48.6, -27.62 + 33.4, -38.6);
  wakoClock.rotation.y = Math.PI * 0.25;
  wakoClock.userData.noShadowCast = true;
  gStreetscape.add(wakoClock);

  // San-ai Dream Center cylindrical glass-ring landmark (三愛ドリームセンター, 1963) — 1960s only
  const sanaiGlassMat = new THREE.MeshStandardMaterial({
    color: 0x8cc8e8,
    emissive: 0x88d4ff,
    emissiveIntensity: 0.55,
    roughness: 0.25,
    metalness: 0.45,
  });
  const sanaiRingMat = new THREE.MeshStandardMaterial({ color: 0xced6de, roughness: 0.55, metalness: 0.25 });
  const sanaiCrownMat = new THREE.MeshStandardMaterial({
    color: 0xff5a6a,
    emissive: 0xff3b52,
    emissiveIntensity: 0.95,
    roughness: 0.35,
  });
  const sanaiBody = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 6.2, 29, 28), sanaiGlassMat);
  sanaiBody.position.set(-34, -27.62 + 14.5, -24);
  sanaiBody.userData.noShadowCast = true;
  gStreet1960s.add(sanaiBody);
  for (let f = 0; f < 9; f++) {
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(6.36, 6.36, 0.55, 28), sanaiRingMat);
    ring.position.set(-34, -27.62 + 3.0 + f * 3.1, -24);
    ring.userData.noShadowCast = true;
    gStreet1960s.add(ring);
  }
  const sanaiCrown = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.6, 4.2, 24), sanaiCrownMat);
  sanaiCrown.position.set(-34, -27.62 + 31.1, -24);
  sanaiCrown.userData.noShadowCast = true;
  gStreet1960s.add(sanaiCrown);

  // Sukiyabashi / Sony Building modernist stepped block (1966) — 1960s only (placed -X/+Z, out of camera sightline)
  addContextBlock(14, 30, 13, -36, 16, gStreet1960s);

  // 4) Rainy Night ('rain') FX: glossy wet-asphalt/rooftop neon reflection pools + falling rain streaks
  const poolCan = document.createElement('canvas');
  poolCan.width = 256; poolCan.height = 256;
  const pctx = poolCan.getContext('2d');
  const pGrad = pctx.createRadialGradient(128, 128, 8, 128, 128, 124);
  pGrad.addColorStop(0.0, 'rgba(255,255,255,0.68)');
  pGrad.addColorStop(0.45, 'rgba(255,255,255,0.24)');
  pGrad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  pctx.fillStyle = pGrad;
  pctx.fillRect(0, 0, 256, 256);
  const poolTex = new THREE.CanvasTexture(poolCan);

  const rainPoolMats = [];
  const addReflectionPool = (w, d, x, y, z, hex, baseOp) => {
    const mat = new THREE.MeshBasicMaterial({
      map: poolTex,
      color: hex,
      transparent: true,
      opacity: baseOp,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    mat.userData.baseOp = baseOp;
    rainPoolMats.push(mat);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
    mesh.rotation.x = -Math.PI * 0.5;
    mesh.position.set(x, y, z);
    gRainFX.add(mesh);
  };
  // Wet Harumi-dori & Suzuran-dori neon reflections
  addReflectionPool(18.0, 9.5, 1.5, -27.58, 15.8, 0xff3b4d, 0.34);
  addReflectionPool(22.0, 7.5, -3.0, -27.58, 20.5, 0x9cf7dc, 0.28);
  addReflectionPool(14.0, 12.0, 17.5, -27.58, 11.5, 0xffc470, 0.26);
  addReflectionPool(10.0, 14.0, 18.2, -27.58, -2.5, 0x9cf7dc, 0.22);
  // Rooftop rain puddles reflecting the globe overhead
  addReflectionPool(7.2, 6.4, -1.2, 0.014, 2.4, 0xff4052, 0.28);
  addReflectionPool(8.5, 5.8, 2.6, 0.014, -1.8, 0xa8ffe4, 0.24);

  // Lightweight animated falling rain streaks (760 diagonal line segments covering bldg radius=56, T3-15)
  const RAIN_COUNT = 760;
  const rainPos = new Float32Array(RAIN_COUNT * 6);
  const rainSeeds = new Float32Array(RAIN_COUNT * 4); // x0, y0, z0, speed
  for (let i = 0; i < RAIN_COUNT; i++) {
    const s1 = ((i * 73856093) % 10000) / 10000;
    const s2 = ((i * 19349663) % 10000) / 10000;
    const s3 = ((i * 83492791) % 10000) / 10000;
    const s4 = ((i * 2971215073) % 1000) / 1000;
    const rx = (s1 - 0.5) * 110.0 + 1.5;
    const ry = -26.0 + s2 * 58.0;
    const rz = (s3 - 0.5) * 110.0 + 2.0;
    const spd = 22.0 + s4 * 10.0;
    rainSeeds[i * 4 + 0] = rx;
    rainSeeds[i * 4 + 1] = ry;
    rainSeeds[i * 4 + 2] = rz;
    rainSeeds[i * 4 + 3] = spd;
    rainPos[i * 6 + 0] = rx;
    rainPos[i * 6 + 1] = ry;
    rainPos[i * 6 + 2] = rz;
    rainPos[i * 6 + 3] = rx - 0.14;
    rainPos[i * 6 + 4] = ry - 1.15;
    rainPos[i * 6 + 5] = rz + 0.08;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainMat = new THREE.LineBasicMaterial({
    color: 0xa8c8f0,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });
  const rainLines = new THREE.LineSegments(rainGeo, rainMat);
  gRainFX.add(rainLines);
  gRainFX.visible = false;

  function setEra(era) {
    const is53 = (era === '1953');
    gBldg1953.visible = is53;
    gBldg1960s.visible = !is53;
    gStreet1960s.visible = !is53;
  }
  setEra('1960s');

  function updateEnv(mode) {
    const isRain = (mode === 'rain');
    gRainFX.visible = isRain;
    if (mode === 'night' || isRain) {
      bldgWinLitMat.emissiveIntensity = 0.72;
      bldgSideWinLitMat.emissiveIntensity = 0.72;
      bldgSignFaceMat.emissiveIntensity = 0.38;
      bldgFasciaMat.emissiveIntensity = 0.28;
      bldgSignNeonMat.emissiveIntensity = isRain ? 0.96 : 0.86;
      lampGlobeMat.emissiveIntensity = isRain ? 1.65 : 1.45;
      ctxBldgMat.emissiveIntensity = 0.42;
      wakoClockMat.emissiveIntensity = 1.15;
      sanaiGlassMat.emissiveIntensity = isRain ? 0.68 : 0.55;
      sanaiCrownMat.emissiveIntensity = isRain ? 1.10 : 0.95;
      roadMat.roughness = isRain ? 0.14 : 0.78;
      roadMat.metalness = isRain ? 0.34 : 0.08;
      bldgRoofMat.roughness = isRain ? 0.22 : 0.90;
      bldgRoofMat.metalness = isRain ? 0.18 : 0.04;
    } else if (mode === 'dusk') {
      bldgWinLitMat.emissiveIntensity = 0.48;
      bldgSideWinLitMat.emissiveIntensity = 0.48;
      bldgSignFaceMat.emissiveIntensity = 0.22;
      bldgFasciaMat.emissiveIntensity = 0.16;
      bldgSignNeonMat.emissiveIntensity = 0.85;
      lampGlobeMat.emissiveIntensity = 0.95;
      ctxBldgMat.emissiveIntensity = 0.24;
      wakoClockMat.emissiveIntensity = 0.75;
      sanaiGlassMat.emissiveIntensity = 0.32;
      sanaiCrownMat.emissiveIntensity = 0.65;
      roadMat.roughness = 0.78;
      roadMat.metalness = 0.08;
      bldgRoofMat.roughness = 0.90;
      bldgRoofMat.metalness = 0.04;
    } else {
      bldgWinLitMat.emissiveIntensity = 0.05;
      bldgSideWinLitMat.emissiveIntensity = 0.05;
      bldgSignFaceMat.emissiveIntensity = 0.02;
      bldgFasciaMat.emissiveIntensity = 0.02;
      bldgSignNeonMat.emissiveIntensity = 0.12;
      lampGlobeMat.emissiveIntensity = 0.08;
      ctxBldgMat.emissiveIntensity = 0.04;
      wakoClockMat.emissiveIntensity = 0.08;
      sanaiGlassMat.emissiveIntensity = 0.06;
      sanaiCrownMat.emissiveIntensity = 0.10;
      roadMat.roughness = 0.82;
      roadMat.metalness = 0.05;
      bldgRoofMat.roughness = 0.90;
      bldgRoofMat.metalness = 0.04;
    }
  }

  function updateRain(dt, t) {
    if (!gRainFX.visible) return;
    const pos = rainGeo.attributes.position.array;
    for (let i = 0; i < RAIN_COUNT; i++) {
      const rx = rainSeeds[i * 4 + 0];
      const y0 = rainSeeds[i * 4 + 1];
      const rz = rainSeeds[i * 4 + 2];
      const spd = rainSeeds[i * 4 + 3];
      // Deterministic modular fall in [-26, +30] (span = 56m)
      const rel = ((y0 - t * spd + 26.0) % 56.0 + 56.0) % 56.0;
      const ry = rel - 26.0;
      pos[i * 6 + 0] = rx;
      pos[i * 6 + 1] = ry;
      pos[i * 6 + 2] = rz;
      pos[i * 6 + 3] = rx - 0.14;
      pos[i * 6 + 4] = ry - 1.15;
      pos[i * 6 + 5] = rz + 0.08;
    }
    rainGeo.attributes.position.needsUpdate = true;
    for (let j = 0; j < rainPoolMats.length; j++) {
      const m = rainPoolMats[j];
      m.opacity = m.userData.baseOp * (0.88 + 0.12 * Math.sin(t * 2.8 + j * 1.7));
    }
  }

  function updateLOD(cameraRadius) {
    if (gBldgFineSash) {
      gBldgFineSash.visible = cameraRadius < 38.0;
    }
  }

  return { updateEnv, updateLOD, setEra, updateRain };
}
