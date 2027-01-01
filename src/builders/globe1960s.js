import { SPHERE_R, SPHERE_CY, N_STRIPES_1960S, NEON_PALETTE } from '../constants.js';
import { spherePt, addCylinderBetween, addTubePath, addAviationObstructionLight } from '../core/geometry.js';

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
 * - Dense horizontal neon rungs mounted on the bright stripes (mint-white) and secondary
 *   alternating stripes (warm gold in 1964 British Pathé archival mode / emerald-blue in 2-color mode)
 * - Polar metal caps & equatorial reinforcement collars
 * - 1960s 8-spoke crown / chandelier neon crest with alternating red & white beacon tips (1966 8mm footage)
 */
export function buildGlobe1960s(ctx) {
  const {
    gSphere1960s, gShell1960s, gSpire1960s, gNeon1960s,
    mats, makeNeonMaterial, addNeonTube, addMeters1960s,
    stripeBrightGroups, stripeDarkGroups,
    instInsulators1960s, instBolts1960s, instBoots1960s,
  } = ctx;

  const N = N_STRIPES_1960S; // 24 stripes around full circumference (15 deg pitch)
  const pitchDeg = 360 / N;
  const latMin = -76;
  const latMax = 76;
  const latSteps = 32;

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

  function buildPleatedStripeMesh(lonStart, lonMid, lonEnd, mat) {
    const pos = [];
    const uvs = [];
    const idx = [];
    const cols = [lonStart, lonMid, lonEnd];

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

  // Positive hemisphere latitude table (13.5..74.5 deg at 2.0 deg pitch).
  // Every stripe rung builder mirrors each latitude across both hemispheres (+lat / -lat)
  // so upper and lower hemispheres remain structurally symmetric by construction.
  const halfRungLats = [];
  for (let lat = 13.5; lat <= 74.5; lat += 2.0) {
    halfRungLats.push(lat);
  }

  const sphereCenter = new THREE.Vector3(0, SPHERE_CY, 0);

  function buildSymmetricStripeRungs({
    lonLeft, lonMid, lonRight, radialOffset, coreRadius, glowRadius, pair,
  }) {
    const coreGeos = [];
    const glowGeos = [];
    for (let rIdx = 0; rIdx < halfRungLats.length; rIdx++) {
      const absLat = halfRungLats[rIdx];
      for (const sgn of [1, -1]) {
        const lat = sgn * absLat;
        const pL = pleatedPt(lat, lonLeft, radialOffset);
        const pM = pleatedPt(lat, lonMid, radialOffset);
        const pR = pleatedPt(lat, lonRight, radialOffset);
        if (addMeters1960s) addMeters1960s(pL.distanceTo(pM) + pM.distanceTo(pR));
        coreGeos.push(makeSegmentCylinderGeo(pL, pM, coreRadius, 5));
        coreGeos.push(makeSegmentCylinderGeo(pM, pR, coreRadius, 5));
        glowGeos.push(makeSegmentCylinderGeo(pL, pM, glowRadius, 5));
        glowGeos.push(makeSegmentCylinderGeo(pM, pR, glowRadius, 5));

        // M-13: 3-shed porcelain insulators supporting every horizontal neon rung
        if (instInsulators1960s) {
          const pMSurf = pleatedPt(lat, lonMid, 0);
          const nM = pMSurf.clone().sub(sphereCenter).normalize();
          instInsulators1960s.push({ pos: pMSurf, normal: nM, height: radialOffset });

          // Additional left/right wing insulators on wider equatorial/mid-latitude rungs (every 2nd rung)
          if (rIdx % 2 === 0 && absLat < 56) {
            const pLSurf = pleatedPt(lat, lonLeft, 0);
            const pRSurf = pleatedPt(lat, lonRight, 0);
            instInsulators1960s.push({
              pos: pLSurf,
              normal: pLSurf.clone().sub(sphereCenter).normalize(),
              height: radialOffset,
            });
            instInsulators1960s.push({
              pos: pRSurf,
              normal: pRSurf.clone().sub(sphereCenter).normalize(),
              height: radialOffset,
            });
          }
        }

        // M-13: Paired double-back electrode boots at serpentine tube returns (every 6th rung)
        if (instBoots1960s && rIdx % 6 === 0) {
          const useLeft = ((rIdx / 6) % 2 === 0);
          const pEnd = useLeft ? pL : pR;
          const nEnd = pEnd.clone().sub(sphereCenter).normalize();
          const tEnd = (useLeft ? pM.clone().sub(pL) : pM.clone().sub(pR)).normalize();
          instBoots1960s.push({ pos: pEnd, normal: nEnd, tangent: tEnd });
        }
      }
    }
    const coreMesh = new THREE.Mesh(mergeSimpleGeometries(coreGeos), pair.core);
    const glowMesh = new THREE.Mesh(mergeSimpleGeometries(glowGeos), pair.glow);
    glowMesh.userData.isGlow = true;
    const grp = new THREE.Group();
    grp.add(coreMesh, glowMesh);
    gNeon1960s.add(grp);
    return grp;
  }

  const lonPad = 1.10;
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

    // 3. Structural dark seam rib along panel joints
    const seamPts = [];
    for (let k = 0; k <= 20; k++) {
      seamPts.push(pleatedPt(latMin + ((latMax - latMin) * k) / 20, lon0, 0.024));
    }
    addTubePath(gSphere1960s, seamPts, 0.022, mats.steelDark, false, 4, 1.0);

    // 4. Primary horizontal neon rungs on the bright white stripes (cool mint-white per 1966 8mm & 1971 photo)
    const brightPair = makeNeonMaterial(NEON_PALETTE.mintWhite, NEON_PALETTE.coolWhite);
    const bGrp = buildSymmetricStripeRungs({
      lonLeft: lon0 + lonPad,
      lonMid: lonBrightMid,
      lonRight: lonSeam - lonPad,
      radialOffset: 0.036,
      coreRadius: 0.014,
      glowRadius: 0.030,
      pair: brightPair,
    });
    stripeBrightGroups.push({ group: bGrp, pair: brightPair, sIdx: s });

    // 5. Secondary horizontal neon rungs in the teal stripes (full symmetric upper & lower hemispheres):
    //    Photo archival mode: warm golden-amber (1964 British Pathé color footage color-shift phase)
    //    Color research mode: alternating emerald & blue
    const darkHexSeven = (s % 2 === 0) ? NEON_PALETTE.emerald : NEON_PALETTE.blue;
    const darkPair = makeNeonMaterial(NEON_PALETTE.warmGold, darkHexSeven);
    const dGrp = buildSymmetricStripeRungs({
      lonLeft: lonSeam + lonPad,
      lonMid: lonDarkMid,
      lonRight: lon1 - lonPad,
      radialOffset: 0.034,
      coreRadius: 0.014,
      glowRadius: 0.032,
      pair: darkPair,
    });
    stripeDarkGroups.push({ group: dGrp, pair: darkPair, sIdx: s });
  }

  // Polar metallic caps closing the 24 stripes cleanly at ±76°..±90°
  for (const sgn of [-1, 1]) {
    const latCap = 75.5;
    const yCap = SPHERE_CY + sgn * SPHERE_R * Math.sin(THREE.MathUtils.degToRad(latCap));
    const rCap = SPHERE_R * Math.cos(THREE.MathUtils.degToRad(latCap)) + 0.08;
    const capPhiLen = THREE.MathUtils.degToRad(90 - latCap);
    const capDome = new THREE.Mesh(
      new THREE.SphereGeometry(SPHERE_R + 0.065, 24, 8, 0, Math.PI * 2, sgn > 0 ? 0 : Math.PI - capPhiLen, capPhiLen),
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
  // (1962年『秋刀魚の味』昼間写真・1963年IMPC映像・1966年8mmカラー映像準拠)
  // Alternating RED and WHITE twinkling crown tips observed in 1966 8mm footage
  // =========================================================================
  const yBase = SPHERE_CY + SPHERE_R;
  addCylinderBetween(gSpire1960s, new THREE.Vector3(0, yBase - 0.10, 0), new THREE.Vector3(0, yBase + 0.18, 0), 0.48, 0.38, mats.steelDark, 16);
  addCylinderBetween(gSpire1960s, new THREE.Vector3(0, yBase + 0.18, 0), new THREE.Vector3(0, yBase + 1.95, 0), 0.11, 0.07, mats.steelPainted, 12);
  addCylinderBetween(gSpire1960s, new THREE.Vector3(0, yBase + 1.95, 0), new THREE.Vector3(0, yBase + 2.85, 0), 0.032, 0.008, mats.steelDark, 8);

  const crownRed = makeNeonMaterial(NEON_PALETTE.crimson, NEON_PALETTE.red);
  const crownWhite = makeNeonMaterial(NEON_PALETTE.coolWhite, NEON_PALETTE.warmCrown);

  const nSpokes = 8;
  const rInnerRing = 0.56;
  const rOuterRing = 1.02;
  const yCrownBot = yBase + 0.58;
  const yCrownMid = yBase + 1.04;
  const yCrownTop = yBase + 1.54;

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

    addCylinderBetween(gSpire1960s, new THREE.Vector3(0, yCrownBot + 0.18, 0), new THREE.Vector3(rOuterRing * ca, yCrownBot + 0.18, rOuterRing * sa), 0.024, 0.020, mats.steelDark, 6);
    addCylinderBetween(gSpire1960s, new THREE.Vector3(0, yCrownMid, 0), new THREE.Vector3(rOuterRing * ca, yCrownMid, rOuterRing * sa), 0.022, 0.018, mats.steelDark, 6);

    const pOutBot = new THREE.Vector3(rOuterRing * ca, yCrownBot, rOuterRing * sa);
    const pOutTop = new THREE.Vector3(rOuterRing * ca, yCrownTop - (i % 2 === 0 ? 0.0 : 0.14), rOuterRing * sa);
    addCylinderBetween(gSpire1960s, pOutBot, pOutTop, 0.036, 0.032, mats.crownFrameWhite1960s, 8);

    const pInBot = new THREE.Vector3(rInnerRing * ca, yCrownBot + 0.12, rInnerRing * sa);
    const pInTop = new THREE.Vector3(rInnerRing * ca, yCrownTop + 0.18, rInnerRing * sa);
    addCylinderBetween(gSpire1960s, pInBot, pInTop, 0.028, 0.024, mats.crownFrameWhite1960s, 6);

    // Alternating crimson-red and bright-white crown neon prongs + beacon tips (1966 8mm footage)
    const np = (i % 2 === 0) ? crownRed : crownWhite;
    const pNeonBot = new THREE.Vector3((rOuterRing + 0.05) * ca, yCrownBot + 0.04, (rOuterRing + 0.05) * sa);
    const pNeonTop = new THREE.Vector3((rOuterRing + 0.05) * ca, pOutTop.y + 0.02, (rOuterRing + 0.05) * sa);
    addNeonTube(gNeon1960s, [pNeonBot, pNeonTop], 0.018, np, false, 1.0, 2.2);

    // M-14: Insulators & electrode boots on each 1960s crown vertical neon prong
    const nCrownOut = new THREE.Vector3(ca, 0, sa);
    if (instInsulators1960s) {
      for (const u of [0.18, 0.52, 0.86]) {
        const yI = pNeonBot.y + (pNeonTop.y - pNeonBot.y) * u;
        instInsulators1960s.push({
          pos: new THREE.Vector3((rOuterRing + 0.015) * ca, yI, (rOuterRing + 0.015) * sa),
          normal: nCrownOut.clone(),
          height: 0.036,
        });
      }
    }
    if (instBoots1960s) {
      instBoots1960s.push({
        pos: pNeonBot.clone().add(new THREE.Vector3(0, 0.03, 0)),
        normal: nCrownOut.clone(),
        tangent: new THREE.Vector3(0, 1, 0),
      });
    }

    const tipBulb = new THREE.Mesh(new THREE.SphereGeometry(0.082, 10, 8), np.core);
    tipBulb.position.copy(pOutTop).add(new THREE.Vector3(0, 0.06, 0));
    const tipHalo = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), np.glow);
    tipHalo.position.copy(tipBulb.position);
    tipHalo.userData.isGlow = true;
    gNeon1960s.add(tipBulb, tipHalo);
  }

  // Crown base white neon ring
  const cRingPts = [];
  for (let i = 0; i < 32; i++) {
    const a = (i * Math.PI * 2) / 32;
    cRingPts.push(new THREE.Vector3((rOuterRing + 0.04) * Math.cos(a), yCrownBot + 0.18, (rOuterRing + 0.04) * Math.sin(a)));
  }
  addNeonTube(gNeon1960s, cRingPts, 0.018, crownWhite, true, 1.0, 2.1);

  // M-14: Insulators & electrode boots on the 1960s crown base neon ring
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI * 2) / 16;
    const ca = Math.cos(a), sa = Math.sin(a);
    const nOut = new THREE.Vector3(ca, 0, sa);
    if (instInsulators1960s) {
      instInsulators1960s.push({
        pos: new THREE.Vector3((rOuterRing * 0.88 + 0.015) * ca, yCrownBot + 0.18, (rOuterRing * 0.88 + 0.015) * sa),
        normal: nOut,
        height: (rOuterRing + 0.04) - (rOuterRing * 0.88 + 0.015),
      });
    }
    if (instBoots1960s && i % 4 === 0) {
      instBoots1960s.push({
        pos: new THREE.Vector3((rOuterRing + 0.04) * ca, yCrownBot + 0.18, (rOuterRing + 0.04) * sa),
        normal: nOut,
        tangent: new THREE.Vector3(-sa, 0, ca),
      });
    }
  }

  const gAvLight1960s = addAviationObstructionLight(gSpire1960s, yBase + 2.85, mats);

  return { crownRed, crownWhite, gAvLight1960s };
}
