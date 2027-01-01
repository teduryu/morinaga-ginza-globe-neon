import { SPHERE_R, SPHERE_CY, N_MERIDIANS, LAT_DEGS, NEON_PALETTE } from '../constants.js';
import {
  spherePt, addCylinderBetween, addTubePath, basisFromNormal, makeStar2D,
  addAviationObstructionLight, makeSoftGlowSpriteMaterial,
} from '../core/geometry.js';

/**
 * Builds the 1953 globe (ADR-004): billowed light-metal panels, 36 x 17 meridian/latitude
 * neon grid (10 deg pitch), double-outlined stars, small round lamps, and the top
 * lattice mast with its flat lamp.
 */
export function buildGlobeAndSpire(ctx) {
  const {
    gSphere, gShell, gStars, gSpire, gNeon, gHW,
    mats, makeNeonMaterial, addNeonTube,
    meridianNeonGroups, latitudeNeonGroups, starNeonGroups,
    instInsulators, instBolts, instBoots,
  } = ctx;

// =========================================================================
  // 2. BILLOWED LIGHT-METAL SHELL (建築写真文庫75: 鉄骨に軽金属板) + FRAME + NEON TUBES
  // =========================================================================
  const shellMesh = new THREE.Mesh(buildBillowedShell(SPHERE_R - 0.10), mats.sphereShell);
  shellMesh.position.set(0, SPHERE_CY, 0);
  gShell.add(shellMesh);
  const latPalette = [
    NEON_PALETTE.deepRed, NEON_PALETTE.red, NEON_PALETTE.yellow, NEON_PALETTE.blue, NEON_PALETTE.white,
    NEON_PALETTE.green,
    NEON_PALETTE.white, NEON_PALETTE.blue, NEON_PALETTE.yellow, NEON_PALETTE.red, NEON_PALETTE.deepRed
  ];

  const merTriplets = [
    [NEON_PALETTE.blue, NEON_PALETTE.white, NEON_PALETTE.deepBlue],
    [NEON_PALETTE.green, NEON_PALETTE.blue, NEON_PALETTE.white],
  ];
  for (let m = 0; m < N_MERIDIANS; m++) {
    const lon = m * (360 / N_MERIDIANS);
    const latLim = (m % 2 === 0) ? 80 : 70;
    const ribPts = [];
    for (let k = 0; k <= 28; k++) ribPts.push(spherePt(SPHERE_R, -latLim + (2 * latLim * k) / 28, lon));
    addTubePath(gSphere, ribPts, 0.050, mats.steelDark, false, 5, 1.2);

    const triplet = merTriplets[m % merTriplets.length];
    const trackPairs = triplet.map(hex => makeNeonMaterial(NEON_PALETTE.white, hex, 0.35));
    const mGroup = new THREE.Group();
    gNeon.add(mGroup);
    trackPairs.forEach((pair, ti) => meridianNeonGroups.push({ group: mGroup, pair, mIdx: m, track: ti }));

    const steps = 26;
    const wPts = [];
    for (let k = 0; k <= steps; k += 4) wPts.push(spherePt(SPHERE_R - 0.045, -latLim + (2 * latLim * k) / steps, lon));
    addTubePath(gHW, wPts, 0.008, mats.hvWire, false, 4, 1.5);

    [-0.34, 0.0, 0.34].forEach((dlon, ti) => {
      const tPts = [];
      for (let k = 0; k <= steps; k++) tPts.push(spherePt(SPHERE_R + 0.082, -latLim + (2 * latLim * k) / steps, lon + dlon));
      addNeonTube(mGroup, tPts, 0.012, trackPairs[ti], false, 1.2, 1.7);
      if (ti !== 1 && (m % 2 === 0)) {
        instBoots.push({ pos: tPts[0], normal: tPts[0].clone().sub(new THREE.Vector3(0, SPHERE_CY, 0)).normalize(), tangent: tPts[0].clone().sub(tPts[1]).normalize() });
        instBoots.push({ pos: tPts[steps], normal: tPts[steps].clone().sub(new THREE.Vector3(0, SPHERE_CY, 0)).normalize(), tangent: tPts[steps].clone().sub(tPts[steps - 1]).normalize() });
      }
    });

    for (let k = 2; k < steps - 1; k += 5) {
      const lat = -latLim + (2 * latLim * k) / steps;
      addCylinderBetween(gSphere, spherePt(SPHERE_R, lat, lon - 0.34), spherePt(SPHERE_R, lat, lon + 0.34), 0.010, 0.010, mats.steelDark, 5);
      for (const dlon of [-0.34, 0.0, 0.34]) {
        const pRib = spherePt(SPHERE_R, lat, lon + dlon);
        instInsulators.push({ pos: pRib, normal: pRib.clone().sub(new THREE.Vector3(0, SPHERE_CY, 0)).normalize(), height: 0.082 });
      }
    }
  }

  for (let li = 0; li < LAT_DEGS.length; li++) {
    const lat = LAT_DEGS[li];
    const rPts = [];
    for (let i = 0; i < 48; i++) {
      const lon = (i * 360) / 48;
      rPts.push(spherePt(SPHERE_R, lat, lon));
    }
    addTubePath(gSphere, rPts, 0.052, mats.steelDark, true, 6, 1.2);
    const lGroup = new THREE.Group();
    gNeon.add(lGroup);
    const pi = Math.round((li * (latPalette.length - 1)) / (LAT_DEGS.length - 1));
    const lColors = [0, 2, 4].map((off) => latPalette[(pi + off) % latPalette.length]);
    [-0.34, 0.0, 0.34].forEach((dlat, ti) => {
      const nPair = makeNeonMaterial(NEON_PALETTE.white, lColors[ti], 0.35);
      const pRing = [];
      for (let i = 0; i < 54; i++) pRing.push(spherePt(SPHERE_R + 0.112, lat + dlat, (i * 360) / 54));
      addNeonTube(lGroup, pRing, 0.012, nPair, true, 1.2, 1.7);
      latitudeNeonGroups.push({ group: lGroup, pair: nPair, lIdx: li, track: ti });
    });

    const stepIns = Math.abs(lat) >= 60 ? 3 : 2;
    const stepMer = Math.abs(lat) >= 75 ? 2 : 1;
    for (let m = 0; m < N_MERIDIANS; m += stepMer) {
      const lon = m * (360 / N_MERIDIANS);
      const pn = spherePt(SPHERE_R, lat, lon);
      const nOut = pn.clone().sub(new THREE.Vector3(0, SPHERE_CY, 0)).normalize();
      const { u, v } = basisFromNormal(nOut);
      if (m % 2 === 0) {
        for (const sgn of [-0.04, 0.04]) {
          instBolts.push({ pos: pn.clone().addScaledVector(u, sgn).addScaledVector(v, sgn).addScaledVector(nOut, 0.015), normal: nOut, scale: 0.85 });
        }
      }
      if (m % stepIns === 0) {
        const pIns = spherePt(SPHERE_R, lat, lon + 5.0);
        instInsulators.push({ pos: pIns, normal: pIns.clone().sub(new THREE.Vector3(0, SPHERE_CY, 0)).normalize(), height: 0.109 });
      }
      if (m % 12 === 0) {
        const pb = spherePt(SPHERE_R + 0.095, lat, lon + 3.0);
        const pb2 = spherePt(SPHERE_R + 0.095, lat, lon + 5.0);
        instBoots.push({ pos: pb, normal: pb.clone().sub(new THREE.Vector3(0, SPHERE_CY, 0)).normalize(), tangent: pb2.clone().sub(pb).normalize() });
      }
    }
  }

  // Structural equatorial rings ±11.5 deg + polar collars
  for (const lat of [-11.5, 11.5]) {
    const rPts = [];
    for (let i = 0; i < 48; i++) rPts.push(spherePt(SPHERE_R, lat, (i * 360) / 48));
    addTubePath(gSphere, rPts, 0.065, mats.steelDark, true, 8, 1.2);
    for (let i = 0; i < 8; i++) {
      addCylinderBetween(gSphere, new THREE.Vector3(0, SPHERE_CY + SPHERE_R * Math.sin(THREE.MathUtils.degToRad(lat)), 0), spherePt(SPHERE_R, lat, i * 45), 0.055, 0.055, mats.steelDark, 6);
    }
  }
  for (const sgn of [-1, 1]) {
    const yp = SPHERE_CY + sgn * SPHERE_R * Math.sin(THREE.MathUtils.degToRad(75));
    const rp = SPHERE_R * Math.cos(THREE.MathUtils.degToRad(75));
    const pRing = [];
    for (let i = 0; i < 36; i++) {
      const a = (i * Math.PI * 2) / 36;
      pRing.push(new THREE.Vector3(rp * Math.cos(a), yp, rp * Math.sin(a)));
    }
    addTubePath(gSphere, pRing, 0.068, mats.steelDark, true, 8, 1.2);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.24, 16), mats.steelDark);
    hub.position.set(0, yp, 0);
    gSphere.add(hub);
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI * 2) / 12;
      addCylinderBetween(gSphere, new THREE.Vector3(0.38 * Math.cos(a), yp, 0.38 * Math.sin(a)), new THREE.Vector3(rp * Math.cos(a), yp, rp * Math.sin(a)), 0.042, 0.042, mats.steelDark, 6);
      instBolts.push({ pos: new THREE.Vector3(0.34 * Math.cos(a), yp + 0.12 * sgn, 0.34 * Math.sin(a)), normal: new THREE.Vector3(0, sgn, 0), scale: 1.15 });
    }
  }

  // =========================================================================
  // 3. DOUBLE-OUTLINED 5-POINTED STARS + SMALL ROUND LAMPS
  //    1959年の公式写真で見える面（経度 0〜130°の南半球）は写真の位置に合わせた。
  //    残りの位置は写真がなく、推測で置いている。個数16は ADR-001 のまま。
  // =========================================================================
  const star2D = makeStar2D(STAR_R_OUT);
  const starPlacements = [
    // [緯度, 経度, 傾き]
    [-23,  65,   0], [-36,  96, -16], [-27, 117,  14], [-33, 178,  15],
    [-26, 205,  20], [-23, 245, -12], [-36, 276, -16], [-27, 297,  18],
    [ 35,  48, -15], [ 24,  72,  18], [ 34, 108,  16], [ 36, 168, -18],
    [ 34, 228, -14], [ 24, 256,  15], [ 35, 288,  18], [ 34, 348, -16],
  ];
  starPlacements.forEach(([latS, lonC, tiltDeg], si) => {
    const ct = Math.cos(THREE.MathUtils.degToRad(tiltDeg));
    const st = Math.sin(THREE.MathUtils.degToRad(tiltDeg));
    const pc = spherePt(SPHERE_R + 0.03, latS, lonC);
    const nc = pc.clone().sub(new THREE.Vector3(0, SPHERE_CY, 0)).normalize();
    const { u, v } = basisFromNormal(nc);
    const starPts = (scale) => star2D.map(([x, y]) => {
      const xr = (x * ct - y * st) * scale, yr = (x * st + y * ct) * scale;
      return pc.clone().addScaledVector(u, xr).addScaledVector(v, yr).addScaledVector(nc, 0.11);
    });
    const ptsN = starPts(1.0);
    const nPair = makeNeonMaterial(NEON_PALETTE.yellow, si % 2 === 0 ? NEON_PALETTE.yellow : NEON_PALETTE.white);
    const sGrp = new THREE.Group();
    gNeon.add(sGrp);
    addNeonTube(sGrp, ptsN, 0.015, nPair, true, 1.4, 1.8);
    addNeonTube(sGrp, starPts(0.76), 0.015, nPair, true, 1.4, 1.8);
    starNeonGroups.push({ group: sGrp, pair: nPair });
    const sphereCenter = new THREE.Vector3(0, SPHERE_CY, 0);
    for (let k = 0; k < 10; k += 2) {
      // Project each outer star tip radially onto the curved shell (R - 0.055) so feet never float (T2-05)
      const vDir = ptsN[k].clone().sub(sphereCenter).normalize();
      const pShell = sphereCenter.clone().addScaledVector(vDir, SPHERE_R - 0.055);
      const hStand = pShell.distanceTo(ptsN[k]);
      addCylinderBetween(gStars, pShell, ptsN[k], 0.008, 0.008, mats.steelDark, 4);
      instInsulators.push({ pos: pShell, normal: vDir, height: Math.min(0.085, hStand) });
    }
    instBoots.push({ pos: ptsN[0], normal: nc, tangent: ptsN[1].clone().sub(ptsN[0]).normalize() });
  });

  // 小さな丸い灯。夜の写真の強い光の点と、昼の近接写真の丸いレンズを同じ物とみた（推測）
  const globeLamp = makeNeonMaterial(NEON_PALETTE.white, NEON_PALETTE.white);
  globeLamp.microVar = 1.0;
  globeLamp.glow = makeSoftGlowSpriteMaterial();
  globeLamp.glowGain = 3.4;
  const lampPlacements = [
    [-14,  65], [-36,  35], [-46,  93], [-18, 125], [-40, 128], [-20,   5],
    [-14, 245], [-36, 215], [-46, 273], [-18, 305], [-40, 308], [-20, 185],
    [ 22,  25], [ 44,  85], [ 18, 130], [ 42, 190], [ 18, 275], [ 42, 318],
  ];
  const gLamps = new THREE.Group();
  gNeon.add(gLamps);
  const lampLens = new THREE.InstancedMesh(new THREE.SphereGeometry(0.09, 12, 8), globeLamp.core, lampPlacements.length);
  const lampRing = new THREE.InstancedMesh(new THREE.TorusGeometry(0.10, 0.018, 6, 16), mats.steelDark, lampPlacements.length);
  const dLamp = new THREE.Object3D();
  lampPlacements.forEach(([lat, lon], i) => {
    const p = spherePt(SPHERE_R, lat, lon);
    const n = p.clone().sub(new THREE.Vector3(0, SPHERE_CY, 0)).normalize();
    dLamp.position.copy(p);
    dLamp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
    dLamp.scale.set(1, 1, 0.55);
    dLamp.updateMatrix();
    lampLens.setMatrixAt(i, dLamp.matrix);
    dLamp.scale.set(1, 1, 1);
    dLamp.updateMatrix();
    lampRing.setMatrixAt(i, dLamp.matrix);
    const glow = new THREE.Sprite(globeLamp.glow);
    glow.position.copy(p).addScaledVector(n, 0.16);
    glow.scale.set(1.9, 1.9, 1);
    glow.userData.isGlow = true;
    gLamps.add(glow);
  });
  [lampLens, lampRing].forEach((im) => {
    im.frustumCulled = false;
    im.instanceMatrix.needsUpdate = true;
  });
  gLamps.add(lampLens);
  gSphere.add(lampRing);

  // =========================================================================
  // 4. TOP LATTICE MAST, FLAT LAMP & ROD (森永デジタルミュージアムの1953年ごろの写真)
  // =========================================================================
  const yBase = SPHERE_CY + SPHERE_R;
  const yMastTop = yBase + 2.16, yLamp = yBase + 2.42, yRodTop = yBase + 3.60;
  addCylinderBetween(gSpire, new THREE.Vector3(0, yBase - 0.14, 0), new THREE.Vector3(0, yBase + 0.08, 0), 0.52, 0.46, mats.steelDark, 16);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI * 2) / 12;
    instBolts.push({ pos: new THREE.Vector3(0.42 * Math.cos(a), yBase + 0.08, 0.42 * Math.sin(a)), normal: new THREE.Vector3(0, 1, 0), scale: 1.2 });
  }
  const nPanel = 5;
  const mastCorner = (ci, f) => {
    const half = 0.34 + (0.22 - 0.34) * f;
    const sx = (ci === 0 || ci === 3) ? 1 : -1, sz = (ci < 2) ? 1 : -1;
    return new THREE.Vector3(sx * half, yBase + 0.06 + (yMastTop - yBase - 0.06) * f, sz * half);
  };
  for (let ci = 0; ci < 4; ci++) {
    const cn = (ci + 1) % 4;
    addCylinderBetween(gSpire, mastCorner(ci, 0), mastCorner(ci, 1), 0.030, 0.026, mats.steelDark, 6);
    for (let k = 0; k < nPanel; k++) {
      const f0 = k / nPanel, f1 = (k + 1) / nPanel;
      addCylinderBetween(gSpire, mastCorner(ci, f1), mastCorner(cn, f1), 0.016, 0.016, mats.steelDark, 5);
      addCylinderBetween(gSpire, mastCorner(ci, f0), mastCorner(cn, f1), 0.014, 0.014, mats.steelDark, 5);
      addCylinderBetween(gSpire, mastCorner(cn, f0), mastCorner(ci, f1), 0.014, 0.014, mats.steelDark, 5);
    }
  }
  addCylinderBetween(gSpire, new THREE.Vector3(0, yMastTop - 0.02, 0), new THREE.Vector3(0, yMastTop + 0.05, 0), 0.34, 0.34, mats.steelDark, 16);

  const spireWhite = makeNeonMaterial(NEON_PALETTE.white, NEON_PALETTE.white);
  spireWhite.microVar = 1.0;
  spireWhite.glow = makeSoftGlowSpriteMaterial();
  spireWhite.glowGain = 3.4;
  const flatLamp = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 14), spireWhite.core);
  flatLamp.scale.set(0.55, 0.26, 0.55);
  flatLamp.position.set(0, yLamp, 0);
  const flatHalo = new THREE.Sprite(spireWhite.glow);
  flatHalo.scale.set(5.2, 4.2, 1);
  flatHalo.position.set(0, yLamp, 0);
  flatHalo.userData.isGlow = true;
  gNeon.add(flatLamp, flatHalo);
  addCylinderBetween(gSpire, new THREE.Vector3(0, yLamp + 0.20, 0), new THREE.Vector3(0, yRodTop, 0), 0.028, 0.008, mats.steelDark, 8);

  const gAvLight1953 = addAviationObstructionLight(gSpire, yRodTop, mats);

  return { spireWhite, globeLamp, gAvLight1953 };
}

