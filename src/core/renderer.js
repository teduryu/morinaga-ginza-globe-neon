import { SPHERE_CY } from '../constants.js';

/**
 * Initializes the Three.js scene, camera, WebGLRenderer, procedural PMREM
 * environment maps, scene lighting, and 4x MSAA + anti-firefly selective bloom pipeline.
 */
export function createRenderPipeline() {
  let envMode = 'night';
  const container = document.getElementById('viewport');
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x050814);
  scene.fog = new THREE.FogExp2(0x050814, 0.0042);

  const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.35, 450);
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  // Procedural PBR Environment Maps (IBL via PMREMGenerator) for realistic steel/copper/porcelain reflections
  const envMaps = {};
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    function buildEnvMap(skyHex, groundHex, accent1, accent2, accent3) {
      const es = new THREE.Scene();
      es.background = new THREE.Color(skyHex);
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(20, 24, 16),
        new THREE.MeshBasicMaterial({ color: skyHex, side: THREE.BackSide })
      );
      es.add(dome);
      const floor = new THREE.Mesh(
        new THREE.CircleGeometry(18, 24),
        new THREE.MeshBasicMaterial({ color: groundHex, side: THREE.DoubleSide })
      );
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = -6;
      es.add(floor);
      const stripGeo = new THREE.PlaneGeometry(14, 4);
      const s1 = new THREE.Mesh(stripGeo, new THREE.MeshBasicMaterial({ color: accent1, side: THREE.DoubleSide }));
      s1.position.set(0, 6, -12);
      es.add(s1);
      const s2 = new THREE.Mesh(stripGeo, new THREE.MeshBasicMaterial({ color: accent2, side: THREE.DoubleSide }));
      s2.position.set(12, 2, 4);
      s2.rotation.y = -Math.PI / 2;
      es.add(s2);
      const s3 = new THREE.Mesh(stripGeo, new THREE.MeshBasicMaterial({ color: accent3, side: THREE.DoubleSide }));
      s3.position.set(-12, 4, 4);
      s3.rotation.y = Math.PI / 2;
      es.add(s3);
      const tex = pmrem.fromScene(es, 0.045).texture;
      dome.geometry.dispose(); dome.material.dispose();
      floor.geometry.dispose(); floor.material.dispose();
      stripGeo.dispose();
      s1.material.dispose(); s2.material.dispose(); s3.material.dispose();
      return tex;
    }
    envMaps.night = buildEnvMap(0x0b132b, 0x060912, 0x264b8a, 0x7c3f1c, 0x1d6b58);
    envMaps.rain  = buildEnvMap(0x070c1c, 0x0c1428, 0x3b6cb8, 0xc85838, 0x227868);
    envMaps.dusk  = buildEnvMap(0x2d2148, 0x141022, 0xff9a5c, 0x5c7cfa, 0xc06c84);
    envMaps.day   = buildEnvMap(0xdce9f7, 0x7c8a99, 0xffffff, 0xfff3d6, 0xb8d4f5);
    pmrem.dispose();
    scene.environment = envMaps.night;
  } catch (e) {
    // Graceful fallback if PMREM is unavailable
  }

  // Lights (including dynamic neon bounce fill lights)
  const hemiLight = new THREE.HemisphereLight(0x3b5998, 0x0b1020, 0.45);
  scene.add(hemiLight);
  const sunLight = new THREE.DirectionalLight(0xc7dcff, 0.65);
  sunLight.position.set(18, 28, 22);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.width = 2048;
  sunLight.shadow.mapSize.height = 2048;
  sunLight.shadow.camera.near = 4;
  sunLight.shadow.camera.far = 95;
  sunLight.shadow.camera.left = -26;
  sunLight.shadow.camera.right = 26;
  sunLight.shadow.camera.top = 28;
  sunLight.shadow.camera.bottom = -38;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.02;
  scene.add(sunLight);
  const rimLight = new THREE.DirectionalLight(0x4f7cff, 0.35);
  rimLight.position.set(-20, 12, -16);
  scene.add(rimLight);
  const neonCoreLight = new THREE.PointLight(0xffd27d, 1.6, 42, 1.5);
  neonCoreLight.position.set(0, SPHERE_CY, 0);
  scene.add(neonCoreLight);
  // Exterior phase-coupled colored bounce lights (outside sealed shell to illuminate truss, ribs & roof)
  const neonCoolBounce = new THREE.PointLight(0x9ef5d8, 1.4, 36, 1.5);
  neonCoolBounce.position.set(4.8, SPHERE_CY + 5.8, 5.2);
  scene.add(neonCoolBounce);
  const neonWarmBounce = new THREE.PointLight(0xff5e3a, 1.2, 32, 1.5);
  neonWarmBounce.position.set(-4.2, SPHERE_CY - 4.2, 5.0);
  scene.add(neonWarmBounce);
  const neonRoofSpill = new THREE.PointLight(0xffe0e8, 1.1, 28, 1.6);
  neonRoofSpill.position.set(0.8, 2.4, 3.8);
  scene.add(neonRoofSpill);

  // Procedural Ginza Skyglow & Atmospheric Horizon Dome (M-08)
  const skyUniforms = {
    uZenith: { value: new THREE.Color(0x040714) },
    uMid: { value: new THREE.Color(0x0b1530) },
    uHorizon: { value: new THREE.Color(0x281d2c) },
    uGround: { value: new THREE.Color(0x060812) },
    uGlowColor: { value: new THREE.Color(0xff9b54) },
    uGlowDir: { value: new THREE.Vector3(0.55, 0.08, 0.82).normalize() },
    uGlowStrength: { value: 0.22 },
  };
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(280, 32, 20),
    new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uZenith;
        uniform vec3 uMid;
        uniform vec3 uHorizon;
        uniform vec3 uGround;
        uniform vec3 uGlowColor;
        uniform vec3 uGlowDir;
        uniform float uGlowStrength;
        varying vec3 vWorldDir;
        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = dir.y;
          vec3 col;
          if (h >= 0.0) {
            float tLow = smoothstep(0.0, 0.22, h);
            float tHigh = smoothstep(0.18, 0.78, h);
            col = mix(uHorizon, uMid, tLow);
            col = mix(col, uZenith, tHigh);
          } else {
            col = mix(uHorizon, uGround, smoothstep(0.0, -0.25, h));
          }
          // Subtle Ginza urban horizon light-pollution lobe
          float horBand = exp(-abs(h - 0.03) * 9.5);
          float az = max(0.0, dot(dir, uGlowDir));
          col += uGlowColor * (uGlowStrength * horBand * (0.35 + 0.65 * pow(az, 2.5)));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  );
  skyDome.renderOrder = -10;
  scene.add(skyDome);

  function updateSkyPalette(mode) {
    if (mode === 'night') {
      skyUniforms.uZenith.value.setHex(0x040714);
      skyUniforms.uMid.value.setHex(0x0b1530);
      skyUniforms.uHorizon.value.setHex(0x281d2c);
      skyUniforms.uGround.value.setHex(0x060812);
      skyUniforms.uGlowColor.value.setHex(0xff9b54);
      skyUniforms.uGlowStrength.value = 0.22;
    } else if (mode === 'rain') {
      skyUniforms.uZenith.value.setHex(0x03050d);
      skyUniforms.uMid.value.setHex(0x0c1428);
      skyUniforms.uHorizon.value.setHex(0x262038);
      skyUniforms.uGround.value.setHex(0x05070f);
      skyUniforms.uGlowColor.value.setHex(0xff8258);
      skyUniforms.uGlowStrength.value = 0.30;
    } else if (mode === 'dusk') {
      skyUniforms.uZenith.value.setHex(0x141230);
      skyUniforms.uMid.value.setHex(0x3a2652);
      skyUniforms.uHorizon.value.setHex(0xc46b4b);
      skyUniforms.uGround.value.setHex(0x161124);
      skyUniforms.uGlowColor.value.setHex(0xffaa64);
      skyUniforms.uGlowStrength.value = 0.34;
    } else {
      skyUniforms.uZenith.value.setHex(0x6da4dc);
      skyUniforms.uMid.value.setHex(0xb8d4f0);
      skyUniforms.uHorizon.value.setHex(0xe8eff6);
      skyUniforms.uGround.value.setHex(0x9aa6b4);
      skyUniforms.uGlowColor.value.setHex(0xfff6e5);
      skyUniforms.uGlowStrength.value = 0.16;
    }
  }

  // =========================================================================
  // GPU MULTI-PASS SELECTIVE BLOOM PIPELINE (Self-contained Three.js r128)
  // Uses 13-tap Karis-averaged downsample to prevent sub-pixel bloom flicker
  // and contrast-gated FXAA to prevent Moiré crawling on parallel neon rows.
  // =========================================================================
  let bloomStrength = 1.15;
  let bloomScale = 1.0; // 時代ごとの倍率。UIのつまみの値とは別に掛ける
  let bloomReady = false;
  let hasMSAA = false;
  let isHDR = false;
  let rtScene, rtBright, rtBlurA, rtBlurB;
  let postScene, postCam, quadMesh;
  let matBright, matBlur, matComposite;

  function initBloomPipeline() {
    try {
      const pr = renderer.getPixelRatio();
      const w = Math.max(2, Math.floor(window.innerWidth * pr));
      const h = Math.max(2, Math.floor(window.innerHeight * pr));
      const bw = Math.max(2, Math.floor(w / 2));
      const bh = Math.max(2, Math.floor(h / 2));
      const gl = renderer.getContext();
      const canHalfFloat = renderer.capabilities.isWebGL2
        ? (!!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float'))
        : !!(
            gl.getExtension('OES_texture_half_float') &&
            gl.getExtension('OES_texture_half_float_linear') &&
            gl.getExtension('EXT_color_buffer_half_float')
          );
      isHDR = canHalfFloat;

      const checkRtComplete = (rt) => {
        renderer.setRenderTarget(rt);
        const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
        renderer.setRenderTarget(null);
        return status === gl.FRAMEBUFFER_COMPLETE;
      };

      const makeRtOpts = (hdr) => ({
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        format: THREE.RGBAFormat,
        type: hdr ? THREE.HalfFloatType : THREE.UnsignedByteType,
        stencilBuffer: false,
      });

      let rtOpts = makeRtOpts(isHDR);
      const maxSamples = renderer.capabilities.isWebGL2 ? (gl.getParameter(gl.MAX_SAMPLES) || 0) : 0;
      const msaaSamples = Math.min(4, maxSamples);

      if (msaaSamples >= 2 && typeof THREE.WebGLMultisampleRenderTarget === 'function') {
        rtScene = new THREE.WebGLMultisampleRenderTarget(w, h, { ...rtOpts, depthBuffer: true });
        rtScene.samples = msaaSamples;
        if (checkRtComplete(rtScene)) {
          hasMSAA = true;
        } else {
          rtScene.dispose();
          rtScene = new THREE.WebGLRenderTarget(w, h, { ...rtOpts, depthBuffer: true });
          hasMSAA = false;
        }
      } else {
        rtScene = new THREE.WebGLRenderTarget(w, h, { ...rtOpts, depthBuffer: true });
        hasMSAA = false;
      }

      if (!checkRtComplete(rtScene) && isHDR) {
        rtScene.dispose();
        isHDR = false;
        rtOpts = makeRtOpts(false);
        rtScene = new THREE.WebGLRenderTarget(w, h, { ...rtOpts, depthBuffer: true });
        hasMSAA = false;
      }
      if (!checkRtComplete(rtScene)) {
        rtScene.dispose();
        rtScene = null;
        bloomReady = false;
        return;
      }

      rtBright = new THREE.WebGLRenderTarget(bw, bh, { ...rtOpts, depthBuffer: false });
      rtBlurA  = new THREE.WebGLRenderTarget(bw, bh, { ...rtOpts, depthBuffer: false });
      rtBlurB  = new THREE.WebGLRenderTarget(bw, bh, { ...rtOpts, depthBuffer: false });

      const vertShader = `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `;
      // 13-tap Jimenez / Karis-average anti-firefly downsample + soft bright-pass threshold
      matBright = new THREE.ShaderMaterial({
        uniforms: {
          tDiffuse: { value: null },
          uTexel: { value: new THREE.Vector2(1.0 / w, 1.0 / h) },
          uThreshold: { value: 0.90 },
          uKnee: { value: 0.14 },
        },
        vertexShader: vertShader,
        fragmentShader: `
          uniform sampler2D tDiffuse;
          uniform vec2 uTexel;
          uniform float uThreshold;
          uniform float uKnee;
          varying vec2 vUv;

          vec3 prefilter(vec3 c) {
            float lum = max(max(c.r, c.g), c.b);
            float knee = max(uKnee, 1e-4);
            float rq = clamp(lum - uThreshold + knee, 0.0, 2.0 * knee);
            rq = (rq * rq) / (4.0 * knee);
            float contrib = max(rq, lum - uThreshold) / max(lum, 1e-4);
            return c * contrib;
          }

          float karisWeight(vec3 c) {
            float l = dot(c, vec3(0.299, 0.587, 0.114));
            return 1.0 / (1.0 + l);
          }

          void main() {
            vec2 t = uTexel;
            vec3 a = prefilter(texture2D(tDiffuse, vUv + vec2(-2.0,  2.0) * t).rgb);
            vec3 b = prefilter(texture2D(tDiffuse, vUv + vec2( 0.0,  2.0) * t).rgb);
            vec3 c = prefilter(texture2D(tDiffuse, vUv + vec2( 2.0,  2.0) * t).rgb);
            vec3 d = prefilter(texture2D(tDiffuse, vUv + vec2(-2.0,  0.0) * t).rgb);
            vec3 e = prefilter(texture2D(tDiffuse, vUv).rgb);
            vec3 f = prefilter(texture2D(tDiffuse, vUv + vec2( 2.0,  0.0) * t).rgb);
            vec3 g = prefilter(texture2D(tDiffuse, vUv + vec2(-2.0, -2.0) * t).rgb);
            vec3 h = prefilter(texture2D(tDiffuse, vUv + vec2( 0.0, -2.0) * t).rgb);
            vec3 i = prefilter(texture2D(tDiffuse, vUv + vec2( 2.0, -2.0) * t).rgb);
            vec3 j = prefilter(texture2D(tDiffuse, vUv + vec2(-1.0,  1.0) * t).rgb);
            vec3 k = prefilter(texture2D(tDiffuse, vUv + vec2( 1.0,  1.0) * t).rgb);
            vec3 l = prefilter(texture2D(tDiffuse, vUv + vec2(-1.0, -1.0) * t).rgb);
            vec3 m = prefilter(texture2D(tDiffuse, vUv + vec2( 1.0, -1.0) * t).rgb);

            vec3 g0 = (j + k + l + m) * 0.25;
            vec3 g1 = (a + b + d + e) * 0.25;
            vec3 g2 = (b + c + e + f) * 0.25;
            vec3 g3 = (d + e + g + h) * 0.25;
            vec3 g4 = (e + f + h + i) * 0.25;

            float w0 = karisWeight(g0) * 0.50;
            float w1 = karisWeight(g1) * 0.125;
            float w2 = karisWeight(g2) * 0.125;
            float w3 = karisWeight(g3) * 0.125;
            float w4 = karisWeight(g4) * 0.125;
            vec3 bloomCol = (g0 * w0 + g1 * w1 + g2 * w2 + g3 * w3 + g4 * w4) / max(w0 + w1 + w2 + w3 + w4, 1e-4);
            gl_FragColor = vec4(bloomCol, 1.0);
          }
        `,
        depthTest: false,
        depthWrite: false,
      });

      matBlur = new THREE.ShaderMaterial({
        uniforms: {
          tDiffuse: { value: null },
          uDirection: { value: new THREE.Vector2(1.0 / bw, 0.0) },
        },
        vertexShader: vertShader,
        fragmentShader: `
          uniform sampler2D tDiffuse;
          uniform vec2 uDirection;
          varying vec2 vUv;
          void main() {
            vec3 sum = texture2D(tDiffuse, vUv).rgb * 0.227027;
            sum += texture2D(tDiffuse, vUv + uDirection * 1.384615).rgb * 0.316216;
            sum += texture2D(tDiffuse, vUv - uDirection * 1.384615).rgb * 0.316216;
            sum += texture2D(tDiffuse, vUv + uDirection * 3.230769).rgb * 0.070270;
            sum += texture2D(tDiffuse, vUv - uDirection * 3.230769).rgb * 0.070270;
            gl_FragColor = vec4(sum, 1.0);
          }
        `,
        depthTest: false,
        depthWrite: false,
      });

      matComposite = new THREE.ShaderMaterial({
        uniforms: {
          tScene: { value: rtScene.texture },
          tBloom: { value: rtBlurB.texture },
          uTexel: { value: new THREE.Vector2(1 / w, 1 / h) },
          uStrength: { value: bloomStrength },
          uVignette: { value: 0.22 },
          uFxaaMix: { value: hasMSAA ? 0.35 : 0.85 },
          uExposure: { value: 1.02 },
          uIsHDR: { value: isHDR ? 1.0 : 0.0 },
        },
        vertexShader: vertShader,
        fragmentShader: `
          uniform sampler2D tScene;
          uniform sampler2D tBloom;
          uniform vec2 uTexel;
          uniform float uStrength;
          uniform float uVignette;
          uniform float uFxaaMix;
          uniform float uExposure;
          uniform float uIsHDR;
          varying vec2 vUv;
          vec3 acesFilm(vec3 x) {
            const float a = 2.51;
            const float b = 0.03;
            const float c = 2.43;
            const float d = 0.59;
            const float e = 0.14;
            return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
          }
          float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
          vec3 mapSample(vec2 uv) {
            vec3 sc = texture2D(tScene, uv).rgb;
            if (uIsHDR > 0.5) {
              return acesFilm(max(sc, vec3(0.0)) * uExposure);
            }
            return clamp(sc, 0.0, 1.0);
          }
          void main() {
            // Run FXAA in post-tonemap perceptual LDR space (T1-09)
            vec3 rgbM  = mapSample(vUv);
            vec3 rgbNW = mapSample(vUv + vec2(-1.0, -1.0) * uTexel);
            vec3 rgbNE = mapSample(vUv + vec2( 1.0, -1.0) * uTexel);
            vec3 rgbSW = mapSample(vUv + vec2(-1.0,  1.0) * uTexel);
            vec3 rgbSE = mapSample(vUv + vec2( 1.0,  1.0) * uTexel);
            float lM = luma(rgbM), lNW = luma(rgbNW), lNE = luma(rgbNE), lSW = luma(rgbSW), lSE = luma(rgbSE);
            float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE)));
            float lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
            float lRange = lMax - lMin;
            vec3 base = rgbM;
            if (lRange >= max(0.0625, lMax * 0.14)) {
              vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), ((lNW + lSW) - (lNE + lSE)));
              float dirReduce = max((lNW + lNE + lSW + lSE) * 0.03125, 0.0078125);
              float rcpDirMin = 1.0 / (min(abs(dir.x), abs(dir.y)) + dirReduce);
              dir = clamp(dir * rcpDirMin, vec2(-2.0), vec2(2.0)) * uTexel;
              vec3 rgbA = 0.5 * (mapSample(vUv + dir * (1.0/3.0 - 0.5)) + mapSample(vUv + dir * (2.0/3.0 - 0.5)));
              vec3 rgbB = rgbA * 0.5 + 0.25 * (mapSample(vUv + dir * -0.5) + mapSample(vUv + dir * 0.5));
              float lB = luma(rgbB);
              vec3 fxaaCol = (lB < lMin || lB > lMax) ? rgbA : rgbB;
              base = mix(rgbM, fxaaCol, uFxaaMix);
            }
            vec3 bloom = texture2D(tBloom, vUv).rgb * uStrength;
            vec3 col;
            if (uIsHDR > 0.5) {
              // Tone-map bloom addition cleanly without double-mapping base
              vec3 mappedBloom = acesFilm(max(bloom, vec3(0.0)) * uExposure);
              col = vec3(1.0) - (vec3(1.0) - base) * (vec3(1.0) - mappedBloom);
            } else {
              // LDR fallback: base is already ACES-tonemapped in pass 1 (no double tone-map, T1-05)
              vec3 softBloom = bloom / (vec3(1.0) + bloom * 0.5);
              col = clamp(base + softBloom, 0.0, 1.0);
            }
            vec2 d = vUv - 0.5;
            float vig = 1.0 - uVignette * dot(d, d) * 1.45;
            col *= clamp(vig, 0.72, 1.0);
            gl_FragColor = vec4(col, 1.0);
          }
        `,
        depthTest: false,
        depthWrite: false,
      });

      postScene = new THREE.Scene();
      postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      quadMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), matComposite);
      postScene.add(quadMesh);
      bloomReady = true;
    } catch (err) {
      bloomReady = false;
    }
  }
  initBloomPipeline();

  function resizeBloomTargets() {
    if (!bloomReady) return;
    const pr = renderer.getPixelRatio();
    const w = Math.max(2, Math.floor(window.innerWidth * pr));
    const h = Math.max(2, Math.floor(window.innerHeight * pr));
    const bw = Math.max(2, Math.floor(w / 2));
    const bh = Math.max(2, Math.floor(h / 2));
    rtScene.setSize(w, h);
    rtBright.setSize(bw, bh);
    rtBlurA.setSize(bw, bh);
    rtBlurB.setSize(bw, bh);
    if (matBright && matBright.uniforms.uTexel) matBright.uniforms.uTexel.value.set(1 / w, 1 / h);
    if (matComposite && matComposite.uniforms.uTexel) matComposite.uniforms.uTexel.value.set(1 / w, 1 / h);
  }

  function renderFrame() {
    const envBloomMult = envMode === 'day' ? 0.14 : (envMode === 'dusk' ? 0.78 : 1.0);
    const effBloom = bloomStrength * envBloomMult * bloomScale;
    if (!bloomReady) {
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
      return;
    }
    const bw = rtBright.width;
    const bh = rtBright.height;
    // 1. Main scene -> rtScene (unclamped HDR when HalfFloatType is active)
    const prevTM = renderer.toneMapping;
    if (isHDR) renderer.toneMapping = THREE.NoToneMapping;
    renderer.setRenderTarget(rtScene);
    renderer.render(scene, camera);
    renderer.toneMapping = prevTM;
    const doBloom = effBloom > 0.001;
    if (doBloom) {
      // 2. Anti-firefly 13-tap Karis-averaged bright pass -> rtBright
      matBright.uniforms.tDiffuse.value = rtScene.texture;
      if (isHDR) {
        matBright.uniforms.uThreshold.value = envMode === 'day' ? 1.25 : (envMode === 'dusk' ? 1.05 : (envMode === 'rain' ? 0.94 : 1.0));
        matBright.uniforms.uKnee.value = envMode === 'rain' ? 0.25 : 0.22;
      } else {
        matBright.uniforms.uThreshold.value = envMode === 'day' ? 0.94 : (envMode === 'dusk' ? 0.90 : (envMode === 'rain' ? 0.84 : 0.88));
        matBright.uniforms.uKnee.value = 0.12;
      }
      quadMesh.material = matBright;
      renderer.setRenderTarget(rtBright);
      renderer.render(postScene, postCam);
      // 3. Separable Gaussian blur (2 passes: tight core + Nyquist-safe wide halation, T1-10)
      quadMesh.material = matBlur;
      matBlur.uniforms.tDiffuse.value = rtBright.texture;
      matBlur.uniforms.uDirection.value.set(1.0 / bw, 0.0);
      renderer.setRenderTarget(rtBlurA);
      renderer.render(postScene, postCam);

      matBlur.uniforms.tDiffuse.value = rtBlurA.texture;
      matBlur.uniforms.uDirection.value.set(0.0, 1.0 / bh);
      renderer.setRenderTarget(rtBlurB);
      renderer.render(postScene, postCam);

      matBlur.uniforms.tDiffuse.value = rtBlurB.texture;
      matBlur.uniforms.uDirection.value.set(1.6 / bw, 0.0);
      renderer.setRenderTarget(rtBlurA);
      renderer.render(postScene, postCam);

      matBlur.uniforms.tDiffuse.value = rtBlurA.texture;
      matBlur.uniforms.uDirection.value.set(0.0, 1.6 / bh);
      renderer.setRenderTarget(rtBlurB);
      renderer.render(postScene, postCam);
    }

    // 4. Composite -> screen (runs continuously even when effBloom == 0, T1-08)
    matComposite.uniforms.tScene.value = rtScene.texture;
    matComposite.uniforms.tBloom.value = rtBlurB.texture;
    matComposite.uniforms.uStrength.value = doBloom ? (isHDR ? (effBloom * 0.62) : effBloom) : 0.0;
    matComposite.uniforms.uVignette.value = envMode === 'day' ? 0.0 : (envMode === 'dusk' ? 0.14 : (envMode === 'rain' ? 0.26 : 0.22));
    matComposite.uniforms.uExposure.value = renderer.toneMappingExposure;
    quadMesh.material = matComposite;
    const savedTM = renderer.toneMapping;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setRenderTarget(null);
    renderer.render(postScene, postCam);
    renderer.toneMapping = savedTM;
  }

  return {
    scene,
    camera,
    renderer,
    envMaps,
    lights: { hemiLight, sunLight, rimLight, neonCoreLight, neonCoolBounce, neonWarmBounce, neonRoofSpill },
    renderFrame,
    resize() {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
      resizeBloomTargets();
    },
    getBloomStrength: () => bloomStrength,
    setBloomStrength: (v) => { bloomStrength = v; },
    setBloomScale: (v) => { bloomScale = v; },
    getEnvMode: () => envMode,
    setEnvMode: (m) => { envMode = m; updateSkyPalette(m); },
    isHDR: () => isHDR,
    dispose() {
      [rtScene, rtBright, rtBlurA, rtBlurB].forEach((rt) => { if (rt) rt.dispose(); });
      [matBright, matBlur, matComposite].forEach((m) => { if (m) m.dispose(); });
      if (quadMesh && quadMesh.geometry) quadMesh.geometry.dispose();
      if (skyDome) {
        if (skyDome.geometry) skyDome.geometry.dispose();
        if (skyDome.material) skyDome.material.dispose();
      }
      Object.values(envMaps).forEach((tex) => { if (tex && tex.dispose) tex.dispose(); });
      renderer.dispose();
    },
  };
}
