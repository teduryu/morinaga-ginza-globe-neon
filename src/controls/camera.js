import { CAMERA_PRESETS } from '../constants.js';

/**
 * Smooth damped orbit/pan/zoom camera controller supporting mouse drag,
 * right/shift pan, trackpad wheel, and multi-touch pinch-to-zoom + 2-finger pan.
 * Dynamically adapts camera.near to camera distance to prevent far-view Z-fighting.
 */
export function createCameraController(camera, renderer) {
  const container = document.getElementById('viewport');
  const camState = {
    theta: 0.72,
    phi: 1.54,
    radius: 56.0,
    target: new THREE.Vector3(0.4, -3.2, 0),
    goalTheta: 0.72,
    goalPhi: 1.54,
    goalRadius: 56.0,
    goalTarget: new THREE.Vector3(0.4, -3.2, 0),
  };

  const activePointers = new Map();
  let dragging = false, panning = false, lastX = 0, lastY = 0;
  let lastPinchDist = null, lastPinchMidX = 0, lastPinchMidY = 0;

  function applyPanDelta(dx, dy) {
    const panScale = camState.goalRadius * 0.0014;
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 1);
    camState.goalTarget.addScaledVector(right, -dx * panScale);
    camState.goalTarget.addScaledVector(up, dy * panScale);
  }

  function updatePinchState() {
    if (activePointers.size === 2) {
      const pts = Array.from(activePointers.values());
      lastPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      lastPinchMidX = 0.5 * (pts[0].x + pts[1].x);
      lastPinchMidY = 0.5 * (pts[0].y + pts[1].y);
    } else {
      lastPinchDist = null;
    }
  }

  container.addEventListener('contextmenu', e => e.preventDefault());
  container.addEventListener('pointerdown', e => {
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { container.setPointerCapture(e.pointerId); } catch (_) {}
    if (activePointers.size === 1) {
      dragging = true;
      panning = e.button === 2 || e.shiftKey;
      lastX = e.clientX; lastY = e.clientY;
    } else if (activePointers.size === 2) {
      dragging = false;
      updatePinchState();
    }
  });
  container.addEventListener('pointermove', e => {
    if (!activePointers.has(e.pointerId)) return;
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (activePointers.size === 2) {
      const pts = Array.from(activePointers.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const midX = 0.5 * (pts[0].x + pts[1].x);
      const midY = 0.5 * (pts[0].y + pts[1].y);
      // T4-08: Guard both lastPinchDist and dist against <= 8 px spikes
      if (lastPinchDist !== null && lastPinchDist > 8 && dist > 8) {
        const scale = THREE.MathUtils.clamp(lastPinchDist / dist, 0.5, 2.0);
        camState.goalRadius = THREE.MathUtils.clamp(camState.goalRadius * scale, 1.4, 115);
        applyPanDelta(midX - lastPinchMidX, midY - lastPinchMidY);
      }
      lastPinchDist = dist;
      lastPinchMidX = midX;
      lastPinchMidY = midY;
      return;
    }
    if (!dragging || activePointers.size !== 1) return;
    const dx = e.clientX - lastX, dy = e.clientY - lastY;
    lastX = e.clientX; lastY = e.clientY;
    if (panning) {
      applyPanDelta(dx, dy);
    } else {
      camState.goalTheta -= dx * 0.0075;
      camState.goalPhi = THREE.MathUtils.clamp(camState.goalPhi - dy * 0.0075, 0.12, 2.45);
    }
  });
  function onPointerEnd(e) {
    activePointers.delete(e.pointerId);
    if (activePointers.size === 1) {
      const rem = Array.from(activePointers.values())[0];
      dragging = true; panning = false;
      lastX = rem.x; lastY = rem.y;
      lastPinchDist = null;
    } else if (activePointers.size === 0) {
      dragging = false; panning = false; lastPinchDist = null;
    } else {
      updatePinchState();
    }
  }
  container.addEventListener('pointerup', onPointerEnd);
  container.addEventListener('pointercancel', onPointerEnd);
  container.addEventListener('touchmove', e => {
    if (e.touches.length >= 2) e.preventDefault();
  }, { passive: false });
  container.addEventListener('wheel', e => {
    e.preventDefault();
    // T4-07: Exponential wheel zoom prevents sign-flip or snap on large deltaY bursts
    const clampedDelta = THREE.MathUtils.clamp(e.deltaY, -400, 400);
    const k = e.ctrlKey ? 0.006 : 0.001;
    camState.goalRadius = THREE.MathUtils.clamp(camState.goalRadius * Math.exp(clampedDelta * k), 1.4, 115);
  }, { passive: false });

  function setPreset(name) {
    if (!Object.prototype.hasOwnProperty.call(CAMERA_PRESETS, name)) return false;
    const p = CAMERA_PRESETS[name];
    if (!p) return false;
    // T4-15: Shortest-angle theta interpolation so multi-turn orbits do not unwind wildly
    const twoPi = Math.PI * 2;
    const delta = (((p.theta - camState.theta) % twoPi) + Math.PI * 3) % twoPi - Math.PI;
    camState.goalTheta = camState.theta + delta;
    camState.goalPhi = p.phi;
    camState.goalRadius = p.radius;
    camState.goalTarget.set(p.target[0], p.target[1], p.target[2]);
    return true;
  }

  function snapToPreset(name) {
    if (!Object.prototype.hasOwnProperty.call(CAMERA_PRESETS, name)) return false;
    const p = CAMERA_PRESETS[name];
    if (!p) return false;
    camState.goalTheta = p.theta;
    camState.goalPhi = p.phi;
    camState.goalRadius = p.radius;
    camState.goalTarget.set(p.target[0], p.target[1], p.target[2]);
    camState.theta = p.theta;
    camState.phi = p.phi;
    camState.radius = p.radius;
    camState.target.copy(camState.goalTarget);
    update(1 / 60);
    return true;
  }

  function update(dt = 1 / 60) {
    // T4-06: Frame-rate-independent exponential damping (matches 0.12/frame at 60 fps)
    const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : (1 / 60);
    const damp = 1.0 - Math.exp(-7.67 * safeDt);
    camState.theta += (camState.goalTheta - camState.theta) * damp;
    camState.phi += (camState.goalPhi - camState.phi) * damp;
    camState.radius += (camState.goalRadius - camState.radius) * damp;
    camState.target.lerp(camState.goalTarget, damp);

    // Dynamically scale near plane with camera distance for 6x-11x higher depth precision when zoomed out
    const desiredNear = THREE.MathUtils.clamp(camState.radius * 0.015, 0.25, 2.0);
    if (Math.abs(camera.near - desiredNear) > 0.02) {
      camera.near = desiredNear;
      camera.updateProjectionMatrix();
    }

    const sx = Math.sin(camState.phi) * Math.sin(camState.theta);
    const sy = Math.cos(camState.phi);
    const sz = Math.sin(camState.phi) * Math.cos(camState.theta);
    camera.position.set(
      camState.target.x + camState.radius * sx,
      camState.target.y + camState.radius * sy,
      camState.target.z + camState.radius * sz
    );
    camera.lookAt(camState.target);
    return camState.radius;
  }

  return { camState, setPreset, snapToPreset, update };
}
