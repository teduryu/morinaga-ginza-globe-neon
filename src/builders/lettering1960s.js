import {
  SPHERE_R, SPHERE_CY, BAND_R_1960S, BAND_H_1960S, LETTER_H_1960S, NEON_PALETTE,
} from '../constants.js';
import { addCylinderBetween, addTubePath, collectTubeSegmentation, buildTubeBlockoutInstances } from '../core/geometry.js';

/**
 * Generates a crisp 1024x1024 procedural texture of the authentic 6th-generation
 * Morinaga Angel Mark (used 1951–1986, spanning the entire 1953–1983 lifespan of
 * the Ginza Morinaga Globe Neon):
 * - Bold crimson circular outer ring on a luminous white acrylic signboard
 * - Downward-diving cherub with plump torso, bent baby legs & angled bare feet
 * - Wide symmetric layered feathered wings (8 scalloped flight feathers per wing)
 * - Curly-haired cherub head & gentle face looking slightly downward
 * - Chubby arms gripping the bold serif "TM" monogram (Taichiro Morinaga) at bottom
 */
function buildSixthGenAngelTexture() {
  const size = 1024;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');

  const RED = '#d40a14';
  const RED_DARK = '#b80610';
  const WHITE = '#fafaf7';

  // 1. Luminous white acrylic signboard background with subtle edge bevel shading
  ctx.fillStyle = WHITE;
  ctx.fillRect(0, 0, size, size);

  // M-15: Subtle horizontal fluorescent-tube internal backlight banding (6 tubes behind acrylic diffuser)
  const tubeCount = 6;
  for (let t = 0; t < tubeCount; t++) {
    const ty = ((t + 0.5) / tubeCount) * size;
    const bandH = size / tubeCount;
    const tGrad = ctx.createLinearGradient(0, ty - bandH * 0.55, 0, ty + bandH * 0.55);
    tGrad.addColorStop(0.0, 'rgba(195,210,224,0.11)');
    tGrad.addColorStop(0.5, 'rgba(255,255,248,0.08)');
    tGrad.addColorStop(1.0, 'rgba(195,210,224,0.11)');
    ctx.fillStyle = tGrad;
    ctx.fillRect(0, ty - bandH * 0.55, size, bandH * 1.1);
  }

  const bgGrad = ctx.createRadialGradient(512, 512, 120, 512, 512, 560);
  bgGrad.addColorStop(0.0, 'rgba(255,255,255,0.0)');
  bgGrad.addColorStop(0.76, 'rgba(220,232,242,0.09)');
  bgGrad.addColorStop(1.0, 'rgba(162,178,194,0.28)');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, size, size);

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 2. Outer crimson circular ring (signature framing of the 1951–1986 6th-gen Angel Mark)
  ctx.beginPath();
  ctx.arc(512, 512, 434, 0, Math.PI * 2);
  ctx.lineWidth = 26;
  ctx.strokeStyle = RED;
  ctx.stroke();

  // Helper to draw one detailed feathered wing (right side; mirrored for left side)
  function drawFeatheredWing(mirrorSign) {
    ctx.save();
    ctx.translate(512, 512);
    ctx.scale(mirrorSign, 1);

    // Outer wing silhouette with 8 gracefully rounded scalloped flight feathers
    ctx.beginPath();
    ctx.moveTo(64, -46);
    // Upper sweep rising gently toward wingtip
    ctx.bezierCurveTo(152, -56, 250, -82, 348, -118);
    ctx.quadraticCurveTo(376, -126, 380, -106);
    // 8 scalloped primary & secondary flight feather tips [cx, cy, ex, ey]
    const scallops = [
      [372, -76, 346, -66],
      [348, -36, 318, -28],
      [318,  -2, 286,   6],
      [284,  30, 252,  36],
      [248,  58, 214,  60],
      [208,  78, 174,  76],
      [164,  90, 132,  84],
      [116,  92,  86,  78],
    ];
    for (const [cx1, cy1, ex, ey] of scallops) {
      ctx.quadraticCurveTo(cx1, cy1, ex, ey);
    }
    ctx.quadraticCurveTo(70, 64, 60, 32);
    ctx.closePath();

    ctx.fillStyle = WHITE;
    ctx.fill();
    ctx.lineWidth = 10.5;
    ctx.strokeStyle = RED;
    ctx.stroke();

    // Inner flight feather vane lines radiating from upper covert arc to each scallop notch
    const featherRoots = [
      [268, -74, 346, -66],
      [240, -60, 318, -28],
      [210, -48, 286,   6],
      [182, -34, 252,  36],
      [156, -20, 214,  60],
      [130,  -6, 174,  76],
      [106,   8, 132,  84],
    ];
    ctx.lineWidth = 7.5;
    ctx.strokeStyle = RED;
    for (const [rx, ry, tx, ty] of featherRoots) {
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.quadraticCurveTo((rx + tx) * 0.52, (ry + ty) * 0.52 - 6, tx, ty);
      ctx.stroke();
    }

    // Upper covert feather tier (2 scalloped rows near the shoulder)
    ctx.beginPath();
    ctx.moveTo(78, -20);
    ctx.quadraticCurveTo(156, -30, 278, -78);
    ctx.lineWidth = 8.5;
    ctx.strokeStyle = RED;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(86, 12);
    ctx.quadraticCurveTo(150, 2, 234, -40);
    ctx.lineWidth = 6.5;
    ctx.strokeStyle = RED;
    ctx.stroke();

    // Fine covert scallops
    for (let k = 0; k < 5; k++) {
      const u = k / 4;
      const sx = 98 + u * 136;
      const sy = -18 - u * 44;
      ctx.beginPath();
      ctx.arc(sx, sy, 13, 0.25, Math.PI * 0.85);
      ctx.lineWidth = 5.5;
      ctx.strokeStyle = RED;
      ctx.stroke();
    }

    ctx.restore();
  }

  // Draw left & right feathered wings first (behind cherub body & head)
  drawFeatheredWing(-1);
  drawFeatheredWing(1);

  // 3. Cherub's raised plump body & bent baby legs/feet (exact 1951–1986 6th-gen pose)
  ctx.save();
  ctx.translate(512, 512);

  // Right leg (behind left leg, raised higher with cute curved foot pointing slightly up-left)
  ctx.beginPath();
  ctx.moveTo(-2, -195);
  ctx.bezierCurveTo(-18, -242, -12, -296, 8, -326);
  // Ankle & cute little bare foot with heel + arch + toes
  ctx.quadraticCurveTo(18, -346, 46, -346);
  ctx.quadraticCurveTo(68, -346, 68, -326);
  ctx.quadraticCurveTo(68, -304, 46, -294);
  ctx.bezierCurveTo(54, -264, 58, -228, 48, -192);
  ctx.closePath();
  ctx.fillStyle = WHITE;
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = RED;
  ctx.stroke();

  // Left bent baby leg (kicked out-left at the knee with little sole/foot tucked inward)
  ctx.beginPath();
  ctx.moveTo(-66, -184);
  ctx.bezierCurveTo(-108, -214, -112, -266, -78, -292);
  // Little bare foot sole turned slightly inward
  ctx.quadraticCurveTo(-56, -310, -32, -296);
  ctx.quadraticCurveTo(-14, -284, -20, -262);
  ctx.quadraticCurveTo(-26, -244, -46, -238);
  ctx.quadraticCurveTo(-36, -214, -10, -196);
  ctx.closePath();
  ctx.fillStyle = WHITE;
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = RED;
  ctx.stroke();

  // Delicate toe markings on both bare baby feet
  ctx.lineWidth = 5.5;
  ctx.strokeStyle = RED;
  for (const [fx, fy, dx, dy] of [
    [54, -342, 10, -4], [58, -332, 10, 0], [56, -322, 9, 4],
    [-46, -296, 6, -9], [-36, -292, 8, -7], [-28, -284, 8, -4],
  ]) {
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(fx + dx, fy + dy);
    ctx.stroke();
  }

  // Plump rounded baby torso & buttocks curving smoothly above the wings
  ctx.beginPath();
  ctx.moveTo(-78, -42);
  ctx.bezierCurveTo(-116, -92, -108, -168, -64, -196);
  ctx.bezierCurveTo(-34, -214, 42, -212, 72, -190);
  ctx.bezierCurveTo(114, -158, 112, -88, 76, -42);
  ctx.closePath();
  ctx.fillStyle = WHITE;
  ctx.fill();
  ctx.lineWidth = 11;
  ctx.strokeStyle = RED;
  ctx.stroke();

  // Subtle baby hip/buttock contour curve
  ctx.beginPath();
  ctx.moveTo(-22, -166);
  ctx.quadraticCurveTo(4, -152, 26, -168);
  ctx.lineWidth = 7.5;
  ctx.strokeStyle = RED;
  ctx.stroke();

  // 4. Chubby arms curving down to clasp the "TM" monogram crossbar
  for (const sgn of [-1, 1]) {
    ctx.save();
    ctx.scale(sgn, 1);
    ctx.beginPath();
    ctx.moveTo(76, 46);
    ctx.bezierCurveTo(132, 66, 138, 138, 92, 178);
    ctx.bezierCurveTo(72, 194, 46, 190, 44, 168);
    ctx.bezierCurveTo(42, 148, 66, 144, 72, 120);
    ctx.bezierCurveTo(78, 96, 62, 82, 46, 76);
    ctx.closePath();
    ctx.fillStyle = WHITE;
    ctx.fill();
    ctx.lineWidth = 10.5;
    ctx.strokeStyle = RED;
    ctx.stroke();
    ctx.restore();
  }

  // 5. Bold Serif "TM" Monogram (Taichiro Morinaga initials) grasped by the cherub
  function traceTPath() {
    ctx.beginPath();
    ctx.moveTo(-98, 146);
    ctx.lineTo(98, 146);
    ctx.lineTo(98, 184);
    ctx.lineTo(22, 184);
    ctx.lineTo(22, 286);
    ctx.lineTo(-22, 286);
    ctx.lineTo(-22, 184);
    ctx.lineTo(-98, 184);
    ctx.closePath();
  }

  function traceMPath() {
    ctx.beginPath();
    ctx.moveTo(-144, 196);
    ctx.lineTo(-70, 196);
    ctx.lineTo(0, 290);
    ctx.lineTo(70, 196);
    ctx.lineTo(144, 196);
    ctx.lineTo(144, 224);
    ctx.lineTo(122, 224);
    ctx.lineTo(122, 332);
    ctx.lineTo(148, 332);
    ctx.lineTo(148, 362);
    ctx.lineTo(62, 362);
    ctx.lineTo(62, 332);
    ctx.lineTo(84, 332);
    ctx.lineTo(84, 250);
    ctx.lineTo(0, 354);
    ctx.lineTo(-84, 250);
    ctx.lineTo(-84, 332);
    ctx.lineTo(-62, 332);
    ctx.lineTo(-62, 362);
    ctx.lineTo(-148, 362);
    ctx.lineTo(-148, 332);
    ctx.lineTo(-122, 332);
    ctx.lineTo(-122, 224);
    ctx.lineTo(-144, 224);
    ctx.closePath();
  }

  // Clean filled bold serif M & T with crisp white separation halo
  traceMPath();
  ctx.lineWidth = 10;
  ctx.strokeStyle = WHITE;
  ctx.stroke();
  ctx.fillStyle = RED_DARK;
  ctx.fill();

  traceTPath();
  ctx.lineWidth = 10;
  ctx.strokeStyle = WHITE;
  ctx.stroke();
  ctx.fillStyle = RED;
  ctx.fill();

  // Re-draw little hands gripping over the top edge of T crossbar
  for (const sgn of [-1, 1]) {
    ctx.save();
    ctx.scale(sgn, 1);
    ctx.beginPath();
    ctx.ellipse(66, 162, 26, 18, 0.25, 0, Math.PI * 2);
    ctx.fillStyle = WHITE;
    ctx.fill();
    ctx.lineWidth = 9;
    ctx.strokeStyle = RED;
    ctx.stroke();
    ctx.restore();
  }

  // 6. Cherub's Head, Curly Hair & Gentle Face (center)
  ctx.beginPath();
  ctx.ellipse(0, 24, 96, 90, 0, 0, Math.PI * 2);
  ctx.fillStyle = WHITE;
  ctx.fill();
  ctx.lineWidth = 11.5;
  ctx.strokeStyle = RED;
  ctx.stroke();

  const curls = [
    [-76, -12, 24], [-52, -46, 28], [-16, -64, 30],
    [22, -64, 30],  [56, -44, 27],  [78, -10, 23],
  ];
  for (const [hx, hy, hr] of curls) {
    ctx.beginPath();
    ctx.arc(hx, hy, hr, 0, Math.PI * 2);
    ctx.fillStyle = WHITE;
    ctx.fill();
    ctx.lineWidth = 8.5;
    ctx.strokeStyle = RED;
    ctx.stroke();
  }
  ctx.lineWidth = 6.5;
  ctx.strokeStyle = RED;
  for (const [sx, sy, r] of [[-46, -44, 12], [-8, -58, 13], [28, -56, 13], [56, -38, 11]]) {
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0.3, Math.PI * 1.45);
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.ellipse(0, 34, 80, 72, 0, 0, Math.PI * 2);
  ctx.fillStyle = WHITE;
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-74, 8);
  ctx.quadraticCurveTo(-48, -24, -18, -12);
  ctx.quadraticCurveTo(0, -28, 20, -12);
  ctx.quadraticCurveTo(50, -24, 74, 8);
  ctx.lineWidth = 7.5;
  ctx.strokeStyle = RED;
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(0, 24, 96, 90, 0, 0.12 * Math.PI, 0.88 * Math.PI);
  ctx.lineWidth = 11;
  ctx.strokeStyle = RED;
  ctx.stroke();

  for (const sgn of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(sgn * 18, 22);
    ctx.quadraticCurveTo(sgn * 38, 10, sgn * 56, 22);
    ctx.lineWidth = 6.5;
    ctx.strokeStyle = RED;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(sgn * 18, 42);
    ctx.quadraticCurveTo(sgn * 36, 54, sgn * 54, 40);
    ctx.lineWidth = 7.5;
    ctx.strokeStyle = RED;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(sgn * 36, 46, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = RED;
    ctx.fill();
  }

  ctx.beginPath();
  ctx.arc(0, 64, 7, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.lineWidth = 6.5;
  ctx.strokeStyle = RED;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-18, 84);
  ctx.quadraticCurveTo(0, 96, 18, 84);
  ctx.lineWidth = 7;
  ctx.strokeStyle = RED;
  ctx.stroke();

  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds a smoothly curved cylindrical shield/plaque mesh conforming to the
 * equatorial drum curvature, with outward-facing front UVs (left-to-right).
 */
function buildCurvedPlaqueMeshes(thCenter, halfAngle, plaqueH, rBack, rFront, frontMat, sideMat, bezelMat, gasketMat, boltList) {
  const group = new THREE.Group();
  const segU = 20;
  const segV = 12;
  const yBot = SPHERE_CY - plaqueH * 0.5;

  const posF = [];
  const uvF = [];
  const idxF = [];
  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    const y = yBot + v * plaqueH;
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const th = thCenter + halfAngle - u * (halfAngle * 2);
      posF.push(rFront * Math.cos(th), y, rFront * Math.sin(th));
      uvF.push(u, v);
    }
  }
  const stride = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const i00 = iv * stride + iu;
      const i10 = i00 + 1;
      const i01 = i00 + stride;
      const i11 = i01 + 1;
      idxF.push(i00, i10, i11, i00, i11, i01);
    }
  }
  const geoF = new THREE.BufferGeometry();
  geoF.setAttribute('position', new THREE.Float32BufferAttribute(posF, 3));
  geoF.setAttribute('uv', new THREE.Float32BufferAttribute(uvF, 2));
  geoF.setIndex(idxF);
  geoF.computeVertexNormals();
  group.add(new THREE.Mesh(geoF, frontMat));

  const posS = [];
  const idxS = [];
  function pushQuad(a, b, c, d) {
    const base = posS.length / 3;
    posS.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, d.x, d.y, d.z);
    idxS.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const cylPt = (r, th, y) => new THREE.Vector3(r * Math.cos(th), y, r * Math.sin(th));

  for (let iu = 0; iu < segU; iu++) {
    const th0 = thCenter + halfAngle - (iu / segU) * (halfAngle * 2);
    const th1 = thCenter + halfAngle - ((iu + 1) / segU) * (halfAngle * 2);
    const yTop = yBot + plaqueH;
    pushQuad(cylPt(rFront, th0, yTop), cylPt(rFront, th1, yTop), cylPt(rBack, th1, yTop), cylPt(rBack, th0, yTop));
    pushQuad(cylPt(rBack, th0, yBot), cylPt(rBack, th1, yBot), cylPt(rFront, th1, yBot), cylPt(rFront, th0, yBot));
  }
  const thLeft = thCenter + halfAngle;
  const thRight = thCenter - halfAngle;
  for (let iv = 0; iv < segV; iv++) {
    const y0 = yBot + (iv / segV) * plaqueH;
    const y1 = yBot + ((iv + 1) / segV) * plaqueH;
    pushQuad(cylPt(rBack, thLeft, y0), cylPt(rFront, thLeft, y0), cylPt(rFront, thLeft, y1), cylPt(rBack, thLeft, y1));
    pushQuad(cylPt(rFront, thRight, y0), cylPt(rBack, thRight, y0), cylPt(rBack, thRight, y1), cylPt(rFront, thRight, y1));
  }
  const geoS = new THREE.BufferGeometry();
  geoS.setAttribute('position', new THREE.Float32BufferAttribute(posS, 3));
  geoS.setIndex(idxS);
  geoS.computeVertexNormals();
  group.add(new THREE.Mesh(geoS, sideMat));

  // M-15: 3D curved perimeter metallic bezel frame & inner rubber weather-gasket
  if (bezelMat && gasketMat) {
    const rBezel = rFront + 0.024;
    const rGasket = rFront + 0.012;
    const bH = 0.072; // bezel border height (m)
    const bAng = bH / rFront; // bezel border angular width (rad)
    const gH = 0.018;
    const gAng = gH / rFront;
    const yTop = yBot + plaqueH;

    const addCurvedStrip = (mat, thA, thB, yA, yB, rIn, rOut, uSteps, vSteps) => {
      const p = [], idx = [];
      const pushQ = (a, b, c, d) => {
        const base = p.length / 3;
        p.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, d.x, d.y, d.z);
        idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      };
      for (let iu = 0; iu < uSteps; iu++) {
        const t0 = thA + (thB - thA) * (iu / uSteps);
        const t1 = thA + (thB - thA) * ((iu + 1) / uSteps);
        for (let iv = 0; iv < vSteps; iv++) {
          const ya0 = yA + (yB - yA) * (iv / vSteps);
          const ya1 = yA + (yB - yA) * ((iv + 1) / vSteps);
          // Front face
          pushQ(cylPt(rOut, t0, ya0), cylPt(rOut, t1, ya0), cylPt(rOut, t1, ya1), cylPt(rOut, t0, ya1));
        }
        // Top & bottom return edges
        pushQ(cylPt(rOut, t0, yB), cylPt(rOut, t1, yB), cylPt(rIn, t1, yB), cylPt(rIn, t0, yB));
        pushQ(cylPt(rIn, t0, yA), cylPt(rIn, t1, yA), cylPt(rOut, t1, yA), cylPt(rOut, t0, yA));
      }
      // Left & right return edges
      for (let iv = 0; iv < vSteps; iv++) {
        const ya0 = yA + (yB - yA) * (iv / vSteps);
        const ya1 = yA + (yB - yA) * ((iv + 1) / vSteps);
        pushQ(cylPt(rIn, thA, ya0), cylPt(rOut, thA, ya0), cylPt(rOut, thA, ya1), cylPt(rIn, thA, ya1));
        pushQ(cylPt(rOut, thB, ya0), cylPt(rIn, thB, ya0), cylPt(rIn, thB, ya1), cylPt(rOut, thB, ya1));
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      group.add(new THREE.Mesh(g, mat));
    };

    const thL = thCenter + halfAngle;
    const thR = thCenter - halfAngle;
    // Outer metallic bezel (top, bottom, left, right)
    addCurvedStrip(bezelMat, thL, thR, yTop - bH, yTop + 0.014, rFront, rBezel, segU, 1);
    addCurvedStrip(bezelMat, thL, thR, yBot - 0.014, yBot + bH, rFront, rBezel, segU, 1);
    addCurvedStrip(bezelMat, thL + 0.003, thL - bAng, yBot + bH, yTop - bH, rFront, rBezel, 2, segV);
    addCurvedStrip(bezelMat, thR + bAng, thR - 0.003, yBot + bH, yTop - bH, rFront, rBezel, 2, segV);

    // Inner dark weather-gasket lip tucked along the bezel inside edge
    addCurvedStrip(gasketMat, thL - bAng, thR + bAng, yTop - bH - gH, yTop - bH, rFront, rGasket, segU, 1);
    addCurvedStrip(gasketMat, thL - bAng, thR + bAng, yBot + bH, yBot + bH + gH, rFront, rGasket, segU, 1);
    addCurvedStrip(gasketMat, thL - bAng, thL - bAng - gAng, yBot + bH + gH, yTop - bH - gH, rFront, rGasket, 1, segV);
    addCurvedStrip(gasketMat, thR + bAng + gAng, thR + bAng, yBot + bH + gH, yTop - bH - gH, rFront, rGasket, 1, segV);

    // Perimeter bezel mounting bolts
    if (boltList) {
      const pushBolt = (th, y) => {
        boltList.push({
          pos: new THREE.Vector3(rBezel * Math.cos(th), y, rBezel * Math.sin(th)),
          normal: new THREE.Vector3(Math.cos(th), 0, Math.sin(th)),
          scale: 0.95,
        });
      };
      const nTop = 7;
      for (let i = 0; i < nTop; i++) {
        const th = thL - bAng * 0.5 - (i / (nTop - 1)) * (halfAngle * 2 - bAng);
        pushBolt(th, yTop - bH * 0.45);
        pushBolt(th, yBot + bH * 0.45);
      }
      const nSide = 6;
      for (let i = 1; i < nSide - 1; i++) {
        const y = yBot + bH * 0.45 + (i / (nSide - 1)) * (plaqueH - bH * 0.9);
        pushBolt(thL - bAng * 0.45, y);
        pushBolt(thR + bAng * 0.45, y);
      }
    }
  }

  return group;
}

