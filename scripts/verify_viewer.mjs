#!/usr/bin/env node
/**
 * Zero-dependency headless Chromium CDP verification & screenshot harness
 * for teduryu/morinaga-ginza-globe-neon.
 *
 * Usage:
 *   node scripts/verify_viewer.mjs                # Run full regression suite
 *   node scripts/verify_viewer.mjs --screenshots  # Also save PNGs to verify_out/
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const SAVE_SCREENSHOTS = process.argv.includes('--screenshots');
const OUT_DIR = path.join(REPO_ROOT, 'verify_out');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

function findBrowser() {
  const candidates = [
    process.env.CHROME_PATH,
    path.join(process.env.HOME || '', '.local/browsers/chrome-linux64/chrome'),
    'chromium',
    'google-chrome',
    'chromium-browser',
    '/usr/bin/chromium',
    '/usr/bin/google-chrome',
  ].filter(Boolean);
  for (const bin of candidates) {
    if (fs.existsSync(bin)) return bin;
    try {
      execFileSync('which', [bin], { stdio: 'ignore' });
      return bin;
    } catch {
      // try next
    }
  }
  throw new Error('Chromium/Chrome executable not found. Set CHROME_PATH.');
}

function startStaticServer() {
  const failedLocalRequests = [];
  const server = http.createServer((req, res) => {
    const cleanUrl = (req.url || '/').split('?')[0];
    if (cleanUrl === '/favicon.ico') {
      res.writeHead(204);
      res.end();
      return;
    }
    const relPath = cleanUrl === '/' ? 'index.html' : cleanUrl.replace(/^\/+/, '');
    const fullPath = path.resolve(REPO_ROOT, relPath);
    if (!fullPath.startsWith(REPO_ROOT) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
      failedLocalRequests.push(`404 ${cleanUrl}`);
      res.writeHead(404);
      res.end('Not Found');
      return;
    }
    const ext = path.extname(fullPath);
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    fs.createReadStream(fullPath).pipe(res);
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, port, failedLocalRequests });
    });
  });
}

function httpGetJson(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let body = '';
      res.on('data', (c) => { body += c; });
      res.on('end', () => {
        try { resolve(JSON.parse(body)); } catch (e) { reject(e); }
      });
    }).on('error', reject);
  });
}

/** Zero-dep 8-bit RGB/RGBA PNG decoder for canvas non-blank & luminance assertions (T6-04). */
function analyzePngCenterLuma(pngBuf) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  if (!pngBuf.subarray(0, 8).equals(sig)) {
    throw new Error('Invalid PNG signature from Page.captureScreenshot');
  }
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  const idatChunks = [];
  let off = 8;
  while (off + 8 <= pngBuf.length) {
    const len = pngBuf.readUInt32BE(off);
    const type = pngBuf.toString('ascii', off + 4, off + 8);
    const data = pngBuf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === 'IDAT') {
      idatChunks.push(data);
    } else if (type === 'IEND') {
      break;
    }
    off += 12 + len;
  }
  if (bitDepth !== 8 || (colorType !== 2 && colorType !== 6)) {
    throw new Error(`Unsupported PNG format: bitDepth=${bitDepth} colorType=${colorType}`);
  }
  const bpp = colorType === 6 ? 4 : 3;
  const stride = width * bpp;
  const raw = zlib.inflateSync(Buffer.concat(idatChunks));
  const recon = Buffer.alloc(height * stride);

  function paeth(a, b, c) {
    const p = a + b - c;
    const pa = Math.abs(p - a);
    const pb = Math.abs(p - b);
    const pc = Math.abs(p - c);
    if (pa <= pb && pa <= pc) return a;
    if (pb <= pc) return b;
    return c;
  }

  for (let y = 0; y < height; y++) {
    const ftype = raw[y * (stride + 1)];
    const rowIn = y * (stride + 1) + 1;
    const rowOut = y * stride;
    for (let x = 0; x < stride; x++) {
      const val = raw[rowIn + x];
      const a = x >= bpp ? recon[rowOut + x - bpp] : 0;
      const b = y > 0 ? recon[rowOut - stride + x] : 0;
      const c = (x >= bpp && y > 0) ? recon[rowOut - stride + x - bpp] : 0;
      let out = val;
      if (ftype === 1) out = (val + a) & 0xff;
      else if (ftype === 2) out = (val + b) & 0xff;
      else if (ftype === 3) out = (val + ((a + b) >> 1)) & 0xff;
      else if (ftype === 4) out = (val + paeth(a, b, c)) & 0xff;
      recon[rowOut + x] = out;
    }
  }

  // Sample central 60% x 70% region (avoids HUD side panel & corners) with stride 2
  const x0 = Math.floor(width * 0.22);
  const x1 = Math.floor(width * 0.78);
  const y0 = Math.floor(height * 0.15);
  const y1 = Math.floor(height * 0.85);
  let count = 0;
  let sum = 0;
  let sumSq = 0;
  let maxLuma = 0;
  let brightPixels = 0;
  for (let y = y0; y < y1; y += 2) {
    const rowOff = y * stride;
    for (let x = x0; x < x1; x += 2) {
      const idx = rowOff + x * bpp;
      const luma = 0.2126 * recon[idx] + 0.7152 * recon[idx + 1] + 0.0722 * recon[idx + 2];
      sum += luma;
      sumSq += luma * luma;
      if (luma > maxLuma) maxLuma = luma;
      if (luma > 80) brightPixels++;
      count++;
    }
  }
  const meanLuma = sum / Math.max(1, count);
  const variance = Math.max(0, (sumSq / Math.max(1, count)) - meanLuma * meanLuma);
  return {
    width,
    height,
    meanLuma: Number(meanLuma.toFixed(2)),
    stdLuma: Number(Math.sqrt(variance).toFixed(2)),
    maxLuma: Number(maxLuma.toFixed(1)),
    brightRatio: Number((brightPixels / Math.max(1, count)).toFixed(4)),
  };
}

