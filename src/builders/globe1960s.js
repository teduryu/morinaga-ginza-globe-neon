import { SPHERE_R, SPHERE_CY, N_STRIPES_1960S, NEON_PALETTE } from '../constants.js';
import { spherePt, addCylinderBetween, addTubePath } from '../core/geometry.js';

/**
 * Helper to merge an array of BufferGeometries (position + normal + index) into one.
 */
function mergeSimpleGeometries(geos) {
  let totalVerts = 0;
  let totalIdx = 0;
  for (const g of geos) {
    totalVerts += g.attributes.position.count;
    totalIdx += g.index ? g.index.count : g.attributes.position.count;
  }
  const pos = new Float32Array(totalVerts * 3);
  const norm = new Float32Array(totalVerts * 3);
  const idx = new Uint32Array(totalIdx);
  let vOff = 0;
  let iOff = 0;
  for (const g of geos) {
    const p = g.attributes.position.array;
    const n = g.attributes.normal.array;
    const count = g.attributes.position.count;
    pos.set(p, vOff * 3);
    norm.set(n, vOff * 3);
    if (g.index) {
      const gi = g.index.array;
      for (let k = 0; k < gi.length; k++) idx[iOff + k] = gi[k] + vOff;
      iOff += gi.length;
    } else {
      for (let k = 0; k < count; k++) idx[iOff + k] = vOff + k;
      iOff += count;
    }
    vOff += count;
    g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  merged.setIndex(new THREE.BufferAttribute(idx, 1));
  return merged;
}

/**
 * Builds a single cylinder segment geometry oriented between p0 and p1 for merging.
 */
function makeSegmentCylinderGeo(p0, p1, radius, segs = 5) {
  const d = new THREE.Vector3().subVectors(p1, p0);
  const len = d.length();
  const geo = new THREE.CylinderGeometry(radius, radius, len, segs, 1, false);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
  const mid = p0.clone().addScaledVector(d, 0.5);
  const m4 = new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1));
  geo.applyMatrix4(m4);
  return geo;
}

/**
 * Builds the 1960s-1983 remodeled Morinaga Globe (designed by Nitto Kokoku Kogyo):
 * - 24 pleated watermelon-like vertical stripes (alternating white & blue-green angled ribs)
 * - Dense horizontal neon rungs mounted on the bright stripes (and optional dual-color dark stripes)
 * - Polar metal caps & equatorial reinforcement collars
 * - 1960s 8-spoke crown / chandelier neon crest + slender central lightning mast
 */
