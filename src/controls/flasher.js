import { N_MERIDIANS, NEON_PALETTE } from '../constants.js';

/**
 * 1953 mechanical cam-drum flasher & wave/sweep neon circuit animation controller.
 */
export function createFlasherController(ctx) {
  const {
    meridianNeonGroups, latitudeNeonGroups, starNeonGroups,
    rimRed, letterWhite, letterYellow, spireWhite, spireYellow,
    neonCoolBounce, neonWarmBounce,
  } = ctx;
  let flashMode = 'all';

  function update(dt, t, envMode) {
const dayScale = envMode === 'day' ? 0.35 : (envMode === 'dusk' ? 0.85 : 1.0);
    const glowBase = envMode === 'day' ? 0.04 : (envMode === 'dusk' ? 0.16 : 0.26);

    // Mechanical cam-drum flasher clock (~5.5 contact steps/sec, 32-step drum cycle)
    const camStep = Math.floor(t * 5.5);
    const camPhase = camStep % 32;
    const phosphorLerp = Math.min(1.0, dt * 18.0); // ~55ms realistic gas/phosphor afterglow

    function setPair(pair, targetFactor) {
      const tgt = flashMode === 'off' ? 0.0 : targetFactor;
      if (pair._level === undefined) pair._level = tgt;
      pair._level += (tgt - pair._level) * (flashMode === 'cam' ? phosphorLerp : 0.35);
      const shimmer = 1.0 + 0.018 * Math.sin(t * 28.0 + (pair.phaseSeed || 0));
      const f = pair._level * (pair.microVar || 1.0) * shimmer;
      const isRedTube = (pair.baseHex === NEON_PALETTE.deepRed || pair.baseHex === NEON_PALETTE.red);
      pair.core.emissiveIntensity = (isRedTube ? 1.95 : 2.35) * f * dayScale;
      pair.glow.opacity = glowBase * (isRedTube ? 1.55 : 1.0) * f;
      if (pair.unlitColor && pair.litColor) {
        const litMix = Math.min(1.0, f * (envMode === 'day' ? 0.55 : 1.15));
        pair.core.color.copy(pair.unlitColor).lerp(pair.litColor, litMix);
        if (pair.isClear) {
          pair.core.opacity = 0.42 + 0.58 * litMix;
        }
      }
    }

    let merSum = 0;
    meridianNeonGroups.forEach((item) => {
      let f = 1.0;
      const phase = item.mIdx * 0.45 + item.track * 0.85;
      if (flashMode === 'cam') {
        // 1953 Cam-Drum Contactor: alternating crisp meridian chases + full-flash climax
        if (camPhase >= 28) {
          f = (camStep % 2 === 0) ? 1.0 : 0.12;
        } else {
          const ch = (item.mIdx + item.track * 2) % 6;
          const activeCh = camStep % 6;
          const prevCh = (camStep + 5) % 6;
          f = (ch === activeCh) ? 1.0 : (ch === prevCh ? 0.65 : 0.10);
        }
      } else if (flashMode === 'showa') {
        f = 0.30 + 0.70 * Math.max(0, Math.sin(t * 2.6 - phase));
      } else if (flashMode === 'meridian') {
        const wave = ((t * 5.5 - item.mIdx - item.track * 0.6) % N_MERIDIANS + N_MERIDIANS) % N_MERIDIANS;
        f = wave < 6 ? 1.0 : 0.15;
      } else if (flashMode === 'lat') {
        f = 0.25;
      }
      merSum += f;
      setPair(item.pair, f);
    });

    let latSum = 0;
    latitudeNeonGroups.forEach((item) => {
      let f = 1.0;
      const phase = item.lIdx * 0.65 + item.track * 0.9;
      if (flashMode === 'cam') {
        // Pole-to-equator symmetrical cascade on 5-ring half-globe channels
        const symBand = item.lIdx < 5 ? item.lIdx : (9 - item.lIdx); // 0 (pole) -> 4 (near equator)
        const waveBand = (camStep + item.track) % 5;
        if (camPhase >= 28) {
          f = 1.0;
        } else {
          f = (symBand === waveBand || symBand === (waveBand + 4) % 5) ? 1.0 : 0.12;
        }
      } else if (flashMode === 'showa' || flashMode === 'lat') {
        f = 0.25 + 0.75 * Math.max(0, Math.sin(t * 3.2 - phase));
      } else if (flashMode === 'meridian') {
        f = 0.30;
      }
      latSum += f;
      setPair(item.pair, f);
    });

    starNeonGroups.forEach((item, idx) => {
      let f = 1.0;
      if (flashMode === 'cam') {
        f = ((camStep + idx) % 3 !== 0) ? 1.0 : 0.18;
      } else if (flashMode !== 'all') {
        f = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * 4.2 + idx * 0.9));
      }
      setPair(item.pair, f);
    });

    setPair(rimRed, flashMode === 'off' ? 0.0 : 1.0);
    setPair(letterWhite, flashMode === 'off' ? 0.0 : 1.0);
    setPair(letterYellow, flashMode === 'off' ? 0.0 : 1.0);
    setPair(spireWhite, flashMode === 'off' ? 0.0 : (flashMode === 'cam' ? ((camStep % 2 === 0) ? 1.0 : 0.45) : (0.75 + 0.25 * Math.sin(t * 3.5))));
    setPair(spireYellow, flashMode === 'off' ? 0.0 : (flashMode === 'cam' ? ((camStep % 2 === 1) ? 1.0 : 0.45) : (0.75 + 0.25 * Math.cos(t * 3.5))));

    // Modulate bounce fill lights with live neon flasher energy
    const bounceScale = envMode === 'day' ? 0.08 : (envMode === 'dusk' ? 0.65 : 1.0);
    const merAvg = meridianNeonGroups.length ? (merSum / meridianNeonGroups.length) : 0.5;
    const latAvg = latitudeNeonGroups.length ? (latSum / latitudeNeonGroups.length) : 0.5;
    const activeFactor = flashMode === 'off' ? 0.0 : 1.0;
    neonCoolBounce.intensity = (0.28 + 0.42 * merAvg) * bounceScale * activeFactor;
    neonWarmBounce.intensity = (0.25 + 0.35 * latAvg) * bounceScale * activeFactor;
  }

  return {
    getMode: () => flashMode,
    setMode: (m) => { flashMode = m; },
    update,
  };
}