/** Smoke-check generated GLB binaries if present in verify_out/ (T6-05). */
function verifyGlbSmoke() {
  const glbNames = ['morinaga_1953.glb', 'morinaga_1960s.glb'];
  const checked = [];
  for (const name of glbNames) {
    const full = path.join(OUT_DIR, name);
    if (!fs.existsSync(full)) continue;
    const buf = fs.readFileSync(full);
    if (buf.length < 20) throw new Error(`GLB ${name} too small (${buf.length} bytes)`);
    const magic = buf.toString('ascii', 0, 4);
    const version = buf.readUInt32LE(4);
    const totalLen = buf.readUInt32LE(8);
    if (magic !== 'glTF' || version !== 2 || totalLen !== buf.length) {
      throw new Error(`Invalid GLB header in ${name}: magic=${magic} version=${version} len=${totalLen}/${buf.length}`);
    }
    const jsonLen = buf.readUInt32LE(12);
    const jsonType = buf.readUInt32LE(16);
    if (jsonType !== 0x4e4f534a) throw new Error(`Missing JSON chunk in ${name}`);
    const gltf = JSON.parse(buf.toString('utf8', 20, 20 + jsonLen));
    const meshCount = (gltf.meshes || []).length;
    const nodeCount = (gltf.nodes || []).length;
    const animCount = (gltf.animations || []).length;
    if (meshCount < 5 || nodeCount < 5 || animCount < 1) {
      throw new Error(`GLB ${name} unexpected counts: meshes=${meshCount} nodes=${nodeCount} anims=${animCount}`);
    }
    checked.push(`${name}(meshes=${meshCount},nodes=${nodeCount},anims=${animCount})`);
  }
  return checked;
}