const STAR_R_OUT = 0.63; // 星の幅がおよそ1.2 m（写真から測定）

/** 升目ごとにふくらみ、しわの寄った軽金属板の球面。形は見た目に合わせたもので、実測ではない。 */
function buildBillowedShell(radius) {
  const nLon = N_MERIDIANS, nLat = 18, sub = 5;
  const W = nLon * sub, H = nLat * sub;
  let seed = 19530411;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const cells = Array.from({ length: nLon * nLat }, () => ({
    amp: -0.02 + rnd() * 0.085, px: rnd() * 6.28, py: rnd() * 6.28, kx: 3 + rnd() * 5, ky: 3 + rnd() * 5,
  }));
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= H; j++) {
    const lat = -Math.PI / 2 + (Math.PI * j) / H;
    const cj = Math.min(nLat - 1, Math.floor(j / sub)), fy = j / sub - cj;
    for (let i = 0; i <= W; i++) {
      const ii = i % W;
      const lon = (ii * 2 * Math.PI) / W;
      const ci = Math.floor(ii / sub), fx = ii / sub - ci;
      const c = cells[cj * nLon + ci];
      const pillow = Math.sin(Math.PI * fx) * Math.sin(Math.PI * fy);
      const crease = 0.45 * Math.sin(c.kx * fx + c.px) * Math.sin(c.ky * fy + c.py);
      const r = radius + Math.cos(lat) * pillow * (c.amp + 0.040 * crease);
      pos.push(r * Math.cos(lat) * Math.cos(lon), r * Math.sin(lat), r * Math.cos(lat) * Math.sin(lon));
      uv.push(i / W, j / H);
    }
  }
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const a = j * (W + 1) + i, b = a + 1, c = a + W + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  // 経度0°の継ぎ目で法線をそろえる
  const nrm = geo.attributes.normal;
  for (let j = 0; j <= H; j++) {
    const a = j * (W + 1), b = a + W;
    const n = new THREE.Vector3(nrm.getX(a) + nrm.getX(b), nrm.getY(a) + nrm.getY(b), nrm.getZ(a) + nrm.getZ(b)).normalize();
    nrm.setXYZ(a, n.x, n.y, n.z);
    nrm.setXYZ(b, n.x, n.y, n.z);
  }
  return geo;
}
