import {
  SPHERE_R, SPHERE_CY, BAND_R_1960S, BAND_H_1960S, LETTER_H_1960S, NEON_PALETTE,
} from '../constants.js';
import { addCylinderBetween, addTubePath } from '../core/geometry.js';

/**
 * Builds the 1960s-1983 equatorial rotating white-neon background drum band:
 * - Solid white-painted cylindrical drum with dark upper/lower overhang flanges & soffit
 * - 11 dense horizontal rings of cool-white neon tubing forming the luminous white ground
 * - Bold red 3D channel letters ("森永ミルクキャラメル" / "森永チョコレート") with red neon
 * - Two protruding white Morinaga Angel Mark emblem plaques with red neon outline & angel motif
 */
export function buildRotatingLetteringBand1960s(ctx, GLYPH_PATHS) {
  const {
    gBand1960s, mats, makeNeonMaterial, addNeonTube,
  } = ctx;

  const gBandNeon1960s = new THREE.Group();
  const gBandHW1960s = new THREE.Group();
  gBand1960s.add(gBandNeon1960s, gBandHW1960s);

  const R = BAND_R_1960S;       // 6.22 m
  const H = BAND_H_1960S;       // 2.38 m
  const halfH = H * 0.5;        // 1.19 m
  const yTrackTop = SPHERE_CY + SPHERE_R * Math.sin(THREE.MathUtils.degToRad(11.5));
  const yTrackBot = SPHERE_CY - SPHERE_R * Math.sin(THREE.MathUtils.degToRad(11.5));

  // Neon material pairs for the 1960s equatorial band
  const bandGroundWhite = makeNeonMaterial(NEON_PALETTE.coolWhite, NEON_PALETTE.coolWhite);
  const letterRed1960s = makeNeonMaterial(NEON_PALETTE.crimson, NEON_PALETTE.crimson);
  const angelRed1960s = makeNeonMaterial(NEON_PALETTE.crimson, NEON_PALETTE.crimson);
  bandGroundWhite.microVar = 1.0;
  letterRed1960s.microVar = 1.0;
  angelRed1960s.microVar = 1.0;

  // 1. Internal rotating carrier rails & radial struts linking to sphere tracks
  const rInnerDrum = R - 0.24;
  for (const yt of [yTrackTop, yTrackBot]) {
    const tPts = [];
    for (let i = 0; i < 64; i++) {
      const a = (i * Math.PI * 2) / 64;
      tPts.push(new THREE.Vector3((SPHERE_R + 0.08) * Math.cos(a), yt, (SPHERE_R + 0.08) * Math.sin(a)));
    }
    addTubePath(gBand1960s, tPts, 0.042, mats.steelDark, true, 8, 1.2);
  }
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI * 2) / 16;
    const ca = Math.cos(a), sa = Math.sin(a);
    for (const [yt, yr] of [[yTrackTop, SPHERE_CY + halfH - 0.16], [yTrackBot, SPHERE_CY - halfH + 0.16]]) {
      addCylinderBetween(
        gBand1960s,
        new THREE.Vector3((SPHERE_R + 0.08) * ca, yt, (SPHERE_R + 0.08) * sa),
        new THREE.Vector3(rInnerDrum * ca, yr, rInnerDrum * sa),
        0.040, 0.036, mats.steelDark, 6
      );
    }
  }

  // 2. Solid white cylindrical drum (background reflector behind the white neon ground)
  const drumOuter = new THREE.Mesh(
    new THREE.CylinderGeometry(R, R, H, 72, 1, true),
    mats.bandDrumWhite1960s
  );
  drumOuter.position.set(0, SPHERE_CY, 0);
  gBand1960s.add(drumOuter);

  const drumInner = new THREE.Mesh(
    new THREE.CylinderGeometry(rInnerDrum, rInnerDrum, H - 0.06, 48, 1, true),
    mats.bandFlangeDark1960s
  );
  drumInner.position.set(0, SPHERE_CY, 0);
  gBand1960s.add(drumInner);

  // Dark upper & lower overhang flanges (eaves / rim trim clearly visible in 1962 daylight photo)
  for (const sgn of [-1, 1]) {
    const yEdge = SPHERE_CY + sgn * (halfH + 0.035);
    const flange = new THREE.Mesh(
      new THREE.CylinderGeometry(R + 0.15, R + 0.15, 0.09, 72, 1, false),
      mats.bandFlangeDark1960s
    );
    flange.position.set(0, yEdge, 0);
    gBand1960s.add(flange);

    // Tapered soffit / cap closing gap between drum and pleated sphere
    const soffit = new THREE.Mesh(
      new THREE.CylinderGeometry(
        sgn > 0 ? SPHERE_R * 0.97 : R + 0.12,
        sgn > 0 ? R + 0.12 : SPHERE_R * 0.97,
        0.22, 64, 1, true
      ),
      mats.bandFlangeDark1960s
    );
    soffit.position.set(0, SPHERE_CY + sgn * (halfH + 0.11), 0);
    gBand1960s.add(soffit);
  }

  // Subtle vertical panel seam lines around the white drum (matching 24-bay sheet-metal joints)
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI * 2) / 24;
    const ca = Math.cos(a), sa = Math.sin(a);
    addCylinderBetween(
      gBand1960s,
      new THREE.Vector3((R + 0.006) * ca, SPHERE_CY - halfH, (R + 0.006) * sa),
      new THREE.Vector3((R + 0.006) * ca, SPHERE_CY + halfH, (R + 0.006) * sa),
      0.008, 0.008, mats.steelPainted, 4
    );
  }

  // 3. Dense 11-row horizontal white neon tubing wrapping the entire equatorial band ("地の白ネオン")
  const bandInsList1960s = [];
  const bandBootList1960s = [];
  const nWhiteRows = 11;
  const rWhiteNeon = R + 0.048;
  for (let row = 0; row < nWhiteRows; row++) {
    const u = row / (nWhiteRows - 1);
    const yRow = SPHERE_CY - 1.00 + u * 2.00;
    const pts = [];
    const segs = 72;
    for (let i = 0; i < segs; i++) {
      const a = (i * Math.PI * 2) / segs;
      pts.push(new THREE.Vector3(rWhiteNeon * Math.cos(a), yRow, rWhiteNeon * Math.sin(a)));
    }
    addNeonTube(gBandNeon1960s, pts, 0.020, bandGroundWhite, true, 1.0, 2.35);

    // Porcelain insulators supporting the horizontal white neon rows
    if (row % 2 === 0) {
      for (let i = 0; i < 36; i++) {
        const a = (i * Math.PI * 2) / 36;
        const nOut = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
        bandInsList1960s.push({
          pos: new THREE.Vector3(R * Math.cos(a), yRow, R * Math.sin(a)),
          normal: nOut,
          height: 0.048,
        });
      }
    }
  }

  // 4. Red 3D raised channel letters floating in front of the white neon ground
  function addRaisedRedLetter(glyph, thCenter, charW, charH, yOffset = 0) {
    const rBack = R + 0.075;
    const rFront = R + 0.195;
    const rRim = R + 0.218;
    const rNeon = R + 0.242;
    const cy = SPHERE_CY + yOffset;
    const nOut = new THREE.Vector3(Math.cos(thCenter), 0, Math.sin(thCenter));
    const tRight = new THREE.Vector3(-Math.sin(thCenter), 0, Math.cos(thCenter));
    const planePt = (xn, yn, rv) => new THREE.Vector3(
      nOut.x * rv + tRight.x * (xn * charW),
      cy + yn * charH,
      nOut.z * rv + tRight.z * (xn * charW)
    );

    // Standoff mounting pins anchoring the raised letter onto the white drum
    for (const [sx, sy] of [[-0.25, 0.28], [0.25, 0.28], [-0.25, -0.28], [0.25, -0.28]]) {
      addCylinderBetween(
        gBand1960s,
        planePt(sx, sy, R),
        planePt(sx, sy, rBack),
        0.016, 0.016, mats.steelDark, 5
      );
    }

    for (const sh of glyph.shapes) {
      const outer = sh.outer.slice().reverse().map(([x, y]) => [-x, y]);
      const holes = sh.holes.map((h) => h.slice().reverse().map(([x, y]) => [-x, y]));
      const contour = outer.map(([x, y]) => new THREE.Vector2(x, y));
      const holeVecs = holes.map((h) => h.map(([x, y]) => new THREE.Vector2(x, y)));
      const faces = THREE.ShapeUtils.triangulateShape(contour, holeVecs);

      const all2D = contour.concat(...holeVecs);
      const posF = [], posB = [], idxF = [], idxB = [];
      for (const v of all2D) {
        const pf = planePt(v.x, v.y, rFront);
        const pb = planePt(v.x, v.y, rBack);
        posF.push(pf.x, pf.y, pf.z);
        posB.push(pb.x, pb.y, pb.z);
      }
      for (const [a, b, c] of faces) {
        idxF.push(a, c, b);
        idxB.push(a, b, c);
      }
      const geoF = new THREE.BufferGeometry();
      geoF.setAttribute('position', new THREE.Float32BufferAttribute(posF, 3));
      geoF.setIndex(idxF);
      geoF.computeVertexNormals();
      gBand1960s.add(new THREE.Mesh(geoF, mats.letterFaceRed1960s));

      const geoB = new THREE.BufferGeometry();
      geoB.setAttribute('position', new THREE.Float32BufferAttribute(posB, 3));
      geoB.setIndex(idxB);
      geoB.computeVertexNormals();
      gBand1960s.add(new THREE.Mesh(geoB, mats.letterBoxRed1960s));

      const allRings = [outer, ...holes];
      for (const ring of allRings) {
        const sPos = [], sIdx = [], rimPts = [];
        for (let i = 0; i < ring.length; i++) {
          const [x0, y0] = ring[i];
          const [x1, y1] = ring[(i + 1) % ring.length];
          const p0f = planePt(x0, y0, rRim);
          const p1f = planePt(x1, y1, rRim);
          const p0b = planePt(x0, y0, rBack);
          const p1b = planePt(x1, y1, rBack);
          rimPts.push(p0f);
          const base = sPos.length / 3;
          sPos.push(p0f.x, p0f.y, p0f.z, p1f.x, p1f.y, p1f.z, p1b.x, p1b.y, p1b.z, p0b.x, p0b.y, p0b.z);
          sIdx.push(base, base + 1, base + 2, base, base + 2, base + 3);
        }
        const geoS = new THREE.BufferGeometry();
        geoS.setAttribute('position', new THREE.Float32BufferAttribute(sPos, 3));
        geoS.setIndex(sIdx);
        geoS.computeVertexNormals();
        gBand1960s.add(new THREE.Mesh(geoS, mats.letterBoxRed1960s));
        addTubePath(gBand1960s, rimPts, 0.015, mats.letterBoxRed1960s, true, 4, 1.0);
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
      addNeonTube(gBandNeon1960s, nPts, 0.022, letterRed1960s, true, 1.0, 2.0);
      let acc = 0;
      for (let i = 0; i < nPts.length; i++) {
        const pA = nPts[i], pB = nPts[(i + 1) % nPts.length];
        acc += pA.distanceTo(pB);
        if (acc >= 0.55) {
          acc = 0;
          bandInsList1960s.push({ pos: pA.clone().addScaledVector(nOut, -insOffset), normal: nOut.clone(), height: insOffset });
        }
      }
      const p0 = nPts[0], p1 = nPts[1];
      bandBootList1960s.push({ pos: p0, normal: nOut.clone(), tangent: p1.clone().sub(p0).normalize() });
    }
  }

  // 5. Morinaga Angel Mark Emblem Plaque (NEONミュージアム夜景クローズアップ準拠)
  // Protruding white shield/rounded-square plaque slightly taller at top edge, with red neon Angel silhouette
  function addAngelEmblem(thCenter, plaqueW) {
    const rBack = R + 0.07;
    const rFront = R + 0.21;
    const rNeon = R + 0.255;
    const plaqueH = H + 0.34; // protrudes ~0.17m above & below the white band edge
    const nOut = new THREE.Vector3(Math.cos(thCenter), 0, Math.sin(thCenter));
    const tRight = new THREE.Vector3(-Math.sin(thCenter), 0, Math.cos(thCenter));
    const pt = (u, v, rv) => new THREE.Vector3(
      nOut.x * rv + tRight.x * (u * plaqueW * 0.5),
      SPHERE_CY + v * plaqueH * 0.5,
      nOut.z * rv + tRight.z * (u * plaqueW * 0.5)
    );

    // Backing box (shield / chamfered plaque)
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(plaqueW, plaqueH, rFront - rBack),
      mats.angelPlateWhite1960s
    );
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), nOut);
    box.position.copy(nOut).multiplyScalar((rFront + rBack) * 0.5).setY(SPHERE_CY);
    box.quaternion.copy(q);
    gBand1960s.add(box);

    // Red outer emblem border frame (crisp rounded-corner rectangle)
    const framePts = [
      pt(-0.76, -0.86, rNeon), pt(0.76, -0.86, rNeon),
      pt(0.86, -0.76, rNeon),  pt(0.86, 0.76, rNeon),
      pt(0.76, 0.86, rNeon),   pt(-0.76, 0.86, rNeon),
      pt(-0.86, 0.76, rNeon),  pt(-0.86, -0.76, rNeon),
    ];
    addNeonTube(gBandNeon1960s, framePts, 0.018, angelRed1960s, true, 1.0, 1.9);

    // Stylized Morinaga Angel (head halo, spread wings sweeping up-left/up-right, lower body)
    const wingsPts = [
      pt(-0.68, 0.45, rNeon), pt(-0.46, 0.56, rNeon), pt(-0.18, 0.24, rNeon),
      pt(0.00, 0.14, rNeon),
      pt(0.18, 0.24, rNeon), pt(0.46, 0.56, rNeon), pt(0.68, 0.45, rNeon),
      pt(0.50, 0.02, rNeon), pt(0.16, -0.18, rNeon), pt(0.00, -0.58, rNeon),
      pt(-0.16, -0.18, rNeon), pt(-0.50, 0.02, rNeon),
    ];
    addNeonTube(gBandNeon1960s, wingsPts, 0.018, angelRed1960s, true, 1.2, 1.9);

    // Angel head circle
    const headPts = [];
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI * 2) / 12;
      headPts.push(pt(0.16 * Math.cos(a), 0.38 + 0.13 * Math.sin(a), rNeon));
    }
    addNeonTube(gBandNeon1960s, headPts, 0.016, angelRed1960s, true, 1.0, 1.9);
  }

  // 6. Authentic 1960s-1983 Equatorial Layout:
  // Front half: "森永ミルクキャラメル" (with diagonal stepped ミ/ル/ク per 1962 daylight photo)
  // Separator: Angel Mark
  // Back half: "森永チョコレート" (7 bold chars per 1962 daylight & 1971 night photos)
  // Separator: Angel Mark
  // [char, advanceWt, glyphWWt, heightScale, yOffset]
  const layout1960s = [
    ['ANGEL', 1.15, 0.92, 1.00, 0.00],
    ['森', 1.04, 1.04, 1.04, 0.00], ['永', 1.04, 1.04, 1.04, 0.00],
    ['ミ', 0.46, 0.56, 0.46, 0.46], ['ル', 0.46, 0.56, 0.46, 0.00], ['ク', 0.46, 0.56, 0.46, -0.46],
    ['キ', 1.04, 1.04, 1.02, 0.00], ['ャ', 0.86, 0.86, 0.86, 0.02], ['ラ', 0.98, 0.98, 1.02, 0.00],
    ['メ', 0.98, 0.98, 1.02, 0.00], ['ル', 0.98, 0.98, 1.02, 0.00],
    ['ANGEL', 1.15, 0.92, 1.00, 0.00],
    ['森', 1.12, 1.10, 1.04, 0.00], ['永', 1.12, 1.10, 1.04, 0.00],
    ['チ', 1.08, 1.06, 1.02, 0.00], ['ョ', 0.92, 0.90, 0.88, 0.02], ['コ', 1.06, 1.04, 1.02, 0.00],
    ['レ', 1.06, 1.04, 1.02, 0.00], ['ー', 0.88, 0.90, 0.90, 0.00], ['ト', 1.04, 1.02, 1.02, 0.00],
  ];

  const totalW = layout1960s.reduce((s, it) => s + it[1], 0);
  const circ = 2 * Math.PI * (R + 0.19);
  const slotScale = (circ * 0.94) / totalW;
  const gapRad = (circ * 0.06) / layout1960s.length / (R + 0.19);

  // Align initial angle so "森永チョコレート" or "森永ミルクキャラメル" faces front camera cleanly
  let curTh = Math.PI * 1.02;
  for (const [ch, advWt, gwWt, hSc, yOff] of layout1960s) {
    const charW = gwWt * slotScale * 0.92;
    const charH = LETTER_H_1960S * hSc;
    const dTh = (advWt * slotScale) / (R + 0.19) + gapRad;
    const thC = curTh - dTh * 0.5;
    if (ch === 'ANGEL') {
      addAngelEmblem(thC, charW * 1.05);
    } else if (GLYPH_PATHS[ch]) {
      addRaisedRedLetter(GLYPH_PATHS[ch], thC, charW, charH, yOff);
    }
    curTh -= dTh;
  }

  return {
    gBandNeon1960s,
    gBandHW1960s,
    bandInsList1960s,
    bandBootList1960s,
    bandGroundWhite,
    letterRed1960s,
    angelRed1960s,
  };
}
