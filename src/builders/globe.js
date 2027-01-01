import { SPHERE_R, SPHERE_CY, N_MERIDIANS, LAT_DEGS, NEON_PALETTE } from '../constants.js';
import {
  spherePt, addCylinderBetween, addTubePath, basisFromNormal, makeStar2D,
  addAviationObstructionLight,
} from '../core/geometry.js';

/**
 * Builds the sealed paneled metal globe shell with circular hatches, 24x11 (ADR-001)
 * meridian/latitude neon grids, 16 tilted 5-pointed star motifs, and top spire beacon.
 */
export function buildGlobeAndSpire(ctx) {
  const {
    gSphere, gShell, gStars, gSpire, gNeon, gHW,
    mats, makeNeonMaterial, addNeonTube,
    meridianNeonGroups, latitudeNeonGroups, starNeonGroups,
    instInsulators, instBolts, instBoots,
  } = ctx;

// =========================================================================
  // 2. GLOSSY METALLIC SPHERE SHELL (彰国社屋上写真確定) + FRAME + NEON TUBES
  // =========================================================================
  const shellMesh = new THREE.Mesh(new THREE.SphereGeometry(SPHERE_R - 0.055, 48, 28), mats.sphereShell);
  shellMesh.position.set(0, SPHERE_CY, 0);
  gShell.add(shellMesh);
  for (const [hLat, hLon] of [[-22, 22], [-22, 142], [-22, 262], [24, 82], [24, 202], [24, 322]]) {
    const ph = spherePt(SPHERE_R - 0.035, hLat, hLon);
    const nh = ph.clone().sub(new THREE.Vector3(0, SPHERE_CY, 0)).normalize();
    addCylinderBetween(gShell, ph.clone().addScaledVector(nh, -0.04), ph.clone().addScaledVector(nh, 0.035), 0.24, 0.24, mats.steelDark, 16);
    addCylinderBetween(gShell, ph.clone().addScaledVector(nh, 0.035), ph.clone().addScaledVector(nh, 0.055), 0.19, 0.19, mats.steelPainted, 16);
  }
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
    const latLim = (m % 2 === 0) ? 75 : 65;
    const ribPts = [];
    for (let k = 0; k <= 28; k++) ribPts.push(spherePt(SPHERE_R, -latLim + (2 * latLim * k) / 28, lon));
    addTubePath(gSphere, ribPts, 0.036, mats.steelPainted, false, 5, 1.2);

    const triplet = merTriplets[m % merTriplets.length];
    const trackPairs = triplet.map(hex => makeNeonMaterial(NEON_PALETTE.white, hex));
    const mGroup = new THREE.Group();
    gNeon.add(mGroup);
    trackPairs.forEach((pair, ti) => meridianNeonGroups.push({ group: mGroup, pair, mIdx: m, track: ti }));

    const steps = 26;
    const wPts = [];
    for (let k = 0; k <= steps; k += 4) wPts.push(spherePt(SPHERE_R - 0.045, -latLim + (2 * latLim * k) / steps, lon));
    addTubePath(gHW, wPts, 0.008, mats.hvWire, false, 4, 1.5);

    [-0.34, 0.0, 0.34].forEach((dlon, ti) => {
      const tPts = [];
      for (let k = 0; k <= steps; k++) tPts.push(spherePt(SPHERE_R + 0.068, -latLim + (2 * latLim * k) / steps, lon + dlon));
      addNeonTube(mGroup, tPts, 0.014, trackPairs[ti], false, 1.2);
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
        instInsulators.push({ pos: pRib, normal: pRib.clone().sub(new THREE.Vector3(0, SPHERE_CY, 0)).normalize(), height: 0.068 });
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
    addTubePath(gSphere, rPts, 0.040, mats.steelPainted, true, 6, 1.2);
    const lGroup = new THREE.Group();
    gNeon.add(lGroup);
    const lColors = [latPalette[li % latPalette.length], latPalette[(li + 2) % latPalette.length], latPalette[(li + 4) % latPalette.length]];
    [-0.34, 0.0, 0.34].forEach((dlat, ti) => {
      const nPair = makeNeonMaterial(NEON_PALETTE.white, lColors[ti]);
      const pRing = [];
      for (let i = 0; i < 54; i++) pRing.push(spherePt(SPHERE_R + 0.098, lat + dlat, (i * 360) / 54));
      addNeonTube(lGroup, pRing, 0.014, nPair, true, 1.2);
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
        instInsulators.push({ pos: pIns, normal: pIns.clone().sub(new THREE.Vector3(0, SPHERE_CY, 0)).normalize(), height: 0.095 });
      }
      if (m % 9 === 0) {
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
  // 3. LIGHTWEIGHT SINGLE-TUBE TILTED 5-POINTED STAR MOTIFS (彰国社屋上写真準拠)
  // =========================================================================
  const star2DLg = makeStar2D(0.46);
  const star2DSm = makeStar2D(0.29);
  const starPlacements = [
    [-34,  18,  16, true],  [-38,  29, -14, false],
    [-33,  78, -18, true],  [-36, 138,  15, true],
    [-34, 198,  20, true],  [-39, 209, -12, false],
    [-35, 258, -16, true],  [-33, 318,  18, true],
    [ 35,  48, -15, true],  [ 38,  59,  18, false],
    [ 34, 108,  16, true],  [ 36, 168, -18, true],
    [ 34, 228, -14, true],  [ 38, 239,  15, false],
    [ 35, 288,  18, true],  [ 34, 348, -16, true],
  ];
  starPlacements.forEach(([latS, lonC, tiltDeg, isLg], si) => {
    const s2d = isLg ? star2DLg : star2DSm;
    const ct = Math.cos(THREE.MathUtils.degToRad(tiltDeg));
    const st = Math.sin(THREE.MathUtils.degToRad(tiltDeg));
    const pc = spherePt(SPHERE_R + 0.03, latS, lonC);
    const nc = pc.clone().sub(new THREE.Vector3(0, SPHERE_CY, 0)).normalize();
    const { u, v } = basisFromNormal(nc);
    const ptsN = s2d.map(([x, y]) => {
      const xr = x * ct - y * st, yr = x * st + y * ct;
      return pc.clone().addScaledVector(u, xr).addScaledVector(v, yr).addScaledVector(nc, 0.085);
    });
    const nPair = makeNeonMaterial(NEON_PALETTE.yellow, si % 2 === 0 ? NEON_PALETTE.yellow : NEON_PALETTE.white);
    const sGrp = new THREE.Group();
    gNeon.add(sGrp);
    addNeonTube(sGrp, ptsN, 0.015, nPair, true, 1.4);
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

  // =========================================================================
  // 4. TOP MAST & RADIANT BEACON ORB (公式写真準拠: 短マスト＋赤橙ハレーション光球)
  // =========================================================================
  const yBase = SPHERE_CY + SPHERE_R;
  addCylinderBetween(gSpire, new THREE.Vector3(0, yBase - 0.14, 0), new THREE.Vector3(0, yBase + 0.14, 0), 0.50, 0.44, mats.steelDark, 16);
  addCylinderBetween(gSpire, new THREE.Vector3(0, yBase + 0.14, 0), new THREE.Vector3(0, yBase + 1.85, 0), 0.22, 0.15, mats.steelDark, 14);
  addCylinderBetween(gSpire, new THREE.Vector3(0, yBase + 1.78, 0), new THREE.Vector3(0, yBase + 1.92, 0), 0.28, 0.28, mats.steelDark, 14);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI * 2) / 12;
    instBolts.push({ pos: new THREE.Vector3(0.40 * Math.cos(a), yBase + 0.14, 0.40 * Math.sin(a)), normal: new THREE.Vector3(0, 1, 0), scale: 1.2 });
  }
  const spireWhite = makeNeonMaterial(NEON_PALETTE.white, NEON_PALETTE.white);
  const spireYellow = makeNeonMaterial(NEON_PALETTE.red, NEON_PALETTE.yellow);
  const yOrb = yBase + 2.28;
  for (let hi = 0; hi < 6; hi++) {
    const ang = (hi * Math.PI) / 6;
    const rPts = [];
    for (let k = 0; k < 24; k++) {
      const t = (k * Math.PI * 2) / 24;
      rPts.push(new THREE.Vector3(0.46 * Math.sin(t) * Math.cos(ang), yOrb + 0.46 * Math.cos(t), 0.46 * Math.sin(t) * Math.sin(ang)));
    }
    addNeonTube(gNeon, rPts, 0.016, spireYellow, true, 1.2);
  }
  const beaconCore = new THREE.Mesh(new THREE.SphereGeometry(0.26, 18, 14), spireWhite.core);
  beaconCore.position.set(0, yOrb, 0);
  const beaconHalo = new THREE.Mesh(new THREE.SphereGeometry(0.82, 18, 14), spireYellow.glow);
  beaconHalo.position.set(0, yOrb, 0);
  beaconHalo.userData.isGlow = true;
  gNeon.add(beaconCore, beaconHalo);
  addCylinderBetween(gSpire, new THREE.Vector3(0, yOrb + 0.44, 0), new THREE.Vector3(0, yOrb + 0.92, 0), 0.020, 0.005, mats.steelDark, 8);

  const gAvLight1953 = addAviationObstructionLight(gSpire, yOrb + 0.92, mats);

  return { spireWhite, spireYellow, gAvLight1953 };
}