/** Minimal RFC 6455 client for CDP over localhost (works on Node 18+ with zero deps). */
class SimpleCDPClient {
  constructor(wsUrl) {
    this.wsUrl = new URL(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    this.buf = Buffer.alloc(0);
    this.fragChunks = [];
    this.closed = false;
  }

  _rejectAllPending(reason) {
    for (const [id, entry] of this.pending.entries()) {
      clearTimeout(entry.timer);
      entry.reject(new Error(reason));
      this.pending.delete(id);
    }
  }

  connect() {
    return new Promise((resolve, reject) => {
      const key = crypto.randomBytes(16).toString('base64');
      let upgraded = false;
      this.sock = net.connect(Number(this.wsUrl.port), this.wsUrl.hostname, () => {
        const req = [
          `GET ${this.wsUrl.pathname}${this.wsUrl.search} HTTP/1.1`,
          `Host: ${this.wsUrl.host}`,
          'Upgrade: websocket',
          'Connection: Upgrade',
          `Sec-WebSocket-Key: ${key}`,
          'Sec-WebSocket-Version: 13',
          '\r\n',
        ].join('\r\n');
        this.sock.write(req);
      });
      this.sock.on('error', (err) => {
        if (!upgraded) reject(err);
        this._rejectAllPending(`CDP socket error: ${err.message}`);
      });
      this.sock.on('close', () => {
        this.closed = true;
        this._rejectAllPending('CDP WebSocket closed unexpectedly');
      });
      this.sock.on('data', (chunk) => {
        this.buf = Buffer.concat([this.buf, chunk]);
        if (!upgraded) {
          const idx = this.buf.indexOf('\r\n\r\n');
          if (idx === -1) return;
          const header = this.buf.subarray(0, idx).toString('utf8');
          if (!header.includes('101')) {
            reject(new Error(`WebSocket upgrade failed: ${header.split('\r\n')[0]}`));
            return;
          }
          upgraded = true;
          this.buf = this.buf.subarray(idx + 4);
          resolve();
        }
        this._drainFrames();
      });
    });
  }

  _drainFrames() {
    while (this.buf.length >= 2) {
      const b0 = this.buf[0];
      const b1 = this.buf[1];
      const fin = (b0 & 0x80) !== 0;
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let len = b1 & 0x7f;
      let offset = 2;
      if (len === 126) {
        if (this.buf.length < 4) return;
        len = this.buf.readUInt16BE(2);
        offset = 4;
      } else if (len === 127) {
        if (this.buf.length < 10) return;
        len = Number(this.buf.readBigUInt64BE(2));
        offset = 10;
      }
      const maskLen = masked ? 4 : 0;
      if (this.buf.length < offset + maskLen + len) return;
      let payload = this.buf.subarray(offset + maskLen, offset + maskLen + len);
      if (masked) {
        const mask = this.buf.subarray(offset, offset + 4);
        const unmasked = Buffer.alloc(len);
        for (let i = 0; i < len; i++) unmasked[i] = payload[i] ^ mask[i & 3];
        payload = unmasked;
      }
      this.buf = this.buf.subarray(offset + maskLen + len);

      if (opcode === 0x08) {
        this._rejectAllPending('CDP WebSocket closed by remote peer');
        this.close();
        return;
      }
      if (opcode === 0x09) { this._sendRaw(0x0a, payload); continue; }
      if (opcode === 0x01 || opcode === 0x00) {
        this.fragChunks.push(payload);
        if (fin) {
          const text = Buffer.concat(this.fragChunks).toString('utf8');
          this.fragChunks = [];
          this._onMessage(JSON.parse(text));
        }
      }
    }
  }

  _sendRaw(opcode, dataBuf) {
    if (!this.sock || this.closed) {
      throw new Error('Cannot send on closed CDP socket');
    }
    const mask = crypto.randomBytes(4);
    const len = dataBuf.length;
    let header;
    if (len < 126) {
      header = Buffer.from([0x80 | opcode, 0x80 | len]);
    } else if (len < 65536) {
      header = Buffer.alloc(4);
      header[0] = 0x80 | opcode;
      header[1] = 0x80 | 126;
      header.writeUInt16BE(len, 2);
    } else {
      header = Buffer.alloc(10);
      header[0] = 0x80 | opcode;
      header[1] = 0x80 | 127;
      header.writeBigUInt64BE(BigInt(len), 2);
    }
    const masked = Buffer.alloc(len);
    for (let i = 0; i < len; i++) masked[i] = dataBuf[i] ^ mask[i & 3];
    this.sock.write(Buffer.concat([header, mask, masked]));
  }

  _onMessage(msg) {
    if (msg.id && this.pending.has(msg.id)) {
      const entry = this.pending.get(msg.id);
      clearTimeout(entry.timer);
      this.pending.delete(msg.id);
      if (msg.error) entry.reject(new Error(msg.error.message));
      else entry.resolve(msg.result);
    } else if (msg.method && this.listeners.has(msg.method)) {
      for (const fn of this.listeners.get(msg.method)) fn(msg.params);
    }
  }

  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(fn);
  }

