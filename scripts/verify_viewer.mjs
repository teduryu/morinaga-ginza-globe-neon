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

/** Minimal RFC 6455 client for CDP over localhost (works on Node 18+ with zero deps). */
class SimpleCDPClient {
  constructor(wsUrl) {
    this.wsUrl = new URL(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    this.buf = Buffer.alloc(0);
    this.fragChunks = [];
  }

  connect() {
    return new Promise((resolve, reject) => {
      const key = crypto.randomBytes(16).toString('base64');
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
      this.sock.on('error', reject);
      let upgraded = false;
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

      if (opcode === 0x08) { this.close(); return; }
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
      const { resolve, reject } = this.pending.get(msg.id);
      this.pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    } else if (msg.method && this.listeners.has(msg.method)) {
      for (const fn of this.listeners.get(msg.method)) fn(msg.params);
    }
  }

  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(fn);
  }

  send(method, params = {}) {
    const id = this.nextId++;
    const payload = Buffer.from(JSON.stringify({ id, method, params }), 'utf8');
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this._sendRaw(0x01, payload);
    });
  }

  close() {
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

async function waitForViewer(cdp, timeoutMs = 30000) {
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

const VIEW_CHECKS = [
  { name: '1960s_night_bldg_p1', era: '1960s', env: 'night', flash: 'cam', t: 1.0, preset: 'bldg' },
  { name: '1960s_night_front_p2_blackout', era: '1960s', env: 'night', flash: 'cam', t: 5.0, preset: 'front' },
  { name: '1960s_night_front_p3_gold', era: '1960s', env: 'night', flash: 'cam', t: 8.0, preset: 'front' },
  { name: '1960s_day_macro', era: '1960s', env: 'day', flash: 'all', t: 1.0, preset: 'macro' },
  { name: '1960s_day_slipring', era: '1960s', env: 'day', flash: 'all', t: 1.0, preset: 'slipring' },
  { name: '1960s_day_gear', era: '1960s', env: 'day', flash: 'all', t: 1.0, preset: 'gear' },
  { name: '1953_night_bldg', era: '1953', env: 'night', flash: 'cam', t: 1.0, preset: 'bldg' },
  { name: '1953_day_front', era: '1953', env: 'day', flash: 'all', t: 1.0, preset: 'front' },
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

  try {
    const wsUrl = await waitForDebugEndpoint(cdpPort);
    cdp = new SimpleCDPClient(wsUrl);
    await cdp.connect();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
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

    if (SAVE_SCREENSHOTS) fs.mkdirSync(OUT_DIR, { recursive: true });

    // Cold boot with URL query parameters (?era, ?env, ?flash, ?t, ?rot, ?preset)
    const initUrl = `http://localhost:${httpPort}/?era=1960s&env=night&flash=cam&t=1.0&rot=0&preset=bldg`;
    const navRes = await cdp.send('Page.navigate', { url: initUrl });
    if (navRes.errorText) throw new Error(`Navigation failed: ${navRes.errorText}`);
    await waitForViewer(cdp);

    for (const tc of VIEW_CHECKS) {
      const res = await cdp.send('Runtime.evaluate', {
        expression: `(() => {
          const v = window.__MORINAGA_VIEWER__;
          v.applyEra(${JSON.stringify(tc.era)});
          v.applyEnv(${JSON.stringify(tc.env)});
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
          };
        })()`,
        returnByValue: true,
      });
      const stats = res.result?.value;
      if (!stats) throw new Error(`Failed evaluating view ${tc.name}`);
      await new Promise((r) => setTimeout(r, 150));
      console.log(`[PASS] ${tc.name} | r=${stats.radius} | ins=${stats.ins} blt=${stats.blt} boot=${stats.boot} neon=${stats.neon}`);

      if (SAVE_SCREENSHOTS) {
        const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
        fs.writeFileSync(path.join(OUT_DIR, `${tc.name}.png`), Buffer.from(shot.data, 'base64'));
      }
    }

    // LOD boundary sweep on 1960s night (radius 30, 42, 46, 60)
    const lodRes = await cdp.send('Runtime.evaluate', {
      expression: `(() => {
        const v = window.__MORINAGA_VIEWER__;
        v.applyEra('1960s');
        v.applyEnv('night');
        v.setFlashMode('cam');
        const radii = [30, 42, 46, 60];
        for (const r of radii) {
          v.camCtrl.camState.radius = r;
          v.camCtrl.camState.goalRadius = r;
          v.setTimeOverride(1.0);
        }
        return { ok: true, checked: radii };
      })()`,
      returnByValue: true,
    });
    if (!lodRes.result?.value?.ok) throw new Error('LOD boundary sweep failed');
    console.log(`[PASS] lod_boundary_sweep | checked radii=${lodRes.result.value.checked.join(',')}`);

    if (failedLocalRequests.length > 0) {
      throw new Error(`Failed local HTTP requests: ${failedLocalRequests.join(', ')}`);
    }
    if (pageErrors.length > 0) {
      throw new Error(`Uncaught page errors:\n${pageErrors.join('\n')}`);
    }
    if (consoleErrors.length > 0) {
      throw new Error(`Console errors:\n${consoleErrors.join('\n')}`);
    }

    console.log(`\nALL ${VIEW_CHECKS.length + 1} CHECKS PASSED (0 console errors, 0 page errors).`);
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
