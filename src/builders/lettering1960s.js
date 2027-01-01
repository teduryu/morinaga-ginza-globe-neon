import {
  SPHERE_R, SPHERE_CY, BAND_R_1960S, BAND_H_1960S, LETTER_H_1960S, ANGEL_W_1960S, ANGEL_H_1960S, NEON_PALETTE,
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
    // 裏板。帯の上下にはみ出した所は、裏から見える
    pushQuad(cylPt(rBack, th1, yBot), cylPt(rBack, th0, yBot), cylPt(rBack, th0, yTop), cylPt(rBack, th1, yTop));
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

const DEG = Math.PI / 180;

// 帯に並ぶ文字。角度は手前のエンゼルの板を0度として右回りに測る。幅、高さ、上下のずれは m。
// 位置と大きさは写真から測定（ADR-005）。写真の裏側に隠れた ラ、メ、ル と ー、ト は間隔をそろえた推測。
const CARAMEL_LETTERS = [
  ['森', 28.0, 2.05, 1.00, 0.00], ['永', 47.0, 2.00, 1.00, 0.00],
  ['ミ', 62.0, 0.88, 0.43, 0.58], ['ル', 72.0, 0.92, 0.42, 0.08], ['ク', 82.0, 0.88, 0.42, -0.44],
  ['キ', 96.0, 2.00, 1.00, 0.00], ['ャ', 113.0, 1.50, 0.76, -0.09],
  ['ラ', 128.5, 1.66, 1.00, 0.00], ['メ', 144.0, 1.76, 1.00, 0.00], ['ル', 159.5, 1.80, 1.00, 0.00],
];
const CHOCO_LETTERS = [
  ['森', 27.7, 2.05, 1.00, 0.00], ['永', 46.6, 2.00, 1.00, 0.00],
  ['チ', 64.3, 1.90, 1.00, 0.00], ['ョ', 79.0, 1.34, 0.68, -0.10],
  ['コ', 94.3, 1.75, 1.00, 0.00], ['レ', 111.0, 1.66, 0.97, 0.00],
  ['ー', 127.5, 1.62, 1.00, 0.00], ['ト', 144.5, 1.45, 1.00, 0.00],
];
// 文字ごとの板のすき間 [角度, 幅 m]。チョコレート側の広いすき間は1971年の夜景で見えるもの。ほかは推測
const CARAMEL_GAPS = [[19.4, 0.16], [56.6, 0.14], [87.4, 0.14], [105.2, 0.14], [120.5, 0.14], [136.3, 0.14], [151.8, 0.14]];
const CHOCO_GAPS = [[19.3, 0.26], [55.7, 0.46], [72.7, 0.28], [86.1, 0.14], [102.8, 0.14], [119.2, 0.14], [136.8, 0.14], [153.0, 0.26]];
const RED_OVERLAP_DEG = 13.2; // 赤い地は、チョコレート側の手前の板を右へ少しはみ出す（NEOS 137号の写真）
const GROUND_PITCH = 0.107;   // 地の管の間隔（1971年の夜景から測定）

/**
 * 1960年代改修版の赤道帯（ADR-005）。
 * - キャラメル側は赤い地に白い文字、チョコレート側は白い地に赤い文字
 * - 地の管は縦向き。文字ごとの板に分かれ、板の間は光らない
 * - 帯は球から離れて回り、すき間から内側が見える
 * - エンゼルの板は帯より上下にはみ出す
 */
export function buildRotatingLetteringBand1960s(ctx, GLYPH_PATHS) {
  const {
    gBand1960s, mats, makeNeonMaterial, addNeonTube, addMeters1960s,
  } = ctx;

  const gBandNeon1960s = new THREE.Group();
  const gBandWhiteRows1960s = new THREE.Group(); // 地の管（白と赤の両方）
  const gBandDetail1960s = new THREE.Group();
  const gBandHW1960s = new THREE.Group();
  gBandNeon1960s.add(gBandWhiteRows1960s);
  gBand1960s.add(gBandNeon1960s, gBandDetail1960s, gBandHW1960s);

  const R = BAND_R_1960S;
  const H = BAND_H_1960S;
  const halfH = H * 0.5;
  const yRail = 0.42; // 帯を受けるレール。球の側の、帯の裏に隠れる高さ

  const makePair = (hex) => {
    const pair = makeNeonMaterial(hex, hex);
    pair.microVar = 1.0;
    return pair;
  };
  const bandGroundWhite = makePair(NEON_PALETTE.coolWhite);
  const bandGroundRed = makePair(NEON_PALETTE.rosePink);
  const bandRimWhite1960s = makePair(NEON_PALETTE.paleBlueWhite);
  const bandRimRed1960s = makePair(NEON_PALETTE.rosePink);
  const letterRed1960s = makePair(NEON_PALETTE.crimson);
  const letterWhite1960s = makePair(NEON_PALETTE.coolWhite);
  const angelRed1960s = makePair(NEON_PALETTE.crimson);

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

  // 1. 球の側のレールと、帯を支える腕
  const rInnerDrum = R - 0.15;
  const rRail = SPHERE_R + 0.42; // truss.js の案内ローラー（1960年代版）が内側から当たる
  const ringPts = (r, y, n) => Array.from({ length: n }, (_, i) => {
    const a = (i * Math.PI * 2) / n;
    return new THREE.Vector3(r * Math.cos(a), y, r * Math.sin(a));
  });
  for (const sgn of [-1, 1]) {
    addTubePath(gBand1960s, ringPts(rRail, SPHERE_CY + sgn * yRail, 64), 0.042, mats.steelDark, true, 8, 1.2);
    addTubePath(gBand1960s, ringPts(rInnerDrum - 0.05, SPHERE_CY + sgn * (halfH - 0.14), 64), 0.036, mats.steelDark, true, 6, 1.2);
  }
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI * 2) / 24;
    const ca = Math.cos(a), sa = Math.sin(a);
    for (const sgn of [-1, 1]) {
      const pRail = new THREE.Vector3(rRail * ca, SPHERE_CY + sgn * yRail, rRail * sa);
      const pRim = new THREE.Vector3((rInnerDrum - 0.05) * ca, SPHERE_CY + sgn * (halfH - 0.14), (rInnerDrum - 0.05) * sa);
      addCylinderBetween(gBand1960s, pRail, pRim, 0.034, 0.030, mats.steelDark, 6);
    }
    addCylinderBetween(
      gBand1960s,
      new THREE.Vector3((rInnerDrum - 0.05) * ca, SPHERE_CY - halfH + 0.14, (rInnerDrum - 0.05) * sa),
      new THREE.Vector3((rInnerDrum - 0.05) * ca, SPHERE_CY + halfH - 0.14, (rInnerDrum - 0.05) * sa),
      0.026, 0.026, mats.steelDark, 5
    );
  }

  // 2. 帯の板。rel は手前の板（A: キャラメルの前、B: チョコレートの前）から右回りの角度
  const TH_A = Math.PI * 0.98;
  const thCaramel = (rel) => TH_A - rel * DEG;
  const thChoco = (rel) => TH_A - Math.PI - rel * DEG;
  const mToDeg = (m) => m / R / DEG;

  // 帯の面の一部。u は管の間隔に合わせ、材質側の repeat(3, 3) を見込んで割っておく
  function addArc(thFrom, thTo, r, y0, y1, mat, outward = true) {
    const span = thFrom - thTo; // 右回り（角度が減る向き）に進む
    const n = Math.max(1, Math.ceil(span / (3.5 * DEG)));
    const pos = [], uv = [], norm = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const th = thFrom - (span * i) / n;
      const u = ((span * i) / n) * R / (GROUND_PITCH * 8) / 3;
      const k = outward ? 1 : -1;
      for (const [y, v] of [[y0, 0], [y1, 1 / 3]]) {
        pos.push(r * Math.cos(th), SPHERE_CY + y, r * Math.sin(th));
        norm.push(k * Math.cos(th), 0, k * Math.sin(th));
        uv.push(u, v);
      }
    }
    for (let i = 0; i < n; i++) {
      const b0 = i * 2;
      if (outward) idx.push(b0, b0 + 2, b0 + 3, b0, b0 + 3, b0 + 1);
      else idx.push(b0, b0 + 3, b0 + 2, b0, b0 + 1, b0 + 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    const mesh = new THREE.Mesh(geo, mat);
    gBand1960s.add(mesh);
    return mesh;
  }

  const drumInner = new THREE.Mesh(
    new THREE.CylinderGeometry(rInnerDrum, rInnerDrum, H - 0.04, 72, 1, true),
    mats.bandFlangeDark1960s
  );
  drumInner.position.set(0, SPHERE_CY, 0);
  gBand1960s.add(drumInner);
  for (const sgn of [-1, 1]) {
    const lip = new THREE.Mesh(new THREE.RingGeometry(rInnerDrum - 0.02, R + 0.02, 96), mats.bandFlangeDark1960s);
    lip.rotation.x = sgn > 0 ? -Math.PI / 2 : Math.PI / 2;
    lip.position.set(0, SPHERE_CY + sgn * (halfH + 0.004), 0);
    gBand1960s.add(lip);
  }

  const bandInsList1960s = [];
  const bandBoltList1960s = [];
  const bandBootList1960s = [];
  const bandSegList1960s = [];
  const groundTubes = { white: [], red: [] };
  const plaqueHalfDeg = mToDeg(ANGEL_W_1960S * 0.5);

  // 光る板とすき間に分けて帯を張り、光る板には縦の管の位置を割り付ける
  function addGroundSide(thOf, gaps, relStart, relEnd, kind) {
    const litMat = kind === 'red' ? mats.bandDrumRed1960s : mats.bandDrumWhite1960s;
    const gapMat = kind === 'red' ? mats.bandGapRed1960s : mats.bandGapWhite1960s;
    let cur = relStart;
    const litArc = (r0, r1) => {
      if (r1 - r0 < 0.2) return;
      addArc(thOf(r0), thOf(r1), R, -halfH, halfH, litMat);
      const len = (r1 - r0) * DEG * R;
      const n = Math.max(1, Math.floor(len / GROUND_PITCH));
      for (let i = 0; i < n; i++) {
        const rel = r0 + ((r1 - r0) * (i + 0.5)) / n;
        // エンゼルの板の裏になる所には管を置かない
        const fromPlaque = Math.min(Math.abs(rel), Math.abs(rel - 180));
        if (fromPlaque < plaqueHalfDeg - 0.6) continue;
        groundTubes[kind].push(thOf(rel));
      }
      // 板の継ぎ目の縁
      for (const rel of [r0, r1]) {
        const th = thOf(rel);
        addCylinderBetween(
          gBandDetail1960s,
          new THREE.Vector3((R + 0.012) * Math.cos(th), SPHERE_CY - halfH, (R + 0.012) * Math.sin(th)),
          new THREE.Vector3((R + 0.012) * Math.cos(th), SPHERE_CY + halfH, (R + 0.012) * Math.sin(th)),
          0.010, 0.010, mats.steelDark, 4
        );
      }
    };
    for (const [rel, w] of gaps) {
      const half = mToDeg(w * 0.5);
      litArc(cur, rel - half);
      addArc(thOf(rel - half), thOf(rel + half), R, -halfH, halfH, gapMat);
      cur = rel + half;
    }
    litArc(cur, relEnd);
  }
  addGroundSide(thCaramel, CARAMEL_GAPS, 0, 180 + RED_OVERLAP_DEG, 'red');
  addGroundSide(thChoco, CHOCO_GAPS, RED_OVERLAP_DEG, 180, 'white');

  // 3. 地の縦の管（インスタンス描画）
  const rGround = R + 0.046;
  const tubeLen = H - 0.10;
  const dummy = new THREE.Object3D();
  const coreGeo = new THREE.CylinderGeometry(0.019, 0.019, tubeLen, 6, 1, true);
  const glowGeo = new THREE.CylinderGeometry(0.044, 0.044, tubeLen + 0.03, 6, 1, true);
  for (const [kind, pair] of [['white', bandGroundWhite], ['red', bandGroundRed]]) {
    const list = groundTubes[kind];
    const core = new THREE.InstancedMesh(coreGeo, pair.core, list.length);
    const glow = new THREE.InstancedMesh(glowGeo, pair.glow, list.length);
    glow.userData.isGlow = true;
    list.forEach((th, i) => {
      const ca = Math.cos(th), sa = Math.sin(th);
      dummy.position.set(rGround * ca, SPHERE_CY, rGround * sa);
      dummy.updateMatrix();
      core.setMatrixAt(i, dummy.matrix);
      glow.setMatrixAt(i, dummy.matrix);
      const nOut = new THREE.Vector3(ca, 0, sa);
      if (i % 2 === 0) {
        for (const y of [-0.62, 0.62]) {
          bandInsList1960s.push({ pos: new THREE.Vector3(R * ca, SPHERE_CY + y, R * sa), normal: nOut.clone(), height: 0.046 });
        }
      }
      if (i % 3 === 0) {
        const y = (i % 6 === 0 ? -1 : 1) * (tubeLen * 0.5 - 0.03);
        bandBootList1960s.push({
          pos: new THREE.Vector3(rGround * ca, SPHERE_CY + y, rGround * sa),
          normal: nOut, tangent: new THREE.Vector3(0, 1, 0),
        });
      }
    });
    [core, glow].forEach((im) => {
      im.frustumCulled = false;
      im.instanceMatrix.needsUpdate = true;
    });
    gBandWhiteRows1960s.add(core, glow);
    if (addMeters1960s) addMeters1960s(list.length * tubeLen);
  }

  // 帯の上下の縁の管。色は地に合わせる（赤い側は赤、白い側は青みのある白）
  function addRim(thFrom, thTo, pair) {
    const n = 48;
    for (const sgn of [-1, 1]) {
      const y = SPHERE_CY + sgn * (halfH + 0.022);
      const r = R + 0.050;
      const pts = [];
      for (let i = 0; i <= n; i++) {
        const th = thFrom + ((thTo - thFrom) * i) / n;
        pts.push(new THREE.Vector3(r * Math.cos(th), y, r * Math.sin(th)));
      }
      addNeonTube(gBandNeon1960s, pts, 0.022, pair, false, 1.5, 2.3);
      collectTubeSegmentation(pts, 0.022, false, 1.65, bandSegList1960s);
      for (let i = 2; i < n; i += 4) {
        const p = pts[i];
        const nOut = new THREE.Vector3(p.x, 0, p.z).normalize();
        bandInsList1960s.push({
          pos: new THREE.Vector3(R * nOut.x, y - sgn * 0.03, R * nOut.z), normal: nOut, height: r - R,
        });
      }
    }
  }
  addRim(thCaramel(0.5), thCaramel(180 + RED_OVERLAP_DEG - 0.5), bandRimRed1960s);
  addRim(thChoco(RED_OVERLAP_DEG + 0.5), thChoco(179.5), bandRimWhite1960s);

  // 4. 地の前に立つ箱文字。白い地には赤、赤い地には白
  const redStyle = { face: mats.letterFaceRed1960s, box: mats.letterBoxRed1960s, pair: letterRed1960s };
  const whiteStyle = { face: mats.letterFaceWhite1960s, box: mats.letterBoxWhite1960s, pair: letterWhite1960s };
  function addRaisedLetter(glyph, thCenter, charW, charH, yOffset, charIdx, style) {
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
      gBand1960s.add(new THREE.Mesh(geoF, style.face));

      const geoB = new THREE.BufferGeometry();
      geoB.setAttribute('position', new THREE.Float32BufferAttribute(posB, 3));
      geoB.setAttribute('uv', new THREE.Float32BufferAttribute(uvFB, 2));
      geoB.setIndex(idxB);
      geoB.computeVertexNormals();
      gBand1960s.add(new THREE.Mesh(geoB, style.box));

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
        gBand1960s.add(new THREE.Mesh(geoS, style.box));
        addTubePath(gBand1960s, rimPts, 0.015, style.box, true, 4, 1.0);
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
      addNeonTube(gBandNeon1960s, nPts, 0.022, style.pair, true, 1.0, 2.0);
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
  function addAngelEmblem(thCenter) {
    // 縁の管（R+0.10まで）より前に出し、上下は帯からはみ出させる
    const rBack = R + 0.178;
    const rFront = R + 0.268;
    const rNeon = R + 0.298;
    const plaqueH = ANGEL_H_1960S;
    const halfAngle = (ANGEL_W_1960S * 0.5) / rFront;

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

  // 6. 写真から測った位置に、エンゼルの板2枚と文字を置く
  addAngelEmblem(thCaramel(0));
  addAngelEmblem(thChoco(0));
  let charIdx = 0;
  for (const [letters, thOf, style] of [
    [CARAMEL_LETTERS, thCaramel, whiteStyle],
    [CHOCO_LETTERS, thChoco, redStyle],
  ]) {
    for (const [ch, rel, width, hScale, yOff] of letters) {
      const glyph = GLYPH_PATHS[ch];
      if (!glyph) continue;
      // 字形の枠ではなく、実際の画の端から端までを写真の寸法に合わせる
      let xMin = Infinity, xMax = -Infinity, yMin = Infinity, yMax = -Infinity;
      for (const sh of glyph.shapes) {
        for (const [x, y] of sh.outer) {
          xMin = Math.min(xMin, x); xMax = Math.max(xMax, x);
          yMin = Math.min(yMin, y); yMax = Math.max(yMax, y);
        }
      }
      const spanY = ch === 'ー' ? 0.92 : (yMax - yMin);
      addRaisedLetter(
        glyph, thOf(rel), width / (xMax - xMin), (LETTER_H_1960S * hScale) / spanY, yOff, charIdx++, style
      );
    }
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
    bandGroundRed,
    bandRimWhite1960s,
    bandRimRed1960s,
    letterRed1960s,
    letterWhite1960s,
    angelRed1960s,
    angelFaceMat1960s,
  };
}
