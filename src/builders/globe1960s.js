import { SPHERE_R, SPHERE_CY, N_STRIPES_1960S, NEON_PALETTE } from '../constants.js';
import {
  spherePt, addCylinderBetween, addTubePath, addAviationObstructionLight, makeSoftGlowSpriteMaterial,
} from '../core/geometry.js';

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
 * 1960年代改修版の球（ADR-005）。
 * - 白と暗い縞が12条ずつ、山形に折れた24条の板
 * - 縞に沿って縦に並ぶネオン管。数本ずつ平行に走り、継ぎ目は左右の面で半段ずれる（1971年の夜景）
 * - 暗い縞は青緑と黄緑が1つおきに光る（NEOS 137号の夜の写真）
 * - 頂部は、下に白い灯、上に赤と電球色の灯が並ぶシャンデリア形
 * - 脚元の白い灯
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
  const TUBE_LAT_UV = 12 * 3;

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
        // 絵柄は縦の管（縞1条に6本）と継ぎ目。材質側の repeat(3, 3) を見込んで3で割る
        uvs.push((side * 0.5) / 3, lat / TUBE_LAT_UV, ((side + 1) * 0.5) / 3, lat / TUBE_LAT_UV);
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

  const sphereCenter = new THREE.Vector3(0, SPHERE_CY, 0);

  // 縦の管の割り付け。1本は緯度12度ぶん（約1.3 m）で、左右の面の継ぎ目を半段ずらす。
  // 帯の裏（緯度±6度）には管を置かない。
  const LAT_IN = 6.0;
  const LAT_OUT = 75.0;
  const TUBE_LAT = 12.0;
  const JOINT_LAT = 0.42; // 継ぎ目の黒塗りの片側（約4.5 cm）
  function tubeSpans(stagger) {
    const spans = [];
    let lo = LAT_IN;
    let hi = LAT_IN + (stagger ? TUBE_LAT * 0.5 : TUBE_LAT);
    while (lo < LAT_OUT - 1.0) {
      spans.push([lo + JOINT_LAT, Math.min(hi, LAT_OUT) - JOINT_LAT]);
      lo = hi;
      hi += TUBE_LAT;
    }
    return spans;
  }
  const spansByFace = [tubeSpans(false), tubeSpans(true)];

  /** 縞1条ぶんの縦の管を、芯と光の2つのメッシュにまとめて作る */
  function buildVerticalStripeTubes({
    lonEdges, tubesPerFace, radialOffset, coreRadius, glowRadius, pair, hardware,
  }) {
    const coreGeos = [];
    const glowGeos = [];
    for (let face = 0; face < 2; face++) {
      const lonA = lonEdges[face];
      const lonB = lonEdges[face + 1];
      spansByFace[face].forEach(([la0, la1], segIdx) => {
        // 極に近づくと縞が細くなるので、管を1本ずつ減らす
        const cosMid = Math.cos(THREE.MathUtils.degToRad((la0 + la1) * 0.5));
        const n = Math.max(1, Math.min(tubesPerFace, Math.round(tubesPerFace * (cosMid + 0.22))));
        const steps = Math.max(1, Math.round((la1 - la0) / 4));
        for (const sgn of [1, -1]) {
          for (let i = 0; i < n; i++) {
            const lon = lonA + (lonB - lonA) * ((i + 0.5) / n);
            let prev = pleatedPt(sgn * la0, lon, radialOffset);
            for (let k = 1; k <= steps; k++) {
              const cur = pleatedPt(sgn * (la0 + ((la1 - la0) * k) / steps), lon, radialOffset);
              if (addMeters1960s) addMeters1960s(prev.distanceTo(cur));
              coreGeos.push(makeSegmentCylinderGeo(prev, cur, coreRadius, 5));
              glowGeos.push(makeSegmentCylinderGeo(prev, cur, glowRadius, 5));
              prev = cur;
            }
            if (!hardware) continue;
            const latMid = sgn * (la0 + (la1 - la0) * 0.5);
            const pIns = pleatedPt(latMid, lon, 0);
            if (instInsulators1960s && (i + segIdx) % 2 === 0) {
              instInsulators1960s.push({
                pos: pIns, normal: pIns.clone().sub(sphereCenter).normalize(), height: radialOffset,
              });
            }
            if (instBoots1960s && i === 0) {
              const pEnd = pleatedPt(sgn * la1, lon, radialOffset);
              const pIn = pleatedPt(sgn * (la1 - 1.0), lon, radialOffset);
              instBoots1960s.push({
                pos: pEnd, normal: pEnd.clone().sub(sphereCenter).normalize(), tangent: pIn.sub(pEnd).normalize(),
              });
            }
          }
        }
      });
    }
    const coreMesh = new THREE.Mesh(mergeSimpleGeometries(coreGeos), pair.core);
    const glowMesh = new THREE.Mesh(mergeSimpleGeometries(glowGeos), pair.glow);
    glowMesh.userData.isGlow = true;
    const grp = new THREE.Group();
    grp.add(coreMesh, glowMesh);
    gNeon1960s.add(grp);
    return grp;
  }

  const lonPad = 0.55;
  for (let s = 0; s < N; s++) {
    const lon0 = s * pitchDeg;
    const lonBrightMid = lon0 + pitchDeg * 0.25;
    const lonSeam = lon0 + pitchDeg * 0.50;
    const lonDarkMid = lon0 + pitchDeg * 0.75;
    const lon1 = (s + 1) * pitchDeg;

    // 1. Bright White Pleated Panel
    const brightMesh = buildPleatedStripeMesh(lon0, lonBrightMid, lonSeam, mats.stripeWhite1960s);
    gShell1960s.add(brightMesh);

    // 2. 暗い縞。塗りは青緑と茶が1つおき（解体中の写真に青緑と赤茶の板が残る）
    const isTeal = (s % 2 === 0);
    const darkMesh = buildPleatedStripeMesh(lonSeam, lonDarkMid, lon1, isTeal ? mats.stripeTeal1960s : mats.stripeOlive1960s);
    gShell1960s.add(darkMesh);

    // 3. Structural dark seam rib along panel joints
    const seamPts = [];
    for (let k = 0; k <= 20; k++) {
      seamPts.push(pleatedPt(latMin + ((latMax - latMin) * k) / 20, lon0, 0.024));
    }
    addTubePath(gSphere1960s, seamPts, 0.022, mats.steelDark, false, 4, 1.0);

    // 4. 白い縞の縦の管（片面3本、合わせて6本）
    const brightPair = makeNeonMaterial(NEON_PALETTE.mintWhite, NEON_PALETTE.mintWhite);
    const bGrp = buildVerticalStripeTubes({
      lonEdges: [lon0 + lonPad, lonBrightMid, lonSeam - lonPad],
      tubesPerFace: 3, radialOffset: 0.045, coreRadius: 0.017, glowRadius: 0.040,
      pair: brightPair, hardware: true,
    });
    stripeBrightGroups.push({ group: bGrp, pair: brightPair, sIdx: s });

    // 5. 暗い縞の縦の管（片面1本）。青緑と黄緑が1つおき。もう一方の配色は琥珀色の説
    const darkPair = makeNeonMaterial(isTeal ? NEON_PALETTE.tealGreen : NEON_PALETTE.yellowGreen, NEON_PALETTE.warmGold);
    const dGrp = buildVerticalStripeTubes({
      lonEdges: [lonSeam + lonPad, lonDarkMid, lon1 - lonPad],
      tubesPerFace: 1, radialOffset: 0.040, coreRadius: 0.015, glowRadius: 0.046,
      pair: darkPair, hardware: true,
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
  // 頂部（ADR-005）: 細い柱、下の段に白い灯10個、上の段に赤と電球色の灯10個、上下を結ぶ斜めの腕
  // 寸法は1971年の夜景、1960年代の絵はがき、1967年の昼の写真からの測定
  // =========================================================================
  const yBase = SPHERE_CY + SPHERE_R;
  const yLow = yBase + 0.92;
  const yHigh = yBase + 1.88;
  const rLow = 1.48;
  const rHigh = 1.14;
  const nLamps = 10;
  addCylinderBetween(gSpire1960s, new THREE.Vector3(0, yBase - 0.10, 0), new THREE.Vector3(0, yBase + 0.14, 0), 0.34, 0.26, mats.steelDark, 16);
  addCylinderBetween(gSpire1960s, new THREE.Vector3(0, yBase + 0.14, 0), new THREE.Vector3(0, yHigh, 0), 0.075, 0.060, mats.steelPainted, 12);
  addCylinderBetween(gSpire1960s, new THREE.Vector3(0, yHigh, 0), new THREE.Vector3(0, yHigh + 0.16, 0), 0.085, 0.03, mats.steelDark, 10);

  const makeLampPair = (hex, gain) => {
    const pair = makeNeonMaterial(hex, hex);
    pair.microVar = 1.0;
    pair.glow = makeSoftGlowSpriteMaterial();
    pair.glow.color.setHex(hex);
    pair.glowGain = gain;
    return pair;
  };
  const crownWhite = makeLampPair(NEON_PALETTE.coolWhite, 2.6);
  const crownRed = makeLampPair(NEON_PALETTE.crimson, 2.2);
  const crownWarm = makeLampPair(NEON_PALETTE.warmCrown, 2.0);

  const ringPts = (r, y, n = 30) => Array.from({ length: n }, (_, i) => {
    const a = (i * Math.PI * 2) / n;
    return new THREE.Vector3(r * Math.cos(a), y, r * Math.sin(a));
  });
  addTubePath(gSpire1960s, ringPts(rLow - 0.10, yLow + 0.14), 0.020, mats.crownFrameWhite1960s, true, 6, 1.0);
  addTubePath(gSpire1960s, ringPts(rHigh - 0.06, yHigh - 0.16), 0.018, mats.crownFrameWhite1960s, true, 6, 1.0);

  const bulbGeo = new THREE.SphereGeometry(1, 14, 10);
  function addLamp(pos, pair, r, squash, glowSize) {
    const bulb = new THREE.Mesh(bulbGeo, pair.core);
    bulb.position.copy(pos);
    bulb.scale.set(r, r * squash, r);
    const halo = new THREE.Sprite(pair.glow);
    halo.position.copy(pos);
    halo.scale.set(glowSize, glowSize, 1);
    halo.userData.isGlow = true;
    gNeon1960s.add(bulb, halo);
  }

  for (let i = 0; i < nLamps; i++) {
    const a = (i * Math.PI * 2) / nLamps;
    const at = (r, y) => new THREE.Vector3(r * Math.cos(a), y, r * Math.sin(a));
    // 柱から下の輪、上の輪へ出る細い腕と、下の灯から上の灯へ内側に倒れる斜めの腕
    addCylinderBetween(gSpire1960s, new THREE.Vector3(0, yLow + 0.30, 0), at(rLow - 0.10, yLow + 0.14), 0.018, 0.015, mats.steelPainted, 6);
    addCylinderBetween(gSpire1960s, new THREE.Vector3(0, yHigh - 0.30, 0), at(rHigh - 0.06, yHigh - 0.16), 0.016, 0.013, mats.steelPainted, 6);
    addCylinderBetween(gSpire1960s, at(rLow - 0.06, yLow + 0.10), at(rHigh, yHigh - 0.10), 0.034, 0.030, mats.crownFrameWhite1960s, 8);
    // 下の段: 下向きの笠と白い灯
    addCylinderBetween(gSpire1960s, at(rLow, yLow + 0.06), at(rLow, yLow + 0.22), 0.15, 0.05, mats.crownFrameWhite1960s, 12);
    addLamp(at(rLow, yLow), crownWhite, 0.145, 0.72, 1.5);
    // 上の段: 赤と電球色が1つおき
    addCylinderBetween(gSpire1960s, at(rHigh, yHigh - 0.16), at(rHigh, yHigh - 0.06), 0.05, 0.07, mats.steelPainted, 10);
    addLamp(at(rHigh, yHigh), i % 2 === 0 ? crownRed : crownWarm, 0.105, 1.05, 1.1);
  }

  // =========================================================================
  // 脚元の白い灯（ADR-005）: 脚ごとに、足元の横並び3個と、少し上の1個
  // 6本の脚の位置は truss.js の足元の半径 5.15 m と合わせる
  // =========================================================================
  const legLamp = makeLampPair(NEON_PALETTE.coolWhite, 2.4);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI * 2) / 6;
    const out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const tan = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a));
    const barC = out.clone().multiplyScalar(5.52).setY(1.58);
    addCylinderBetween(gSphere1960s, barC.clone().addScaledVector(tan, -0.48), barC.clone().addScaledVector(tan, 0.48), 0.035, 0.035, mats.steelPainted, 8);
    addCylinderBetween(gSphere1960s, barC, out.clone().multiplyScalar(5.16).setY(1.50), 0.028, 0.028, mats.steelPainted, 6);
    for (const k of [-1, 0, 1]) {
      addLamp(barC.clone().addScaledVector(tan, k * 0.34).add(new THREE.Vector3(0, 0.10, 0)), legLamp, 0.10, 0.9, 1.0);
    }
    const upper = out.clone().multiplyScalar(4.98).setY(2.24);
    addCylinderBetween(gSphere1960s, out.clone().multiplyScalar(4.74).setY(2.22), upper, 0.022, 0.022, mats.steelPainted, 6);
    addLamp(upper.clone().addScaledVector(out, 0.06), legLamp, 0.095, 0.9, 0.9);
  }

  const gAvLight1960s = addAviationObstructionLight(gSpire1960s, yHigh + 0.16, mats);

  return { crownRed, crownWhite, crownWarm, legLamp, gAvLight1960s };
}