  send(method, params = {}, timeoutMs = 60000) {
    const id = this.nextId++;
    const payload = Buffer.from(JSON.stringify({ id, method, params }), 'utf8');
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error(`CDP command timed out after ${timeoutMs}ms: ${method}`));
        }
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      try {
        this._sendRaw(0x01, payload);
      } catch (err) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(err);
      }
    });
  }

  close() {
    this.closed = true;
    this._rejectAllPending('CDP client closed');
    if (this.sock) {
      this.sock.destroy();
      this.sock = null;
    }
  }
}

async function waitForDebugEndpoint(port, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const targets = await httpGetJson(`http://127.0.0.1:${port}/json/list`);
      const page = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      if (page) return page.webSocketDebuggerUrl;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('Timed out waiting for Chromium CDP endpoint');
}

async function waitForViewer(cdp, timeoutMs = 60000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const res = await cdp.send('Runtime.evaluate', {
      expression: `(() => {
        const v = window.__MORINAGA_VIEWER__;
        const neon = document.getElementById('stat-neon-m')?.textContent || '';
        const canvas = document.querySelector('#viewport canvas');
        if (!v || !neon || neon === '-' || !canvas) return null;
        return true;
      })()`,
      returnByValue: true,
    });
    if (res.result?.value) return;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('Timed out waiting for window.__MORINAGA_VIEWER__');
}

function parseIntStat(str) {
  return parseInt(String(str || '').replace(/[^\d]/g, ''), 10) || 0;
}

const VIEW_CHECKS = [
  { name: '1960s_night_bldg_p1', era: '1960s', env: 'night', flash: 'cam', t: 1.0, preset: 'bldg', palette: 'photo' },
  { name: '1960s_night_front_p2_blackout', era: '1960s', env: 'night', flash: 'cam', t: 5.0, preset: 'front', palette: 'photo' },
  { name: '1960s_night_front_p3_green', era: '1960s', env: 'night', flash: 'cam', t: 8.0, preset: 'front', palette: 'photo' },
  { name: '1960s_night_front_p4_all', era: '1960s', env: 'night', flash: 'cam', t: 10.5, preset: 'front', palette: 'photo' },
  { name: '1960s_rain_bldg_p1', era: '1960s', env: 'rain', flash: 'cam', t: 1.0, preset: 'bldg', palette: 'photo' },
  { name: '1960s_dusk_front', era: '1960s', env: 'dusk', flash: 'cam', t: 1.0, preset: 'front', palette: 'photo' },
  { name: '1960s_night_off', era: '1960s', env: 'night', flash: 'off', t: 1.0, preset: 'front', palette: 'photo' },
  { name: '1960s_day_macro', era: '1960s', env: 'day', flash: 'all', t: 1.0, preset: 'macro', palette: 'photo' },
  { name: '1960s_day_slipring', era: '1960s', env: 'day', flash: 'all', t: 1.0, preset: 'slipring', palette: 'photo' },
  { name: '1960s_day_gear', era: '1960s', env: 'day', flash: 'all', t: 1.0, preset: 'gear', palette: 'photo' },
  { name: '1953_night_bldg_sudare', era: '1953', env: 'night', flash: 'cam', t: 1.0, preset: 'bldg', palette: 'photo' },
  { name: '1953_night_front_yokobiraki', era: '1953', env: 'night', flash: 'cam', t: 5.5, preset: 'front', palette: 'seven' },
  { name: '1953_night_front_mojigaki', era: '1953', env: 'night', flash: 'cam', t: 9.0, preset: 'front', palette: 'photo' },
  { name: '1953_night_front_finale', era: '1953', env: 'night', flash: 'cam', t: 11.5, preset: 'front', palette: 'photo' },
  { name: '1953_rain_bldg', era: '1953', env: 'rain', flash: 'cam', t: 1.0, preset: 'bldg', palette: 'photo' },
  { name: '1953_night_off', era: '1953', env: 'night', flash: 'off', t: 1.0, preset: 'front', palette: 'photo' },
  { name: '1953_day_front', era: '1953', env: 'day', flash: 'all', t: 1.0, preset: 'front', palette: 'photo' },
];

