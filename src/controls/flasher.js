import { NEON_PALETTE } from '../constants.js';

/**
 * Authentic Showa-era mechanical cam-drum & relay neon flasher controller
 * grounded in archival footage:
 * - 1953 Original: brisk meridian & latitude lattice chase (NEONミュージアム #1 / TBS archival clip)
 * - 1960s-1983 Remodeled: 12-second 4-phase sequence observed in 1963 IMPC, 1964 British Pathé,
 *   1966 8mm Ginza color film, and 1968 TBS Sparkle footage:
 *     Phase 1 (0.0-3.5s): 12 mint-white stripes + white equatorial band & rose-red rim + red letters/Angel ON
 *     Phase 2 (3.5-7.0s): Equatorial band & red rim OFF; red letters & white Angel Mark pop against dark band
 *     Phase 3 (7.0-9.5s): Alternate 12 stripes switch to warm golden-amber; equatorial band & rim back ON
 *     Phase 4 (9.5-12.0s): All 24 vertical stripes lit together + full equatorial band & letters ON
 *     Top Crown (continuous): alternating crimson-red & cool-white beacon tips twinkling (~0.45s beat)
 */
export function createFlasherController(ctx) {
  const {
    // 1953 Original
    meridianNeonGroups, latitudeNeonGroups, starNeonGroups,
    letterWhite, letterYellow, letterCharGroups = [], spireWhite, spireYellow,
    letterFaceMat,
    // 1960s-1983 Remodeled
    stripeBrightGroups = [], stripeDarkGroups = [],
    gBandWhiteRows1960s = null,
    bandGroundWhite, bandRimRed1960s, letterRed1960s, angelRed1960s,
    crownRed, crownWhite,
    stripeWhiteMat1960s, stripeTealMat1960s,
    bandDrumWhiteMat1960s, letterFaceRedMat1960s, angelFaceMat1960s,
    // Shared bounce lights & getters
    neonCoolBounce, neonWarmBounce, neonRoofSpill,
    getEra = () => '1960s',
    getPaletteMode = () => 'photo',
  } = ctx;

  let flashMode = 'cam';
  let lastEra = null;
  let lastFlashMode = null;
  let lastInstantSnap = false;

  const warmGoldEmissive = new THREE.Color(0xd99b26);
  const emeraldTealEmissive = new THREE.Color(0x168a68);
  const cMintBounce = new THREE.Color(0x9ef5d8);
  const cGoldBounce = new THREE.Color(0xffc64a);
  const cEmeraldBounce = new THREE.Color(0x2ce892);
  const cRoseWhiteBounce = new THREE.Color(0xffd6e2);
  const cCrimsonBounce = new THREE.Color(0xff2622);
  const cGoldWhiteBounce = new THREE.Color(0xffe6b0);
  const cCyan53Bounce = new THREE.Color(0x90d8ff);
  const cWarm53Bounce = new THREE.Color(0xff5a36);

  function update(dt, t, envMode, instantSnap = false, cameraRadius = 56) {
    const era = getEra();
    const paletteMode = getPaletteMode();
    // T4-05: Reset per-pair kinetic state on era, flashMode, or timeOverride transition
    const forceSnap = instantSnap || (era !== lastEra) || (flashMode !== lastFlashMode) || (instantSnap !== lastInstantSnap);
    lastEra = era;
    lastFlashMode = flashMode;
    lastInstantSnap = instantSnap;
    const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : (1 / 60);
    const dayScale = envMode === 'day' ? 0.35 : (envMode === 'dusk' ? 0.85 : 1.0);
    const glowBase = envMode === 'day' ? 0.04 : (envMode === 'dusk' ? 0.16 : 0.26);

    // M-23: 1953 30-step copper-finger cam-drum cycle (12.0 s full cycle = 2.5 steps/s, deterministic with ?t=)
    //   Steps  0..9  (0.0-4.0s): 簾落し (top-to-bottom latitude curtain drop)
    //   Steps 10..19 (4.0-8.0s): 横開き (symmetric horizontal meridian opening)
    //   Steps 20..29 (8.0-12.0s): 文字書 (letter-by-letter write-on + full-lit finale)
    const camStep30 = Math.floor((((t % 12.0) + 12.0) % 12.0) * 2.5) % 30;

    function setPair(pair, targetFactor, emissiveBoost = 1.0) {
      if (!pair) return;
      const tgt = flashMode === 'off' ? 0.0 : targetFactor;
      const isRedTube = (
        pair.baseHex === NEON_PALETTE.deepRed ||
        pair.baseHex === NEON_PALETTE.red ||
        pair.baseHex === NEON_PALETTE.crimson ||
        pair.baseHex === NEON_PALETTE.rosePink
      );

      // M-24 / T4-05 / T4-06: Distinct electrical rise/decay kinetics (pure Neon fast strike/cut vs. Hg-Ar phosphor afterglow)
      // with frame-rate-independent exponential damping and copper-finger relay contact chatter on OFF -> ON transitions
      if (pair._level === undefined || forceSnap) {
        pair._level = tgt;
        pair._prevTgt = tgt;
        pair._chatterT = 0.0;
      } else {
        if (flashMode === 'cam' && (pair._prevTgt || 0) < 0.30 && tgt > 0.70) {
          pair._chatterT = 0.065; // ~65 ms copper-finger contact bounce window
        }
        pair._prevTgt = tgt;
        const rising = tgt > pair._level;
        const rate = isRedTube
          ? (rising ? 48.0 : 34.0)  // Pure neon gas: crisp ~20ms strike / ~30ms cut-off
          : (rising ? 24.0 : 11.0); // Hg-Ar phosphor: softer ~40ms strike / ~90ms warm afterglow
        const k = flashMode === 'cam' ? rate : 22.0;
        const alpha = 1.0 - Math.exp(-k * safeDt);
        pair._level += (tgt - pair._level) * alpha;
        if (pair._chatterT > 0.0) {
          pair._chatterT = Math.max(0.0, pair._chatterT - safeDt);
        }
      }

      // M-24 / T4-04: Sub-Nyquist visual shimmer (17 Hz + 23 Hz, both < 30 Hz Nyquist at 60 fps)
      // representing East Japan 50 Hz AC discharge ripple without 60 fps beat aliasing
      const seed = pair.phaseSeed || 0;
      const rippleAmp = isRedTube ? 0.028 : 0.010;
      const shimmerWave = 0.65 * Math.sin(t * Math.PI * 34.0 + seed * 3.17) + 0.35 * Math.sin(t * Math.PI * 46.0 + seed * 5.13);
      const acRipple = 1.0 + rippleAmp * shimmerWave;
      // Sub-Nyquist (~20.7 Hz) decaying mechanical contact chatter dip
      const chatterEnv = pair._chatterT / 0.065;
      const chatterDip = (pair._chatterT > 0.0 && !forceSnap)
        ? (1.0 - 0.30 * chatterEnv * Math.max(0.0, Math.sin(pair._chatterT * 130.0 + seed)))
        : 1.0;

      const f = pair._level * (pair.microVar || 1.0) * acRipple * chatterDip;
      pair.core.emissiveIntensity = (isRedTube ? 2.05 : 2.35) * emissiveBoost * f * dayScale;
      pair.glow.opacity = glowBase * (isRedTube ? 1.55 : 1.0) * f;
      if (pair.uNeonLit) {
        pair.uNeonLit.value = Math.min(1.0, Math.max(0.0, f * dayScale));
      }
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
      // M-23: 1954 IEEJ primary-paper 30-step copper-finger flasher
      //   Mode 0 (steps 0..9):   簾落し — North-to-South cascading curtain drop
      //   Mode 1 (steps 10..19): 横開き — Symmetric horizontal meridian opening
      //   Mode 2 (steps 20..29): 文字書 — Sequential letter-by-letter write-on + full finale
      const mode53 = Math.floor(camStep30 / 10); // 0, 1, or 2
      const subStep = camStep30 % 10;            // 0..9
      const nLatTiers = 11;                      // LAT_DEGS length (0 = -75° South .. 10 = +75° North)
      const nMer = 24;

      let merSum = 0;
      meridianNeonGroups.forEach((item) => {
        let f = 1.0;
        if (flashMode === 'cam') {
          if (mode53 === 0) {
            // 簾落し: subtle shimmer on meridians while latitude curtain drops
            const ch = (item.mIdx + item.track) % 4;
            f = (ch === (subStep % 4)) ? 0.85 : 0.22;
          } else if (mode53 === 1) {
            // 横開き: symmetric horizontal opening from 0°/180° outward to ±90°
            const halfM = item.mIdx % (nMer / 2); // 0..11
            const distFromCenter = Math.min(halfM, (nMer / 2) - halfM); // 0..6
            const openSpan = Math.min(6, Math.floor((subStep + 1) * 0.72));
            f = (distFromCenter <= openSpan) ? 1.0 : 0.08;
          } else {
            // 文字書: gentle globe backdrop during letter write-on, full blaze on steps 28..29
            f = (subStep >= 8) ? 1.0 : (((item.mIdx + item.track) % 2 === 0) ? 0.55 : 0.16);
          }
        }
        merSum += f;
        setPair(item.pair, f);
      });

      let latSum = 0;
      latitudeNeonGroups.forEach((item) => {
        let f = 1.0;
        if (flashMode === 'cam') {
          if (mode53 === 0) {
            // 簾落し: cascade top (+75°, lIdx=10) down to bottom (-75°, lIdx=0)
            const topDownIdx = (nLatTiers - 1) - item.lIdx; // 0 (North) .. 10 (South)
            const dropFront = Math.min(nLatTiers - 1, Math.floor((subStep + 1) * 1.15));
            f = (topDownIdx <= dropFront) ? 1.0 : 0.06;
          } else if (mode53 === 1) {
            // 横開き: alternating latitude bands pulse along with meridian opening
            f = ((item.lIdx + subStep + item.track) % 3 !== 0) ? 0.92 : 0.24;
          } else {
            // 文字書: full-lit globe finale on steps 28..29
            f = (subStep >= 8) ? 1.0 : 0.35;
          }
        }
        latSum += f;
        setPair(item.pair, f);
      });

      starNeonGroups.forEach((item, idx) => {
        let f = 1.0;
        if (flashMode === 'cam') {
          if (mode53 === 0) {
            // Upper stars (idx >= 8) ignite earlier during 簾落し
            const isNorth = idx >= 8;
            f = (isNorth ? subStep >= 1 : subStep >= 5) ? 1.0 : 0.12;
          } else if (mode53 === 1) {
            f = ((camStep30 + idx) % 2 === 0) ? 1.0 : 0.20;
          } else {
            f = (subStep >= 8) ? 1.0 : (((camStep30 + idx) % 3 !== 0) ? 0.85 : 0.15);
          }
        }
        setPair(item.pair, f);
      });

      // M-23: Per-character "文字書" (steps 20..27 sequential write-on, steps 28..29 full hold)
      let letterAvg = activeFactor;
      if (letterCharGroups.length > 0) {
        let lSum = 0;
        letterCharGroups.forEach((cg) => {
          let f = activeFactor;
          if (flashMode === 'cam' && mode53 === 2) {
            const totalSide = cg.side === 'front' ? 10 : 8;
            const litCount = subStep >= 8 ? totalSide : Math.ceil(((subStep + 1) / 8) * totalSide);
            f = (cg.orderIdx < litCount) ? 1.05 : 0.06;
          }
          lSum += f;
          setPair(cg.pair, f);
        });
        letterAvg = lSum / letterCharGroups.length;
      }
      setPair(letterWhite, activeFactor);
      setPair(letterYellow, activeFactor);

      if (letterFaceMat) {
        const targetFaceGlow = flashMode === 'off' ? 0.0 : (envMode === 'day' ? 0.22 : (envMode === 'dusk' ? 0.62 : 0.82)) * Math.max(0.25, letterAvg);
        if (letterFaceMat._glowLevel === undefined || forceSnap) {
          letterFaceMat._glowLevel = targetFaceGlow;
        } else {
          const faceAlpha = 1.0 - Math.exp(-17.3 * safeDt);
          letterFaceMat._glowLevel += (targetFaceGlow - letterFaceMat._glowLevel) * faceAlpha;
        }
        letterFaceMat.emissiveIntensity = letterFaceMat._glowLevel;
      }
      setPair(spireWhite, flashMode === 'off' ? 0.0 : (flashMode === 'cam' ? ((camStep30 % 2 === 0) ? 1.0 : 0.40) : (0.75 + 0.25 * Math.sin(t * 3.5))));
      setPair(spireYellow, flashMode === 'off' ? 0.0 : (flashMode === 'cam' ? ((camStep30 % 2 === 1) ? 1.0 : 0.40) : (0.75 + 0.25 * Math.cos(t * 3.5))));

      const merAvg = meridianNeonGroups.length ? (merSum / meridianNeonGroups.length) : 0.5;
      const latAvg = latitudeNeonGroups.length ? (latSum / latitudeNeonGroups.length) : 0.5;
      if (neonCoolBounce) {
        neonCoolBounce.color.copy(cCyan53Bounce);
        neonCoolBounce.intensity = (0.45 + 0.65 * merAvg) * bounceScale * activeFactor;
      }
      if (neonWarmBounce) {
        neonWarmBounce.color.copy(cWarm53Bounce);
        neonWarmBounce.intensity = (0.38 + 0.55 * latAvg) * bounceScale * activeFactor;
      }
      if (neonRoofSpill) {
        neonRoofSpill.color.copy(cWarm53Bounce).lerp(cCyan53Bounce, 0.35);
        neonRoofSpill.intensity = (0.55 + 0.45 * (0.5 * merAvg + 0.5 * latAvg)) * bounceScale * activeFactor;
      }
    } else {
      // =====================================================================
      // 1960s-1983 Remodeled Version — Authentic Archival Flashing Sequence
      // =====================================================================
      const isDualColor = (paletteMode === 'seven');
      const cycleT = ((t % 12.0) + 12.0) % 12.0;

      let brightTarget = 1.0;
      let darkTarget = isDualColor ? 0.88 : 0.0;
      let bandGroundTarget = 1.0;
      let bandRimTarget = 1.0;
      let letterTarget = 1.0;

      if (flashMode === 'cam') {
        if (cycleT < 3.5) {
          // Phase 1 (0.0-3.5s): Classic 12 mint-white stripes + white band & rose-red rim ON
          // (Matches 1966 8mm footage 00:13.5-00:17.5 & 1971 Wikimedia Ginza night photo)
          brightTarget = 1.0;
          darkTarget = 0.0;
          bandGroundTarget = 1.0;
          bandRimTarget = 1.0;
          letterTarget = 1.0;
        } else if (cycleT < 7.0) {
          // Phase 2 (3.5-7.0s): Equatorial band & rose-red rim OFF; red letters & Angel Mark pop!
          // (Matches 1966 8mm footage 00:18.0-00:22.0 exact blackout of equatorial band)
          brightTarget = 1.0;
          darkTarget = 0.0;
          bandGroundTarget = 0.0;
          bandRimTarget = 0.0;
          letterTarget = 1.06;
        } else if (cycleT < 9.5) {
          // Phase 3 (7.0-9.5s): Alternate 12 stripes switch to warm golden-amber; band & rim back ON
          // (Matches 1964 British Pathé color footage 02:02.3-02:04.0 color shift)
          brightTarget = 0.06;
          darkTarget = 1.0;
          bandGroundTarget = 1.0;
          bandRimTarget = 1.0;
          letterTarget = 1.0;
        } else {
          // Phase 4 (9.5-12.0s): Full 24-stripe all-lit finale + full equatorial band
          // (Matches 1963 IMPC footage 00:13.5-00:15.5)
          brightTarget = 1.0;
          darkTarget = 0.92;
          bandGroundTarget = 1.0;
          bandRimTarget = 1.0;
          letterTarget = 1.0;
        }
      } else if (flashMode === 'off') {
        brightTarget = 0.0;
        darkTarget = 0.0;
        bandGroundTarget = 0.0;
        bandRimTarget = 0.0;
        letterTarget = 0.0;
      }

      // Distance-based anti-Moiré LOD: smoothly cross-fade sub-pixel horizontal neon rungs &
      // 11-row equatorial tubes into continuous emissive surfaces when zoomed out (zero Moiré/flicker).
      const rungLod = THREE.MathUtils.smoothstep(cameraRadius, 38, 68);
      const bandRowLod = THREE.MathUtils.smoothstep(cameraRadius, 40, 70);
      const showRungs = rungLod < 0.98;
      const showBandRows = bandRowLod < 0.98;

      stripeBrightGroups.forEach((item) => {
        if (item.group) item.group.visible = showRungs;
        setPair(item.pair, brightTarget * (1.0 - rungLod * 0.85), 0.94);
      });

      stripeDarkGroups.forEach((item) => {
        if (item.group) item.group.visible = showRungs && (isDualColor || flashMode === 'cam');
        setPair(item.pair, darkTarget * (1.0 - rungLod * 0.85), 0.92);
      });

      // Equatorial white neon ground + rose-crimson upper/lower rim + red letters + Angel Mark
      if (gBandWhiteRows1960s) gBandWhiteRows1960s.visible = showBandRows;
      setPair(bandGroundWhite, bandGroundTarget * (1.0 - bandRowLod * 0.85), 0.96);
      setPair(bandRimRed1960s, bandRimTarget, 1.12);
      setPair(letterRed1960s, letterTarget, 1.15);
      setPair(angelRed1960s, letterTarget, 1.08);

      // Top crown: alternating crimson-red & cool-white beacon tips twinkling (~0.45s relay beat)
      const crownBeat = ((Math.floor(t * 2.2) % 2) + 2) % 2;
      setPair(crownRed, flashMode === 'off' ? 0.0 : (flashMode === 'cam' ? (crownBeat === 0 ? 1.0 : 0.20) : (0.85 + 0.15 * Math.sin(t * 3.0))));
      setPair(crownWhite, flashMode === 'off' ? 0.0 : (flashMode === 'cam' ? (crownBeat === 1 ? 1.0 : 0.20) : (0.85 + 0.15 * Math.cos(t * 3.0))));

      // Surface bounce / backing reflector glow smoothly compensates as sub-pixel rungs fade out
      const isNightLike = envMode !== 'day';
      const envGlow = (envMode === 'night' || envMode === 'rain') ? 1.0 : (envMode === 'dusk' ? 0.72 : 0.0);

      if (stripeWhiteMat1960s) {
        const whiteRibbonEmissive = (0.44 + 0.78 * rungLod) * brightTarget * activeFactor * envGlow;
        stripeWhiteMat1960s.emissiveIntensity = isNightLike ? whiteRibbonEmissive : 0.0;
      }
      if (stripeTealMat1960s) {
        stripeTealMat1960s.emissive.copy(isDualColor ? emeraldTealEmissive : warmGoldEmissive);
        const darkRibbonEmissive = (0.03 + (0.38 + 0.68 * rungLod) * darkTarget) * activeFactor * envGlow;
        stripeTealMat1960s.emissiveIntensity = isNightLike ? darkRibbonEmissive : 0.0;
      }
      if (bandDrumWhiteMat1960s) {
        const bandEmissive = (0.82 + 0.62 * bandRowLod) * bandGroundTarget * activeFactor * envGlow;
        bandDrumWhiteMat1960s.emissiveIntensity = isNightLike ? bandEmissive : 0.0;
      }
      if (letterFaceRedMat1960s) {
        letterFaceRedMat1960s.emissiveIntensity = isNightLike ? (0.95 * letterTarget * activeFactor * envGlow) : 0.08;
      }
      if (angelFaceMat1960s) {
        // Keep the white Angel Mark plaque illuminated even in Phase 2 (matches 1966 8mm 00:18-00:22)
        angelFaceMat1960s.emissiveIntensity = isNightLike ? (0.82 * activeFactor * envGlow) : 0.0;
      }

      const altStripeCol = isDualColor ? cEmeraldBounce : cGoldBounce;
      const stripeMix = darkTarget / Math.max(brightTarget + darkTarget, 0.001);
      if (neonCoolBounce) {
        neonCoolBounce.color.copy(cMintBounce).lerp(altStripeCol, stripeMix);
        neonCoolBounce.intensity = (0.42 + 0.72 * Math.max(brightTarget, darkTarget) + 0.25 * brightTarget * darkTarget) * bounceScale * activeFactor;
      }

      // Equatorial / lower hemisphere bounce shifts to deep crimson during Phase 2 band blackout
      if (neonWarmBounce) {
        neonWarmBounce.color.copy(cCrimsonBounce).lerp(bandGroundTarget > 0.5 ? (darkTarget > 0.5 ? cGoldWhiteBounce : cRoseWhiteBounce) : cCrimsonBounce, bandGroundTarget);
        neonWarmBounce.intensity = (0.38 + 0.55 * bandGroundTarget + 0.35 * darkTarget) * bounceScale * activeFactor;
      }

      if (neonRoofSpill) {
        const roofTargetCol = bandGroundTarget < 0.2
          ? cCrimsonBounce
          : (darkTarget > 0.5 ? cGoldWhiteBounce : cRoseWhiteBounce);
        neonRoofSpill.color.copy(roofTargetCol);
        neonRoofSpill.intensity = (0.32 + 0.68 * bandGroundTarget + 0.28 * darkTarget) * bounceScale * activeFactor;
      }
    }
  }

  return {
    getMode: () => flashMode,
    setMode: (m) => { flashMode = m; },
    update,
  };
}
