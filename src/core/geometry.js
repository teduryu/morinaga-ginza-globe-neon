import { SPHERE_CY } from '../constants.js';

/**
 * Pure 3D geometry & instanced-hardware helpers shared across structure builders.
 */
function spherePt(r, latDeg, lonDeg) {
    const lat = THREE.MathUtils.degToRad(latDeg);
    const lon = THREE.MathUtils.degToRad(lonDeg);
    const cl = Math.cos(lat);
    return new THREE.Vector3(r * cl * Math.cos(lon), SPHERE_CY + r * Math.sin(lat), r * cl * Math.sin(lon));
  }

  function addCylinderBetween(parent, p0, p1, r0, r1, mat, segs = 8) {
    const d = new THREE.Vector3().subVectors(p1, p0);
    const len = d.length();
    if (len < 1e-5) return null;
    const geo = new THREE.CylinderGeometry(r1, r0, len, segs, 1, false);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(p0).addScaledVector(d, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
    parent.add(mesh);
    return mesh;
  }

  function addAngleBeamBetween(parent, p0, p1, legW, thick, mat) {
    const d = new THREE.Vector3().subVectors(p1, p0);
    const len = d.length();
    if (len < 1e-5) return;
    const axis = d.clone().normalize();
    const ref = Math.abs(axis.y) < 0.92 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const u = new THREE.Vector3().crossVectors(ref, axis).normalize();
    const v = new THREE.Vector3().crossVectors(u, axis).normalize();
    const m4 = new THREE.Matrix4().makeBasis(u, axis, v);
    const q = new THREE.Quaternion().setFromRotationMatrix(m4);
    const mid = p0.clone().addScaledVector(d, 0.5);
    const f1 = new THREE.Mesh(new THREE.BoxGeometry(legW, len, thick), mat);
    f1.position.copy(mid).addScaledVector(u, legW * 0.5 - thick * 0.5);
    f1.quaternion.copy(q);
    const f2 = new THREE.Mesh(new THREE.BoxGeometry(thick, len, legW), mat);
    f2.position.copy(mid).addScaledVector(v, legW * 0.5 - thick * 0.5);
    f2.quaternion.copy(q);
    parent.add(f1, f2);
  }

  function addTubePath(parent, pts, radius, mat, closed = false, segs = 6, tubularMult = 1) {
    if (pts.length < 2) return null;
    const curve = new THREE.CatmullRomCurve3(pts, closed, 'catmullrom', 0.08);
    const tubSegs = Math.max(8, Math.round(pts.length * tubularMult));
    const geo = new THREE.TubeGeometry(curve, tubSegs, radius, segs, closed);
    const mesh = new THREE.Mesh(geo, mat);
    parent.add(mesh);
    return mesh;
  }

  function basisFromNormal(n) {
    const nn = n.clone().normalize();
    const ref = Math.abs(nn.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const u = new THREE.Vector3().crossVectors(ref, nn).normalize();
    const v = new THREE.Vector3().crossVectors(nn, u).normalize();
    return { u, v, n: nn };
  }

  function makeStar2D(rOut) {
    const rIn = rOut * 0.382;
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const a = Math.PI / 2 + (i * Math.PI) / 5;
      const r = i % 2 === 0 ? rOut : rIn;
      pts.push([r * Math.cos(a), r * Math.sin(a)]);
    }
    return pts;
  }

export function createNeonTubeHelper(addMeters) {
  return function addNeonTube(parent, pts, radius, pair, closed = false, tubularMult = 1, haloMult = 2.35) {
    if (pts.length < 2) return;
    for (let i = 0; i < pts.length - 1; i++) addMeters(pts[i].distanceTo(pts[i + 1]));
    if (closed) addMeters(pts[pts.length - 1].distanceTo(pts[0]));
    const curve = new THREE.CatmullRomCurve3(pts, closed, 'catmullrom', 0.08);
    const tubSegs = Math.max(8, Math.round(pts.length * tubularMult));
    const core = new THREE.Mesh(new THREE.TubeGeometry(curve, tubSegs, radius, 6, closed), pair.core);
    const halo = new THREE.Mesh(new THREE.TubeGeometry(curve, tubSegs, radius * haloMult, 6, closed), pair.glow);
    halo.userData.isGlow = true;
    parent.add(core, halo);
    return { core, halo };
  };
}

export function buildHardwareInstances(parent, insList, boltList, bootList, mats) {

    const upY = new THREE.Vector3(0, 1, 0);
    const dummy = new THREE.Object3D();

    if (insList.length) {
      // 3-shed fluted porcelain insulator profile via LatheGeometry (波状ひだ付き磁器碍子)
      const lathePts = [
        new THREE.Vector2(0.001, 0.14), new THREE.Vector2(0.013, 0.15),
        new THREE.Vector2(0.019, 0.28), new THREE.Vector2(0.011, 0.34),
        new THREE.Vector2(0.019, 0.48), new THREE.Vector2(0.011, 0.54),
        new THREE.Vector2(0.018, 0.68), new THREE.Vector2(0.012, 0.78),
        new THREE.Vector2(0.001, 0.79)
      ];
      const geoCer = new THREE.LatheGeometry(lathePts, 8);
      const geoFoot = new THREE.CylinderGeometry(0.014, 0.021, 0.16, 6);
      const geoBind = new THREE.TorusGeometry(0.020, 0.0038, 5, 10);
      const imCer = new THREE.InstancedMesh(geoCer, mats.porcelain, insList.length);
      const imFoot = new THREE.InstancedMesh(geoFoot, mats.steelDark, insList.length);
      const imBind = new THREE.InstancedMesh(geoBind, mats.brass, insList.length);
      insList.forEach((it, idx) => {
        const n = it.normal.clone().normalize();
        const q = new THREE.Quaternion().setFromUnitVectors(upY, n);
        dummy.position.copy(it.pos);
        dummy.quaternion.copy(q);
        dummy.scale.set(1, it.height, 1);
        dummy.updateMatrix();
        imCer.setMatrixAt(idx, dummy.matrix);

        dummy.position.copy(it.pos).addScaledVector(n, it.height * 0.08);
        dummy.scale.set(1, it.height, 1);
        dummy.updateMatrix();
        imFoot.setMatrixAt(idx, dummy.matrix);

        // Copper/brass binding wire loop wrapping the neon glass tube at top of insulator
        dummy.position.copy(it.pos).addScaledVector(n, it.height * 1.0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        imBind.setMatrixAt(idx, dummy.matrix);
      });
      parent.add(imCer, imFoot, imBind);
    }

    if (boltList.length) {
      const geoBolt = new THREE.CylinderGeometry(0.016, 0.016, 0.018, 6);
      const imBolt = new THREE.InstancedMesh(geoBolt, mats.bolt, boltList.length);
      boltList.forEach((it, idx) => {
        const n = it.normal.clone().normalize();
        dummy.position.copy(it.pos).addScaledVector(n, 0.009 * it.scale);
        dummy.quaternion.setFromUnitVectors(upY, n);
        dummy.scale.setScalar(it.scale);
        dummy.updateMatrix();
        imBolt.setMatrixAt(idx, dummy.matrix);
      });
      parent.add(imBolt);
    }

    if (bootList.length) {
      // Paired 90-degree double-back electrode boots + U-loop HV GTO jumper cable
      const geoBoot = new THREE.CylinderGeometry(0.018, 0.014, 0.056, 6);
      const geoJumper = new THREE.TorusGeometry(0.026, 0.0065, 5, 10, Math.PI);
      const geoDark = new THREE.CylinderGeometry(0.017, 0.017, 0.036, 7);
      const imBootL = new THREE.InstancedMesh(geoBoot, mats.rubberBoot, bootList.length);
      const imBootR = new THREE.InstancedMesh(geoBoot, mats.rubberBoot, bootList.length);
      const imDarkL = new THREE.InstancedMesh(geoDark, mats.electrodeDark, bootList.length);
      const imDarkR = new THREE.InstancedMesh(geoDark, mats.electrodeDark, bootList.length);
      const imJump = new THREE.InstancedMesh(geoJumper, mats.hvWire, bootList.length);
      bootList.forEach((it, idx) => {
        const n = it.normal.clone().normalize();
        let t = (it.tangent ? it.tangent.clone() : new THREE.Vector3(1, 0, 0));
        t.addScaledVector(n, -t.dot(n));
        if (t.lengthSq() < 1e-6) t.set(1, 0, 0);
        t.normalize();
        const b = new THREE.Vector3().crossVectors(t, n).normalize();
        const q = new THREE.Quaternion().setFromUnitVectors(upY, n);

        dummy.position.copy(it.pos).addScaledVector(t, -0.024).addScaledVector(n, -0.026);
        dummy.quaternion.copy(q);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        imBootL.setMatrixAt(idx, dummy.matrix);

        dummy.position.copy(it.pos).addScaledVector(t, 0.024).addScaledVector(n, -0.026);
        dummy.updateMatrix();
        imBootR.setMatrixAt(idx, dummy.matrix);

        dummy.position.copy(it.pos).addScaledVector(t, -0.024).addScaledVector(n, 0.004);
        dummy.updateMatrix();
        imDarkL.setMatrixAt(idx, dummy.matrix);
        dummy.position.copy(it.pos).addScaledVector(t, 0.024).addScaledVector(n, 0.004);
        dummy.updateMatrix();
        imDarkR.setMatrixAt(idx, dummy.matrix);

        // U-loop jumper bridging the two electrode boots on the frame side
        const mJ = new THREE.Matrix4().makeBasis(t, n.clone().negate(), b);
        dummy.position.copy(it.pos).addScaledVector(n, -0.052);
        dummy.quaternion.setFromRotationMatrix(mJ);
        dummy.updateMatrix();
        imJump.setMatrixAt(idx, dummy.matrix);
      });
      parent.add(imBootL, imBootR, imDarkL, imDarkR, imJump);
    }
  }


/**
 * M-16: Walks a neon polyline at ~segLen (default 1.5 m) intervals and records
 * physical glass-tube segmentation joints & black blockout paint ("黒塗り遮光")
 * crossover sleeves for instanced rendering.
 */
export function collectTubeSegmentation(pts, radius, closed = false, segLen = 1.5, outList = []) {
  if (!pts || pts.length < 2) return outList;
  const n = closed ? pts.length : pts.length - 1;
  let acc = segLen * 0.5;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const d = b.distanceTo(a);
    if (d < 1e-5) continue;
    let cursor = 0;
    while (acc + (d - cursor) >= segLen) {
      const step = segLen - acc;
      cursor += step;
      const t = cursor / d;
      const pos = new THREE.Vector3().lerpVectors(a, b, t);
      const dir = new THREE.Vector3().subVectors(b, a).normalize();
      outList.push({ pos, dir, radius });
      acc = 0;
    }
    acc += (d - cursor);
  }
  return outList;
}

/**
 * M-16: Builds instanced opaque black blockout sleeves ("黒塗り遮光ペイント")
 * and thin electrode transition collars at physical ~1.5 m glass tube breaks.
 */
export function buildTubeBlockoutInstances(parent, segList, mats) {
  if (!segList || !segList.length) return;
  const upY = new THREE.Vector3(0, 1, 0);
  const dummy = new THREE.Object3D();

  // Opaque black blockout sleeve slightly wider than the neon glass tube
  const geoSleeve = new THREE.CylinderGeometry(1.22, 1.22, 0.088, 7);
  // Subtle metallic/dark collar rings at both ends of the blacked-out return joint
  const geoCollar = new THREE.TorusGeometry(1.26, 0.16, 5, 8);
  geoCollar.rotateX(Math.PI / 2);

  const imSleeve = new THREE.InstancedMesh(geoSleeve, mats.electrodeDark, segList.length);
  const imCollar = new THREE.InstancedMesh(geoCollar, mats.steelDark, segList.length * 2);

  segList.forEach((it, idx) => {
    const q = new THREE.Quaternion().setFromUnitVectors(upY, it.dir);
    dummy.position.copy(it.pos);
    dummy.quaternion.copy(q);
    dummy.scale.set(it.radius, 1, it.radius);
    dummy.updateMatrix();
    imSleeve.setMatrixAt(idx, dummy.matrix);

    for (let s = 0; s < 2; s++) {
      const off = (s === 0 ? -0.044 : 0.044);
      dummy.position.copy(it.pos).addScaledVector(it.dir, off);
      dummy.quaternion.copy(q);
      dummy.scale.set(it.radius, it.radius, it.radius);
      dummy.updateMatrix();
      imCollar.setMatrixAt(idx * 2 + s, dummy.matrix);
    }
  });
  parent.add(imSleeve, imCollar);
}

export {
  spherePt,
  addCylinderBetween,
  addAngleBeamBetween,
  addTubePath,
  basisFromNormal,
  makeStar2D,
};
