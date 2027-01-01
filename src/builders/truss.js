import { SPHERE_R, SPHERE_CY, N_MERIDIANS } from '../constants.js';
import { spherePt, addCylinderBetween, addAngleBeamBetween, addTubePath, basisFromNormal } from '../core/geometry.js';

/**
 * Builds the 6-legged splayed support truss pedestal, tapered concrete piers,
 * rotating ring gear & meshing pinion, riveted gusset plates, catwalks, caged
 * ladders, control cabinets, and 250 distributed 15kV neon transformers.
 */
export function buildLowerTrussAndMaintenance(ctx) {
  const {
    gTruss, gSphere1953, gBand, gHW, gMaint, gMaint1953,
    mats, instBolts,
  } = ctx;

// =========================================================================
  // 1. LOWER SUPPORT TRUSS PEDESTAL (y = 0 to 4.75 m)
  // =========================================================================
  // Primary-photo verified HEXAGONAL 6-LEGGED SPLAYED TRUSS + TAPERED CONCRETE PIERS (彰国社『建築写真文庫75』完全準拠)
  const nLegs = 6;
  const yTiers = [0.95, 2.75, 4.65];
  const rTiers = [5.35, 4.43, 3.51];
  const tierPts = yTiers.map((y, ti) => {
    const arr = [];
    for (let i = 0; i < nLegs; i++) {
      const a = (i * Math.PI * 2) / nLegs;
      arr.push(new THREE.Vector3(rTiers[ti] * Math.cos(a), y, rTiers[ti] * Math.sin(a)));
    }
    return arr;
  });

  for (let i = 0; i < nLegs; i++) {
    const pBot = tierPts[0][i], pMid = tierPts[1][i], pTop = tierPts[2][i];
    const ang = (i * Math.PI * 2) / nLegs;
    // Concrete plinth pad + tapered frustum pier (台形コンクリート基礎台)
    const pad = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.16, 1.26), mats.concretePier);
    pad.position.set(pBot.x, 0.08, pBot.z);
    pad.rotation.y = -ang;
    gTruss.add(pad);
    const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.62, 0.76, 4), mats.concretePier);
    pier.position.set(pBot.x, 0.54, pBot.z);
    pier.rotation.y = -ang + Math.PI * 0.25;
    gTruss.add(pier);
    const bp = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.05, 0.66), mats.steelDark);
    bp.position.set(pBot.x, 0.94, pBot.z);
    bp.rotation.y = -ang;
    gTruss.add(bp);
    for (const [dx, dz] of [[-0.24,-0.24],[0.24,-0.24],[-0.24,0.24],[0.24,0.24]]) {
      const off = new THREE.Vector3(dx, 0.97, dz).applyAxisAngle(new THREE.Vector3(0, 1, 0), -ang);
      instBolts.push({ pos: new THREE.Vector3(pBot.x + off.x, 0.97, pBot.z + off.z), normal: new THREE.Vector3(0, 1, 0), scale: 1.5 });
    }

    // Slender built-up 3-chord laced leg strut (matching Image 3)
    const tanDir = new THREE.Vector3(-Math.sin(ang), 0, Math.cos(ang));
    const legDir = pTop.clone().sub(pBot).normalize();
    const vLeg = new THREE.Vector3().crossVectors(legDir, tanDir).normalize();
    const cA0 = pBot.clone().addScaledVector(tanDir, 0.13), cA1 = pTop.clone().addScaledVector(tanDir, 0.10);
    const cB0 = pBot.clone().addScaledVector(tanDir, -0.13), cB1 = pTop.clone().addScaledVector(tanDir, -0.10);
    const cC0 = pBot.clone().addScaledVector(vLeg, -0.16), cC1 = pTop.clone().addScaledVector(vLeg, -0.12);
    for (const [q0, q1] of [[cA0, cA1], [cB0, cB1], [cC0, cC1]]) {
      addAngleBeamBetween(gTruss, q0, q1, 0.095, 0.014, mats.steelDark);
    }
    for (let b = 0; b < 9; b++) {
      const fb = b / 9, fn = (b + 1) / 9;
      const pa0 = cA0.clone().lerp(cA1, fb), pb0 = cB0.clone().lerp(cB1, fb), pc0 = cC0.clone().lerp(cC1, fb);
      const pa1 = cA0.clone().lerp(cA1, fn), pb1 = cB0.clone().lerp(cB1, fn), pc1 = cC0.clone().lerp(cC1, fn);
      addCylinderBetween(gTruss, pa0, pb0, 0.018, 0.018, mats.steelDark, 5);
      addCylinderBetween(gTruss, pa0, b % 2 === 0 ? pb1 : pc1, 0.016, 0.016, mats.steelDark, 5);
      addCylinderBetween(gTruss, pb0, b % 2 === 0 ? pc1 : pa1, 0.016, 0.016, mats.steelDark, 5);
    }

    for (const pn of [pMid, pTop]) {
      const nOut = new THREE.Vector3(pn.x, 0, pn.z).normalize();
      const { u, v } = basisFromNormal(nOut);
      const gp = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.38, 0.036), mats.steelDark);
      gp.position.copy(pn);
      gp.lookAt(pn.clone().add(nOut));
      gTruss.add(gp);
      for (const bx of [-0.13, 0, 0.13]) {
        for (const by of [-0.11, 0.11]) {
          instBolts.push({ pos: pn.clone().addScaledVector(u, bx).addScaledVector(v, by).addScaledVector(nOut, 0.020), normal: nOut, scale: 1.0 });
        }
      }
    }
  }

  for (const t of [1, 2]) {
    for (let i = 0; i < nLegs; i++) {
      const ni = (i + 1) % nLegs;
      const pa = tierPts[t][i], pb = tierPts[t][ni];
      addAngleBeamBetween(gTruss, pa, pb, 0.13, 0.018, mats.steelDark);
      if (t === 1) {
        const paD = pa.clone().add(new THREE.Vector3(0, -0.28, 0));
        const pbD = pb.clone().add(new THREE.Vector3(0, -0.28, 0));
        addAngleBeamBetween(gTruss, paD, pbD, 0.09, 0.013, mats.steelDark);
        const pMidSpan = pa.clone().lerp(pb, 0.5);
        const pMidLow = pMidSpan.clone().add(new THREE.Vector3(0, -0.28, 0));
        addAngleBeamBetween(gTruss, pMidSpan, tierPts[2][i], 0.085, 0.013, mats.steelDark);
        addAngleBeamBetween(gTruss, pMidSpan, tierPts[2][ni], 0.085, 0.013, mats.steelDark);
        addAngleBeamBetween(gTruss, pMidLow, tierPts[0][i].clone().lerp(pa, 0.55), 0.080, 0.012, mats.steelDark);
        addAngleBeamBetween(gTruss, pMidLow, tierPts[0][ni].clone().lerp(pb, 0.55), 0.080, 0.012, mats.steelDark);
      }
    }
  }

  const yCradle = SPHERE_CY - SPHERE_R * Math.sin(THREE.MathUtils.degToRad(50));
  const rCradle = SPHERE_R * Math.cos(THREE.MathUtils.degToRad(50));
  const cradlePts = [];
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI * 2) / 24;
    cradlePts.push(new THREE.Vector3(rCradle * Math.cos(a), yCradle, rCradle * Math.sin(a)));
  }
  addTubePath(gTruss, cradlePts, 0.088, mats.steelDark, true, 8, 2);
  for (let i = 0; i < nLegs; i++) {
    const a = (i * Math.PI * 2) / nLegs;
    addAngleBeamBetween(gTruss, tierPts[2][i], new THREE.Vector3(rCradle * Math.cos(a), yCradle, rCradle * Math.sin(a)), 0.12, 0.018, mats.steelDark);
    for (const da of [-0.28, 0.28]) {
      addAngleBeamBetween(gTruss, tierPts[2][i], new THREE.Vector3(rCradle * Math.cos(a + da), yCradle, rCradle * Math.sin(a + da)), 0.085, 0.013, mats.steelDark);
    }
  }

  // Internal central drive mast starting inside sphere (lower space completely open like Image 3!)
  addCylinderBetween(gTruss, new THREE.Vector3(0, 3.75, 0), new THREE.Vector3(0, SPHERE_CY + SPHERE_R, 0), 0.17, 0.14, mats.steelDark, 12);
  for (let i = 0; i < nLegs; i++) {
    addAngleBeamBetween(gTruss, new THREE.Vector3(0, 4.65, 0), tierPts[2][i], 0.11, 0.015, mats.steelDark);
  }

  // 8 Multi-bay inner transformer support frames + primary conduit risers up central mast
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI * 2) / 8;
    const rx = 2.15 * Math.cos(a), rz = 2.15 * Math.sin(a);
    const tVec = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a));
    for (const s of [-0.52, 0.52]) {
      const p0 = new THREE.Vector3(rx, 2.35, rz).addScaledVector(tVec, s);
      const p1 = new THREE.Vector3(rx, 3.40, rz).addScaledVector(tVec, s);
      addCylinderBetween(gMaint, p0, p1, 0.026, 0.026, mats.steelDark, 6);
    }
    for (const sy of [2.52, 2.98]) {
      addCylinderBetween(
        gMaint,
        new THREE.Vector3(rx, sy, rz).addScaledVector(tVec, -0.54),
        new THREE.Vector3(rx, sy, rz).addScaledVector(tVec, 0.54),
        0.022, 0.022, mats.steelDark, 6
      );
    }
    addTubePath(gMaint, [
      new THREE.Vector3(rx, 3.35, rz),
      new THREE.Vector3(0.36 * Math.cos(a), 4.65, 0.36 * Math.sin(a)),
      new THREE.Vector3(0.26 * Math.cos(a), 9.20, 0.26 * Math.sin(a))
    ], 0.024, mats.conduit, false, 6, 2);
  }

  // Central-Axis Slip-Ring Collector & Drive Motor Mechanism (y = 9.05 to 10.9 m)
  addCylinderBetween(gTruss, new THREE.Vector3(0, 8.00, 0), new THREE.Vector3(0, 8.15, 0), 1.10, 1.10, mats.steelDark, 16);
  // T3-01: Mount stationary drive motor, gearbox & vertical shaft below y=8.15 so rotating ring-gear spokes (Y_GEAR=8.50) clear cleanly
  addCylinderBetween(gTruss, new THREE.Vector3(0.55, 7.74, -0.35), new THREE.Vector3(0.55, 7.74, 0.35), 0.24, 0.24, mats.motor, 12);
  const gearBox = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.32, 0.32), mats.steelDark);
  gearBox.position.set(0.55, 7.82, 0.48);
  gTruss.add(gearBox);
  addCylinderBetween(gTruss, new THREE.Vector3(0.55, 7.62, 0.48), new THREE.Vector3(0.55, 8.12, 0.48), 0.10, 0.10, mats.brass, 12);
  addCylinderBetween(gBand, new THREE.Vector3(0, 8.41, 0), new THREE.Vector3(0, 8.59, 0), 0.62, 0.62, mats.brass, 24);
  for (let ri = 0; ri < 6; ri++) {
    const yr = 8.75 + ri * 0.17;
    addCylinderBetween(gBand, new THREE.Vector3(0, yr - 0.06, 0), new THREE.Vector3(0, yr - 0.02, 0), 0.48, 0.48, mats.porcelain, 20);
    addCylinderBetween(gBand, new THREE.Vector3(0, yr - 0.02, 0), new THREE.Vector3(0, yr + 0.06, 0), 0.43, 0.43, mats.copper, 20);
    for (const sgn of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.055, 0.08), mats.steelDark);
      arm.position.set(sgn * 0.60, yr + 0.02, 0);
      const brush = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.065, 0.07), mats.brass);
      brush.position.set(sgn * 0.47, yr + 0.02, 0);
      gHW.add(arm, brush);
    }
  }
  addCylinderBetween(gBand, new THREE.Vector3(0, 9.71, 0), new THREE.Vector3(0, 9.77, 0), 0.48, 0.48, mats.porcelain, 20);
  for (const sgn of [-1, 1]) {
    addCylinderBetween(gHW, new THREE.Vector3(sgn * 0.76, 8.13, 0), new THREE.Vector3(sgn * 0.76, 9.83, 0), 0.045, 0.045, mats.steelDark, 8);
    addTubePath(gHW, [new THREE.Vector3(sgn * 0.76, 9.18, 0), new THREE.Vector3(sgn * 0.30, 7.2, 0), new THREE.Vector3(sgn * 0.24, 4.75, 0)], 0.026, mats.hvWire, false, 5, 2);
    // T3-06: Porcelain pass-through bushing where HV lead crosses the steel mounting disk (y=8.00..8.15)
    addCylinderBetween(gHW, new THREE.Vector3(sgn * 0.51, 7.95, 0), new THREE.Vector3(sgn * 0.51, 8.20, 0), 0.055, 0.055, mats.porcelain, 10);
  }

  // =========================================================================
  // 1C. ROTATING EQUATORIAL RING GEAR, MESHING PINION, UPPER RADIAL SPOKE TRUSS
  //     & 24 FLANGED GUIDE-ROLLER BOGIES (Item #3 - 70 m/s Wind-Load Mechanics)
  // =========================================================================
  const R_GEAR = 1.38, Y_GEAR = 8.50, N_TEETH = 48;
  const gearRimPts = [];
  for (let i = 0; i < 48; i++) {
    const a = (i * Math.PI * 2) / 48;
    gearRimPts.push(new THREE.Vector3(R_GEAR * Math.cos(a), Y_GEAR, R_GEAR * Math.sin(a)));
  }
  addTubePath(gBand, gearRimPts, 0.065, mats.brass, true, 8, 1);
  const toothGeo = new THREE.BoxGeometry(0.095, 0.14, 0.062);
  const toothInst = new THREE.InstancedMesh(toothGeo, mats.brass, N_TEETH);
  const gDummy = new THREE.Object3D();
  for (let i = 0; i < N_TEETH; i++) {
    const a = (i * Math.PI * 2) / N_TEETH;
    gDummy.position.set((R_GEAR + 0.065) * Math.cos(a), Y_GEAR, (R_GEAR + 0.065) * Math.sin(a));
    gDummy.rotation.set(0, -a, 0);
    gDummy.scale.set(1, 1, 1);
    gDummy.updateMatrix();
    toothInst.setMatrixAt(i, gDummy.matrix);
  }
  gBand.add(toothInst);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI * 2) / 8;
    addAngleBeamBetween(gBand, new THREE.Vector3(0.55 * Math.cos(a), Y_GEAR, 0.55 * Math.sin(a)), new THREE.Vector3(R_GEAR * Math.cos(a), Y_GEAR, R_GEAR * Math.sin(a)), 0.085, 0.014, mats.steelDark);
  }

  // Stationary Meshing Drive Pinion (12 teeth, 4:1 ratio synced with gBand rotation)
  const PIN_X = R_GEAR + 0.31, PIN_R = 0.21;
  const gPinion = new THREE.Group();
  gPinion.position.set(PIN_X, Y_GEAR, 0);
  const pinHub = new THREE.Mesh(new THREE.CylinderGeometry(PIN_R, PIN_R, 0.16, 16), mats.steelDark);
  gPinion.add(pinHub);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI * 2) / 12;
    const pt = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.145, 0.055), mats.brass);
    pt.position.set((PIN_R + 0.03) * Math.cos(a), 0, (PIN_R + 0.03) * Math.sin(a));
    pt.rotation.y = -a;
    gPinion.add(pt);
  }
  gTruss.add(gPinion);
  addCylinderBetween(gTruss, new THREE.Vector3(PIN_X, 8.00, 0), new THREE.Vector3(PIN_X, 8.70, 0), 0.055, 0.055, mats.bolt, 10);
  addAngleBeamBetween(gTruss, new THREE.Vector3(1.05, 9.10, 0), new THREE.Vector3(PIN_X + 0.35, 9.10, 0), 0.12, 0.018, mats.steelDark);
  const auxMotor = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.48, 12), mats.motor);
  auxMotor.position.set(PIN_X, 8.78, 0);
  gTruss.add(auxMotor);

  // M-19: Removable sheet-metal weatherproof enclosures & inspection hatches (toggleable via UI)
  const gWeatherCovers = new THREE.Group();
  gTruss.add(gWeatherCovers);

  // (a) Slip-ring collector cylindrical weatherproof drum + conical rain roof + hinged hatches
  const srDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.88, 1.32, 24, 1, true), mats.cabinet);
  srDrum.position.set(0, 9.26, 0);
  gWeatherCovers.add(srDrum);
  const srRoof = new THREE.Mesh(new THREE.ConeGeometry(0.95, 0.18, 24), mats.steelDark);
  srRoof.position.set(0, 10.00, 0);
  gWeatherCovers.add(srRoof);
  const srFlangeBot = new THREE.Mesh(new THREE.TorusGeometry(0.89, 0.025, 6, 24), mats.steelDark);
  srFlangeBot.rotation.x = Math.PI / 2;
  srFlangeBot.position.set(0, 8.61, 0);
  gWeatherCovers.add(srFlangeBot);
  for (const sgn of [-1, 1]) {
    const hatch = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.86, 0.03), mats.steelPainted);
    hatch.position.set(0, 9.26, sgn * 0.885);
    gWeatherCovers.add(hatch);
    const latch = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.12, 0.05), mats.brass);
    latch.position.set(0.18, 9.26, sgn * 0.905);
    gWeatherCovers.add(latch);
    for (let ly = -0.24; ly <= 0.24; ly += 0.12) {
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.34), mats.steelDark);
      vent.position.set(sgn * 0.885, 9.26 + ly, 0);
      gWeatherCovers.add(vent);
    }
  }

  // (b) Ring gear annular sheet-metal grease/rain guard shroud + safety-yellow trim
  if (!mats.cabinetDouble) {
    mats.cabinetDouble = mats.cabinet.clone();
    mats.cabinetDouble.side = THREE.DoubleSide;
  }
  const gearTopHood = new THREE.Mesh(new THREE.RingGeometry(R_GEAR - 0.14, R_GEAR + 0.17, 40), mats.cabinetDouble);
  gearTopHood.rotation.x = -Math.PI / 2;
  gearTopHood.position.set(0, Y_GEAR + 0.135, 0);
  gWeatherCovers.add(gearTopHood);
  // T3-02: Open mesh window around +X pinion zone (thetaStart = PI/2 + 0.24) so guard clears pinion & pinBox
  const gearOuterGuard = new THREE.Mesh(
    new THREE.CylinderGeometry(R_GEAR + 0.17, R_GEAR + 0.17, 0.24, 40, 1, true, Math.PI * 0.5 + 0.24, Math.PI * 2 - 0.48),
    mats.cabinetDouble
  );
  gearOuterGuard.position.set(0, Y_GEAR + 0.015, 0);
  gWeatherCovers.add(gearOuterGuard);
  const gearSafetyRim = new THREE.Mesh(new THREE.TorusGeometry(R_GEAR + 0.175, 0.018, 6, 40), mats.safetyYellow);
  gearSafetyRim.rotation.x = Math.PI / 2;
  gearSafetyRim.position.set(0, Y_GEAR - 0.10, 0);
  gWeatherCovers.add(gearSafetyRim);

  // (c) Pinion & auxiliary drive motor rain housing shifted clear of ring-gear teeth & outer guard (T3-02)
  const pinBoxX = PIN_X + 0.14;
  const pinBox = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.88, 0.58), mats.cabinet);
  pinBox.position.set(pinBoxX, 8.68, 0);
  gWeatherCovers.add(pinBox);
  const pinCap = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.06, 0.64), mats.steelDark);
  pinCap.position.set(pinBoxX, 9.14, 0);
  pinCap.rotation.z = -0.06;
  gWeatherCovers.add(pinCap);
  const pinPlate = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.52, 0.44), mats.steelPainted);
  pinPlate.position.set(pinBoxX + 0.255, 8.68, 0);
  gWeatherCovers.add(pinPlate);

  // 8 Upper Radial Spoke Trusses (hub at y=10.22 m, clearing stationary srRoof top=10.09 m, T3-03)
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI * 2) / 8;
    const ca = Math.cos(a), sa = Math.sin(a);
    const pHub = new THREE.Vector3(0.55 * ca, 10.22, 0.55 * sa);
    const pRim = new THREE.Vector3((SPHERE_R + 0.40) * ca, SPHERE_CY + 0.95, (SPHERE_R + 0.40) * sa);
    const pKing = new THREE.Vector3(0.55 * ca, 10.72, 0.55 * sa);
    const pMid = new THREE.Vector3(3.20 * ca, 10.40, 3.20 * sa);
    addAngleBeamBetween(gBand, pHub, pRim, 0.09, 0.014, mats.steelDark);
    addAngleBeamBetween(gBand, pKing, pMid, 0.07, 0.011, mats.steelDark);
    addAngleBeamBetween(gBand, pMid, new THREE.Vector3((SPHERE_R + 0.86) * ca, SPHERE_CY + 1.20, (SPHERE_R + 0.86) * sa), 0.07, 0.011, mats.steelDark);
  }

  // 24 Flanged Guide-Roller Trolley Bogies (12 upper at +11.5 deg + 12 lower at -11.5 deg)
  for (const sgn of [-1, 1]) {
    const yRol = SPHERE_CY + sgn * 1.24;
    const rRol = SPHERE_R + 0.80;
    for (let i = 0; i < 12; i++) {
      const a = ((i + 0.5) * Math.PI * 2) / 12;
      const ca = Math.cos(a), sa = Math.sin(a);
      const tVec = new THREE.Vector3(-sa, 0, ca);
      const nVec = new THREE.Vector3(ca, 0, sa);
      const pBase = new THREE.Vector3(rRol * ca, yRol, rRol * sa);
      const yoke = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.22), mats.steelDark);
      yoke.position.copy(pBase).addScaledVector(nVec, -0.14);
      yoke.rotation.y = -a;
      gTruss.add(yoke);
      const pWhl = pBase.clone().addScaledVector(nVec, 0.02);
      addCylinderBetween(gTruss, pWhl.clone().addScaledVector(tVec, -0.045), pWhl.clone().addScaledVector(tVec, 0.045), 0.092, 0.092, mats.brass, 12);
      addCylinderBetween(gTruss, pWhl.clone().addScaledVector(tVec, -0.055), pWhl.clone().addScaledVector(tVec, -0.042), 0.115, 0.115, mats.steelDark, 12);
      addCylinderBetween(gTruss, pWhl.clone().addScaledVector(tVec, 0.042), pWhl.clone().addScaledVector(tVec, 0.055), 0.115, 0.115, mats.steelDark, 12);
      addCylinderBetween(gTruss, pWhl.clone().add(new THREE.Vector3(0, -0.08, 0)), pWhl.clone().add(new THREE.Vector3(0, 0.08, 0)), 0.052, 0.052, mats.bolt, 10);
    }
  }

  // =========================================================================
  // 1D. SHOWA RIVETED GUSSET PLATES & FORGED TURNBUCKLE TENSION BRACES (Item #4)
  // =========================================================================
  const rivetPositions = [];
  for (let t = 1; t < 2; t++) {
    for (let i = 0; i < nLegs; i++) {
      const ni = (i + 1) % nLegs;
      const pA = tierPts[t][i], pB = tierPts[t + 1][ni];
      const pC = tierPts[t][ni], pD = tierPts[t + 1][i];
      const aLeg = (i * Math.PI * 2) / nLegs;
      const nOut = new THREE.Vector3(Math.cos(aLeg), 0, Math.sin(aLeg));
      const tOut = new THREE.Vector3(-Math.sin(aLeg), 0, Math.cos(aLeg));
      const pn = tierPts[t + 1][i];
      for (const dr of [-0.11, 0.0, 0.11]) {
        for (const dy of [-0.09, 0.09]) {
          rivetPositions.push(pn.clone().addScaledVector(tOut, dr).addScaledVector(nOut, 0.022).add(new THREE.Vector3(0, dy, 0)));
          rivetPositions.push(pn.clone().addScaledVector(tOut, dr).addScaledVector(nOut, -0.022).add(new THREE.Vector3(0, dy, 0)));
        }
      }
      for (const [q0, q1, frac] of [[pA, pB, 0.30], [pC, pD, 0.70]]) {
        const pm = q0.clone().lerp(q1, frac);
        const dir = q1.clone().sub(q0).normalize();
        const tb0 = pm.clone().addScaledVector(dir, -0.14);
        const tb1 = pm.clone().addScaledVector(dir, 0.14);
        const perp = new THREE.Vector3(-dir.z, 0, dir.x).normalize();
        for (const s of [-0.024, 0.024]) {
          addCylinderBetween(gTruss, tb0.clone().addScaledVector(perp, s), tb1.clone().addScaledVector(perp, s), 0.014, 0.014, mats.bolt, 6);
        }
        addCylinderBetween(gTruss, tb0.clone().addScaledVector(dir, -0.03), tb0.clone().addScaledVector(dir, 0.025), 0.034, 0.034, mats.steelDark, 8);
        addCylinderBetween(gTruss, tb1.clone().addScaledVector(dir, -0.025), tb1.clone().addScaledVector(dir, 0.03), 0.034, 0.034, mats.steelDark, 8);
      }
    }
  }
  const sphereRivetPositions1953 = [];
  const gussetTarget1953 = gSphere1953;
  if (gussetTarget1953) {
    const lonStep = 360 / N_MERIDIANS;
    for (const latDeg of [-45, -15, 15, 45]) {
      for (let mi = 0; mi < N_MERIDIANS; mi++) {
        const lonDeg = mi * lonStep;
        const pInt = spherePt(SPHERE_R - 0.01, latDeg, lonDeg);
        const nrm = pInt.clone().sub(new THREE.Vector3(0, SPHERE_CY, 0)).normalize();
        const { u, v } = basisFromNormal(nrm);
        const gp = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.020), mats.steelDark);
        const m4 = new THREE.Matrix4().makeBasis(u, v, nrm);
        gp.quaternion.setFromRotationMatrix(m4);
        gp.position.copy(pInt);
        gussetTarget1953.add(gp);
        for (const du of [-0.075, 0.075]) {
          for (const dv of [-0.075, 0.075]) {
            sphereRivetPositions1953.push(pInt.clone().addScaledVector(u, du).addScaledVector(v, dv).addScaledVector(nrm, 0.014));
          }
        }
      }
    }
  }
  const rivetGeo = new THREE.SphereGeometry(0.014, 6, 5);
  const rivetInst = new THREE.InstancedMesh(rivetGeo, mats.bolt, rivetPositions.length);
  rivetPositions.forEach((rp, idx) => {
    gDummy.position.copy(rp);
    gDummy.rotation.set(0, 0, 0);
    gDummy.scale.set(1, 1, 1);
    gDummy.updateMatrix();
    rivetInst.setMatrixAt(idx, gDummy.matrix);
  });
  gTruss.add(rivetInst);

  if (gussetTarget1953 && sphereRivetPositions1953.length > 0) {
    const sphereRivetInst1953 = new THREE.InstancedMesh(rivetGeo, mats.bolt, sphereRivetPositions1953.length);
    sphereRivetPositions1953.forEach((rp, idx) => {
      gDummy.position.copy(rp);
      gDummy.rotation.set(0, 0, 0);
      gDummy.scale.set(1, 1, 1);
      gDummy.updateMatrix();
      sphereRivetInst1953.setMatrixAt(idx, gDummy.matrix);
    });
    gussetTarget1953.add(sphereRivetInst1953);
  }

  // =========================================================================
  // 1B. MAINTENANCE ACCESS (CATWALKS, SAFETY-CAGED LADDERS, ROLLING LADDER)
  //     & 250 DISTRIBUTED 15kV NEON TRANSFORMERS + CONTROL CABINETS + CONDUITS
  //     Grounded in All Japan Neon-Sign Assoc. Inspection Standard & 1954 Spec
  // =========================================================================
  // M-20: Procedural perforated steel bar-grating texture for all 3 annular catwalks
  const grateCan = document.createElement('canvas');
  grateCan.width = 128; grateCan.height = 128;
  const gctx = grateCan.getContext('2d');
  gctx.clearRect(0, 0, 128, 128);
  gctx.fillStyle = '#4a535e';
  for (let i = 0; i < 128; i += 16) {
    gctx.fillRect(i, 0, 5, 128);
    gctx.fillRect(0, i, 128, 4);
  }
  gctx.fillStyle = '#6c7785';
  for (let i = 0; i < 128; i += 16) {
    gctx.fillRect(i, 0, 2, 128);
  }
  const grateTex = new THREE.CanvasTexture(grateCan);
  grateTex.wrapS = grateTex.wrapT = THREE.RepeatWrapping;
  grateTex.repeat.set(18, 18);
  const grateDeckMat = new THREE.MeshStandardMaterial({
    map: grateTex,
    alphaTest: 0.35,
    transparent: false,
    side: THREE.DoubleSide,
    roughness: 0.72,
    metalness: 0.65,
  });

  function addAnnularCatwalk(parent, yDeck, rIn, rOut, nSegs, nPosts, addInnerRail) {
    const deckRing = new THREE.Mesh(new THREE.RingGeometry(rIn + 0.02, rOut - 0.02, nSegs, 1), grateDeckMat);
    deckRing.rotation.x = -Math.PI / 2;
    deckRing.position.y = yDeck + 0.016;
    parent.add(deckRing);
    const pIn = [], pOut = [], pMidOut = [], pTopOut = [], pKick = [];
    const pMidIn = [], pTopIn = [];
    for (let i = 0; i < nSegs; i++) {
      const a = (i * Math.PI * 2) / nSegs;
      const ca = Math.cos(a), sa = Math.sin(a);
      pIn.push(new THREE.Vector3(rIn * ca, yDeck, rIn * sa));
      pOut.push(new THREE.Vector3(rOut * ca, yDeck, rOut * sa));
      pKick.push(new THREE.Vector3(rOut * ca, yDeck + 0.10, rOut * sa));
      pMidOut.push(new THREE.Vector3(rOut * ca, yDeck + 0.55, rOut * sa));
      pTopOut.push(new THREE.Vector3(rOut * ca, yDeck + 1.05, rOut * sa));
      if (addInnerRail) {
        pMidIn.push(new THREE.Vector3(rIn * ca, yDeck + 0.55, rIn * sa));
        pTopIn.push(new THREE.Vector3(rIn * ca, yDeck + 1.05, rIn * sa));
      }
      addCylinderBetween(parent, new THREE.Vector3(rIn * ca, yDeck, rIn * sa), new THREE.Vector3(rOut * ca, yDeck, rOut * sa), 0.020, 0.020, mats.grating, 5);
    }
    const rMid = (rIn + rOut) * 0.5;
    const pMidDeck = [];
    for (let i = 0; i < nSegs; i++) {
      const a = (i * Math.PI * 2) / nSegs;
      pMidDeck.push(new THREE.Vector3(rMid * Math.cos(a), yDeck, rMid * Math.sin(a)));
    }
    addTubePath(parent, pIn, 0.042, mats.steelPainted, true, 6, 2);
    addTubePath(parent, pOut, 0.042, mats.steelPainted, true, 6, 2);
    addTubePath(parent, pMidDeck, 0.022, mats.grating, true, 5, 2);
    addTubePath(parent, pKick, 0.028, mats.safetyYellow, true, 5, 2);
    addTubePath(parent, pMidOut, 0.018, mats.steelPainted, true, 5, 2);
    addTubePath(parent, pTopOut, 0.024, mats.steelPainted, true, 6, 2);
    if (addInnerRail) {
      addTubePath(parent, pMidIn, 0.018, mats.steelPainted, true, 5, 2);
      addTubePath(parent, pTopIn, 0.024, mats.steelPainted, true, 6, 2);
    }
    for (let i = 0; i < nPosts; i++) {
      const a = (i * Math.PI * 2) / nPosts;
      const ca = Math.cos(a), sa = Math.sin(a);
      addCylinderBetween(parent, new THREE.Vector3(rOut * ca, yDeck, rOut * sa), new THREE.Vector3(rOut * ca, yDeck + 1.05, rOut * sa), 0.020, 0.020, mats.steelPainted, 6);
      if (addInnerRail) {
        addCylinderBetween(parent, new THREE.Vector3(rIn * ca, yDeck, rIn * sa), new THREE.Vector3(rIn * ca, yDeck + 1.05, rIn * sa), 0.018, 0.018, mats.steelPainted, 6);
      }
    }
  }

  function addCagedVerticalLadder(parent, x, z, yawRad, yStart, yEnd, cageStartY) {
    const tVec = new THREE.Vector3(-Math.sin(yawRad), 0, Math.cos(yawRad));
    const nOut = new THREE.Vector3(Math.cos(yawRad), 0, Math.sin(yawRad));
    for (const s of [-0.20, 0.20]) {
      addCylinderBetween(parent, new THREE.Vector3(x, yStart, z).addScaledVector(tVec, s), new THREE.Vector3(x, yEnd, z).addScaledVector(tVec, s), 0.022, 0.022, mats.steelPainted, 6);
    }
    for (let ry = yStart + 0.30; ry < yEnd - 0.05; ry += 0.30) {
      addCylinderBetween(parent, new THREE.Vector3(x, ry, z).addScaledVector(tVec, -0.20), new THREE.Vector3(x, ry, z).addScaledVector(tVec, 0.20), 0.013, 0.013, mats.steelPainted, 5);
    }
    const cageCenter = new THREE.Vector3(x, 0, z).addScaledVector(nOut, 0.34);
    const hoopYs = [];
    for (let cy = Math.max(yStart + 0.4, cageStartY); cy <= yEnd + 0.05; cy += 0.85) {
      hoopYs.push(cy);
      const hoopPts = [];
      for (let k = 0; k <= 12; k++) {
        const ang = -Math.PI * 0.72 + (k / 12) * Math.PI * 1.44;
        const p = new THREE.Vector3(cageCenter.x, cy, cageCenter.z)
          .addScaledVector(nOut, Math.cos(ang) * 0.36)
          .addScaledVector(tVec, Math.sin(ang) * 0.36);
        hoopPts.push(p);
      }
      addTubePath(parent, hoopPts, 0.013, mats.steelPainted, false, 5, 1);
    }
    if (hoopYs.length >= 2) {
      const y0 = hoopYs[0], y1 = hoopYs[hoopYs.length - 1];
      for (const angDeg of [-95, -48, 0, 48, 95]) {
        const ang = THREE.MathUtils.degToRad(angDeg);
        const pBot = new THREE.Vector3(cageCenter.x, y0, cageCenter.z)
          .addScaledVector(nOut, Math.cos(ang) * 0.36)
          .addScaledVector(tVec, Math.sin(ang) * 0.36);
        const pTop = pBot.clone(); pTop.y = y1;
        addCylinderBetween(parent, pBot, pTop, 0.011, 0.011, mats.steelPainted, 5);
      }
    }
  }

  // 1) Lower truss inspection deck (y = 2.75 m, r = 2.15 to 3.45 m)
  addAnnularCatwalk(gMaint, 2.75, 2.15, 3.45, 40, 16, false);

  // 2) Interior equatorial maintenance catwalk (y = 7.90 m, r = 3.75 to 4.65 m) + radial brackets
  addAnnularCatwalk(gMaint, 7.90, 3.75, 4.65, 48, 24, true);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI * 2) / 8;
    const ca = Math.cos(a), sa = Math.sin(a);
    addAngleBeamBetween(gMaint, new THREE.Vector3(1.05 * ca, 7.90, 1.05 * sa), new THREE.Vector3(4.70 * ca, 7.90, 4.70 * sa), 0.11, 0.015, mats.steelDark);
    addAngleBeamBetween(gMaint, new THREE.Vector3(0.22 * ca, 6.65, 0.22 * sa), new THREE.Vector3(3.80 * ca, 7.90, 3.80 * sa), 0.09, 0.013, mats.steelDark);
  }

  // 3) North polar crown inspection deck (parametric below north pole; outer r=1.82 accepts offset vertical ladder)
  const yNorthDeck = SPHERE_CY + SPHERE_R - 0.60;
  addAnnularCatwalk(gMaint, yNorthDeck, 0.45, 1.82, 24, 12, false);

  // 4) Safety-caged vertical access ladders: roof -> lower deck -> equatorial deck -> north polar deck
  const ladA = THREE.MathUtils.degToRad(15);
  addCagedVerticalLadder(gMaint, 3.55 * Math.cos(ladA), 3.55 * Math.sin(ladA), ladA, 0.0, 4.75, 2.20);
  // T3-04: Offset vertical ladder to r=1.72 m, yaw=215° so it clears solid disk (r=1.10), slip-ring, srRoof & ring-gear guard (r=1.55)
  const mastLadA = THREE.MathUtils.degToRad(215);
  addCagedVerticalLadder(gMaint, 1.72 * Math.cos(mastLadA), 1.72 * Math.sin(mastLadA), mastLadA, 2.75, yNorthDeck, 3.55);

  // 5) Exterior Spherical Rolling Inspection Ladder (1953 smooth shell only; avoids clipping 1960s pleats)
  const rollTarget = gMaint1953 || gMaint;
  const rollLon = THREE.MathUtils.degToRad(-24);
  const rTan = new THREE.Vector3(-Math.sin(rollLon), 0, Math.cos(rollLon));
  const rRad = new THREE.Vector3(Math.cos(rollLon), 0, Math.sin(rollLon));
  const rollR = SPHERE_R + 0.26;
  const railL = [], railR = [], guardL = [], guardR = [];
  for (let lat = -58; lat <= 68; lat += 3) {
    const phi = THREE.MathUtils.degToRad(lat);
    const cp = Math.cos(phi), sp = Math.sin(phi);
    const base = new THREE.Vector3(rollR * cp * rRad.x, SPHERE_CY + rollR * sp, rollR * cp * rRad.z);
    const outN = new THREE.Vector3(cp * rRad.x, sp, cp * rRad.z);
    railL.push(base.clone().addScaledVector(rTan, -0.21));
    railR.push(base.clone().addScaledVector(rTan, 0.21));
    guardL.push(base.clone().addScaledVector(rTan, -0.21).addScaledVector(outN, 0.28));
    guardR.push(base.clone().addScaledVector(rTan, 0.21).addScaledVector(outN, 0.28));
    addCylinderBetween(rollTarget, base.clone().addScaledVector(rTan, -0.21), base.clone().addScaledVector(rTan, 0.21), 0.013, 0.013, mats.steelPainted, 5);
    if (lat % 15 === 0) {
      for (const s of [-0.21, 0.21]) {
        const p0 = base.clone().addScaledVector(rTan, s);
        addCylinderBetween(rollTarget, p0, p0.clone().addScaledVector(outN, 0.28), 0.012, 0.012, mats.steelPainted, 5);
      }
    }
  }
  addTubePath(rollTarget, railL, 0.022, mats.steelPainted, false, 6, 1);
  addTubePath(rollTarget, railR, 0.022, mats.steelPainted, false, 6, 1);
  addTubePath(rollTarget, guardL, 0.016, mats.safetyYellow, false, 5, 1);
  addTubePath(rollTarget, guardR, 0.016, mats.safetyYellow, false, 5, 1);
  for (const endLat of [-58, 68]) {
    const phi = THREE.MathUtils.degToRad(endLat);
    const cp = Math.cos(phi), sp = Math.sin(phi);
    const pC = new THREE.Vector3((SPHERE_R + 0.14) * cp * rRad.x, SPHERE_CY + (SPHERE_R + 0.14) * sp, (SPHERE_R + 0.14) * cp * rRad.z);
    for (const s of [-0.24, 0.24]) {
      const wp = pC.clone().addScaledVector(rTan, s);
      addCylinderBetween(rollTarget, wp.clone().addScaledVector(rTan, -0.04), wp.clone().addScaledVector(rTan, 0.04), 0.095, 0.095, mats.brass, 10);
      addCylinderBetween(rollTarget, wp.clone().addScaledVector(rTan, -0.055), wp.clone().addScaledVector(rTan, 0.055), 0.032, 0.032, mats.steelDark, 8);
    }
  }

  // 6) Main 50kW Distribution Board (主分電盤) & Mechanical Flasher Cabinet (換気口付き点滅器盤)
  function addElectricalCabinet(parent, x, yBase, z, yawRad, w, h, d, hasLouvers) {
    const grp = new THREE.Group();
    grp.position.set(x, yBase + h * 0.5, z);
    grp.rotation.y = yawRad;
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats.cabinet);
    grp.add(body);
    const hood = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.07, d + 0.10), mats.steelDark);
    hood.position.set(0, h * 0.5 + 0.035, 0.02);
    hood.rotation.x = 0.08;
    grp.add(hood);
    for (const sx of [-1, 1]) {
      const door = new THREE.Mesh(new THREE.BoxGeometry(w * 0.46, h * 0.88, 0.025), mats.steelPainted);
      door.position.set(sx * w * 0.24, 0, d * 0.5 + 0.012);
      grp.add(door);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.14, 0.045), mats.steelDark);
      handle.position.set(sx * 0.06, 0, d * 0.5 + 0.035);
      grp.add(handle);
    }
    if (hasLouvers) {
      for (const sx of [-1, 1]) {
        for (let ly = -0.35; ly <= 0.35; ly += 0.10) {
          const lv = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.035, d * 0.62), mats.steelDark);
          lv.position.set(sx * (w * 0.5 + 0.012), ly, 0);
          grp.add(lv);
        }
      }
    }
    const gBar = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.38, 0.025), mats.copper);
    gBar.position.set(w * 0.5 + 0.02, -h * 0.28, -d * 0.25);
    grp.add(gBar);
    parent.add(grp);
  }
  const cabA1 = THREE.MathUtils.degToRad(-65);
  const cabA2 = THREE.MathUtils.degToRad(-115);
  addElectricalCabinet(gMaint, 2.80 * Math.cos(cabA1), 2.75, 2.80 * Math.sin(cabA1), -cabA1 + Math.PI / 2, 1.15, 1.55, 0.48, false);
  addElectricalCabinet(gMaint, 2.80 * Math.cos(cabA2), 2.75, 2.80 * Math.sin(cabA2), -cabA2 + Math.PI / 2, 1.25, 1.40, 0.55, true);

  // 7) Primary Steel Conduit Rings & Waterproof Pull Boxes (ジョイントボックス) + Copper Ground Down-Conductor
  const conduitRings = [
    { y: 2.55, r: 2.48, nBoxes: 8 },
    { y: SPHERE_CY, r: SPHERE_R - 0.14, nBoxes: 12 },
    { y: SPHERE_CY + SPHERE_R * Math.sin(THREE.MathUtils.degToRad(35)), r: SPHERE_R * Math.cos(THREE.MathUtils.degToRad(35)) - 0.38, nBoxes: 4 },
    { y: SPHERE_CY - SPHERE_R * Math.sin(THREE.MathUtils.degToRad(35)), r: SPHERE_R * Math.cos(THREE.MathUtils.degToRad(35)) - 0.38, nBoxes: 4 },
    { y: 15.18, r: 1.58, nBoxes: 4 },
  ];
  conduitRings.forEach((cr) => {
    const pts = [];
    for (let i = 0; i < 32; i++) {
      const a = (i * Math.PI * 2) / 32;
      pts.push(new THREE.Vector3(cr.r * Math.cos(a), cr.y, cr.r * Math.sin(a)));
    }
    addTubePath(gMaint, pts, 0.022, mats.conduit, true, 6, 1);
    for (let b = 0; b < cr.nBoxes; b++) {
      const a = (b * Math.PI * 2) / cr.nBoxes;
      const jb = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.12), mats.cabinet);
      jb.position.set(cr.r * Math.cos(a), cr.y, cr.r * Math.sin(a));
      jb.rotation.y = -a;
      gMaint.add(jb);
    }
  });
  // T3-11: Split lightning down-conductor cleanly across flexible braided expansion joints
  addCylinderBetween(gMaint, new THREE.Vector3(0.22, 0.0, 0.0), new THREE.Vector3(0.20, 8.38, 0.0), 0.014, 0.014, mats.copper, 6);
  addCylinderBetween(gMaint, new THREE.Vector3(0.20, 8.66, 0.0), new THREE.Vector3(0.20, SPHERE_CY + SPHERE_R - 0.16, 0.0), 0.014, 0.014, mats.copper, 6);
  addCylinderBetween(gMaint, new THREE.Vector3(0.18, SPHERE_CY + SPHERE_R + 0.16, 0.0), new THREE.Vector3(0.20, SPHERE_CY + SPHERE_R + 2.8, 0.0), 0.014, 0.014, mats.copper, 6);

  // M-21: Lightning-rod flexible copper bonding braid across rotating shaft/polar joint & rooftop earthing test box ("接地試験箱")
  const braidPts = [
    new THREE.Vector3(0.20, 8.38, 0.0),
    new THREE.Vector3(0.32, 8.46, 0.08),
    new THREE.Vector3(0.34, 8.58, -0.06),
    new THREE.Vector3(0.20, 8.66, 0.0),
  ];
  addTubePath(gMaint, braidPts, 0.016, mats.copper, false, 6, 2.0);
  const polarBraidPts = [
    new THREE.Vector3(0.20, SPHERE_CY + SPHERE_R - 0.16, 0.0),
    new THREE.Vector3(0.30, SPHERE_CY + SPHERE_R - 0.02, 0.06),
    new THREE.Vector3(0.18, SPHERE_CY + SPHERE_R + 0.16, 0.0),
  ];
  addTubePath(gMaint, polarBraidPts, 0.015, mats.copper, false, 6, 2.0);
  // Rooftop earthing test box (接地試験箱) at y = 0.35 m
  const earthBox = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.32, 0.16), mats.cabinet);
  earthBox.position.set(0.26, 0.36, 0.12);
  gMaint.add(earthBox);
  const earthPlate = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.02), mats.safetyYellow);
  earthPlate.position.set(0.26, 0.42, 0.205);
  gMaint.add(earthPlate);
  const earthBar = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.36, 0.015), mats.copper);
  earthBar.position.set(0.26, 0.18, 0.14);
  gMaint.add(earthBar);

  // M-20: Rooftop Flasher / Substation Control Shack ("点滅器室") with rain canopy, louvers & overhead power conduit bridge
  const shack = new THREE.Group();
  // T3-05: Positioned clear of Pier 4 concrete plinth pad (-2.675, -4.633)
  shack.position.set(-5.45, 0.0, -5.25);
  shack.rotation.y = Math.PI * 0.22;
  const shackBody = new THREE.Mesh(new THREE.BoxGeometry(2.35, 2.25, 1.95), mats.cabinet);
  shackBody.position.y = 1.125;
  shack.add(shackBody);
  // Sloped overhanging rain canopy (防雨庇)
  const shackRoof = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.12, 2.40), mats.steelDark);
  shackRoof.position.set(0, 2.30, 0.08);
  shackRoof.rotation.x = 0.08;
  shack.add(shackRoof);
  // Steel access door + awning visor + warning placard
  const sDoor = new THREE.Mesh(new THREE.BoxGeometry(0.84, 1.88, 0.04), mats.steelPainted);
  sDoor.position.set(-0.42, 0.96, 0.985);
  shack.add(sDoor);
  const sHandle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.16, 0.06), mats.steelDark);
  sHandle.position.set(-0.08, 0.96, 1.02);
  shack.add(sHandle);
  const sSign = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.02), mats.safetyYellow);
  sSign.position.set(-0.42, 1.54, 1.015);
  shack.add(sSign);
  // Side ventilation louvers (for 50 kW relay heat dissipation)
  for (let ly = 0.55; ly <= 1.75; ly += 0.14) {
    const lvF = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.045, 0.04), mats.steelDark);
    lvF.position.set(0.56, ly, 0.985);
    shack.add(lvF);
    const lvS = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.045, 0.95), mats.steelDark);
    lvS.position.set(1.185, ly, 0);
    shack.add(lvS);
  }
  // Rooftop exhaust vent cowl
  const ventStack = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.34, 10), mats.steelDark);
  ventStack.position.set(0.55, 2.48, -0.35);
  shack.add(ventStack);
  const ventCap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.12, 10), mats.steelDark);
  ventCap.position.set(0.55, 2.68, -0.35);
  shack.add(ventCap);
  gMaint.add(shack);

  // Overhead 3-conduit main power bridge (主幹電源配管) from shack roof weatherhead into lower truss ring (y = 2.55 m)
  const pShackOut = new THREE.Vector3(-4.65, 2.42, -4.55);
  const pTrussIn = new THREE.Vector3(-1.75, 2.55, -1.75);
  const bridgePerp = new THREE.Vector3(0.707, 0, -0.707);
  // T3-09: Steel weatherhead mast & roof flashing flange at shack eave
  addCylinderBetween(gMaint, new THREE.Vector3(pShackOut.x, 2.26, pShackOut.z), new THREE.Vector3(pShackOut.x, 2.48, pShackOut.z), 0.11, 0.11, mats.steelDark, 10);
  const whHood = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.24), mats.steelDark);
  whHood.position.set(pShackOut.x, 2.48, pShackOut.z);
  whHood.rotation.y = Math.PI * 0.25;
  gMaint.add(whHood);
  for (const off of [-0.10, 0.0, 0.10]) {
    const b0 = pShackOut.clone().addScaledVector(bridgePerp, off);
    const b1 = pTrussIn.clone().addScaledVector(bridgePerp, off);
    addCylinderBetween(gMaint, b0, b1, 0.026, 0.026, mats.conduit, 6);
  }
  // Conduit tray support strut mid-span
  const pMidBridge = pShackOut.clone().lerp(pTrussIn, 0.5);
  addCylinderBetween(gMaint, new THREE.Vector3(pMidBridge.x, 0.0, pMidBridge.z), pMidBridge, 0.032, 0.032, mats.steelDark, 6);

  // 8) EXACTLY 250 Distributed 15kV 200V 50Hz Magnetic Potted Neon Transformers (0.28 x 0.12 x 0.12m)
  //    Zone A: 64 + Zone B: 96 + Zone C: 72 + Zone D: 18 = 250 units
  const txSpecs = [];
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI * 2) / 8;
    const tVec = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a));
    for (const ty of [2.604, 3.064]) {
      for (const s of [-0.39, -0.13, 0.13, 0.39]) {
        txSpecs.push({
          pos: new THREE.Vector3(2.15 * Math.cos(a), ty, 2.15 * Math.sin(a)).addScaledVector(tVec, s),
          yaw: -a, angle: a, sOff: s, conduitY: 2.55, conduitR: 2.48,
        });
      }
    }
  }
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI * 2) / 24;
    const tVec = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a));
    for (const ty of [SPHERE_CY + 0.11, SPHERE_CY + 0.49]) {
      for (const s of [-0.17, 0.17]) {
        txSpecs.push({
          pos: new THREE.Vector3((SPHERE_R - 0.04) * Math.cos(a), ty, (SPHERE_R - 0.04) * Math.sin(a)).addScaledVector(tVec, s),
          yaw: -a, angle: a, sOff: s, conduitY: SPHERE_CY, conduitR: SPHERE_R - 0.14,
        });
      }
    }
  }
  for (const sgn of [-1, 1]) {
    const latRad = THREE.MathUtils.degToRad(sgn * 35);
    const rRing = SPHERE_R * Math.cos(latRad) - 0.32;
    const rCond = SPHERE_R * Math.cos(latRad) - 0.38;
    const yRing = SPHERE_CY + SPHERE_R * Math.sin(latRad);
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI * 2) / 12;
      const tVec = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a));
      for (const s of [-0.30, 0.0, 0.30]) {
        txSpecs.push({
          pos: new THREE.Vector3(rRing * Math.cos(a), yRing, rRing * Math.sin(a)).addScaledVector(tVec, s),
          yaw: -a, angle: a, sOff: s, conduitY: yRing, conduitR: rCond,
        });
      }
    }
  }
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI * 2) / 6;
    const ca = Math.cos(a), sa = Math.sin(a);
    const tVec = new THREE.Vector3(-sa, 0, ca);
    // T3-07: Steel support bracket rail & tie-back struts seating Zone D transformers
    const pRailC = new THREE.Vector3(1.68 * ca, 15.025, 1.68 * sa);
    addCylinderBetween(gMaint, pRailC.clone().addScaledVector(tVec, -0.36), pRailC.clone().addScaledVector(tVec, 0.36), 0.018, 0.018, mats.steelDark, 6);
    addCylinderBetween(gMaint, new THREE.Vector3(1.42 * ca, 15.18, 1.42 * sa), pRailC, 0.016, 0.016, mats.steelDark, 5);
    for (const s of [-0.26, 0.0, 0.26]) {
      txSpecs.push({
        pos: new THREE.Vector3(1.68 * ca, 15.10, 1.68 * sa).addScaledVector(tVec, s),
        yaw: -a, angle: a, sOff: s, conduitY: 15.18, conduitR: 1.58,
      });
    }
  }
  const txBodyGeo = new THREE.BoxGeometry(0.125, 0.125, 0.28);
  const txBushGeo = new THREE.CylinderGeometry(0.015, 0.020, 0.075, 6);
  const txGtoGeo = new THREE.CylinderGeometry(0.0085, 0.0085, 1.0, 5);
  const txGlandGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.032, 6);
  const txInst = new THREE.InstancedMesh(txBodyGeo, mats.transformer, txSpecs.length);
  const bushInst = new THREE.InstancedMesh(txBushGeo, mats.porcelain, txSpecs.length * 2);
  // M-17: 2-segment high-voltage GTO lead cables from every bushing to the zone steel conduit ring (500 leads = 1,000 segs)
  const gtoInst = new THREE.InstancedMesh(txGtoGeo, mats.hvWire, txSpecs.length * 4);
  const glandInst = new THREE.InstancedMesh(txGlandGeo, mats.steelDark, txSpecs.length * 2);
  const txDummy = new THREE.Object3D();
  const upY = new THREE.Vector3(0, 1, 0);
  const segDir = new THREE.Vector3();
  const segMid = new THREE.Vector3();
  const setSegMatrix = (inst, index, p0, p1) => {
    segDir.subVectors(p1, p0);
    const len = segDir.length();
    segMid.copy(p0).addScaledVector(segDir, 0.5);
    txDummy.position.copy(segMid);
    txDummy.quaternion.setFromUnitVectors(upY, segDir.normalize());
    txDummy.scale.set(1, Math.max(0.001, len), 1);
    txDummy.updateMatrix();
    inst.setMatrixAt(index, txDummy.matrix);
  };

  txSpecs.forEach((sp, idx) => {
    txDummy.position.copy(sp.pos);
    txDummy.rotation.set(0, sp.yaw, 0);
    txDummy.scale.set(1, 1, 1);
    txDummy.updateMatrix();
    txInst.setMatrixAt(idx, txDummy.matrix);
    const ca = Math.cos(sp.angle), sa = Math.sin(sp.angle);
    const tVec = new THREE.Vector3(-sa, 0, ca);
    for (let bi = 0; bi < 2; bi++) {
      const offZ = bi === 0 ? -0.075 : 0.075;
      const bIdx = idx * 2 + bi;
      const pBushBase = sp.pos.clone().addScaledVector(tVec, offZ);
      txDummy.position.copy(pBushBase);
      txDummy.position.y += 0.095;
      txDummy.rotation.set(0, sp.yaw, 0);
      txDummy.scale.set(1, 1, 1);
      txDummy.updateMatrix();
      bushInst.setMatrixAt(bIdx, txDummy.matrix);

      // M-17: Route insulated HV GTO lead from bushing tip -> arched elbow -> conduit ring gland
      const pTip = pBushBase.clone();
      pTip.y += 0.132;
      const pConduit = new THREE.Vector3(sp.conduitR * ca, sp.conduitY, sp.conduitR * sa)
        .addScaledVector(tVec, sp.sOff + offZ * 0.65);
      const pElbow = new THREE.Vector3().lerpVectors(pTip, pConduit, 0.45);
      pElbow.y = Math.max(pTip.y, pConduit.y) + 0.09;

      setSegMatrix(gtoInst, idx * 4 + bi * 2, pTip, pElbow);
      setSegMatrix(gtoInst, idx * 4 + bi * 2 + 1, pElbow, pConduit);

      txDummy.position.copy(pConduit);
      txDummy.quaternion.setFromUnitVectors(upY, new THREE.Vector3(pElbow.x - pConduit.x, pElbow.y - pConduit.y, pElbow.z - pConduit.z).normalize());
      txDummy.scale.set(1, 1, 1);
      txDummy.updateMatrix();
      glandInst.setMatrixAt(bIdx, txDummy.matrix);
    }
  });
  gMaint.add(txInst, bushInst, gtoInst, glandInst);
  document.getElementById('stat-tx').textContent = txSpecs.length.toLocaleString();

  return { gPinion, gWeatherCovers, trussRivetCount: rivetPositions.length, sphereRivetCount1953: sphereRivetPositions1953.length };
}