/**
 * Builds the 1960s-1983 equatorial white-neon background drum band:
 * - Solid white-painted cylindrical drum with dark upper/lower overhang flanges & soffit
 * - 11 dense horizontal rings of cool-white neon tubing forming the luminous white ground
 * - Upper & lower crimson-rose rim neon trim rings (verified in 1966 8mm color footage)
 * - Bold red 3D channel letters ("森永ミルクキャラメル" / "森永チョコレート") with red neon
 * - Two curved protruding white plaques bearing the high-fidelity 1951–1986 6th-gen
 *   Morinaga Angel Mark (cherub + feathered wings + TM monogram) with 3D circular red neon ring
 */
export function buildRotatingLetteringBand1960s(ctx, GLYPH_PATHS) {
  const {
    gBand1960s, mats, makeNeonMaterial, addNeonTube,
  } = ctx;

  const gBandNeon1960s = new THREE.Group();
  const gBandWhiteRows1960s = new THREE.Group();
  const gBandDetail1960s = new THREE.Group();
  const gBandHW1960s = new THREE.Group();
  gBandNeon1960s.add(gBandWhiteRows1960s);
  gBand1960s.add(gBandNeon1960s, gBandDetail1960s, gBandHW1960s);

  const R = BAND_R_1960S;       // 6.92 m (ADR-001)
  const H = BAND_H_1960S;       // 2.38 m
  const halfH = H * 0.5;        // 1.19 m
  const yTrackTop = SPHERE_CY + SPHERE_R * Math.sin(THREE.MathUtils.degToRad(11.5));
  const yTrackBot = SPHERE_CY - SPHERE_R * Math.sin(THREE.MathUtils.degToRad(11.5));

  const bandGroundWhite = makeNeonMaterial(NEON_PALETTE.coolWhite, NEON_PALETTE.coolWhite);
  const bandRimRed1960s = makeNeonMaterial(NEON_PALETTE.rosePink, NEON_PALETTE.crimson);
  const letterRed1960s = makeNeonMaterial(NEON_PALETTE.crimson, NEON_PALETTE.crimson);
  const angelRed1960s = makeNeonMaterial(NEON_PALETTE.crimson, NEON_PALETTE.crimson);
  bandGroundWhite.microVar = 1.0;
  bandRimRed1960s.microVar = 1.0;
  letterRed1960s.microVar = 1.0;
  angelRed1960s.microVar = 1.0;

  const angelTex = buildSixthGenAngelTexture();
  const angelFaceMat1960s = new THREE.MeshStandardMaterial({
    map: angelTex,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: angelTex,
    emissiveIntensity: 0.92,
    roughness: 0.34,
    metalness: 0.04,
    envMapIntensity: 0.18,
  });

  // 1. Internal carrier rails & radial struts linking to sphere tracks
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

  // 2. Solid white cylindrical drum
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

  // Dark upper & lower overhang flanges
  for (const sgn of [-1, 1]) {
    const yEdge = SPHERE_CY + sgn * (halfH + 0.035);
    // Annular overhang flange (open center so interior slip-ring & ring gear remain visible)
    const flangeOuter = new THREE.Mesh(
      new THREE.CylinderGeometry(R + 0.15, R + 0.15, 0.09, 72, 1, true),
      mats.bandFlangeDark1960s
    );
    flangeOuter.position.set(0, yEdge, 0);
    gBand1960s.add(flangeOuter);
    for (const dy of [-0.045, 0.045]) {
      const capRing = new THREE.Mesh(
        new THREE.RingGeometry(rInnerDrum, R + 0.15, 72),
        mats.bandFlangeDark1960s
      );
      capRing.rotation.x = dy > 0 ? -Math.PI / 2 : Math.PI / 2;
      capRing.position.set(0, yEdge + dy, 0);
      gBand1960s.add(capRing);
    }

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

  // Subtle vertical panel seam lines around the white drum
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI * 2) / 24;
    const ca = Math.cos(a), sa = Math.sin(a);
    addCylinderBetween(
      gBandDetail1960s,
      new THREE.Vector3((R + 0.014) * ca, SPHERE_CY - halfH, (R + 0.014) * sa),
      new THREE.Vector3((R + 0.014) * ca, SPHERE_CY + halfH, (R + 0.014) * sa),
      0.008, 0.008, mats.steelPainted, 4
    );
  }

  // 3. Dense 11-row horizontal white neon tubing wrapping the equatorial band ("地の白ネオン")
  const bandInsList1960s = [];
  const bandBoltList1960s = [];
  const bandBootList1960s = [];
  const bandSegList1960s = [];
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
    addNeonTube(gBandWhiteRows1960s, pts, 0.020, bandGroundWhite, true, 1.0, 2.35);
    // M-16: 1.5 m glass tube breaks + black blockout sleeves on equatorial white rows
    collectTubeSegmentation(pts, 0.020, true, 1.65, bandSegList1960s);

    // M-14: Insulators on all 11 white neon rows (staggered pitch on odd rows)
    const nIns = 36;
    const phaseShift = (row % 2 === 1) ? (Math.PI / nIns) : 0;
    for (let i = 0; i < nIns; i++) {
      const a = (i * Math.PI * 2) / nIns + phaseShift;
      const nOut = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
      bandInsList1960s.push({
        pos: new THREE.Vector3(R * Math.cos(a), yRow, R * Math.sin(a)),
        normal: nOut,
        height: 0.048,
      });
    }
    // M-14: Paired electrode boots along segmented white neon rings (12 pairs/row, staggered)
    const nBoots = 12;
    const bootShift = (row % 3) * ((Math.PI * 2) / (nBoots * 3));
    for (let i = 0; i < nBoots; i++) {
      const a = (i * Math.PI * 2) / nBoots + bootShift;
      const ca = Math.cos(a), sa = Math.sin(a);
      bandBootList1960s.push({
        pos: new THREE.Vector3(rWhiteNeon * ca, yRow, rWhiteNeon * sa),
        normal: new THREE.Vector3(ca, 0, sa),
        tangent: new THREE.Vector3(-sa, 0, ca),
      });
    }
  }

  // Upper & lower crimson-rose trim neon rings framing the equatorial band (1966 8mm footage)
  for (const sgn of [-1, 1]) {
    const yTrim = SPHERE_CY + sgn * (halfH - 0.055);
    const rTrim = R + 0.148;
    const pts = [];
    for (let i = 0; i < 72; i++) {
      const a = (i * Math.PI * 2) / 72;
      pts.push(new THREE.Vector3(rTrim * Math.cos(a), yTrim, rTrim * Math.sin(a)));
    }
    addNeonTube(gBandNeon1960s, pts, 0.024, bandRimRed1960s, true, 1.0, 2.35);
    collectTubeSegmentation(pts, 0.024, true, 1.65, bandSegList1960s);

    // M-14: Standoff insulators & electrode boots on upper/lower rose-pink rim rings
    for (let i = 0; i < 36; i++) {
      const a = (i * Math.PI * 2) / 36;
      const ca = Math.cos(a), sa = Math.sin(a);
      bandInsList1960s.push({
        pos: new THREE.Vector3(R * ca, yTrim, R * sa),
        normal: new THREE.Vector3(ca, 0, sa),
        height: rTrim - R,
      });
    }
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI * 2) / 12 + (sgn > 0 ? 0.12 : -0.12);
      const ca = Math.cos(a), sa = Math.sin(a);
      bandBootList1960s.push({
        pos: new THREE.Vector3(rTrim * ca, yTrim, rTrim * sa),
        normal: new THREE.Vector3(ca, 0, sa),
        tangent: new THREE.Vector3(-sa, 0, ca),
      });
    }
  }

  // 4. Red 3D raised channel letters floating in front of the white neon ground
  function addRaisedRedLetter(glyph, thCenter, charW, charH, yOffset = 0, charIdx = 0) {
    const uJitter = (charIdx * 0.41) % 1.0;
    const vJitter = (charIdx * 0.59) % 1.0;
    const rBack = R + 0.095;
    const rFront = R + 0.215;
    const rRim = R + 0.238;
    const rNeon = R + 0.262;
    const cy = SPHERE_CY + yOffset;
    const nOut = new THREE.Vector3(Math.cos(thCenter), 0, Math.sin(thCenter));
    const tRight = new THREE.Vector3(-Math.sin(thCenter), 0, Math.cos(thCenter));
    const planePt = (xn, yn, rv) => new THREE.Vector3(
      nOut.x * rv + tRight.x * (xn * charW),
      cy + yn * charH,
      nOut.z * rv + tRight.z * (xn * charW)
    );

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
      const posF = [], posB = [], uvFB = [], idxF = [], idxB = [];
      for (const v of all2D) {
        const pf = planePt(v.x, v.y, rFront);
        const pb = planePt(v.x, v.y, rBack);
        posF.push(pf.x, pf.y, pf.z);
        posB.push(pb.x, pb.y, pb.z);
        // M-18: Per-character UV offset prevents identical weathering repetition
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
      gBand1960s.add(new THREE.Mesh(geoF, mats.letterFaceRed1960s));

      const geoB = new THREE.BufferGeometry();
      geoB.setAttribute('position', new THREE.Float32BufferAttribute(posB, 3));
      geoB.setAttribute('uv', new THREE.Float32BufferAttribute(uvFB, 2));
      geoB.setIndex(idxB);
      geoB.computeVertexNormals();
      gBand1960s.add(new THREE.Mesh(geoB, mats.letterBoxRed1960s));

      const allRings = [outer, ...holes];
      for (let ri = 0; ri < allRings.length; ri++) {
        const ring = allRings[ri];
        const sPos = [], sUv = [], sIdx = [], rimPts = [];
        let perimAcc = 0;
        let boltAcc = 0.20;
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
            if (boltAcc >= 0.45) {
              boltAcc = 0;
              bandBoltList1960s.push({ pos: p0f.clone(), normal: nOut.clone(), scale: 0.70 });
            }
          }
          perimAcc += segD;
        }
        const geoS = new THREE.BufferGeometry();
        geoS.setAttribute('position', new THREE.Float32BufferAttribute(sPos, 3));
        geoS.setAttribute('uv', new THREE.Float32BufferAttribute(sUv, 2));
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
      // M-16: 1.5 m physical glass-tube segmentation & black blockout sleeves
      collectTubeSegmentation(nPts, 0.022, true, 1.5, bandSegList1960s);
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

  // 5. High-Fidelity 6th-Generation Morinaga Angel Mark Plaque (1951–1986)
  function addAngelEmblem(thCenter, plaqueW) {
    // Mount plaque proudly forward of overhang flange (R+0.150) & rim neon (R+0.172) to eliminate intersection (T2-03)
    const rBack = R + 0.178;
    const rFront = R + 0.268;
    const rNeon = R + 0.298;
    const plaqueH = H + 0.34;
    const plaqueArcW = Math.max(plaqueW, plaqueH * 0.96);
    const halfAngle = (plaqueArcW * 0.5) / rFront;

    const plaqueGroup = buildCurvedPlaqueMeshes(
      thCenter, halfAngle, plaqueH, rBack, rFront,
      angelFaceMat1960s, mats.steelDark,
      mats.steelPainted, mats.rubberBoot, bandBoltList1960s
    );
    gBand1960s.add(plaqueGroup);
    // 4 steel mounting standoffs anchoring the protruding plaque back to the drum (inside ±1.135 rim neon)
    for (const uS of [-0.55, 0.55]) {
      const thS = thCenter - uS * halfAngle;
      const caS = Math.cos(thS), saS = Math.sin(thS);
      for (const yOffS of [-0.72, 0.72]) {
        addCylinderBetween(
          gBand1960s,
          new THREE.Vector3(R * caS, SPHERE_CY + yOffS, R * saS),
          new THREE.Vector3(rBack * caS, SPHERE_CY + yOffS, rBack * saS),
          0.022, 0.022, mats.steelDark, 6
        );
      }
    }

    const circleFrac = 434 / 512;
    const circPts = [];
    const nSegs = 64;
    for (let i = 0; i < nSegs; i++) {
      const a = (i * Math.PI * 2) / nSegs;
      const uOff = Math.cos(a) * circleFrac;
      const vOff = Math.sin(a) * circleFrac;
      const th = thCenter - uOff * halfAngle;
      const y = SPHERE_CY + vOff * (plaqueH * 0.5);
      circPts.push(new THREE.Vector3(rNeon * Math.cos(th), y, rNeon * Math.sin(th)));
    }
    addNeonTube(gBandNeon1960s, circPts, 0.020, angelRed1960s, true, 1.0, 2.0);
    collectTubeSegmentation(circPts, 0.020, true, 1.5, bandSegList1960s);

    // M-14: Insulators & electrode boots mounting the Angel Mark circular red neon ring
    for (let i = 0; i < 16; i++) {
      const idx = i * 4;
      const pN = circPts[idx];
      const th = Math.atan2(pN.z, pN.x);
      const nOut = new THREE.Vector3(Math.cos(th), 0, Math.sin(th));
      bandInsList1960s.push({
        pos: new THREE.Vector3(rFront * Math.cos(th), pN.y, rFront * Math.sin(th)),
        normal: nOut,
        height: rNeon - rFront,
      });
      if (i % 8 === 0) {
        const pNext = circPts[(idx + 1) % nSegs];
        bandBootList1960s.push({
          pos: pN.clone(),
          normal: nOut,
          tangent: pNext.clone().sub(pN).normalize(),
        });
      }
    }
  }

  // 6. Authentic 1960s-1983 Equatorial Layout
  const layout1960s = [
    ['ANGEL', 1.38, 1.24, 1.00, 0.00],
    ['森', 1.02, 1.02, 1.04, 0.00], ['永', 1.02, 1.02, 1.04, 0.00],
    ['ミ', 0.45, 0.55, 0.46, 0.46], ['ル', 0.45, 0.55, 0.46, 0.00], ['ク', 0.45, 0.55, 0.46, -0.46],
    ['キ', 1.02, 1.02, 1.02, 0.00], ['ャ', 0.84, 0.84, 0.86, 0.02], ['ラ', 0.96, 0.96, 1.02, 0.00],
    ['メ', 0.96, 0.96, 1.02, 0.00], ['ル', 0.96, 0.96, 1.02, 0.00],
    ['ANGEL', 1.38, 1.24, 1.00, 0.00],
    ['森', 1.10, 1.08, 1.04, 0.00], ['永', 1.10, 1.08, 1.04, 0.00],
    ['チ', 1.06, 1.04, 1.02, 0.00], ['ョ', 0.90, 0.88, 0.88, 0.02], ['コ', 1.04, 1.02, 1.02, 0.00],
    ['レ', 1.04, 1.02, 1.02, 0.00], ['ー', 0.86, 0.88, 0.90, 0.00], ['ト', 1.02, 1.00, 1.02, 0.00],
  ];

  const totalW = layout1960s.reduce((s, it) => s + it[1], 0);
  const circ = 2 * Math.PI * (R + 0.19);
  const slotScale = (circ * 0.94) / totalW;
  const gapRad = (circ * 0.06) / layout1960s.length / (R + 0.19);

  let curTh = Math.PI * 1.02;
  let charIdx = 0;
  for (const [ch, advWt, gwWt, hSc, yOff] of layout1960s) {
    const charW = gwWt * slotScale * 0.92;
    const charH = LETTER_H_1960S * hSc;
    const dTh = (advWt * slotScale) / (R + 0.19) + gapRad;
    const thC = curTh - dTh * 0.5;
    if (ch === 'ANGEL') {
      addAngelEmblem(thC, charW * 1.02);
    } else if (GLYPH_PATHS[ch]) {
      addRaisedRedLetter(GLYPH_PATHS[ch], thC, charW, charH, yOff, charIdx++);
    }
    curTh -= dTh;
  }

  buildTubeBlockoutInstances(gBandHW1960s, bandSegList1960s, mats);

  return {
    gBandNeon1960s,
    gBandWhiteRows1960s,
    gBandDetail1960s,
    gBandHW1960s,
    bandInsList1960s,
    bandBoltList1960s,
    bandBootList1960s,
    bandGroundWhite,
    bandRimRed1960s,
    letterRed1960s,
    angelRed1960s,
    angelFaceMat1960s,
  };
}
