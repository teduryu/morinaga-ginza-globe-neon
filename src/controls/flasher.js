import { NEON_PALETTE } from '../constants.js';

/**
 * Mechanical cam-drum flasher & wave/sweep neon circuit animation controller
 * supporting both the 1953 Original (36x17 grid) and 1960s-1983 Remodeled (24 stripes + white band).
 */
export function createFlasherController(ctx) {
  const {
    // 1953 Original
    meridianNeonGroups, latitudeNeonGroups, starNeonGroups,
    rimRed, letterWhite, letterYellow, spireWhite, spireYellow,
    letterFaceMat,
    // 1960s-1983 Remodeled
    stripeBrightGroups = [], stripeDarkGroups = [],
    bandGroundWhite, letterRed1960s, angelRed1960s,
    crownWarm, crownWhite,
    stripeWhiteMat1960s, stripeTealMat1960s,
    bandDrumWhiteMat1960s, letterFaceRedMat1960s, angelPlateWhiteMat1960s,
    // Shared bounce lights & getters
    neonCoolBounce, neonWarmBounce,
    getEra = () => '1953',
    getPaletteMode = () => 'photo',
  } = ctx;

  let flashMode = 'all';

  function update(dt, t, envMode) {
    const era = getEra();
    const paletteMode = getPaletteMode();
    const dayScale = envMode === 'day' ? 0.35 : (envMode === 'dusk' ? 0.85 : 1.0);
    const glowBase = envMode === 'day' ? 0.04 : (envMode === 'dusk' ? 0.16 : 0.26);

    // Mechanical cam-drum flasher clock (~5.5 contact steps/sec, 32-step drum cycle)
    const camStep = Math.floor(t * 5.5);
    const camPhase = camStep % 32;
    const phosphorLerp = Math.min(1.0, dt * 18.0); // ~55ms realistic gas/phosphor afterglow

    function setPair(pair, targetFactor, emissiveBoost = 1.0) {
      if (!pair) return;
      const tgt = flashMode === 'off' ? 0.0 : targetFactor;
      if (pair._level === undefined) pair._level = tgt;
      pair._level += (tgt - pair._level) * (flashMode === 'cam' ? phosphorLerp : 0.35);
      const shimmer = 1.0 + 0.018 * Math.sin(t * 28.0 + (pair.phaseSeed || 0));
      const f = pair._level * (pair.microVar || 1.0) * shimmer;
      const isRedTube = (pair.baseHex === NEON_PALETTE.deepRed || pair.baseHex === NEON_PALETTE.red || pair.baseHex === NEON_PALETTE.crimson);
      pair.core.emissiveIntensity = (isRedTube ? 2.05 : 2.35) * emissiveBoost * f * dayScale;
      pair.glow.opacity = glowBase * (isRedTube ? 1.55 : 1.0) * f;
      if (pair.unlitColor && pair.litColor) {
        const litMix = Math.min(1.0, f * (envMode === 'day' ? 0.55 : 1.15));
        pair.core.color.copy(pair.unlitColor).lerp(pair.litColor, litMix);
        if (pair.isClear) {
          pair.core.opacity = 0.42 + 0.58 * litMix;
        }
      }
    }

    const activeFactor = flashMode === 'off' ? 0.0 : 1.0;
    const bounceScale = envMode === 'day' ? 0.08 : (envMode === 'dusk' ? 0.65 : 1.0);

    if (era === '1953') {
      let merSum = 0;
      meridianNeonGroups.forEach((item) => {
        let f = 1.0;
        if (flashMode === 'cam') {
          if (camPhase >= 28) {
            f = (camStep % 2 === 0) ? 1.0 : 0.12;
          } else {
            const ch = (item.mIdx + item.track * 2) % 6;
            const activeCh = camStep % 6;
            const prevCh = (camStep + 5) % 6;
            f = (ch === activeCh) ? 1.0 : (ch === prevCh ? 0.65 : 0.10);
          }
        }
        merSum += f;
        setPair(item.pair, f);
      });

      let latSum = 0;
      latitudeNeonGroups.forEach((item) => {
        let f = 1.0;
        if (flashMode === 'cam') {
          const symBand = item.lIdx < 5 ? item.lIdx : (9 - item.lIdx);
          const waveBand = (camStep + item.track) % 5;
          if (camPhase >= 28) {
            f = 1.0;
          } else {
            f = (symBand === waveBand || symBand === (waveBand + 4) % 5) ? 1.0 : 0.12;
          }
        }
        latSum += f;
        setPair(item.pair, f);
      });

      starNeonGroups.forEach((item, idx) => {
        let f = 1.0;
        if (flashMode === 'cam') {
          f = ((camStep + idx) % 3 !== 0) ? 1.0 : 0.18;
        }
        setPair(item.pair, f);
      });

      setPair(rimRed, activeFactor);
      setPair(letterWhite, activeFactor);
      setPair(letterYellow, activeFactor);
      if (letterFaceMat) {
        const targetFaceGlow = flashMode === 'off' ? 0.0 : (envMode === 'day' ? 0.22 : (envMode === 'dusk' ? 0.62 : 0.82));
        if (letterFaceMat._glowLevel === undefined) letterFaceMat._glowLevel = targetFaceGlow;
        letterFaceMat._glowLevel += (targetFaceGlow - letterFaceMat._glowLevel) * 0.25;
        letterFaceMat.emissiveIntensity = letterFaceMat._glowLevel;
      }
      setPair(spireWhite, flashMode === 'off' ? 0.0 : (flashMode === 'cam' ? ((camStep % 2 === 0) ? 1.0 : 0.45) : (0.75 + 0.25 * Math.sin(t * 3.5))));
      setPair(spireYellow, flashMode === 'off' ? 0.0 : (flashMode === 'cam' ? ((camStep % 2 === 1) ? 1.0 : 0.45) : (0.75 + 0.25 * Math.cos(t * 3.5))));

      const merAvg = meridianNeonGroups.length ? (merSum / meridianNeonGroups.length) : 0.5;
      const latAvg = latitudeNeonGroups.length ? (latSum / latitudeNeonGroups.length) : 0.5;
      neonCoolBounce.intensity = (0.28 + 0.42 * merAvg) * bounceScale * activeFactor;
      neonWarmBounce.intensity = (0.25 + 0.35 * latAvg) * bounceScale * activeFactor;
    } else {
      // 1960s-1983 Remodeled Version flasher logic
      let brightSum = 0;
      const isDualColor = (paletteMode === 'seven');

      stripeBrightGroups.forEach((item) => {
        let f = 1.0;
        if (flashMode === 'cam') {
          if (camPhase >= 26) {
            f = (camStep % 2 === 0) ? 1.0 : 0.22;
          } else {
            // Rotating meridian stripe wave around the 24 vertical ribs
            const ch = item.sIdx % 6;
            const activeCh = camStep % 6;
            const prevCh = (camStep + 5) % 6;
            const prev2Ch = (camStep + 4) % 6;
            f = (ch === activeCh) ? 1.0 : (ch === prevCh ? 0.72 : (ch === prev2Ch ? 0.35 : 0.14));
          }
        }
        brightSum += f;
        setPair(item.pair, f, 0.92);
      });

      stripeDarkGroups.forEach((item) => {
        if (item.group) item.group.visible = isDualColor;
        let f = 0.0;
        if (isDualColor) {
          if (flashMode === 'all') {
            f = 0.85;
          } else if (flashMode === 'cam') {
            const ch = (item.sIdx + 3) % 6;
            const activeCh = camStep % 6;
            f = (ch === activeCh || camPhase >= 26) ? 0.92 : 0.08;
          }
        }
        setPair(item.pair, f, 0.85);
      });

      // Equatorial white neon ground stays steadily luminous; red letters pop vividly on top
      setPair(bandGroundWhite, activeFactor, 0.96);
      setPair(letterRed1960s, activeFactor, 1.15);
      setPair(angelRed1960s, activeFactor, 1.10);

      // Crown neon tips shimmer softly or alternate in cam mode
      setPair(crownWarm, flashMode === 'off' ? 0.0 : (flashMode === 'cam' ? ((camStep % 2 === 0) ? 1.0 : 0.30) : (0.82 + 0.18 * Math.sin(t * 3.0))));
      setPair(crownWhite, flashMode === 'off' ? 0.0 : (flashMode === 'cam' ? ((camStep % 2 === 1) ? 1.0 : 0.30) : (0.82 + 0.18 * Math.cos(t * 3.0))));

      // Surface bounce / backing reflector glow (off in bright daylight so painted colors read purely)
      const isNightLike = envMode !== 'day';
      const envGlow = envMode === 'night' ? 1.0 : (envMode === 'dusk' ? 0.72 : 0.0);
      const avgBright = stripeBrightGroups.length ? (brightSum / stripeBrightGroups.length) : 1.0;

      if (stripeWhiteMat1960s) {
        stripeWhiteMat1960s.emissiveIntensity = isNightLike ? (0.42 * avgBright * activeFactor * envGlow) : 0.0;
      }
      if (stripeTealMat1960s) {
        stripeTealMat1960s.emissiveIntensity = isNightLike ? ((isDualColor ? 0.32 : 0.05) * activeFactor * envGlow) : 0.0;
      }
      if (bandDrumWhiteMat1960s) {
        bandDrumWhiteMat1960s.emissiveIntensity = isNightLike ? (0.82 * activeFactor * envGlow) : 0.0;
      }
      if (letterFaceRedMat1960s) {
        letterFaceRedMat1960s.emissiveIntensity = isNightLike ? (0.95 * activeFactor * envGlow) : 0.08;
      }
      if (angelPlateWhiteMat1960s) {
        angelPlateWhiteMat1960s.emissiveIntensity = isNightLike ? (0.85 * activeFactor * envGlow) : 0.0;
      }

      neonCoolBounce.intensity = (0.35 + 0.45 * avgBright) * bounceScale * activeFactor;
      neonWarmBounce.intensity = 0.32 * bounceScale * activeFactor;
    }
  }

  return {
    getMode: () => flashMode,
    setMode: (m) => { flashMode = m; },
    update,
  };
}
