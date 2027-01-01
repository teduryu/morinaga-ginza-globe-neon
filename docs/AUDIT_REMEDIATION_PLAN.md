# Audit Remediation Plan (`teduryu/morinaga-ginza-globe-neon`)

Base commit audited: `5c2f422` (`main`, 28/28 Fidelity Plan items VERIFIED).
Total deduplicated findings: **86 items** (CRITICAL 4 / HIGH 27 / MEDIUM 28 / LOW 27) — **ALL 86 / 86 VERIFIED (PR #25–#32)**.

## Guardrails
1. **Single Source of Truth**: Every audit ID below must transition `OPEN` → `VERIFIED` with PR number and verification evidence before closing.
2. **Green `main` Policy**: Every PR must pass `node scripts/verify_viewer.mjs` (and GLB binary checks for PR #30–#31) before Squash Merge.
3. **1 PR = 1 Subsystem**: Non-overlapping file ownership across PR #25–#32 to minimize blast radius.

## PR Roadmap Summary

| PR | Scope | C | H | M | L | Total | Status |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| **#25** | Web CRITICAL fixes & verification harness hardening | 3 | 6 | 3 | 0 | **12** | `VERIFIED (PR #25)` |
| **#26** | Renderer, shaders, bloom, shadows & core geometry | 0 | 5 | 8 | 4 | **17** | `VERIFIED (PR #26)` |
| **#27** | 1953 & 1960s globe, lettering & hardware clearances | 0 | 2 | 3 | 4 | **9** | `VERIFIED (PR #27)` |
| **#28** | Truss, mechanics, maintenance, building & streetscape | 0 | 4 | 5 | 7 | **16** | `VERIFIED (PR #28)` |
| **#29** | Flasher physics, camera input & HUD/UI polish | 0 | 0 | 5 | 8 | **13** | `VERIFIED (PR #29)` |
| **#30** | GLB geometry, normals, gear mesh & animation fixes | 1 | 4 | 3 | 0 | **8** | `VERIFIED (PR #30)` |
| **#31** | GLB texture, building & mechanical Web parity | 0 | 4 | 0 | 0 | **4** | `VERIFIED (PR #31)` |
| **#32** | Docs, ADRs, UI labels & final ledger audit | 0 | 2 | 1 | 4 | **7** | `VERIFIED (PR #32)` |
| **Total** | | **4** | **27** | **28** | **27** | **86** | **86 / 86 VERIFIED** |

## Full Remediation Ledger (86 Items)

### PR #25 — Web CRITICAL Fixes & Verification Harness Hardening (12 items)

| ID | Sev | Target File(s) | Summary | Status |
| --- | --- | --- | --- | --- |
| `T4-01` | CRITICAL | `src/main.js`, `src/controls/flasher.js` | Pass `letterCharGroups` to `createFlasherController` so 1953 `文字書` & `flash=off` control all 18 letter pairs | `VERIFIED (PR #25)` |
| `T4-02` | CRITICAL | `src/controls/flasher.js` | Include `envMode === 'rain'` in 1960s `envGlow` (`1.0`) so emissive surfaces do not go black in Rainy Night | `VERIFIED (PR #25)` |
| `T1-01` | CRITICAL | `src/core/geometry.js` | Fix reflection matrix (`det=-1`) on HV U-loop jumper `mJ` to proper right-handed rotation (`det=+1`) | `VERIFIED (PR #25)` |
| `T4-03` | HIGH | `src/controls/camera.js` | Guard `CAMERA_PRESETS[name]` with `Object.hasOwn` to prevent prototype lookup / `NaN` camera state | `VERIFIED (PR #25)` |
| `T6-01` | HIGH | `scripts/verify_viewer.mjs` | Add automated checks for `env=rain`, `env=dusk`, and `flash=off` | `VERIFIED (PR #25)` |
| `T6-02` | HIGH | `scripts/verify_viewer.mjs` | Add checks for 1953 `横開き`/`文字書`/finale and 1960s Phase 4 (`t=10.5`) | `VERIFIED (PR #25)` |
| `T6-03` | HIGH | `scripts/verify_viewer.mjs` | Add checks for `applyPaletteMode('seven')`, `#lyr-covers`, and `#lyr-avlight` | `VERIFIED (PR #25)` |
| `T6-04` | HIGH | `scripts/verify_viewer.mjs` | Add canvas pixel non-blank & luminance-variance assertions via PNG decoding | `VERIFIED (PR #25)` |
| `T6-07` | HIGH | `src/main.js`, `scripts/verify_viewer.mjs` | Parse `?palette=` URL param and test cold-boot `env=rain`, `bandAngle`, `palette=seven`, invalid `preset` | `VERIFIED (PR #25)` |
| `T6-05` | MEDIUM | `scripts/verify_viewer.mjs` | Add HUD telemetry range assertions and GLB binary smoke test | `VERIFIED (PR #25)` |
| `T6-06` | MEDIUM | `scripts/verify_viewer.mjs` | Add CDP command timeout, socket-close rejection, `Log.entryAdded`, and `Inspector.targetCrashed` | `VERIFIED (PR #25)` |
| `T6-08` | MEDIUM | `scripts/verify_viewer.mjs` | Assert actual LOD visibility flag toggles in `lod_boundary_sweep` | `VERIFIED (PR #25)` |

### PR #26 — Renderer, Shaders, Bloom, Shadows & Core Geometry (17 items)

| ID | Sev | Target File(s) | Summary | Status |
| --- | --- | --- | --- | --- |
| `T1-02` | HIGH | `src/core/geometry.js` | Set `frustumCulled = false` and `instanceMatrix.needsUpdate = true` on all 11 hardware `InstancedMesh`es | `VERIFIED (PR #26)` |
| `T1-03` | HIGH | `src/core/renderer.js` | Require `OES_texture_half_float_linear` on WebGL1 before enabling HalfFloat `LinearFilter` | `VERIFIED (PR #26)` |
| `T1-04` | HIGH | `src/core/renderer.js` | Clamp `rtScene.samples` to `gl.MAX_SAMPLES` and verify `FRAMEBUFFER_COMPLETE` with fallback | `VERIFIED (PR #26)` |
| `T1-05` | HIGH | `src/core/renderer.js` | Eliminate double tone-mapping in LDR fallback (`isHDR === false`) | `VERIFIED (PR #26)` |
| `T1-06` | HIGH | `src/core/renderer.js` | Keep LDR `day` bloom `uThreshold` within `[0, 1]` | `VERIFIED (PR #26)` |
| `T1-07` | MEDIUM | `src/core/renderer.js` | Remove 4x discontinuity in `prefilter()` bright-pass knee | `VERIFIED (PR #26)` |
| `T1-08` | MEDIUM | `src/core/renderer.js` | Remove tone-map/FXAA/vignette snap across `effBloom <= 0.01` | `VERIFIED (PR #26)` |
| `T1-09` | MEDIUM | `src/core/renderer.js` | Run FXAA in post-tonemap LDR space instead of linear HDR | `VERIFIED (PR #26)` |
| `T1-10` | MEDIUM | `src/core/renderer.js` | Fix 2.6x Gaussian blur stride on half-res target to satisfy Nyquist | `VERIFIED (PR #26)` |
| `T1-11` | MEDIUM | `src/core/renderer.js` | Add dedicated `envMaps.rain` environment map | `VERIFIED (PR #26)` |
| `T1-12` | MEDIUM | `src/core/renderer.js` | Expand `sunLight` shadow frustum `bottom` to cover far building corner & tune `normalBias` | `VERIFIED (PR #26)` |
| `T1-13` | MEDIUM | `src/core/materials.js` | Prevent `applyWeathering(true)` from making `concretePier` overly glossy | `VERIFIED (PR #26)` |
| `T1-14` | MEDIUM | `src/core/geometry.js` | Fix tangent fallback when normal is parallel to X-axis (`b=0`) | `VERIFIED (PR #26)` |
| `T1-15` | LOW | `src/core/geometry.js` | Add zero-length guards in `basisFromNormal` and `addNeonTube` | `VERIFIED (PR #26)` |
| `T1-16` | LOW | `src/core/renderer.js` | Dispose temporary `MeshBasicMaterial`s in `buildEnvMap` and expose `dispose()` | `VERIFIED (PR #26)` |
| `T1-17` | LOW | `src/core/materials.js` | Remove unnecessary `transparent: true` on opaque clear-red neon when `opacity === 1.0` | `VERIFIED (PR #26)` |
| `T1-18` | LOW | `src/core/materials.js` | Decouple DOM button query from `materials.js` | `VERIFIED (PR #26)` |

### PR #27 — 1953 & 1960s Globe, Lettering & Hardware Clearances (9 items)

| ID | Sev | Target File(s) | Summary | Status |
| --- | --- | --- | --- | --- |
| `T2-02` | HIGH | `src/builders/lettering1960s.js` | Seat 72 rose-pink rim insulators flush on drum (`r=6.920 m`, closing `68 mm` gap) | `VERIFIED (PR #27)` |
| `T2-03` | HIGH | `src/builders/lettering1960s.js` | Resolve intersection between 6th-gen Angel Mark plaques and rim neon rings / flanges | `VERIFIED (PR #27)` |
| `T2-04` | MEDIUM | `src/builders/globe1960s.js` | Prevent pleated white stripes from poking through polar `capDome` | `VERIFIED (PR #27)` |
| `T2-05` | MEDIUM | `src/builders/globe.js` | Seat outer star insulator feet onto curved globe shell (eliminate `~103 mm` float) | `VERIFIED (PR #27)` |
| `T2-06` | MEDIUM | `src/builders/lettering.js` | Fix 1953 `ミ/ル/ク` horizontal slot overlap (`charW` vs `adv`) | `VERIFIED (PR #27)` |
| `T2-07` | LOW | `src/builders/lettering1960s.js` | Update stale `// 6.36 m` comment (also resolves `T6-12`) | `VERIFIED (PR #27)` |
| `T2-08` | LOW | `src/builders/globe.js` | Match `latPalette` length (11) to `LAT_DEGS` (11) | `VERIFIED (PR #27)` |
| `T2-09` | LOW | `src/builders/lettering1960s.js` | Increase 7 mm clearance between 1960s white rows and red letter backs | `VERIFIED (PR #27)` |
| `T2-10` | LOW | `data/glyph_paths.json` | Clean duplicate closing vertices and tiny hairline loops (`チ`) | `VERIFIED (PR #27)` |

### PR #28 — Truss, Mechanics, Maintenance, Building & Streetscape (16 items)

| ID | Sev | Target File(s) | Summary | Status |
| --- | --- | --- | --- | --- |
| `T3-01` | HIGH | `src/builders/truss.js` | Clear rotating ring-gear spokes from stationary `gearBox` and brass vertical shaft | `VERIFIED (PR #28)` |
| `T3-02` | HIGH | `src/builders/truss.js` | Clear `pinBox` from `gearOuterGuard` and rotating ring-gear teeth when `lyr-covers` is ON | `VERIFIED (PR #28)` |
| `T3-03` | HIGH | `src/builders/truss.js` | Clear 8 rotating upper radial spokes from stationary `srDrum`/`srRoof` | `VERIFIED (PR #28)` |
| `T3-04` | HIGH | `src/builders/truss.js` | Reroute/clear north-polar caged vertical ladder from solid disk, slip-ring & `srRoof` | `VERIFIED (PR #28)` |
| `T3-05` | MEDIUM | `src/builders/truss.js` | Clear Pier 4 concrete plinth pad from flasher shack corner | `VERIFIED (PR #28)` |
| `T3-06` | MEDIUM | `src/builders/truss.js` | Add porcelain pass-through bushings where HV leads cross steel mounting disk | `VERIFIED (PR #28)` |
| `T3-07` | MEDIUM | `src/builders/truss.js` | Add Zone D transformer brackets (18 units) and sync conduit ring height | `VERIFIED (PR #28)` |
| `T3-08` | MEDIUM | `src/builders/truss.js` | Seat 64 Zone A transformers flush onto rack bars (close `1.55 cm` gap) | `VERIFIED (PR #28)` |
| `T3-09` | MEDIUM | `src/builders/truss.js` | Add weatherhead termination on overhead power bridge at shack eave | `VERIFIED (PR #28)` |
| `T3-10` | LOW | `src/builders/truss.js` | Ensure `gearTopHood` respects `lyr-wire` toggle | `VERIFIED (PR #28)` |
| `T3-11` | LOW | `src/builders/truss.js` | Break lightning down-conductor across braided expansion joints | `VERIFIED (PR #28)` |
| `T3-12` | LOW | `src/builders/building.js` | Add top neon arch to 1960s corner sign | `VERIFIED (PR #28)` |
| `T3-13` | LOW | `src/builders/building.js` | Resolve minor 1F marquee-to-spandrel overlap | `VERIFIED (PR #28)` |
| `T3-14` | LOW | `src/builders/building.js` | Sync stale `r_min=8.49m` comment to actual `8.35 m` | `VERIFIED (PR #28)` |
| `T3-15` | LOW | `src/builders/building.js` | Expand rain particle volume to cover `bldg` camera (`radius=56`) | `VERIFIED (PR #28)` |
| `T3-16` | LOW | `src/builders/building.js` | Offset sidewalk underside from `roadMesh` (`-27.62`) to prevent Z-fighting | `VERIFIED (PR #28)` |

### PR #29 — Flasher Physics, Camera Input & HUD/UI Polish (13 items)

| ID | Sev | Target File(s) | Summary | Status |
| --- | --- | --- | --- | --- |
| `T4-04` | MEDIUM | `src/controls/flasher.js` | Eliminate 60 fps aliasing on 100 Hz AC ripple and ~41 Hz contact chatter | `VERIFIED (PR #29)` |
| `T4-05` | MEDIUM | `src/controls/flasher.js` | Reset per-pair kinetic state on `era`/`flashMode`/`timeOverride` switch | `VERIFIED (PR #29)` |
| `T4-06` | MEDIUM | `src/controls/flasher.js`, `src/controls/camera.js` | Make damping frame-rate independent (`1 - Math.exp(-k * dt)`) | `VERIFIED (PR #29)` |
| `T4-07` | MEDIUM | `src/controls/camera.js` | Use exponential wheel zoom (`Math.exp(deltaY * k)`) to prevent snap on large deltas | `VERIFIED (PR #29)` |
| `T4-08` | MEDIUM | `src/controls/camera.js` | Guard pinch zoom against `lastPinchDist <= 8` spikes | `VERIFIED (PR #29)` |
| `T4-09` | LOW | `src/controls/flasher.js` | Fix `crownBeat` modulo for negative `?t=` values | `VERIFIED (PR #29)` |
| `T4-10` | LOW | `src/controls/flasher.js` | Guard optional `neonCoolBounce`/`neonWarmBounce` references | `VERIFIED (PR #29)` |
| `T4-11` | LOW | `src/main.js` | Use `Number.isFinite` for URL floats and sync `gPinion` with `bandAngle` | `VERIFIED (PR #29)` |
| `T4-12` | LOW | `src/main.js`, `index.html` | Make `stat-tx` dynamic per era rather than hardcoded `250` | `VERIFIED (PR #29)` |
| `T4-13` | LOW | `src/main.js` | Apply `lyr-wire` across neon and builder-owned materials | `VERIFIED (PR #29)` |
| `T4-14` | LOW | `src/main.js`, `index.html` | Sync mobile panel resize state and `aria-expanded` attribute | `VERIFIED (PR #29)` |
| `T4-15` | LOW | `src/controls/camera.js` | Shortest-angle `goalTheta` interpolation in `setPreset` | `VERIFIED (PR #29)` |
| `T4-16` | LOW | `src/main.js` | Remove redundant bounce light intensities overridden in `flasher.update` | `VERIFIED (PR #29)` |

### PR #30 — GLB Geometry, Normals, Gear Mesh & Animation Fixes (8 items)

| ID | Sev | Target File(s) | Summary | Status |
| --- | --- | --- | --- | --- |
| `T5-01` | CRITICAL | `scripts/build_glb.py` | Reverse 1960s pleated globe shell winding (`shell_cream_60s` & `shell_teal_60s`, 2,304 tris) | `VERIFIED (PR #30)` |
| `T5-02` | HIGH | `scripts/build_glb.py` | Fix channel-letter side & hole wall normal/winding inversions | `VERIFIED (PR #30)` |
| `T5-03` | HIGH | `scripts/build_glb.py` | Resample `neon_loops` before `add_tube_polyline` to eliminate flipped/degenerate tris | `VERIFIED (PR #30)` |
| `T5-05` | HIGH | `scripts/build_glb.py` | Fix pinion & 48-tooth ring-gear meshing and align `Y_GEAR=8.50` with Web | `VERIFIED (PR #30)` |
| `T5-06` | HIGH | `scripts/build_glb.py` | Expand `render_verification_preview` frustum for full building & add depth sorting | `VERIFIED (PR #30)` |
| `T5-04` | MEDIUM | `scripts/build_glb.py` | Eliminate zero-area pole triangles in `add_sphere` | `VERIFIED (PR #30)` |
| `T5-08` | MEDIUM | `scripts/build_glb.py` | Strip unreferenced 1960s image/materials from 1953 GLB & improve Angel Mark geometry | `VERIFIED (PR #30)` |
| `T5-09` | MEDIUM | `scripts/build_glb.py` | Fix `NeonFlasherCycle12s` `scale: [0.001]` glowing-dot artifact at `(0,0,0)` | `VERIFIED (PR #30)` |

### PR #31 — GLB Texture, Building & Mechanical Web Parity (4 items)

| ID | Sev | Target File(s) | Summary | Status |
| --- | --- | --- | --- | --- |
| `T5-07` | HIGH | `scripts/build_glb.py` | Render actual Kanji fascia/sign textures on front face only & set `bldg_roof` UV 3×3 | `VERIFIED (PR #31)` |
| `T5-10` | HIGH | `scripts/build_glb.py` | Add side/rear windows, fire escape, parapets/arch caps & Ginza streetscape to GLB | `VERIFIED (PR #31)` |
| `T5-11` | HIGH | `scripts/build_glb.py` | Add 24 roller bogies, 8 upper spokes, weatherproof covers, 1.5 m blockouts, 1960s insulators & GTO cables | `VERIFIED (PR #31)` |
| `T5-12` | HIGH | `scripts/build_glb.py` | Sync coordinates/materials with Web (`r_neon`, `r_tiers`/`y_tiers`, 7-color 1953 grid, `lat_lim=65`, drum radius, Angel, pleats, shack pos) | `VERIFIED (PR #31)` |

### PR #32 — Docs, ADRs, UI Labels & Final Ledger Audit (7 items)

| ID | Sev | Target File(s) | Summary | Status |
| --- | --- | --- | --- | --- |
| `T6-10` | HIGH | `docs/FIDELITY_PLAN.md` | Fix `M-04..M-06` PR reference (`PR #11` → `PR #12`) | `VERIFIED (PR #32)` |
| `T6-11` | HIGH | `docs/ADR/ADR-001..003.md` | Update stale pre-renumber PR numbers in all 3 ADRs | `VERIFIED (PR #32)` |
| `T6-09` | MEDIUM | `README.md`, `src/constants.js` | Document 1960s 9-story rebuilt Fujikoshi Building alongside 1953 8-story | `VERIFIED (PR #32)` |
| `T6-13` | LOW | `index.html` | Fix `赤縁` → `ローズピンク縁` in 1960s specs | `VERIFIED (PR #32)` |
| `T6-14` | LOW | `README.md` | Document `雨夜` mode and `?bandAngle=` / `?palette=` URL parameters | `VERIFIED (PR #32)` |
| `T6-15` | LOW | `index.html` | Add 1953 30-step flasher details to `#specs-1953` | `VERIFIED (PR #32)` |
| `T6-16` | LOW | `README.md` | Add 1953 30-step flasher details to README | `VERIFIED (PR #32)` |