export function buildGlobe1960s(ctx) {
  const {
    gSphere1960s, gShell1960s, gSpire1960s, gNeon1960s,
    mats, makeNeonMaterial, addNeonTube, addMeters1960s,
    stripeBrightGroups, stripeDarkGroups,
    instBolts1960s,
  } = ctx;

  const N = N_STRIPES_1960S; // 24 stripes around full circumference (15 deg pitch)
  const pitchDeg = 360 / N;
  const latMin = -76;
  const latMax = 76;
  const latSteps = 32;

  // Pleated radius profile within one 15-deg sector (u in [0, 1]):
  //   0.00 -> valley/seam (white start)
  //   0.25 -> bright ridge peak (+0.17m)
  //   0.50 -> seam between white & teal (0.0m)
  //   0.75 -> teal valley trough (-0.15m)
  //   1.00 -> seam (next white start)
  function pleatedPt(latDeg, lonDeg, radialOffset = 0) {
    const sectorPos = (((lonDeg % pitchDeg) + pitchDeg) % pitchDeg) / pitchDeg;
    let pleat = 0;
    if (sectorPos < 0.25) {
      pleat = (sectorPos / 0.25) * 0.17;
    } else if (sectorPos < 0.50) {
      pleat = ((0.50 - sectorPos) / 0.25) * 0.17;
    } else if (sectorPos < 0.75) {
      pleat = -((sectorPos - 0.50) / 0.25) * 0.15;
    } else {
      pleat = -((1.0 - sectorPos) / 0.25) * 0.15;
    }
    const latRad = THREE.MathUtils.degToRad(latDeg);
    const r = SPHERE_R + pleat * Math.cos(latRad) + radialOffset;
    return spherePt(r, latDeg, lonDeg);
  }

  // Helper to build one pleated panel band (2 sloped faces meeting at center ridge/trough)
  function buildPleatedStripeMesh(lonStart, lonMid, lonEnd, mat) {
    const pos = [];
    const uvs = [];
    const idx = [];
    const cols = [lonStart, lonMid, lonEnd];

    // Build left slope and right slope as separate quads so face normals stay crisp and sculptural
    for (let side = 0; side < 2; side++) {
      const lA = cols[side];
      const lB = cols[side + 1];
      const baseV = pos.length / 3;
      for (let r = 0; r <= latSteps; r++) {
        const v = r / latSteps;
        const lat = latMin + (latMax - latMin) * v;
        const pA = pleatedPt(lat, lA, 0);
        const pB = pleatedPt(lat, lB, 0);
        pos.push(pA.x, pA.y, pA.z, pB.x, pB.y, pB.z);
        uvs.push(side * 0.5, v, (side + 1) * 0.5, v);
      }
      for (let r = 0; r < latSteps; r++) {
        const i0 = baseV + r * 2;
        const i1 = i0 + 1;
        const i2 = i0 + 2;
        const i3 = i0 + 3;
        idx.push(i0, i2, i1, i1, i2, i3);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, mat);
  }

  // Build 24 alternating White (bright) and Teal (dark) pleated vertical stripes
  // Plus dense horizontal neon rungs on each bright stripe (and secondary color rungs on dark stripes)
  const rungLats = [];
  for (let lat = 13.5; lat <= 74.5; lat += 2.0) {
    rungLats.push(lat);
    rungLats.push(-lat);
  }

  for (let s = 0; s < N; s++) {
    const lon0 = s * pitchDeg;
    const lonBrightMid = lon0 + pitchDeg * 0.25;
    const lonSeam = lon0 + pitchDeg * 0.50;
    const lonDarkMid = lon0 + pitchDeg * 0.75;
    const lon1 = (s + 1) * pitchDeg;

    // 1. Bright White Pleated Panel
    const brightMesh = buildPleatedStripeMesh(lon0, lonBrightMid, lonSeam, mats.stripeWhite1960s);
    gShell1960s.add(brightMesh);

    // 2. Dark Blue-Green (Teal) Pleated Panel
    const darkMesh = buildPleatedStripeMesh(lonSeam, lonDarkMid, lon1, mats.stripeTeal1960s);
    gShell1960s.add(darkMesh);

    // 3. Structural dark seam rib along the panel joints
    const seamPts = [];
    for (let k = 0; k <= 20; k++) {
      seamPts.push(pleatedPt(latMin + ((latMax - latMin) * k) / 20, lon0, 0.015));
    }
    addTubePath(gSphere1960s, seamPts, 0.022, mats.steelDark, false, 4, 1.0);

    // 4. Dense horizontal neon rungs across the bright white stripe (NEONミュージアム近接写真準拠)
    // Photo mode: pale mint-white / cool emerald-white (#d4fff0); Color mode: crisp cool-white (#f2fbff)
    const brightPair = makeNeonMaterial(NEON_PALETTE.mintWhite, NEON_PALETTE.coolWhite);
    const coreGeos = [];
    const glowGeos = [];
    const lonPad = 1.10;
    for (const lat of rungLats) {
      const pL = pleatedPt(lat, lon0 + lonPad, 0.024);
      const pM = pleatedPt(lat, lonBrightMid, 0.024);
      const pR = pleatedPt(lat, lonSeam - lonPad, 0.024);
      if (addMeters1960s) addMeters1960s(pL.distanceTo(pM) + pM.distanceTo(pR));
      coreGeos.push(makeSegmentCylinderGeo(pL, pM, 0.014, 5));
      coreGeos.push(makeSegmentCylinderGeo(pM, pR, 0.014, 5));
      glowGeos.push(makeSegmentCylinderGeo(pL, pM, 0.030, 5));
      glowGeos.push(makeSegmentCylinderGeo(pM, pR, 0.030, 5));
    }
    const brightCoreMesh = new THREE.Mesh(mergeSimpleGeometries(coreGeos), brightPair.core);
    const brightGlowMesh = new THREE.Mesh(mergeSimpleGeometries(glowGeos), brightPair.glow);
    brightGlowMesh.userData.isGlow = true;
    const bGrp = new THREE.Group();
    bGrp.add(brightCoreMesh, brightGlowMesh);
    gNeon1960s.add(bGrp);
    stripeBrightGroups.push({ group: bGrp, pair: brightPair, sIdx: s });

    // 5. Secondary horizontal neon rungs in the teal stripes (unlit in photo-accurate mode, emerald/blue in dual-color mode)
    const darkHexSeven = (s % 2 === 0) ? NEON_PALETTE.emerald : NEON_PALETTE.blue;
    const darkPair = makeNeonMaterial(NEON_PALETTE.emerald, darkHexSeven);
    const dCoreGeos = [];
    const dGlowGeos = [];
    for (let ri = 0; ri < rungLats.length; ri += 2) {
      const lat = rungLats[ri];
      const pL = pleatedPt(lat, lonSeam + lonPad, 0.022);
      const pM = pleatedPt(lat, lonDarkMid, 0.022);
      const pR = pleatedPt(lat, lon1 - lonPad, 0.022);
      if (addMeters1960s) addMeters1960s(pL.distanceTo(pM) + pM.distanceTo(pR));
      dCoreGeos.push(makeSegmentCylinderGeo(pL, pM, 0.014, 5));
      dCoreGeos.push(makeSegmentCylinderGeo(pM, pR, 0.014, 5));
      dGlowGeos.push(makeSegmentCylinderGeo(pL, pM, 0.032, 5));
      dGlowGeos.push(makeSegmentCylinderGeo(pM, pR, 0.032, 5));
    }
    const darkCoreMesh = new THREE.Mesh(mergeSimpleGeometries(dCoreGeos), darkPair.core);
    const darkGlowMesh = new THREE.Mesh(mergeSimpleGeometries(dGlowGeos), darkPair.glow);
    darkGlowMesh.userData.isGlow = true;
    const dGrp = new THREE.Group();
    dGrp.add(darkCoreMesh, darkGlowMesh);
    gNeon1960s.add(dGrp);
    stripeDarkGroups.push({ group: dGrp, pair: darkPair, sIdx: s });
  }

  // Polar metallic caps closing the 24 stripes cleanly at ±76°..±90°
  for (const sgn of [-1, 1]) {
    const latCap = 75.5;
    const yCap = SPHERE_CY + sgn * SPHERE_R * Math.sin(THREE.MathUtils.degToRad(latCap));
    const rCap = SPHERE_R * Math.cos(THREE.MathUtils.degToRad(latCap)) + 0.08;
    const capDome = new THREE.Mesh(
      new THREE.SphereGeometry(SPHERE_R + 0.02, 24, 8, 0, Math.PI * 2, sgn > 0 ? 0 : Math.PI * 0.88, Math.PI * 0.12),
      mats.steelDark
    );
    capDome.position.set(0, SPHERE_CY, 0);
    gShell1960s.add(capDome);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(rCap, 0.075, 8, 32), mats.steelDark);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, yCap, 0);
    gSphere1960s.add(collar);

    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, 0.24, 16), mats.steelDark);
    hub.position.set(0, SPHERE_CY + sgn * (SPHERE_R - 0.02), 0);
    gSphere1960s.add(hub);

    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI * 2) / 12;
      instBolts1960s.push({
        pos: new THREE.Vector3(0.36 * Math.cos(a), SPHERE_CY + sgn * (SPHERE_R + 0.10), 0.36 * Math.sin(a)),
        normal: new THREE.Vector3(0, sgn, 0),
        scale: 1.15,
      });
    }
  }

  // =========================================================================
  // 1960s TOP CROWN / CHANDELIER NEON CREST + LIGHTNING MAST
  // (小津『秋刀魚の味』1962年昼間写真 & NEONミュージアム夜景準拠)
  // =========================================================================
  const yBase = SPHERE_CY + SPHERE_R;
  // Base flange & slender central mast extending up to lightning rod tip
  addCylinderBetween(gSpire1960s, new THREE.Vector3(0, yBase - 0.10, 0), new THREE.Vector3(0, yBase + 0.18, 0), 0.48, 0.38, mats.steelDark, 16);
  addCylinderBetween(gSpire1960s, new THREE.Vector3(0, yBase + 0.18, 0), new THREE.Vector3(0, yBase + 1.95, 0), 0.11, 0.07, mats.steelPainted, 12);
  addCylinderBetween(gSpire1960s, new THREE.Vector3(0, yBase + 1.95, 0), new THREE.Vector3(0, yBase + 2.85, 0), 0.032, 0.008, mats.steelDark, 8);

  const crownWarm = makeNeonMaterial(NEON_PALETTE.warmCrown, NEON_PALETTE.yellow);
  const crownWhite = makeNeonMaterial(NEON_PALETTE.coolWhite, NEON_PALETTE.mintWhite);

  // 8-spoke radial crown frame around the central mast
  const nSpokes = 8;
  const rInnerRing = 0.56;
  const rOuterRing = 1.02;
  const yCrownBot = yBase + 0.58;
  const yCrownMid = yBase + 1.04;
  const yCrownTop = yBase + 1.54;

  // Horizontal structural rings connecting the crown fins
  for (const [yR, rR] of [[yCrownBot + 0.18, rOuterRing * 0.88], [yCrownMid, rOuterRing * 0.96], [yCrownMid, rInnerRing]]) {
    const rPts = [];
    for (let i = 0; i < 32; i++) {
      const a = (i * Math.PI * 2) / 32;
      rPts.push(new THREE.Vector3(rR * Math.cos(a), yR, rR * Math.sin(a)));
    }
    addTubePath(gSpire1960s, rPts, 0.022, mats.crownFrameWhite1960s, true, 6, 1.0);
  }

  for (let i = 0; i < nSpokes; i++) {
    const a = (i * Math.PI * 2) / nSpokes;
    const ca = Math.cos(a);
    const sa = Math.sin(a);

    // Radial support struts from central mast
    addCylinderBetween(gSpire1960s, new THREE.Vector3(0, yCrownBot + 0.18, 0), new THREE.Vector3(rOuterRing * ca, yCrownBot + 0.18, rOuterRing * sa), 0.024, 0.020, mats.steelDark, 6);
    addCylinderBetween(gSpire1960s, new THREE.Vector3(0, yCrownMid, 0), new THREE.Vector3(rOuterRing * ca, yCrownMid, rOuterRing * sa), 0.022, 0.018, mats.steelDark, 6);

    // Outer tall vertical prong (silhouette visible in 1962 daylight photo)
    const pOutBot = new THREE.Vector3(rOuterRing * ca, yCrownBot, rOuterRing * sa);
    const pOutTop = new THREE.Vector3(rOuterRing * ca, yCrownTop - (i % 2 === 0 ? 0.0 : 0.16), rOuterRing * sa);
    addCylinderBetween(gSpire1960s, pOutBot, pOutTop, 0.036, 0.032, mats.crownFrameWhite1960s, 8);

    // Inner vertical prong
    const pInBot = new THREE.Vector3(rInnerRing * ca, yCrownBot + 0.12, rInnerRing * sa);
    const pInTop = new THREE.Vector3(rInnerRing * ca, yCrownTop + 0.18, rInnerRing * sa);
    addCylinderBetween(gSpire1960s, pInBot, pInTop, 0.028, 0.024, mats.crownFrameWhite1960s, 6);

    // Neon tube wrapping each crown prong + glowing finial tip
    const np = (i % 2 === 0) ? crownWarm : crownWhite;
    addNeonTube(gNeon1960s, [
      new THREE.Vector3((rOuterRing + 0.05) * ca, yCrownBot + 0.04, (rOuterRing + 0.05) * sa),
      new THREE.Vector3((rOuterRing + 0.05) * ca, pOutTop.y + 0.02, (rOuterRing + 0.05) * sa),
    ], 0.018, np, false, 1.0, 2.2);

    const tipBulb = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), np.core);
    tipBulb.position.copy(pOutTop).add(new THREE.Vector3(0, 0.05, 0));
    const tipHalo = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), np.glow);
    tipHalo.position.copy(tipBulb.position);
    tipHalo.userData.isGlow = true;
    gNeon1960s.add(tipBulb, tipHalo);
  }

  // Crown base neon ring
  const cRingPts = [];
  for (let i = 0; i < 32; i++) {
    const a = (i * Math.PI * 2) / 32;
    cRingPts.push(new THREE.Vector3((rOuterRing + 0.04) * Math.cos(a), yCrownBot + 0.18, (rOuterRing + 0.04) * Math.sin(a)));
  }
  addNeonTube(gNeon1960s, cRingPts, 0.018, crownWarm, true, 1.0, 2.1);

  return { crownWarm, crownWhite };
}
