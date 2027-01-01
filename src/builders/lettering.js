import { SPHERE_R, SPHERE_CY, BAND_R, LETTER_H, NEON_PALETTE } from '../constants.js';
import { addCylinderBetween, addTubePath, collectTubeSegmentation, buildTubeBlockoutInstances } from '../core/geometry.js';

/**
 * Builds the equatorial rotating box-lattice ring truss and 1950s Morinaga
 * hand-crafted flared-wedge channel letters. At night the whole stroke glows
 * (ADR-004); by day the face is dark red with a thin light edge.
 */
export function buildRotatingLetteringBand(ctx, GLYPH_PATHS) {
  const {
    gBand, mats, makeNeonMaterial, makeLetterFaceMaterial, addNeonTube,
  } = ctx;

// =========================================================================
  // 5. EQUATORIAL ROTATING LETTER BAND (3D CURVED CHANNEL LETTERS + HARDWARE)
  // =========================================================================
  const gBandNeon = new THREE.Group();
  const gBandHW = new THREE.Group();
  gBand.add(gBandNeon, gBandHW);

  const rCarrier = BAND_R - 0.34;
  const yRailTop = SPHERE_CY + 0.68;
  const yRailBot = SPHERE_CY - 0.68;
  const yTrackTop = SPHERE_CY + SPHERE_R * Math.sin(THREE.MathUtils.degToRad(11.5));
  const yTrackBot = SPHERE_CY - SPHERE_R * Math.sin(THREE.MathUtils.degToRad(11.5));
  const letterWhite = makeNeonMaterial(NEON_PALETTE.deepRed, NEON_PALETTE.deepRed);
  const letterYellow = makeNeonMaterial(NEON_PALETTE.deepRed, NEON_PALETTE.yellow);
  letterWhite.microVar = 1.0;
  letterYellow.microVar = 1.0;

  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI * 0.5 + Math.PI * 0.25;
    const ca = Math.cos(a), sa = Math.sin(a);
    addTubePath(gBandHW, [new THREE.Vector3(0.44 * ca, SPHERE_CY + 0.08, 0.44 * sa), new THREE.Vector3(3.2 * ca, SPHERE_CY + 0.08, 3.2 * sa), new THREE.Vector3(rCarrier * ca, yRailTop, rCarrier * sa)], 0.026, mats.hvWire, false, 5, 2);
    addCylinderBetween(gBand, new THREE.Vector3(0.44 * ca, SPHERE_CY - 0.12, 0.44 * sa), new THREE.Vector3(rCarrier * ca, yRailBot, rCarrier * sa), 0.045, 0.040, mats.steelDark, 6);
  }
  for (const yr of [yRailTop, yRailBot]) {
    const rPts = [];
    for (let i = 0; i < 64; i++) {
      const a = (i * Math.PI * 2) / 64;
      rPts.push(new THREE.Vector3(rCarrier * Math.cos(a), yr, rCarrier * Math.sin(a)));
    }
    addTubePath(gBand, rPts, 0.048, mats.steelDark, true, 8, 1.2);
  }
  // Upper & lower 3D box-lattice rotating ring trusses behind flat channel letters (彰国社4枚目写真完全準拠)
  const rInTr = SPHERE_R + 0.57, rOutTr = BAND_R - 0.30, nSegTr = 36;
  for (const yTr of [SPHERE_CY - 1.05, SPHERE_CY + 1.05]) {
    for (const [rC, dyC] of [[rInTr, -0.14], [rInTr, 0.14], [rOutTr, -0.14], [rOutTr, 0.14]]) {
      const cPts = [];
      for (let i = 0; i < nSegTr; i++) {
        const a = (i * Math.PI * 2) / nSegTr;
        cPts.push(new THREE.Vector3(rC * Math.cos(a), yTr + dyC, rC * Math.sin(a)));
      }
      addTubePath(gBand, cPts, 0.026, mats.steelDark, true, 5, 1.0);
    }
    for (let i = 0; i < nSegTr; i++) {
      const a0 = (i * Math.PI * 2) / nSegTr, a1 = (((i + 1) % nSegTr) * Math.PI * 2) / nSegTr;
      const ca0 = Math.cos(a0), sa0 = Math.sin(a0), ca1 = Math.cos(a1), sa1 = Math.sin(a1);
      addCylinderBetween(gBand, new THREE.Vector3(rInTr * ca0, yTr - 0.14, rInTr * sa0), new THREE.Vector3(rOutTr * ca0, yTr - 0.14, rOutTr * sa0), 0.018, 0.018, mats.steelDark, 4);
      addCylinderBetween(gBand, new THREE.Vector3(rInTr * ca0, yTr + 0.14, rInTr * sa0), new THREE.Vector3(rOutTr * ca0, yTr + 0.14, rOutTr * sa0), 0.018, 0.018, mats.steelDark, 4);
      addCylinderBetween(gBand, new THREE.Vector3(rOutTr * ca0, yTr - 0.14, rOutTr * sa0), new THREE.Vector3(rOutTr * ca0, yTr + 0.14, rOutTr * sa0), 0.018, 0.018, mats.steelDark, 4);
      addCylinderBetween(gBand, new THREE.Vector3(rOutTr * ca0, yTr - 0.14, rOutTr * sa0), new THREE.Vector3(rOutTr * ca1, yTr + 0.14, rOutTr * sa1), 0.016, 0.016, mats.steelDark, 4);
      addCylinderBetween(gBand, new THREE.Vector3(rInTr * ca0, yTr + 0.14, rInTr * sa0), new THREE.Vector3(rOutTr * ca1, yTr + 0.14, rOutTr * sa1), 0.016, 0.016, mats.steelDark, 4);
    }
  }
  for (let i = 0; i < nSegTr; i++) {
    const a = (i * Math.PI * 2) / nSegTr, ca = Math.cos(a), sa = Math.sin(a);
    addCylinderBetween(gBand, new THREE.Vector3(rOutTr * ca, SPHERE_CY - 1.05, rOutTr * sa), new THREE.Vector3(rOutTr * ca, SPHERE_CY + 1.05, rOutTr * sa), 0.022, 0.022, mats.steelDark, 5);
    // 上下の輪をつなぐ斜材（建築写真文庫75の近接写真）
    const aN = ((i + 1) * Math.PI * 2) / nSegTr;
    const yA = (i % 2 === 0) ? -1.05 : 1.05;
    addCylinderBetween(gBand, new THREE.Vector3(rOutTr * ca, SPHERE_CY + yA, rOutTr * sa), new THREE.Vector3(rOutTr * Math.cos(aN), SPHERE_CY - yA, rOutTr * Math.sin(aN)), 0.022, 0.022, mats.steelDark, 5);
  }
  for (const yt of [yTrackTop, yTrackBot]) {
    const tPts = [];
    for (let i = 0; i < 64; i++) {
      const a = (i * Math.PI * 2) / 64;
      tPts.push(new THREE.Vector3((SPHERE_R + 0.08) * Math.cos(a), yt, (SPHERE_R + 0.08) * Math.sin(a)));
    }
    addTubePath(gBand, tPts, 0.042, mats.steelDark, true, 8, 1.2);
  }

  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI * 2) / 16;
    const ca = Math.cos(a), sa = Math.sin(a);
    for (const [yt, yr] of [[yTrackTop, yRailTop], [yTrackBot, yRailBot]]) {
      addCylinderBetween(gBand, new THREE.Vector3((SPHERE_R + 0.08) * ca, yt, (SPHERE_R + 0.08) * sa), new THREE.Vector3(rCarrier * ca, yr, rCarrier * sa), 0.040, 0.036, mats.steelDark, 6);
      addCylinderBetween(gBand, new THREE.Vector3((SPHERE_R + 0.08) * ca, yt - 0.075, (SPHERE_R + 0.08) * sa), new THREE.Vector3((SPHERE_R + 0.08) * ca, yt + 0.075, (SPHERE_R + 0.08) * sa), 0.085, 0.085, mats.steelDark, 10);
    }
  }

  // Band-local hardware arrays
  const bandInsList = [];
  const bandBoltList = [];
  const bandBootList = [];
  const bandSegList = [];

  function cylPt(th, y, r) {
    return new THREE.Vector3(r * Math.cos(th), y, r * Math.sin(th));
  }

  function addCurvedChannelLetter(glyph, thCenter, charW, charH, neonPair, faceMat, yOffset = 0, charIdx = 0) {
    const uJitter = (charIdx * 0.37) % 1.0;
    const vJitter = (charIdx * 0.61) % 1.0;
    // Flat polygonal tangent-plane channel letter + crisp white front outline rim lip (彰国社屋上写真完全準拠)
    const rFront = BAND_R;
    const rBack = BAND_R - 0.26;
    const rRim = BAND_R + 0.046;
    const rNeon = BAND_R + 0.074;
    const cy = SPHERE_CY + yOffset;
    const nOut = new THREE.Vector3(Math.cos(thCenter), 0, Math.sin(thCenter));
    const tRight = new THREE.Vector3(-Math.sin(thCenter), 0, Math.cos(thCenter));
    const planePt = (xn, yn, rv) => new THREE.Vector3(
      nOut.x * rv + tRight.x * (xn * charW),
      cy + yn * charH,
      nOut.z * rv + tRight.z * (xn * charW)
    );

    for (const sh of glyph.shapes) {
      const outer = sh.outer.slice().reverse().map(([x, y]) => [-x, y]);
      const holes = sh.holes.map(h => h.slice().reverse().map(([x, y]) => [-x, y]));

      const contour = outer.map(([x, y]) => new THREE.Vector2(x, y));
      const holeVecs = holes.map(h => h.map(([x, y]) => new THREE.Vector2(x, y)));
      const faces = THREE.ShapeUtils.triangulateShape(contour, holeVecs);

      const all2D = contour.concat(...holeVecs);
      const posF = [], posB = [], uvFB = [], idxF = [], idxB = [];
      for (const v of all2D) {
        const pf = planePt(v.x, v.y, rFront);
        const pb = planePt(v.x, v.y, rBack);
        posF.push(pf.x, pf.y, pf.z);
        posB.push(pb.x, pb.y, pb.z);
        // M-18: Per-character UV offset prevents identical rain-streak repetition
        uvFB.push((v.x + 0.5) * 0.85 + uJitter, (v.y + 0.5) * 0.85 + vJitter);
      }
      for (const [a, b, c] of faces) {
        idxF.push(a, c, b);
        idxB.push(a, b, c);
      }
      const geoF = new THREE.BufferGeometry();
      geoF.setAttribute('position', new THREE.Float32BufferAttribute(posF, 3));
      geoF.setAttribute('uv', new THREE.Float32BufferAttribute(uvFB, 2));
      geoF.setIndex(idxF);
      geoF.computeVertexNormals();
      gBand.add(new THREE.Mesh(geoF, faceMat));

      const geoB = new THREE.BufferGeometry();
      geoB.setAttribute('position', new THREE.Float32BufferAttribute(posB, 3));
      geoB.setAttribute('uv', new THREE.Float32BufferAttribute(uvFB, 2));
      geoB.setIndex(idxB);
      geoB.computeVertexNormals();
      gBand.add(new THREE.Mesh(geoB, mats.letterBox));

      const allRings = [outer, ...holes];
      for (let ri = 0; ri < allRings.length; ri++) {
        const ring = allRings[ri];
        const sPos = [], sUv = [], sIdx = [], rimPts = [];
        let perimAcc = 0;
        let boltAcc = 0.22;
        for (let i = 0; i < ring.length; i++) {
          const [x0, y0] = ring[i];
          const [x1, y1] = ring[(i + 1) % ring.length];
          const p0f = planePt(x0, y0, rRim);
          const p1f = planePt(x1, y1, rRim);
          const p0b = planePt(x0, y0, rBack);
          const p1b = planePt(x1, y1, rBack);
          const segD = p0f.distanceTo(p1f);
          rimPts.push(p0f);
          const base = sPos.length / 3;
          sPos.push(p0f.x, p0f.y, p0f.z, p1f.x, p1f.y, p1f.z, p1b.x, p1b.y, p1b.z, p0b.x, p0b.y, p0b.z);
          sUv.push(
            perimAcc * 0.6 + uJitter, vJitter + 0.25,
            (perimAcc + segD) * 0.6 + uJitter, vJitter + 0.25,
            (perimAcc + segD) * 0.6 + uJitter, vJitter,
            perimAcc * 0.6 + uJitter, vJitter
          );
          sIdx.push(base, base + 1, base + 2, base, base + 2, base + 3);
          // M-18: Sheet-metal trim-cap flange screws along outer letter return lip
          if (ri === 0) {
            boltAcc += segD;
            if (boltAcc >= 0.48) {
              boltAcc = 0;
              bandBoltList.push({ pos: p0f.clone(), normal: nOut.clone(), scale: 0.72 });
            }
          }
          perimAcc += segD;
        }
        const geoS = new THREE.BufferGeometry();
        geoS.setAttribute('position', new THREE.Float32BufferAttribute(sPos, 3));
        geoS.setAttribute('uv', new THREE.Float32BufferAttribute(sUv, 2));
        geoS.setIndex(sIdx);
        geoS.computeVertexNormals();
        gBand.add(new THREE.Mesh(geoS, mats.letterBox));
        addTubePath(gBand, rimPts, 0.030, mats.letterEdge, true, 4, 1.0);
      }
    }

    function resampleLoop(rawPts, maxSeg = 0.09, minDist = 0.004) {
      const cleaned = [];
      for (let i = 0; i < rawPts.length; i++) {
        const p = rawPts[i];
        if (!cleaned.length) { cleaned.push(p); continue; }
        const prev = cleaned[cleaned.length - 1];
        if (Math.hypot(p[0] - prev[0], p[1] - prev[1]) >= minDist) cleaned.push(p);
      }
      if (cleaned.length > 1) {
        const first = cleaned[0], last = cleaned[cleaned.length - 1];
        if (Math.hypot(first[0] - last[0], first[1] - last[1]) < minDist) cleaned.pop();
      }
      const out = [];
      for (let i = 0; i < cleaned.length; i++) {
        const a = cleaned[i];
        const b = cleaned[(i + 1) % cleaned.length];
        const dist = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const steps = Math.max(1, Math.ceil(dist / maxSeg));
        for (let s = 0; s < steps; s++) {
          const u = s / steps;
          out.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]);
        }
      }
      return out;
    }

    for (const lpRaw of (glyph.neon_loops || [])) {
      if (lpRaw.length < 3) continue;
      const evenPts = resampleLoop(lpRaw.slice().reverse(), 0.09, 0.004);
      if (evenPts.length < 3) continue;
      const nPts = evenPts.map(([x, y]) => planePt(-x, y, rNeon));
      const insOffset = rNeon - rFront;
      addNeonTube(gBandNeon, nPts, 0.018, neonPair, true, 1.0, 1.6);
      // M-16: 1.5 m physical glass-tube segmentation & black blockout sleeves
      collectTubeSegmentation(nPts, 0.018, true, 1.5, bandSegList);
      let acc = 0;
      for (let i = 0; i < nPts.length; i++) {
        const pA = nPts[i], pB = nPts[(i + 1) % nPts.length];
        acc += pA.distanceTo(pB);
        if (acc >= 0.55) {
          acc = 0;
          bandInsList.push({ pos: pA.clone().addScaledVector(nOut, -insOffset), normal: nOut.clone(), height: insOffset });
        }
      }
      const p0 = nPts[0], p1 = nPts[1];
      bandBootList.push({ pos: p0, normal: nOut.clone(), tangent: p1.clone().sub(p0).normalize() });
    }
  }

  // [char, advanceWt, glyphWWt, heightScale, yOffset, neonPair]
  const layout = [
    ['森', 1.00, 1.00, 1.06,  0.00, letterWhite], ['永', 1.00, 1.00, 1.06,  0.00, letterWhite],
    ['ミ', 0.52, 0.52, 0.44,  0.88, letterWhite], ['ル', 0.52, 0.52, 0.44,  0.00, letterWhite], ['ク', 0.52, 0.52, 0.44, -0.88, letterWhite],
    ['キ', 1.02, 1.02, 1.04,  0.00, letterWhite], ['ャ', 0.84, 0.84, 0.86,  0.02, letterWhite], ['ラ', 0.96, 0.96, 1.04,  0.00, letterWhite],
    ['メ', 0.96, 0.96, 1.04,  0.00, letterWhite], ['ル', 0.96, 0.96, 1.04,  0.00, letterWhite],
    // ADR-001: 1953 back-side equatorial text is 「森永チョコレート」 (without 「ミルク」)
    ['森', 1.08, 1.06, 1.06,  0.00, letterYellow], ['永', 1.08, 1.06, 1.06,  0.00, letterYellow],
    ['チ', 1.04, 1.02, 1.04,  0.00, letterYellow], ['ョ', 0.88, 0.86, 0.86,  0.02, letterYellow], ['コ', 1.02, 1.00, 1.04,  0.00, letterYellow],
    ['レ', 1.02, 1.00, 1.04,  0.00, letterYellow], ['ー', 0.86, 0.88, 0.92,  0.00, letterYellow], ['ト', 1.00, 0.98, 1.04,  0.00, letterYellow],
  ];
  const totalW = layout.reduce((s, it) => s + it[1], 0);
  const circ = 2 * Math.PI * BAND_R;
  const slotScale = (circ * 0.97) / totalW;
  const gapRad = (circ * 0.03) / layout.length / BAND_R;

  // M-23: Per-character neon pairs enable authentic 1953 "文字書" (letter-by-letter write-on)
  const letterCharGroups = [];
  let frontOrder = 0;
  let backOrder = 0;
  let curTh = Math.PI * 0.96;
  let charIdx = 0;
  for (const [ch, advWt, gwWt, hSc, yOff, np] of layout) {
    const charW = gwWt * slotScale * 0.93;
    const charH = LETTER_H * hSc;
    const dTh = (advWt * slotScale) / BAND_R + gapRad;
    const thC = curTh - dTh * 0.5;
    const isFront = (np === letterWhite);
    const charPair = makeNeonMaterial(
      NEON_PALETTE.deepRed,
      isFront ? NEON_PALETTE.deepRed : NEON_PALETTE.yellow,
      0.5
    );
    // 昼の写真では面が無地に見えるため、消えた管の照り返しを抑える
    charPair.core.clearcoat = 0.25;
    charPair.core.envMapIntensity = 0.25;
    charPair.microVar = 0.96 + ((charIdx * 7) % 9) * 0.01;
    const orderIdx = isFront ? frontOrder++ : backOrder++;
    const faceMat = makeLetterFaceMaterial();
    letterCharGroups.push({ pair: charPair, faceMat, side: isFront ? 'front' : 'back', orderIdx });
    if (GLYPH_PATHS[ch]) {
      addCurvedChannelLetter(GLYPH_PATHS[ch], thC, charW, charH, charPair, faceMat, yOff, charIdx++);
      const caC = Math.cos(thC), saC = Math.sin(thC);
      addCylinderBetween(gBand, new THREE.Vector3(rCarrier * caC, yRailBot, rCarrier * saC), new THREE.Vector3(rCarrier * caC, yRailTop, rCarrier * saC), 0.028, 0.028, mats.steelDark, 6);
      for (const yrB of [yRailBot, yRailTop]) {
        addCylinderBetween(gBand, new THREE.Vector3(rCarrier * caC, yrB, rCarrier * saC), new THREE.Vector3((BAND_R - 0.21) * caC, yrB, (BAND_R - 0.21) * saC), 0.024, 0.024, mats.steelDark, 6);
      }
    }
    curTh -= dTh;
  }

  buildTubeBlockoutInstances(gBandHW, bandSegList, mats);

  return {
    gBandNeon, gBandHW, bandInsList, bandBoltList, bandBootList,
    letterWhite, letterYellow, letterCharGroups,
  };
}
