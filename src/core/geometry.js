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
    if (!n || n.lengthSq() < 1e-12) {
      return { u: new THREE.Vector3(1, 0, 0), v: new THREE.Vector3(0, 0, 1), n: new THREE.Vector3(0, 1, 0) };
    }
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

/** 中心が明るく縁へ薄れる、丸いにじみの絵柄（加算合成のスプライト用） */
export function makeSoftGlowSpriteMaterial() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g2 = c.getContext('2d');
  const g = g2.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0.00, 'rgba(255,255,255,1)');
  g.addColorStop(0.12, 'rgba(255,255,255,0.62)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.20)');
  g.addColorStop(0.70, 'rgba(255,255,255,0.045)');
  g.addColorStop(1.00, 'rgba(255,255,255,0)');
  g2.fillStyle = g;
  g2.fillRect(0, 0, 128, 128);
  return new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(c), transparent: true, opacity: 0.0,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
}

export function createNeonTubeHelper(addMeters) {
  return function addNeonTube(parent, pts, radius, pair, closed = false, tubularMult = 1, haloMult = 2.35) {
    if (!pts || pts.length < 2) return null;
    const cleanPts = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      if (pts[i].distanceToSquared(cleanPts[cleanPts.length - 1]) > 1e-10) {
        cleanPts.push(pts[i]);
      }
    }
    if (closed && cleanPts.length > 2 && cleanPts[cleanPts.length - 1].distanceToSquared(cleanPts[0]) <= 1e-10) {
      cleanPts.pop();
    }
    if (cleanPts.length < 2) return null;
    let totalLen = 0;
    for (let i = 0; i < cleanPts.length - 1; i++) totalLen += cleanPts[i].distanceTo(cleanPts[i + 1]);
    if (closed) totalLen += cleanPts[cleanPts.length - 1].distanceTo(cleanPts[0]);
    if (totalLen < 1e-5) return null;
    addMeters(totalLen);
    const curve = new THREE.CatmullRomCurve3(cleanPts, closed, 'catmullrom', 0.08);
    const tubSegs = Math.max(8, Math.round(cleanPts.length * tubularMult));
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
      [imCer, imFoot, imBind].forEach((im) => {
        im.frustumCulled = false;
        im.instanceMatrix.needsUpdate = true;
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
      imBolt.frustumCulled = false;
      imBolt.instanceMatrix.needsUpdate = true;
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
        if (t.lengthSq() < 1e-6) {
          t = Math.abs(n.x) < 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
          t.addScaledVector(n, -t.dot(n));
        }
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
        const mJ = new THREE.Matrix4().makeBasis(t, n.clone().negate(), b.clone().negate());
        dummy.position.copy(it.pos).addScaledVector(n, -0.052);
        dummy.quaternion.setFromRotationMatrix(mJ);
        dummy.updateMatrix();
        imJump.setMatrixAt(idx, dummy.matrix);
      });
      [imBootL, imBootR, imDarkL, imDarkR, imJump].forEach((im) => {
        im.frustumCulled = false;
        im.instanceMatrix.needsUpdate = true;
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
  [imSleeve, imCollar].forEach((im) => {
    im.frustumCulled = false;
    im.instanceMatrix.needsUpdate = true;
  });
  parent.add(imSleeve, imCollar);
}


/**
 * M-21: Builds an optional marine-grade red Fresnel aviation obstruction lantern
 * ("航空障害灯", off by default since Morinaga tower height ~42.4 m < 60 m statutory rule).
 */
export function addAviationObstructionLight(parent, yTip, mats) {
  const grp = new THREE.Group();
  grp.position.set(0, yTip, 0);
  grp.visible = false;

  // Cast-metal mounting collar & flanged junction base
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.068, 0.08, 12), mats.steelDark);
  base.position.y = 0.04;
  grp.add(base);

  // Red Fresnel ribbed glass globe
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xd81212,
    emissive: 0xff1a1a,
    emissiveIntensity: 2.2,
    roughness: 0.16,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    transparent: true,
    opacity: 0.92,
  });
  const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.062, 0.11, 14), glassMat);
  dome.position.y = 0.135;
  grp.add(dome);
  const capDome = new THREE.Mesh(new THREE.SphereGeometry(0.058, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), glassMat);
  capDome.position.y = 0.19;
  grp.add(capDome);

  // Fresnel horizontal lens ribs
  for (const ry of [0.10, 0.135, 0.17]) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.061, 0.005, 5, 14), glassMat);
    rib.rotation.x = Math.PI / 2;
    rib.position.y = ry;
    grp.add(rib);
  }

  // Soft red obstruction glow halo
  const haloMat = new THREE.MeshBasicMaterial({
    color: 0xff241a,
    transparent: true,
    opacity: 0.38,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const halo = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), haloMat);
  halo.position.y = 0.15;
  halo.userData.isGlow = true;
  grp.add(halo);

  // Stainless wire guard cage (4 vertical ribs + top ring)
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    addCylinderBetween(
      grp,
      new THREE.Vector3(0.072 * Math.cos(a), 0.07, 0.072 * Math.sin(a)),
      new THREE.Vector3(0.062 * Math.cos(a), 0.24, 0.062 * Math.sin(a)),
      0.004, 0.004, mats.bolt, 4
    );
  }
  const guardTop = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.0045, 5, 14), mats.bolt);
  guardTop.rotation.x = Math.PI / 2;
  guardTop.position.y = 0.24;
  grp.add(guardTop);

  parent.add(grp);
  return grp;
}

export {
  spherePt,
  addCylinderBetween,
  addAngleBeamBetween,
  addTubePath,
  basisFromNormal,
  makeStar2D,
};