async function run() {
  const browserBin = findBrowser();
  const { server, port: httpPort, failedLocalRequests } = await startStaticServer();
  const cdpPort = 9222 + Math.floor(Math.random() * 1000);
  const chrome = spawn(browserBin, [
    '--headless=new',
    '--no-sandbox',
    '--disable-setuid-sandbox',
    '--disable-dev-shm-usage',
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    '--proxy-bypass-list=127.0.0.1;localhost',
    '--ignore-certificate-errors',
    '--window-size=1280,800',
    `--remote-debugging-port=${cdpPort}`,
    'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });

  let cdp = null;
  const consoleErrors = [];
  const pageErrors = [];
  let targetCrashed = false;

  try {
    const wsUrl = await waitForDebugEndpoint(cdpPort);
    cdp = new SimpleCDPClient(wsUrl);
    await cdp.connect();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Log.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1280, height: 800, deviceScaleFactor: 1, mobile: false,
    });

    cdp.on('Runtime.exceptionThrown', (p) => {
      const desc = p.exceptionDetails?.exception?.description || p.exceptionDetails?.text || 'Unknown exception';
      pageErrors.push(desc);
    });
    cdp.on('Runtime.consoleAPICalled', (p) => {
      if (p.type === 'error') {
        const msg = (p.args || []).map((a) => a.value ?? a.description ?? '').join(' ');
        consoleErrors.push(msg);
      }
    });
    cdp.on('Log.entryAdded', (p) => {
      if (p.entry?.level === 'error') {
        consoleErrors.push(`[Log] ${p.entry.text || 'unknown log error'}`);
      }
    });
    cdp.on('Inspector.targetCrashed', () => {
      targetCrashed = true;
    });

    if (SAVE_SCREENSHOTS) fs.mkdirSync(OUT_DIR, { recursive: true });

    let totalPassed = 0;

    // 1. Cold boot with URL query parameters (?era, ?env, ?flash, ?t, ?rot, ?preset)
    const initUrl = `http://localhost:${httpPort}/?era=1960s&env=night&flash=cam&t=1.0&rot=0&preset=bldg`;
    const navRes = await cdp.send('Page.navigate', { url: initUrl });
    if (navRes.errorText) throw new Error(`Navigation failed: ${navRes.errorText}`);
    await waitForViewer(cdp);

    // 2. View matrix with pixel non-blank/luminance, HUD telemetry & flasher state assertions (T6-01, T6-02, T6-04, T6-05)
    await cdp.send('Runtime.evaluate', {
      expression: 'window.__MORINAGA_VIEWER__.setPaused(true)',
    });
    for (const tc of VIEW_CHECKS) {
      const res = await cdp.send('Runtime.evaluate', {
        expression: `(() => {
          const v = window.__MORINAGA_VIEWER__;
          v.applyEra(${JSON.stringify(tc.era)});
          v.applyEnv(${JSON.stringify(tc.env)});
          v.applyPaletteMode(${JSON.stringify(tc.palette || 'photo')});
          v.setFlashMode(${JSON.stringify(tc.flash)});
          v.setBandAngle(0);
          v.snapToPreset(${JSON.stringify(tc.preset)});
          v.setTimeOverride(${tc.t});
          return {
            ins: document.getElementById('stat-ins')?.textContent || '',
            blt: document.getElementById('stat-blt')?.textContent || '',
            boot: document.getElementById('stat-boot')?.textContent || '',
            neon: document.getElementById('stat-neon-m')?.textContent || '',
            radius: Number(v.camCtrl.camState.radius.toFixed(2)),
            dbg: v.getDebugState(),
          };
        })()`,
        returnByValue: true,
      });
      const stats = res.result?.value;
      if (!stats) throw new Error(`Failed evaluating view ${tc.name}`);
      await new Promise((r) => setTimeout(r, 120));

      // HUD telemetry range assertions (T6-05)
      const insN = parseIntStat(stats.ins);
      const bltN = parseIntStat(stats.blt);
      const bootN = parseIntStat(stats.boot);
      const neonM = parseIntStat(stats.neon);
      if (insN < 1000 || bltN < 300 || bootN < 100 || neonM < 1000) {
        throw new Error(`Telemetry out of expected range on ${tc.name}: ins=${insN} blt=${bltN} boot=${bootN} neon=${neonM}`);
      }

      // Flasher & emissive state assertions catching T4-01 and T4-02 directly
      if (tc.name === '1960s_rain_bldg_p1') {
        const em = stats.dbg.emissives1960s;
        if (em.stripeWhite < 0.3 || em.bandDrumWhite < 0.5 || em.letterFaceRed < 0.5 || em.angelFace < 0.5) {
          throw new Error(`1960s rain mode emissive blackout detected (T4-02): ${JSON.stringify(em)}`);
        }
      }
      if (tc.name === '1960s_night_front_p4_all') {
        const em = stats.dbg.emissives1960s;
        if (em.stripeWhite < 0.3 || em.stripeTeal < 0.25 || em.bandDrumWhite < 0.5) {
          throw new Error(`1960s Phase 4 all-lit emissives too low: ${JSON.stringify(em)}`);
        }
      }
      if (tc.name === '1953_night_front_mojigaki') {
        const vals = stats.dbg.letterCharEmissives1953 || [];
        const lit = vals.filter((x) => x > 1.0).length;
        const dim = vals.filter((x) => x < 0.4).length;
        if (vals.length !== 18 || lit === 0 || dim === 0) {
          throw new Error(`1953 文字書 sequential write-on failed (T4-01): count=${vals.length} lit=${lit} dim=${dim}`);
        }
      }
      if (tc.name === '1953_night_front_finale') {
        const vals = stats.dbg.letterCharEmissives1953 || [];
        const lit = vals.filter((x) => x > 1.0).length;
        if (vals.length !== 18 || lit !== 18) {
          throw new Error(`1953 finale expected all 18 letters lit (T4-01): lit=${lit}/${vals.length}`);
        }
      }
      if (tc.name === '1953_night_off') {
        const vals = stats.dbg.letterCharEmissives1953 || [];
        const maxEm = Math.max(0, ...vals);
        if (vals.length !== 18 || maxEm > 0.05) {
          throw new Error(`1953 flash=off left letter neon lit (T4-01): maxEm=${maxEm}`);
        }
      }

      // Capture PNG & assert non-blank + luminance variance (T6-04)
      const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
      const pngBuf = Buffer.from(shot.data, 'base64');
      const luma = analyzePngCenterLuma(pngBuf);
      if (luma.meanLuma < 1.5 || luma.stdLuma < 2.0) {
        throw new Error(`Canvas appears blank or flat on ${tc.name}: ${JSON.stringify(luma)}`);
      }
      if (tc.name === '1960s_rain_bldg_p1' && luma.maxLuma < 80) {
        throw new Error(`1960s rain view too dark (maxLuma=${luma.maxLuma})`);
      }
      if (SAVE_SCREENSHOTS) {
        fs.writeFileSync(path.join(OUT_DIR, `${tc.name}.png`), pngBuf);
      }

      totalPassed++;
      console.log(`[PASS] ${tc.name} | r=${stats.radius} | luma=${luma.meanLuma}±${luma.stdLuma} max=${luma.maxLuma} | neon=${stats.neon}`);
    }

    // 3. UI toggles & palette checks: palette='seven', #lyr-covers, #lyr-avlight (T6-03)
    const toggleRes = await cdp.send('Runtime.evaluate', {
      expression: `(() => {
        const v = window.__MORINAGA_VIEWER__;
        v.applyEra('1960s');
        v.applyPaletteMode('seven');
        const pal1 = v.getDebugState().palette;
        const cov = document.getElementById('lyr-covers');
        const av = document.getElementById('lyr-avlight');
        cov.checked = true;
        cov.dispatchEvent(new Event('change'));
        av.checked = true;
        av.dispatchEvent(new Event('change'));
        const onState = v.getDebugState();
        cov.checked = false;
        cov.dispatchEvent(new Event('change'));
        av.checked = false;
        av.dispatchEvent(new Event('change'));
        const offState = v.getDebugState();
        v.applyPaletteMode('photo');
        return { pal1, onState, offState };
      })()`,
      returnByValue: true,
    });
    const tVal = toggleRes.result?.value;
    if (
      !tVal ||
      tVal.pal1 !== 'seven' ||
      !tVal.onState.coversVisible ||
      !tVal.onState.avLight1953Visible ||
      !tVal.onState.avLight1960sVisible ||
      tVal.offState.coversVisible ||
      tVal.offState.avLight1953Visible ||
      tVal.offState.avLight1960sVisible
    ) {
      throw new Error(`UI toggle check failed (T6-03): ${JSON.stringify(tVal)}`);
    }
    totalPassed++;
    console.log('[PASS] ui_toggles_palette_covers_avlight | seven=OK covers=toggle avlight=toggle');

    // 4. LOD boundary sweep asserting actual visibility flag toggles (T6-08)
    const lodRes = await cdp.send('Runtime.evaluate', {
      expression: `(async () => {
        const v = window.__MORINAGA_VIEWER__;
        v.applyEra('1960s');
        v.applyEnv('night');
        v.setFlashMode('cam');
        const out = {};
        for (const r of [30, 44, 50, 72]) {
          v.camCtrl.camState.radius = r;
          v.camCtrl.camState.goalRadius = r;
          v.setTimeOverride(1.0);
          await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
          const d = v.getDebugState();
          out[r] = {
            hw: d.hw1960sVisible,
            detail: d.bandDetail1960sVisible,
            rows: d.bandWhiteRows1960sVisible,
            rungs: d.stripeBrightVisible,
          };
        }
        return out;
      })()`,
      awaitPromise: true,
      returnByValue: true,
    });
    const lod = lodRes.result?.value;
    if (
      !lod ||
      !(lod[30].hw && lod[30].detail && lod[30].rows && lod[30].rungs) ||
      !(lod[44].hw && !lod[44].detail) ||
      !(!lod[50].hw && !lod[50].detail && lod[50].rows) ||
      !(!lod[72].hw && !lod[72].detail && !lod[72].rows && !lod[72].rungs)
    ) {
      throw new Error(`LOD visibility flags did not toggle as expected (T6-08): ${JSON.stringify(lod)}`);
    }
    totalPassed++;
    console.log(`[PASS] lod_boundary_sweep | r=30/44/50/72 visibility toggles verified`);

    // 5. Cold-boot URL param test: env=rain, palette=seven, bandAngle=1.25, invalid prototype preset=toString (T6-07, T4-03)
    const coldUrl = `http://localhost:${httpPort}/?era=1960s&env=rain&palette=seven&bandAngle=1.25&rot=0&preset=toString`;
    const nav2 = await cdp.send('Page.navigate', { url: coldUrl });
    if (nav2.errorText) throw new Error(`Second navigation failed: ${nav2.errorText}`);
    await waitForViewer(cdp);
    const coldRes = await cdp.send('Runtime.evaluate', {
      expression: `(() => window.__MORINAGA_VIEWER__.getDebugState())()`,
      returnByValue: true,
    });
    const cold = coldRes.result?.value;
    const camFinite = cold?.cameraPos?.every((n) => Number.isFinite(n));
    if (
      !cold ||
      cold.env !== 'rain' ||
      cold.palette !== 'seven' ||
      Math.abs(cold.bandAngle - 1.25) > 1e-4 ||
      !camFinite
    ) {
      throw new Error(`Cold-boot URL parameter check failed (T6-07/T4-03): ${JSON.stringify(cold)}`);
    }
    totalPassed++;
    console.log(`[PASS] url_params_cold_boot | env=rain palette=seven bandAngle=1.25 invalidPresetSafe=true`);

    // 6. GLB binary smoke check if artifacts exist in verify_out/ (T6-05)
    const glbChecked = verifyGlbSmoke();
    if (glbChecked.length > 0) {
      totalPassed++;
      console.log(`[PASS] glb_binary_smoke | ${glbChecked.join(' ; ')}`);
    } else {
      console.log('[INFO] glb_binary_smoke | no GLBs in verify_out/ (skipped)');
    }

    if (targetCrashed) throw new Error('Chromium target crashed during verification');
    if (failedLocalRequests.length > 0) {
      throw new Error(`Failed local HTTP requests: ${failedLocalRequests.join(', ')}`);
    }
    if (pageErrors.length > 0) {
      throw new Error(`Uncaught page errors:\n${pageErrors.join('\n')}`);
    }
    if (consoleErrors.length > 0) {
      throw new Error(`Console errors:\n${consoleErrors.join('\n')}`);
    }

    console.log(`\nALL ${totalPassed} CHECKS PASSED (0 console errors, 0 page errors).`);
  } finally {
    if (cdp) cdp.close();
    chrome.kill('SIGKILL');
    server.close();
  }
}

run().catch((err) => {
  console.error('\n[VERIFY FAILED]', err.message);
  process.exit(1);
});
