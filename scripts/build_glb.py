#!/usr/bin/env python3
"""
High-precision procedural glTF 2.0 (.glb) generator for the Ginza Morinaga Globe Neon
(銀座・森永地球儀ネオン 1953年初代 / 1960年代〜1983年改修版 ＋ 銀座不二越ビル).

Synced with Web viewer (`src/constants.js`, ADR-001..ADR-005):
- Sphere diameter: 40 shaku = 12.12 m (SPHERE_R = 6.06 m), center at y = 9.75 m
- 1953 Original: 36x17 grid (10 deg pitch), 16 double-outlined stars, BAND_R = 8.05 m, LETTER_H = 2.95 m (ADR-004),
  front "森永ミルクキャラメル" / back "森永チョコレート", 1953 8F dark Fujikoshi Building
- 1960s Remodeled (ADR-005): 24 white + 24 dark pleated stripes with vertical neon tubes, BAND_R = 7.43 m band
  (caramel side: red ground / white letters, chocolate side: white ground / red letters), 2x Angel Mark plaques,
  two-tier chandelier crown, white lamps at the truss feet, 1960-61 9F white-spandrel Fujikoshi Building
- Embedded PNG textures (TEXCOORD_0), 48:12 counter-rotating pinion animation (32 s),
  and 12 s mechanical flasher animation clip.
"""

import argparse
import io
import json
import math
import os
import struct
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from shapely.geometry import Polygon
from shapely.ops import triangulate

REPO_ROOT = Path(__file__).resolve().parent.parent
GLYPH_JSON_PATH = REPO_ROOT / "data" / "glyph_paths.json"

# --- ADR-001 / Web-synced geometry constants (1:1 meters) ---
SPHERE_R = 6.06       # 直径40尺 = 12.12 m (ADR-001)
SPHERE_CY = 9.75      # 球体中心高
BAND_R = 8.05         # 1953年初代 文字の前面の半径（ADR-004、写真から測定）
LETTER_H = 2.95       # 1953年初代 赤道文字の基準高さ（ADR-004、写真から測定）
N_MERIDIANS = 36      # 経線36本（10°ピッチ）
LAT_DEGS = list(range(-80, 81, 10))
EQ_RING_DEGS = [-11.5, 11.5]

# --- 1960s-1983 Remodeled Version constants ---
N_STRIPES_1960S = 24
# ADR-005（src/constants.js、src/builders/lettering1960s.js と同じ値）
BAND_R_1960S = 7.43
BAND_H_1960S = 2.00
LETTER_H_1960S = 2.05
ANGEL_W_1960S = 2.60
ANGEL_H_1960S = 2.80
GROUND_PITCH_1960S = 0.107
RED_OVERLAP_DEG_1960S = 13.2
# (文字, 手前のエンゼルの板からの角度, 幅 m, 高さの比, 上下のずれ m)
CARAMEL_LETTERS_1960S = [
    ("森", 28.0, 2.05, 1.00, 0.00), ("永", 47.0, 2.00, 1.00, 0.00),
    ("ミ", 62.0, 0.88, 0.43, 0.58), ("ル", 72.0, 0.92, 0.42, 0.08), ("ク", 82.0, 0.88, 0.42, -0.44),
    ("キ", 96.0, 2.00, 1.00, 0.00), ("ャ", 113.0, 1.50, 0.76, -0.09),
    ("ラ", 128.5, 1.66, 1.00, 0.00), ("メ", 144.0, 1.76, 1.00, 0.00), ("ル", 159.5, 1.80, 1.00, 0.00),
]
CHOCO_LETTERS_1960S = [
    ("森", 27.7, 2.05, 1.00, 0.00), ("永", 46.6, 2.00, 1.00, 0.00),
    ("チ", 64.3, 1.90, 1.00, 0.00), ("ョ", 79.0, 1.34, 0.68, -0.10),
    ("コ", 94.3, 1.75, 1.00, 0.00), ("レ", 111.0, 1.66, 0.97, 0.00),
    ("ー", 127.5, 1.62, 1.00, 0.00), ("ト", 144.5, 1.45, 1.00, 0.00),
]
# (角度, 幅 m)
CARAMEL_GAPS_1960S = [(19.4, 0.16), (56.6, 0.14), (87.4, 0.14), (105.2, 0.14), (120.5, 0.14), (136.3, 0.14), (151.8, 0.14)]
CHOCO_GAPS_1960S = [(19.3, 0.26), (55.7, 0.46), (72.7, 0.28), (86.1, 0.14), (102.8, 0.14), (119.2, 0.14), (136.8, 0.14), (153.0, 0.26)]


class MeshBuilder:
    """Accumulates triangles with per-vertex positions, normals, and optional UVs."""

    def __init__(self, material_name, use_uv=False):
        self.material_name = material_name
        self.use_uv = use_uv
        self.pos = []
        self.nrm = []
        self.uv = []
        self.idx = []
        self.vcount = 0

    def add_mesh(self, verts, norms, tris, uvs=None):
        v = np.asarray(verts, dtype=np.float32)
        n = np.asarray(norms, dtype=np.float32)
        t = np.asarray(tris, dtype=np.uint32)
        if len(v) == 0 or len(t) == 0:
            return
        base = self.vcount
        self.pos.append(v)
        self.nrm.append(n)
        if self.use_uv:
            if uvs is not None:
                self.uv.append(np.asarray(uvs, dtype=np.float32))
            else:
                self.uv.append(np.zeros((len(v), 2), dtype=np.float32))
        self.idx.append(t + base)
        self.vcount += len(v)

    def add_box(self, center, size, rot=None, uv_scale=(1.0, 1.0)):
        """Add an oriented box centered at `center` with dimensions (sx, sy, sz)."""
        hx, hy, hz = size[0] * 0.5, size[1] * 0.5, size[2] * 0.5
        faces = [
            ([0, 0, 1], [(-hx, -hy, hz), (hx, -hy, hz), (hx, hy, hz), (-hx, hy, hz)]),
            ([0, 0, -1], [(hx, -hy, -hz), (-hx, -hy, -hz), (-hx, hy, -hz), (hx, hy, -hz)]),
            ([1, 0, 0], [(hx, -hy, hz), (hx, -hy, -hz), (hx, hy, -hz), (hx, hy, hz)]),
            ([-1, 0, 0], [(-hx, -hy, -hz), (-hx, -hy, hz), (-hx, hy, hz), (-hx, hy, -hz)]),
            ([0, 1, 0], [(-hx, hy, hz), (hx, hy, hz), (hx, hy, -hz), (-hx, hy, -hz)]),
            ([0, -1, 0], [(-hx, -hy, -hz), (hx, -hy, -hz), (hx, -hy, hz), (-hx, -hy, hz)]),
        ]
        verts, norms, uvs, tris = [], [], [], []
        su, sv = uv_scale
        quad_uv = [(0.0, sv), (su, sv), (su, 0.0), (0.0, 0.0)]
        for fi, (n, quad) in enumerate(faces):
            b = fi * 4
            for qi, qv in enumerate(quad):
                verts.append(qv)
                norms.append(n)
                uvs.append(quad_uv[qi])
            tris.extend([(b, b + 1, b + 2), (b, b + 2, b + 3)])
        v = np.array(verts, dtype=np.float32)
        n = np.array(norms, dtype=np.float32)
        if rot is not None:
            R = np.asarray(rot, dtype=np.float32)
            v = v @ R.T
            n = n @ R.T
        v += np.asarray(center, dtype=np.float32)
        self.add_mesh(v, n, tris, uvs=uvs if self.use_uv else None)

    def add_cylinder_between(self, p0, p1, r0, r1=None, segs=8, cap=False):
        """Add a frustum/cylinder from p0 to p1."""
        if r1 is None:
            r1 = r0
        p0 = np.asarray(p0, dtype=np.float64)
        p1 = np.asarray(p1, dtype=np.float64)
        d = p1 - p0
        length = np.linalg.norm(d)
        if length < 1e-6:
            return
        axis = d / length
        up = np.array([0.0, 1.0, 0.0]) if abs(axis[1]) < 0.9 else np.array([1.0, 0.0, 0.0])
        u = np.cross(up, axis)
        u /= np.linalg.norm(u)
        v = np.cross(axis, u)

        angles = np.linspace(0, 2 * math.pi, segs, endpoint=False)
        ca = np.cos(angles)
        sa = np.sin(angles)
        ring_dirs = ca[:, None] * u[None, :] + sa[:, None] * v[None, :]

        v0 = p0[None, :] + r0 * ring_dirs
        v1 = p1[None, :] + r1 * ring_dirs
        verts = np.vstack([v0, v1]).astype(np.float32)
        norms = np.vstack([ring_dirs, ring_dirs]).astype(np.float32)

        tris = []
        for i in range(segs):
            ni = (i + 1) % segs
            tris.append((i, ni, segs + ni))
            tris.append((i, segs + ni, segs + i))

        if cap:
            extra_v, extra_n = [], []
            bc = len(verts)
            extra_v.append(p0.astype(np.float32))
            extra_n.append((-axis).astype(np.float32))
            for i in range(segs):
                extra_v.append(v0[i].astype(np.float32))
                extra_n.append((-axis).astype(np.float32))
            for i in range(segs):
                ni = (i + 1) % segs
                tris.append((bc, bc + 1 + ni, bc + 1 + i))
            tc = bc + 1 + segs
            extra_v.append(p1.astype(np.float32))
            extra_n.append(axis.astype(np.float32))
            for i in range(segs):
                extra_v.append(v1[i].astype(np.float32))
                extra_n.append(axis.astype(np.float32))
            for i in range(segs):
                ni = (i + 1) % segs
                tris.append((tc, tc + 1 + i, tc + 1 + ni))
            verts = np.vstack([verts, np.array(extra_v, dtype=np.float32)])
            norms = np.vstack([norms, np.array(extra_n, dtype=np.float32)])

        self.add_mesh(verts, norms, tris)

    def add_angle_beam_between(self, p0, p1, leg_w=0.16, thick=0.022):
        """True 90-degree L-angle structural steel profile (山形鋼) from p0 to p1."""
        p0 = np.asarray(p0, dtype=np.float64)
        p1 = np.asarray(p1, dtype=np.float64)
        d = p1 - p0
        length = np.linalg.norm(d)
        if length < 1e-6:
            return
        axis = d / length
        ref = np.array([0.0, 1.0, 0.0]) if abs(axis[1]) < 0.92 else np.array([1.0, 0.0, 0.0])
        u = np.cross(ref, axis)
        u /= np.linalg.norm(u)
        v = np.cross(u, axis)
        R = np.column_stack([u, axis, v])
        mid = (p0 + p1) * 0.5
        self.add_box(mid + u * (leg_w * 0.5 - thick * 0.5), [leg_w, length, thick], rot=R)
        self.add_box(mid + v * (leg_w * 0.5 - thick * 0.5), [thick, length, leg_w], rot=R)

    def add_tube_polyline(self, pts, radius, segs=6, closed=False):
        """Sweep a circular cross-section along a 3D polyline."""
        raw_pts = np.asarray(pts, dtype=np.float64)
        if len(raw_pts) < 2:
            return
        # T5-03: Deduplicate consecutive coincident points to prevent zero-length segments
        clean = [raw_pts[0]]
        for pt in raw_pts[1:]:
            if np.linalg.norm(pt - clean[-1]) > 1e-5:
                clean.append(pt)
        if closed and len(clean) > 1 and np.linalg.norm(clean[-1] - clean[0]) <= 1e-5:
            clean.pop()
        if len(clean) < (3 if closed else 2):
            return
        pts = np.asarray(clean, dtype=np.float64)
        pts_ext = np.vstack([pts, pts[0:1]]) if closed else pts
        m = len(pts_ext)
        angles = np.linspace(0, 2 * math.pi, segs, endpoint=False)
        ca, sa = np.cos(angles), np.sin(angles)

        all_v, all_n = [], []
        prev_u = None
        for i in range(m):
            if closed and (i == 0 or i == m - 1):
                t1 = pts[0] - pts[-1]
                t2 = pts[1] - pts[0]
                l1, l2 = np.linalg.norm(t1), np.linalg.norm(t2)
                t = (t1 / max(l1, 1e-8)) + (t2 / max(l2, 1e-8))
                if np.linalg.norm(t) < 1e-6:
                    t = t2
            elif i == 0:
                t = pts_ext[1] - pts_ext[0]
            elif i == m - 1:
                t = pts_ext[-1] - pts_ext[-2]
            else:
                t1 = pts_ext[i] - pts_ext[i - 1]
                t2 = pts_ext[i + 1] - pts_ext[i]
                l1, l2 = np.linalg.norm(t1), np.linalg.norm(t2)
                t = (t1 / max(l1, 1e-8)) + (t2 / max(l2, 1e-8))
                if np.linalg.norm(t) < 1e-6:
                    t = t2
            tl = np.linalg.norm(t)
            t = np.array([0.0, 1.0, 0.0]) if tl < 1e-8 else t / tl
            if prev_u is None:
                ref = np.array([0.0, 1.0, 0.0]) if abs(t[1]) < 0.9 else np.array([1.0, 0.0, 0.0])
                u = np.cross(ref, t)
                u /= np.linalg.norm(u)
            else:
                u = prev_u - np.dot(prev_u, t) * t
                ul = np.linalg.norm(u)
                if ul < 1e-6:
                    ref = np.array([0.0, 1.0, 0.0]) if abs(t[1]) < 0.9 else np.array([1.0, 0.0, 0.0])
                    u = np.cross(ref, t)
                    u /= np.linalg.norm(u)
                else:
                    u /= ul
            v = np.cross(t, u)
            prev_u = u
            dirs = ca[:, None] * u[None, :] + sa[:, None] * v[None, :]
            all_v.append(pts_ext[i][None, :] + radius * dirs)
            all_n.append(dirs)

        verts = np.vstack(all_v).astype(np.float32)
        norms = np.vstack(all_n).astype(np.float32)
        tris = []
        for i in range(m - 1):
            r0, r1 = i * segs, (i + 1) * segs
            for j in range(segs):
                nj = (j + 1) % segs
                tris.append((r0 + j, r0 + nj, r1 + nj))
                tris.append((r0 + j, r1 + nj, r1 + j))
        self.add_mesh(verts, norms, tris)

    def add_sphere(self, center, radius, lat_s=10, lon_s=16):
        verts, norms = [], []
        for i in range(lat_s + 1):
            phi = math.pi * i / lat_s
            sp, cp = math.sin(phi), math.cos(phi)
            for j in range(lon_s):
                theta = 2 * math.pi * j / lon_s
                nx, ny, nz = sp * math.cos(theta), cp, sp * math.sin(theta)
                norms.append((nx, ny, nz))
                verts.append((center[0] + radius * nx, center[1] + radius * ny, center[2] + radius * nz))
        tris = []
        for i in range(lat_s):
            for j in range(lon_s):
                nj = (j + 1) % lon_s
                a, b = i * lon_s + j, i * lon_s + nj
                c, d = (i + 1) * lon_s + nj, (i + 1) * lon_s + j
                # T5-04: Skip degenerate zero-area pole triangles at north (i==0) and south (i==lat_s-1) caps
                if i > 0:
                    tris.append((a, b, c))
                if i < lat_s - 1:
                    tris.append((a, c, d))
        self.add_mesh(verts, norms, tris)

    def add_quad_uv(self, center, normal_dir, width, height, uv_scale=(1.0, 1.0)):
        """Add a single-sided UV-mapped rectangular quad facing normal_dir (for signage/fascia front faces)."""
        n = np.asarray(normal_dir, dtype=np.float64)
        n /= np.linalg.norm(n)
        R = basis_from_normal(n)
        u, v = R[:, 0], R[:, 1]
        c = np.asarray(center, dtype=np.float64)
        hw, hh = width * 0.5, height * 0.5
        su, sv = uv_scale
        verts = [
            c - u * hw - v * hh,
            c + u * hw - v * hh,
            c + u * hw + v * hh,
            c - u * hw + v * hh,
        ]
        norms = [n, n, n, n]
        uvs = [(0.0, sv), (su, sv), (su, 0.0), (0.0, 0.0)]
        tris = [(0, 1, 2), (0, 2, 3)]
        self.add_mesh(verts, norms, tris, uvs=uvs)

    def add_disc_uv(self, center, normal_dir, radius, segs=32):
        """Add an oriented UV-mapped circular disc (for 1960s Angel Mark plaques)."""
        n = np.asarray(normal_dir, dtype=np.float64)
        n /= np.linalg.norm(n)
        R = basis_from_normal(n)
        u, v = R[:, 0], R[:, 1]
        c = np.asarray(center, dtype=np.float64)
        verts = [c]
        norms = [n]
        uvs = [(0.5, 0.5)]
        for i in range(segs):
            ang = 2.0 * math.pi * i / segs
            ca, sa = math.cos(ang), math.sin(ang)
            verts.append(c + (u * ca + v * sa) * radius)
            norms.append(n)
            uvs.append((0.5 + 0.49 * ca, 0.5 - 0.49 * sa))
        tris = [(0, 1 + i, 1 + ((i + 1) % segs)) for i in range(segs)]
        self.add_mesh(verts, norms, tris, uvs=uvs)

    def finalize(self):
        if not self.pos:
            return None
        uv_arr = np.vstack(self.uv).astype(np.float32) if (self.use_uv and self.uv) else None
        return (
            np.vstack(self.pos).astype(np.float32),
            np.vstack(self.nrm).astype(np.float32),
            uv_arr,
            np.vstack(self.idx).astype(np.uint32).reshape(-1),
        )


def sphere_pt(r, lat_deg, lon_deg):
    lat = math.radians(lat_deg)
    lon = math.radians(lon_deg)
    cl = math.cos(lat)
    return np.array([
        r * cl * math.cos(lon),
        SPHERE_CY + r * math.sin(lat),
        r * cl * math.sin(lon),
    ], dtype=np.float64)


def basis_from_normal(n):
    n = np.asarray(n, dtype=np.float64)
    n /= np.linalg.norm(n)
    ref = np.array([0.0, 1.0, 0.0]) if abs(n[1]) < 0.9 else np.array([1.0, 0.0, 0.0])
    u = np.cross(ref, n)
    u /= np.linalg.norm(u)
    v = np.cross(n, u)
    return np.column_stack([u, v, n])


def make_png_bytes(img):
    buf = io.BytesIO()
    img.save(buf, format="PNG", optimize=True)
    return buf.getvalue()


def generate_embedded_textures():
    """Generate procedural PNG textures embedded directly into the GLB binary buffer."""
    textures = {}

    # 1) Rooftop waterproof membrane grid & soot/rust weathering (512x512)
    img_r = Image.new("RGB", (512, 512), (82, 86, 94))
    dr = ImageDraw.Draw(img_r)
    for y in range(0, 512, 64):
        dr.rectangle([0, y, 512, y + 3], fill=(54, 58, 66))
    for x in range(0, 512, 64):
        dr.rectangle([x, 0, x + 3, 512], fill=(54, 58, 66))
    for i in range(42):
        cx = (i * 113) % 480 + 16
        cy = (i * 179) % 480 + 16
        rad = 18 + (i % 24)
        col = (104, 72, 54) if i % 5 == 0 else (64, 68, 74)
        dr.ellipse([cx - rad, cy - rad, cx + rad, cy + rad], fill=col)
    textures["bldg_roof_tex"] = make_png_bytes(img_r)

    def load_ja_font(px_size):
        candidates = [
            "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc",
            "/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc",
            "/usr/share/fonts/truetype/noto/NotoSansCJK-Bold.ttc",
            "/System/Library/Fonts/Hiragino Sans GB.ttc",
        ]
        for fp in candidates:
            if os.path.exists(fp):
                try:
                    return ImageFont.truetype(fp, px_size)
                except Exception:
                    pass
        return ImageFont.load_default()

    # 2) 1F white marble fascia texture (1024x128) with crisp Kanji "山一證券　銀座営業所" (T5-07)
    img_f = Image.new("RGB", (1024, 128), (234, 229, 218))
    df = ImageDraw.Draw(img_f)
    df.rectangle([0, 0, 1024, 8], fill=(195, 188, 174))
    df.rectangle([0, 120, 1024, 128], fill=(175, 168, 154))
    f_horiz = load_ja_font(62)
    fascia_text = "山一證券　銀座営業所"
    bbox = df.textbbox((0, 0), fascia_text, font=f_horiz)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    df.text(((1024 - tw) // 2 - bbox[0], (128 - th) // 2 - bbox[1]), fascia_text, fill=(38, 42, 52), font=f_horiz)
    textures["bldg_fascia_tex"] = make_png_bytes(img_f)

    # 3) Vertical corner sign texture (256x1024) with crisp vertical Kanji "山一證券銀座営業所" (T5-07)
    img_s = Image.new("RGB", (256, 1024), (36, 42, 50))
    ds = ImageDraw.Draw(img_s)
    ds.rectangle([10, 10, 246, 1014], outline=(212, 206, 194), width=5)
    f_vert = load_ja_font(78)
    for idx_ch, ch in enumerate("山一證券銀座営業所"):
        bb = ds.textbbox((0, 0), ch, font=f_vert)
        cw, ch_h = bb[2] - bb[0], bb[3] - bb[1]
        cy_slot = 54 + idx_ch * 102
        ds.text(((256 - cw) // 2 - bb[0], cy_slot + (92 - ch_h) // 2 - bb[1]), ch, fill=(228, 222, 208), font=f_vert)
    textures["bldg_sign_tex"] = make_png_bytes(img_s)

    # 4) 1960s 6th-gen Morinaga Angel Mark backlit plaque (512x512)
    img_a = Image.new("RGB", (512, 512), (252, 246, 232))
    da = ImageDraw.Draw(img_a)
    # Outer crimson ring + inner delicate ring
    da.ellipse([14, 14, 498, 498], outline=(218, 26, 44), width=22)
    da.ellipse([48, 48, 464, 464], outline=(228, 42, 56), width=6)
    # Stylized 6th-gen sweeping wings (left & right layered arcs)
    da.polygon([(256, 230), (94, 120), (110, 210), (168, 250), (240, 256)], fill=(218, 26, 44))
    da.polygon([(256, 230), (418, 120), (402, 210), (344, 250), (272, 256)], fill=(218, 26, 44))
    # Feather notches
    for k in range(3):
        off = k * 24
        da.line([(106 + off, 162 + off), (188, 224 + k * 8)], fill=(252, 246, 232), width=6)
        da.line([(406 - off, 162 + off), (324, 224 + k * 8)], fill=(252, 246, 232), width=6)
    # Cherub head & torso
    da.ellipse([226, 174, 286, 234], fill=(218, 26, 44))
    da.ellipse([220, 236, 292, 314], fill=(218, 26, 44))
    # Bold TM serif monogram at lower center
    da.rectangle([162, 336, 242, 354], fill=(218, 26, 44))
    da.rectangle([194, 354, 212, 426], fill=(218, 26, 44))
    da.polygon([(262, 426), (262, 336), (282, 336), (306, 384), (330, 336), (350, 336), (350, 426),
                (332, 426), (332, 368), (306, 412), (280, 368), (280, 426)], fill=(218, 26, 44))
    textures["angel_plaque_tex"] = make_png_bytes(img_a)

    return textures


def add_porcelain_insulator(b_ceramic, b_metal, p_base, normal_dir, height=0.065):
    """3-shed fluted porcelain insulator + welded stay + binding wire."""
    n = np.asarray(normal_dir, dtype=np.float64)
    n /= np.linalg.norm(n)
    p0 = np.asarray(p_base, dtype=np.float64)
    b_metal.add_cylinder_between(p0, p0 + n * (height * 0.16), 0.020, 0.014, segs=6, cap=True)
    for f0, f1, r0, r1 in ((0.16, 0.36, 0.012, 0.018), (0.36, 0.56, 0.011, 0.018), (0.56, 0.78, 0.011, 0.016)):
        b_ceramic.add_cylinder_between(p0 + n * (height * f0), p0 + n * (height * f1), r0, r1, segs=6, cap=True)
    b_metal.add_cylinder_between(p0 + n * (height * 0.78), p0 + n * (height * 1.06), 0.012, 0.010, segs=6, cap=True)


def add_hex_bolt(b_bolt, p_base, normal_dir, radius=0.016, height=0.016):
    n = np.asarray(normal_dir, dtype=np.float64)
    n /= np.linalg.norm(n)
    p0 = np.asarray(p_base, dtype=np.float64)
    b_bolt.add_cylinder_between(p0, p0 + n * (height * 0.25), radius * 1.3, radius * 1.3, segs=6, cap=True)
    b_bolt.add_cylinder_between(p0 + n * (height * 0.25), p0 + n * height, radius, radius, segs=6, cap=True)


def add_electrode_boot(b_boot, b_wire, p_tube, normal_dir, tangent_dir, frame_anchor):
    n = np.asarray(normal_dir, dtype=np.float64)
    n /= np.linalg.norm(n)
    t = np.asarray(tangent_dir, dtype=np.float64)
    t = t - np.dot(t, n) * n
    tl = np.linalg.norm(t)
    t = t / tl if tl > 1e-8 else np.array([1.0, 0.0, 0.0])
    p_tube = np.asarray(p_tube, dtype=np.float64)
    p_a1 = p_tube - t * 0.022
    p_a2 = p_a1 - n * 0.052
    p_b1 = p_tube + t * 0.022
    p_b2 = p_b1 - n * 0.052
    b_boot.add_cylinder_between(p_tube - t * 0.048, p_a1, 0.017, 0.019, segs=6, cap=True)
    b_boot.add_cylinder_between(p_a1, p_a2, 0.018, 0.014, segs=6, cap=True)
    b_boot.add_cylinder_between(p_tube + t * 0.048, p_b1, 0.017, 0.019, segs=6, cap=True)
    b_boot.add_cylinder_between(p_b1, p_b2, 0.018, 0.014, segs=6, cap=True)
    b_wire.add_cylinder_between(p_tube - t * 0.082, p_tube - t * 0.048, 0.016, 0.0165, segs=6, cap=True)
    b_wire.add_cylinder_between(p_tube + t * 0.048, p_tube + t * 0.082, 0.0165, 0.016, segs=6, cap=True)
    j_mid = (p_a2 + p_b2) * 0.5 - n * 0.024
    b_wire.add_tube_polyline([p_a2, j_mid, p_b2], 0.0065, segs=5, closed=False)
    b_wire.add_tube_polyline([j_mid, (j_mid + frame_anchor) * 0.5, frame_anchor], 0.006, segs=5, closed=False)


def triangulate_polygon_with_holes(outer, holes):
    poly = Polygon(outer, holes)
    if not poly.is_valid:
        poly = poly.buffer(0)
    if poly.is_empty:
        return [], []
    tris_raw = triangulate(poly)
    verts_map, verts, tris = {}, [], []
    for t in tris_raw:
        if t.area < 1e-7:
            continue
        if not poly.contains(t.representative_point()):
            continue
        coords = list(t.exterior.coords)[:3]
        x0, y0 = coords[0]
        x1, y1 = coords[1]
        x2, y2 = coords[2]
        if (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0) < 0:
            coords = [coords[0], coords[2], coords[1]]
        idx = []
        for c in coords:
            key = (round(c[0], 5), round(c[1], 5))
            if key not in verts_map:
                verts_map[key] = len(verts)
                verts.append((c[0], c[1]))
            idx.append(verts_map[key])
        tris.append(tuple(idx))
    return verts, tris


def resample_polyline(pts, min_dist=0.036, closed=True):
    """Filter micro-segments and sharp 180-deg hairpins that cause flipped/degenerate tube tris."""
    arr = [np.asarray(pt, dtype=np.float64) for pt in pts]
    if len(arr) < 2:
        return arr
    out = [arr[0]]
    for pt in arr[1:]:
        if np.linalg.norm(pt - out[-1]) >= min_dist:
            out.append(pt)
    if closed and len(out) > 2 and np.linalg.norm(out[-1] - out[0]) < min_dist:
        out.pop()
    # Iteratively collapse acute hairpin bends & sub-radius kinks that fold adjacent tube rings
    if closed and len(out) >= 4:
        for _ in range(4):
            pruned = []
            n = len(out)
            changed = False
            for i in range(n):
                p_prev = out[(i - 1) % n]
                p_curr = out[i]
                p_next = out[(i + 1) % n]
                v1 = p_curr - p_prev
                v2 = p_next - p_curr
                l1, l2 = np.linalg.norm(v1), np.linalg.norm(v2)
                if l1 < min_dist * 0.5 or l2 < min_dist * 0.5 or (l1 > 1e-6 and l2 > 1e-6 and np.dot(v1 / l1, v2 / l2) < -0.45):
                    changed = True
                    continue
                pruned.append(p_curr)
            if len(pruned) >= 3:
                out = pruned
            if not changed or len(out) < 4:
                break
    return out


def add_curved_channel_letter(b_box, b_face, b_neon, b_ceramic, b_metal, b_boot, b_wire,
                              glyph, theta_center, char_w, char_h, r_front, depth=0.22, y_offset=0.0):
    r_back = r_front - depth
    r_neon = r_front + 0.042
    cy = SPHERE_CY + y_offset
    stats = {"insulators": 0, "boots": 0, "neon_m": 0.0}
    n_out = np.array([math.cos(theta_center), 0.0, math.sin(theta_center)], dtype=np.float64)
    t_right = np.array([-math.sin(theta_center), 0.0, math.cos(theta_center)], dtype=np.float64)

    def plane_pt(x_norm, y_norm, r_val):
        return n_out * r_val + t_right * (x_norm * char_w) + np.array([0.0, cy + y_norm * char_h, 0.0])

    for sh in glyph["shapes"]:
        outer, holes = sh["outer"], sh["holes"]
        verts2d, tris2d = triangulate_polygon_with_holes(outer, holes)
        if verts2d and tris2d:
            vf, nf, vb, nb = [], [], [], []
            for x, y in verts2d:
                vf.append(plane_pt(x, y, r_front))
                nf.append(n_out.tolist())
                vb.append(plane_pt(x, y, r_back))
                nb.append((-n_out).tolist())
            b_face.add_mesh(vf, nf, [(a, c, b) for a, b, c in tris2d])
            b_box.add_mesh(vb, nb, [(a, b, c) for a, b, c in tris2d])

        # T5-02: Normalize 2D ring orientation (outer=CCW, hole=CW) so side_n = n_out x (p1f - p0f)
        # points strictly outward from the solid letter body and matches quad CCW winding (dot = +1)
        for ring_idx, raw_ring in enumerate([outer] + holes):
            ring = list(raw_ring)
            if len(ring) < 3:
                continue
            area2 = 0.0
            for i in range(len(ring)):
                ax, ay = ring[i]
                bx, by = ring[(i + 1) % len(ring)]
                area2 += ax * by - bx * ay
            want_ccw = (ring_idx == 0)
            if (area2 > 0.0) != want_ccw:
                ring.reverse()
            n_r = len(ring)
            sv, sn, st, rim_pts = [], [], [], []
            for i in range(n_r):
                x0, y0 = ring[i]
                x1, y1 = ring[(i + 1) % n_r]
                p0f = plane_pt(x0, y0, r_front + 0.056)
                p1f = plane_pt(x1, y1, r_front + 0.056)
                p0b = plane_pt(x0, y0, r_back)
                p1b = plane_pt(x1, y1, r_back)
                rim_pts.append(p0f)
                edge_vec = p1f - p0f
                if np.linalg.norm(edge_vec) < 1e-6:
                    continue
                side_n = np.cross(n_out, edge_vec)
                sl = np.linalg.norm(side_n)
                if sl < 1e-8:
                    continue
                side_n = side_n / sl
                base = len(sv)
                sv.extend([p0f, p1f, p1b, p0b])
                sn.extend([side_n] * 4)
                st.extend([(base, base + 1, base + 2), (base, base + 2, base + 3)])
            b_box.add_mesh(sv, sn, st)
            b_box.add_tube_polyline(resample_polyline(rim_pts, min_dist=0.04, closed=True), 0.018, segs=4, closed=True)

    for lp in glyph.get("neon_loops", []):
        if len(lp) < 3:
            continue
        raw_neon = [plane_pt(x, y, r_neon) for x, y in lp]
        # T5-03: Resample neon_loops to remove sub-radius micro-segments and hairpin folds
        neon_pts = resample_polyline(raw_neon, min_dist=0.055, closed=True)
        if len(neon_pts) < 3:
            continue
        b_neon.add_tube_polyline(neon_pts, 0.014, segs=6, closed=True)
        accum = 0.0
        for i in range(len(neon_pts)):
            pA, pB = neon_pts[i], neon_pts[(i + 1) % len(neon_pts)]
            seg_len = float(np.linalg.norm(pB - pA))
            stats["neon_m"] += seg_len
            accum += seg_len
            if accum >= 0.55:
                accum = 0.0
                add_porcelain_insulator(b_ceramic, b_metal, pA - n_out * 0.042, n_out, height=0.042)
                stats["insulators"] += 1
        p_start, p_next = neon_pts[0], neon_pts[1]
        add_electrode_boot(b_boot, b_wire, p_start, n_out, p_next - p_start, p_start - n_out * 0.052)
        stats["boots"] += 1
    return stats


def add_billowed_shell(b_shell, radius, n_lon=36, n_lat=18, sub=4):
    """升目ごとにふくらんだ軽金属板の球面。形は見た目に合わせたもので、実測ではない。"""
    rng = np.random.default_rng(19530411)
    amp = -0.02 + rng.random((n_lat, n_lon)) * 0.085
    w, h = n_lon * sub, n_lat * sub
    verts = []
    for j in range(h + 1):
        lat = -math.pi / 2 + math.pi * j / h
        cj = min(n_lat - 1, j // sub)
        fy = j / sub - cj
        for i in range(w + 1):
            ii = i % w
            lon = ii * 2 * math.pi / w
            pillow = math.sin(math.pi * (ii % sub) / sub) * math.sin(math.pi * fy)
            rr = radius + math.cos(lat) * pillow * amp[cj, ii // sub]
            verts.append([rr * math.cos(lat) * math.cos(lon), SPHERE_CY + rr * math.sin(lat), rr * math.cos(lat) * math.sin(lon)])
    tris = []
    for j in range(h):
        for i in range(w):
            a, b = j * (w + 1) + i, j * (w + 1) + i + 1
            c, d = a + w + 1, b + w + 1
            if j > 0:
                tris.append((a, c, b))
            if j < h - 1:
                tris.append((b, c, d))
    v = np.array(verts)
    t = np.array(tris)
    fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    nrm = np.zeros_like(v)
    for k in range(3):
        np.add.at(nrm, t[:, k], fn)
    seam = np.arange(h + 1) * (w + 1)
    nrm[seam] = nrm[seam + w] = nrm[seam] + nrm[seam + w]
    nrm[:w + 1] = [0.0, -1.0, 0.0]
    nrm[-(w + 1):] = [0.0, 1.0, 0.0]
    nrm /= np.linalg.norm(nrm, axis=1, keepdims=True)
    b_shell.add_mesh(v, nrm, t)


def make_star_2d(r_outer, r_inner=None):
    if r_inner is None:
        r_inner = r_outer * 0.382
    pts = []
    for i in range(10):
        ang = math.pi / 2 + i * math.pi / 5
        r = r_outer if i % 2 == 0 else r_inner
        pts.append((r * math.cos(ang), r * math.sin(ang)))
    return pts


def build_scene(era="1953"):
    with open(GLYPH_JSON_PATH, "r", encoding="utf-8") as f:
        glyphs = json.load(f)

    is_1960s = (era == "1960s")
    embedded_textures = generate_embedded_textures()

    materials = {
        "steel_dark":       {"baseColor": [0.22, 0.24, 0.27, 1.0], "metallic": 0.26, "roughness": 0.78, "emissive": [0.0, 0.0, 0.0]},
        "steel_painted":    {"baseColor": [0.62, 0.65, 0.68, 1.0], "metallic": 0.18, "roughness": 0.76, "emissive": [0.0, 0.0, 0.0]},
        "letter_box":       {"baseColor": [0.62, 0.64, 0.65, 1.0], "metallic": 0.14, "roughness": 0.78, "emissive": [0.0, 0.0, 0.0]},
        "letter_face_1953": {"baseColor": [0.52, 0.09, 0.07, 1.0], "metallic": 0.04, "roughness": 0.62, "emissive": [1.0, 0.06, 0.03]},
        "steel_truss_light": {"baseColor": [0.66, 0.68, 0.64, 1.0], "metallic": 0.14, "roughness": 0.84, "emissive": [0.0, 0.0, 0.0]},
        "sphere_shell":     {"baseColor": [0.62, 0.64, 0.64, 1.0], "metallic": 0.30, "roughness": 0.62, "emissive": [0.0, 0.0, 0.0]},
        "shell_cream_60s":  {"baseColor": [0.88, 0.86, 0.80, 1.0], "metallic": 0.10, "roughness": 0.62, "emissive": [0.0, 0.0, 0.0]},
        "shell_teal_60s":   {"baseColor": [0.10, 0.30, 0.28, 1.0], "metallic": 0.12, "roughness": 0.64, "emissive": [0.0, 0.0, 0.0]},
        "shell_brown_60s":  {"baseColor": [0.46, 0.32, 0.26, 1.0], "metallic": 0.12, "roughness": 0.66, "emissive": [0.0, 0.0, 0.0]},
        "letter_face_red_60s":   {"baseColor": [0.76, 0.04, 0.05, 1.0], "metallic": 0.06, "roughness": 0.46, "emissive": [1.0, 0.03, 0.04]},
        "letter_face_white_60s": {"baseColor": [0.94, 0.95, 0.93, 1.0], "metallic": 0.06, "roughness": 0.48, "emissive": [0.92, 0.96, 1.0]},
        "band_drum_red":    {"baseColor": [0.72, 0.22, 0.24, 1.0], "metallic": 0.05, "roughness": 0.56, "emissive": [0.42, 0.06, 0.12]},
        "band_gap_dark":    {"baseColor": [0.30, 0.28, 0.29, 1.0], "metallic": 0.08, "roughness": 0.66, "emissive": [0.0, 0.0, 0.0]},
        "neon_teal_green":  {"baseColor": [0.12, 0.82, 0.56, 1.0], "metallic": 0.0, "roughness": 0.15, "emissive": [0.08, 0.66, 0.44]},
        "neon_yellow_green": {"baseColor": [0.58, 0.76, 0.29, 1.0], "metallic": 0.0, "roughness": 0.15, "emissive": [0.46, 0.62, 0.20]},
        "band_drum_white":  {"baseColor": [0.96, 0.96, 0.94, 1.0], "metallic": 0.05, "roughness": 0.38, "emissive": [0.42, 0.42, 0.40]},
        "angel_plaque":     {"baseColor": [1.0, 1.0, 1.0, 1.0],    "metallic": 0.02, "roughness": 0.35, "emissive": [0.85, 0.82, 0.76], "baseColorTexture": "angel_plaque_tex", "emissiveTexture": "angel_plaque_tex"},
        "concrete_pier":    {"baseColor": [0.41, 0.42, 0.43, 1.0], "metallic": 0.00, "roughness": 0.98, "emissive": [0.0, 0.0, 0.0]},
        "bldg_wall":        {"baseColor": [0.46, 0.44, 0.40, 1.0], "metallic": 0.00, "roughness": 0.92, "emissive": [0.0, 0.0, 0.0]},
        "bldg_white_60s":   {"baseColor": [0.84, 0.82, 0.78, 1.0], "metallic": 0.04, "roughness": 0.74, "emissive": [0.0, 0.0, 0.0]},
        "bldg_alum_60s":    {"baseColor": [0.76, 0.79, 0.82, 1.0], "metallic": 0.72, "roughness": 0.32, "emissive": [0.0, 0.0, 0.0]},
        "bldg_stone":       {"baseColor": [0.22, 0.23, 0.24, 1.0], "metallic": 0.05, "roughness": 0.85, "emissive": [0.0, 0.0, 0.0]},
        "bldg_roof":        {"baseColor": [1.0, 1.0, 1.0, 1.0],    "metallic": 0.04, "roughness": 0.90, "emissive": [0.0, 0.0, 0.0], "baseColorTexture": "bldg_roof_tex"},
        "bldg_sash":        {"baseColor": [0.14, 0.15, 0.17, 1.0], "metallic": 0.35, "roughness": 0.65, "emissive": [0.0, 0.0, 0.0]},
        "bldg_win_dark":    {"baseColor": [0.06, 0.08, 0.11, 1.0], "metallic": 0.10, "roughness": 0.25, "emissive": [0.02, 0.03, 0.04]},
        "bldg_win_lit":     {"baseColor": [0.95, 0.86, 0.66, 1.0], "metallic": 0.00, "roughness": 0.25, "emissive": [0.68, 0.56, 0.34]},
        "bldg_spandrel":    {"baseColor": [0.13, 0.15, 0.18, 1.0], "metallic": 0.12, "roughness": 0.45, "emissive": [0.0, 0.0, 0.0]},
        "bldg_fascia":      {"baseColor": [1.0, 1.0, 1.0, 1.0],    "metallic": 0.02, "roughness": 0.55, "emissive": [0.18, 0.17, 0.14], "baseColorTexture": "bldg_fascia_tex"},
        "bldg_sign_dark":   {"baseColor": [1.0, 1.0, 1.0, 1.0],    "metallic": 0.10, "roughness": 0.65, "emissive": [0.08, 0.08, 0.09], "baseColorTexture": "bldg_sign_tex"},
        "bldg_sign_neon":   {"baseColor": [1.00, 0.98, 0.92, 1.0], "metallic": 0.00, "roughness": 0.15, "emissive": [0.95, 0.92, 0.82]},
        "transformer_box":  {"baseColor": [0.28, 0.33, 0.36, 1.0], "metallic": 0.65, "roughness": 0.55, "emissive": [0.0, 0.0, 0.0]},
        "bolt_galv":        {"baseColor": [0.76, 0.78, 0.80, 1.0], "metallic": 0.88, "roughness": 0.30, "emissive": [0.0, 0.0, 0.0]},
        "porcelain":        {"baseColor": [0.95, 0.94, 0.91, 1.0], "metallic": 0.02, "roughness": 0.16, "emissive": [0.0, 0.0, 0.0]},
        "brass_clip":       {"baseColor": [0.78, 0.62, 0.28, 1.0], "metallic": 0.85, "roughness": 0.32, "emissive": [0.0, 0.0, 0.0]},
        "copper_ring":      {"baseColor": [0.88, 0.52, 0.26, 1.0], "metallic": 0.92, "roughness": 0.24, "emissive": [0.0, 0.0, 0.0]},
        "motor_body":       {"baseColor": [0.18, 0.30, 0.28, 1.0], "metallic": 0.62, "roughness": 0.45, "emissive": [0.0, 0.0, 0.0]},
        "rubber_boot":      {"baseColor": [0.07, 0.07, 0.08, 1.0], "metallic": 0.05, "roughness": 0.78, "emissive": [0.0, 0.0, 0.0]},
        "hv_wire":          {"baseColor": [0.10, 0.10, 0.12, 1.0], "metallic": 0.10, "roughness": 0.68, "emissive": [0.0, 0.0, 0.0]},
        "neon_deep_red":    {"baseColor": [1.0, 0.05, 0.02, 1.0],  "metallic": 0.0, "roughness": 0.15, "emissive": [1.0, 0.04, 0.01]},
        "neon_red":         {"baseColor": [1.0, 0.10, 0.04, 1.0],  "metallic": 0.0, "roughness": 0.15, "emissive": [1.0, 0.08, 0.03]},
        "neon_rose_pink":   {"baseColor": [1.0, 0.18, 0.36, 1.0],  "metallic": 0.0, "roughness": 0.15, "emissive": [1.0, 0.16, 0.34]},
        "neon_white":       {"baseColor": [1.0, 0.98, 0.92, 1.0],  "metallic": 0.0, "roughness": 0.15, "emissive": [1.0, 0.96, 0.88]},
        "neon_mint_white":  {"baseColor": [0.84, 1.0, 0.94, 1.0],  "metallic": 0.0, "roughness": 0.15, "emissive": [0.82, 1.0, 0.92]},
        "neon_warm_gold":   {"baseColor": [1.0, 0.82, 0.40, 1.0],  "metallic": 0.0, "roughness": 0.15, "emissive": [1.0, 0.78, 0.32]},
        "neon_yellow":      {"baseColor": [1.0, 0.86, 0.18, 1.0],  "metallic": 0.0, "roughness": 0.15, "emissive": [1.0, 0.82, 0.12]},
        "neon_blue":        {"baseColor": [0.24, 0.68, 1.0, 1.0],  "metallic": 0.0, "roughness": 0.15, "emissive": [0.20, 0.64, 1.0]},
        "neon_deep_blue":   {"baseColor": [0.14, 0.34, 0.96, 1.0], "metallic": 0.0, "roughness": 0.15, "emissive": [0.12, 0.30, 0.94]},
        "neon_green":       {"baseColor": [0.18, 0.92, 0.56, 1.0], "metallic": 0.0, "roughness": 0.15, "emissive": [0.14, 0.88, 0.52]},
        "safety_yellow":    {"baseColor": [0.95, 0.78, 0.12, 1.0], "metallic": 0.12, "roughness": 0.55, "emissive": [0.0, 0.0, 0.0]},
    }

    nodes = {
        "FujikoshiBuilding": {},
        "SupportTrussPedestal": {},
        "SphereMainFrame": {},
        "SphereFlasherAlt": {},
        "StarMotifs": {},
        "TopSpireBeacon": {},
        "EquatorialRotatingBand": {},
        "SlipRingPowerFeed": {},
        "DrivePinionGear": {},
        "MaintenanceAndPower250Tx": {},
        "Hardware_Insulators_Bolts_Wiring": {},
    }
    node_transforms = {}

    def get_b(node_name, mat_name):
        d = nodes[node_name]
        if mat_name not in d:
            use_uv = ("baseColorTexture" in materials[mat_name]) or ("emissiveTexture" in materials[mat_name])
            d[mat_name] = MeshBuilder(mat_name, use_uv=use_uv)
        return d[mat_name]

    hw_ceramic = get_b("Hardware_Insulators_Bolts_Wiring", "porcelain")
    hw_brass = get_b("Hardware_Insulators_Bolts_Wiring", "brass_clip")
    hw_bolt = get_b("Hardware_Insulators_Bolts_Wiring", "bolt_galv")
    hw_boot = get_b("Hardware_Insulators_Bolts_Wiring", "rubber_boot")
    hw_wire = get_b("Hardware_Insulators_Bolts_Wiring", "hv_wire")

    counts = {"insulators": 0, "bolts": 0, "boots": 0, "transformers": 0, "neon_m": 0.0}

    # =========================================================================
    # 1. PARAMETRIC 6-LEGGED SUPPORT TRUSS PEDESTAL (ADR-001 aligned)
    # =========================================================================
    # ADR-004: 1953年の架台は明るい塗装
    truss_steel = get_b("SupportTrussPedestal", "steel_dark" if is_1960s else "steel_truss_light")
    truss_conc = get_b("SupportTrussPedestal", "concrete_pier")
    truss_rivet = get_b("SupportTrussPedestal", "bolt_galv")

    n_legs = 6
    y_cradle = SPHERE_CY - SPHERE_R * math.sin(math.radians(50))
    r_cradle = SPHERE_R * math.cos(math.radians(50))
    # T5-12: Exact Web truss.js tier elevations & radii
    y_tiers = [1.45, 2.85, 4.65]
    r_tiers = [5.15, 4.42, 3.51]

    tier_pts = []
    for y, r in zip(y_tiers, r_tiers):
        tier_pts.append([np.array([r * math.cos(i * 2 * math.pi / n_legs), y, r * math.sin(i * 2 * math.pi / n_legs)]) for i in range(n_legs)])

    for i in range(n_legs):
        p_bot, p_mid, p_top = tier_pts[0][i], tier_pts[1][i], tier_pts[2][i]
        ang = i * 2 * math.pi / n_legs
        rot_y = np.array([[math.cos(ang), 0, -math.sin(ang)], [0, 1, 0], [math.sin(ang), 0, math.cos(ang)]])
        truss_conc.add_box([p_bot[0], 0.10, p_bot[2]], [1.45, 0.20, 1.45], rot=rot_y)
        truss_conc.add_cylinder_between([p_bot[0], 0.20, p_bot[2]], [p_bot[0], 1.42, p_bot[2]], 0.84, 0.44, segs=4, cap=True)
        truss_steel.add_box([p_bot[0], y_tiers[0] - 0.01, p_bot[2]], [0.66, 0.05, 0.66], rot=rot_y)
        for dx, dz in ((-0.24, -0.24), (0.24, -0.24), (-0.24, 0.24), (0.24, 0.24)):
            off = rot_y @ np.array([dx, y_tiers[0] + 0.02, dz])
            add_hex_bolt(hw_bolt, [p_bot[0] + off[0], off[1], p_bot[2] + off[2]], [0, 1, 0], radius=0.025, height=0.036)
            counts["bolts"] += 1

        tan_dir = np.array([-math.sin(ang), 0.0, math.cos(ang)])
        leg_dir = (p_top - p_bot) / np.linalg.norm(p_top - p_bot)
        v_leg = np.cross(leg_dir, tan_dir)
        v_leg /= np.linalg.norm(v_leg)
        cA0, cA1 = p_bot + tan_dir * 0.13, p_top + tan_dir * 0.10
        cB0, cB1 = p_bot - tan_dir * 0.13, p_top - tan_dir * 0.10
        cC0, cC1 = p_bot - v_leg * 0.16, p_top - v_leg * 0.12
        for q0, q1 in ((cA0, cA1), (cB0, cB1), (cC0, cC1)):
            truss_steel.add_angle_beam_between(q0, q1, leg_w=0.095, thick=0.014)
        for b in range(9):
            fb, fn = b / 9.0, (b + 1) / 9.0
            pa0, pb0, pc0 = cA0 * (1 - fb) + cA1 * fb, cB0 * (1 - fb) + cB1 * fb, cC0 * (1 - fb) + cC1 * fb
            pa1, pb1, pc1 = cA0 * (1 - fn) + cA1 * fn, cB0 * (1 - fn) + cB1 * fn, cC0 * (1 - fn) + cC1 * fn
            truss_steel.add_cylinder_between(pa0, pb0, 0.018, 0.018, segs=5)
            truss_steel.add_cylinder_between(pa0, pb1 if b % 2 == 0 else pc1, 0.016, 0.016, segs=5)
            truss_steel.add_cylinder_between(pb0, pc1 if b % 2 == 0 else pa1, 0.016, 0.016, segs=5)

        for pn in (p_mid, p_top):
            n_out = np.array([pn[0], 0.0, pn[2]])
            n_out /= np.linalg.norm(n_out)
            R_g = basis_from_normal(n_out)
            truss_steel.add_box(pn, [0.42, 0.38, 0.036], rot=R_g)
            for bx in (-0.13, 0.0, 0.13):
                for by in (-0.11, 0.11):
                    bp = pn + R_g @ np.array([bx, by, 0.020])
                    add_hex_bolt(hw_bolt, bp, n_out, radius=0.016, height=0.018)
                    counts["bolts"] += 1

    for t in (1, 2):
        for i in range(n_legs):
            ni = (i + 1) % n_legs
            pa, pb = tier_pts[t][i], tier_pts[t][ni]
            truss_steel.add_angle_beam_between(pa, pb, leg_w=0.13, thick=0.018)
            if t == 1:
                pa_d, pb_d = pa - np.array([0.0, 0.28, 0.0]), pb - np.array([0.0, 0.28, 0.0])
                truss_steel.add_angle_beam_between(pa_d, pb_d, leg_w=0.09, thick=0.013)
                p_mid_span = 0.5 * (pa + pb)
                p_top_a, p_top_b = tier_pts[2][i], tier_pts[2][ni]
                p_bot_a, p_bot_b = tier_pts[0][i], tier_pts[0][ni]
                truss_steel.add_angle_beam_between(p_mid_span, p_top_a, leg_w=0.085, thick=0.013)
                truss_steel.add_angle_beam_between(p_mid_span, p_top_b, leg_w=0.085, thick=0.013)
                truss_steel.add_angle_beam_between(p_mid_span - np.array([0.0, 0.28, 0.0]), p_bot_a * 0.45 + pa * 0.55, leg_w=0.080, thick=0.012)
                truss_steel.add_angle_beam_between(p_mid_span - np.array([0.0, 0.28, 0.0]), p_bot_b * 0.45 + pb * 0.55, leg_w=0.080, thick=0.012)

    cradle_pts = [[r_cradle * math.cos(a), y_cradle, r_cradle * math.sin(a)] for a in np.linspace(0, 2 * math.pi, 24, endpoint=False)]
    truss_steel.add_tube_polyline(cradle_pts, 0.088, segs=8, closed=True)
    for i in range(n_legs):
        p_top = tier_pts[2][i]
        ang = i * 2 * math.pi / n_legs
        p_cr = np.array([r_cradle * math.cos(ang), y_cradle, r_cradle * math.sin(ang)])
        truss_steel.add_cylinder_between(p_top, p_cr, 0.095, 0.090, segs=8, cap=True)
        for da in (-0.28, 0.28):
            p_m = np.array([r_cradle * math.cos(ang + da), y_cradle, r_cradle * math.sin(ang + da)])
            truss_steel.add_angle_beam_between(p_top, p_m, leg_w=0.085, thick=0.013)

    truss_steel.add_cylinder_between([0, SPHERE_CY - SPHERE_R + 0.06, 0], [0, SPHERE_CY + SPHERE_R, 0], 0.17, 0.14, segs=12, cap=True)
    for i in range(n_legs):
        truss_steel.add_angle_beam_between([0, y_tiers[2], 0], tier_pts[2][i], leg_w=0.11, thick=0.015)

    # =========================================================================
    # 1B. MAINTENANCE ACCESS, 250 TRANSFORMERS & SLIP-RING / PINION DRIVE
    # =========================================================================
    m_steel = get_b("MaintenanceAndPower250Tx", "steel_dark")
    m_light = get_b("MaintenanceAndPower250Tx", "steel_painted")
    m_tx = get_b("MaintenanceAndPower250Tx", "transformer_box")
    m_cer = get_b("MaintenanceAndPower250Tx", "porcelain")
    m_copper = get_b("MaintenanceAndPower250Tx", "copper_ring")
    m_brass = get_b("MaintenanceAndPower250Tx", "brass_clip")

    def add_annular_catwalk(y_deck, r_in, r_out, n_segs, n_posts, inner_rail=False, outer_rail=True):
        p_in, p_out, p_mid, p_mrail, p_trail = [], [], [], [], []
        p_mrail_in, p_trail_in = [], []
        r_mid = 0.5 * (r_in + r_out)
        for i in range(n_segs):
            a = i * 2 * math.pi / n_segs
            ca, sa = math.cos(a), math.sin(a)
            p_in.append([r_in * ca, y_deck, r_in * sa])
            p_out.append([r_out * ca, y_deck, r_out * sa])
            p_mid.append([r_mid * ca, y_deck, r_mid * sa])
            p_mrail.append([r_out * ca, y_deck + 0.55, r_out * sa])
            p_trail.append([r_out * ca, y_deck + 1.05, r_out * sa])
            if inner_rail:
                p_mrail_in.append([r_in * ca, y_deck + 0.55, r_in * sa])
                p_trail_in.append([r_in * ca, y_deck + 1.05, r_in * sa])
            m_steel.add_cylinder_between([r_in * ca, y_deck, r_in * sa], [r_out * ca, y_deck, r_out * sa], 0.020, 0.020, segs=5)
        m_light.add_tube_polyline(p_in, 0.042, segs=6, closed=True)
        m_light.add_tube_polyline(p_out, 0.042, segs=6, closed=True)
        m_steel.add_tube_polyline(p_mid, 0.022, segs=5, closed=True)
        if not outer_rail:  # ADR-005: 頂部の手すりは写真に写っていない
            return
        m_light.add_tube_polyline(p_mrail, 0.018, segs=5, closed=True)
        m_light.add_tube_polyline(p_trail, 0.024, segs=6, closed=True)
        if inner_rail:
            m_light.add_tube_polyline(p_mrail_in, 0.018, segs=5, closed=True)
            m_light.add_tube_polyline(p_trail_in, 0.024, segs=6, closed=True)
        for i in range(n_posts):
            a = i * 2 * math.pi / n_posts
            ca, sa = math.cos(a), math.sin(a)
            m_light.add_cylinder_between([r_out * ca, y_deck, r_out * sa], [r_out * ca, y_deck + 1.05, r_out * sa], 0.020, 0.020, segs=5)
            if inner_rail:
                m_light.add_cylinder_between([r_in * ca, y_deck, r_in * sa], [r_in * ca, y_deck + 1.05, r_in * sa], 0.018, 0.018, segs=5)

    y_deck_low = 2.75
    y_deck_eq = SPHERE_CY - 1.25
    y_deck_top = SPHERE_CY + SPHERE_R - 0.60
    if is_1960s:
        add_annular_catwalk(y_deck_low, 2.25, 3.55, 36, 16, inner_rail=False)
    add_annular_catwalk(y_deck_eq, 3.95, 4.95, 40, 20, inner_rail=True)
    if is_1960s:
        add_annular_catwalk(y_deck_top, 0.45, 1.45, 18, 10, inner_rail=False, outer_rail=False)

    # ADR-004: 球の外側の移動はしご、屋上の足場、点滅器室は1953年の写真に写っていないため、1953年版には置かない
    # Rooftop Flasher Shack (点滅器室, T5-12 synced to Web T3-05 (-5.45, 0, -5.25)) + Copper Lightning Conductor
    if is_1960s:
        sh_ang = math.pi * 0.22
        rot_sh = np.array([[math.cos(sh_ang), 0, -math.sin(sh_ang)], [0, 1, 0], [math.sin(sh_ang), 0, math.cos(sh_ang)]])
        m_tx.add_box([-5.45, 1.125, -5.25], [2.35, 2.25, 1.95], rot=rot_sh)
        m_steel.add_box([-5.45, 2.30, -5.25], [2.75, 0.12, 2.40], rot=rot_sh)
        m_copper.add_cylinder_between([0.22, 0.0, 0.0], [0.20, SPHERE_CY + SPHERE_R + 0.2, 0.0], 0.014, 0.014, segs=6)

    else:
        m_copper.add_cylinder_between([0.20, 8.66, 0.0], [0.20, SPHERE_CY + SPHERE_R + 2.1, 0.0], 0.014, 0.014, segs=6)

    # 250 Distributed 15kV Magnetic Potted Neon Transformers + GTO HV Cables (T5-11)
    m_gto = get_b("MaintenanceAndPower250Tx", "hv_wire")
    def add_tx_unit(pos, ang_rad):
        rot_y = np.array([[math.cos(ang_rad), 0, -math.sin(ang_rad)], [0, 1, 0], [math.sin(ang_rad), 0, math.cos(ang_rad)]])
        m_tx.add_box(pos, [0.125, 0.125, 0.28], rot=rot_y)
        tv = np.array([-math.sin(ang_rad), 0.0, math.cos(ang_rad)])
        rv = np.array([math.cos(ang_rad), 0.0, math.sin(ang_rad)])
        for bz in (-0.075, 0.075):
            bp0 = np.array(pos) + tv * bz + np.array([0.0, 0.06, 0.0])
            bp1 = bp0 + np.array([0.0, 0.075, 0.0])
            m_cer.add_cylinder_between(bp0, bp1, 0.020, 0.015, segs=6, cap=True)
            # GTO 15kV high-voltage jumper lead from porcelain bushing to zone conduit
            p_elbow = bp1 + np.array([0.0, 0.09, 0.0]) - rv * 0.06
            p_cond = p_elbow - rv * 0.10
            m_gto.add_cylinder_between(bp1, p_elbow, 0.0085, 0.0085, segs=5)
            m_gto.add_cylinder_between(p_elbow, p_cond, 0.0085, 0.0085, segs=5)
        counts["transformers"] += 1

    if is_1960s:
        for i in range(8):
            a = i * 2 * math.pi / 8
            tv = np.array([-math.sin(a), 0.0, math.cos(a)])
            for ty in (y_deck_low - 0.10, y_deck_low + 0.36):
                for s in (-0.39, -0.13, 0.13, 0.39):
                    add_tx_unit(np.array([2.25 * math.cos(a), ty, 2.25 * math.sin(a)]) + tv * s, a)
    else:
        # 1953年版では架台の中でなく球の中（緯度±18°）に置く。置き場所の記録はない（推測）
        for sgn in (-1, 1):
            lr = math.radians(sgn * 18)
            rr = SPHERE_R * math.cos(lr) - 0.34
            yr = SPHERE_CY + SPHERE_R * math.sin(lr)
            for i in range(16):
                a = i * 2 * math.pi / 16
                tv = np.array([-math.sin(a), 0.0, math.cos(a)])
                for s in (-0.17, 0.17):
                    add_tx_unit(np.array([rr * math.cos(a), yr, rr * math.sin(a)]) + tv * s, a)
    for i in range(24):
        a = i * 2 * math.pi / 24
        tv = np.array([-math.sin(a), 0.0, math.cos(a)])
        for ty in (SPHERE_CY + 0.05, SPHERE_CY + 0.42):
            for s in (-0.17, 0.17):
                add_tx_unit(np.array([(SPHERE_R - 0.28) * math.cos(a), ty, (SPHERE_R - 0.28) * math.sin(a)]) + tv * s, a)
    for sgn in (-1, 1):
        lr = math.radians(sgn * 35)
        rr = SPHERE_R * math.cos(lr) - 0.32
        yr = SPHERE_CY + SPHERE_R * math.sin(lr)
        for i in range(12):
            a = i * 2 * math.pi / 12
            tv = np.array([-math.sin(a), 0.0, math.cos(a)])
            for s in (-0.30, 0.0, 0.30):
                add_tx_unit(np.array([rr * math.cos(a), yr, rr * math.sin(a)]) + tv * s, a)
    for i in range(6):
        a = i * 2 * math.pi / 6
        tv = np.array([-math.sin(a), 0.0, math.cos(a)])
        for s in (-0.26, 0.0, 0.26):
            add_tx_unit(np.array([1.72 * math.cos(a), y_deck_top + 0.30, 1.72 * math.sin(a)]) + tv * s, a)

    # Central Slip-Ring Collector + 48-Tooth Ring Gear + Separate Animated 12-Tooth Pinion Node
    sr_steel = get_b("SlipRingPowerFeed", "steel_dark")
    sr_copper = get_b("SlipRingPowerFeed", "copper_ring")
    sr_cer = get_b("SlipRingPowerFeed", "porcelain")
    sr_motor = get_b("SlipRingPowerFeed", "motor_body")
    sr_brass = get_b("SlipRingPowerFeed", "brass_clip")
    sr_bolt = get_b("SlipRingPowerFeed", "bolt_galv")

    # T5-05: Align Y_GEAR = 8.50 (SPHERE_CY - 1.25) with Web viewer & mesh 12-tooth pinion into 48-tooth ring valleys
    Y_GEAR = 8.50
    R_GEAR, N_TEETH = 1.38, 48
    PIN_X, PIN_R = R_GEAR + 0.31, 0.21

    sr_steel.add_cylinder_between([0, 8.00, 0], [0, 8.15, 0], 1.10, 1.10, segs=16, cap=True)
    for ri in range(6):
        yr = 8.75 + ri * 0.17
        sr_cer.add_cylinder_between([0, yr - 0.06, 0], [0, yr - 0.02, 0], 0.48, 0.48, segs=20, cap=True)
        sr_copper.add_cylinder_between([0, yr - 0.02, 0], [0, yr + 0.06, 0], 0.43, 0.43, segs=20, cap=True)
        for sgn in (-1, 1):
            sr_steel.add_box([sgn * 0.60, yr + 0.02, 0.0], [0.28, 0.055, 0.08])
            sr_brass.add_box([sgn * 0.47, yr + 0.02, 0.0], [0.09, 0.065, 0.07])
    for sgn in (-1, 1):
        sr_steel.add_cylinder_between([sgn * 0.76, 8.13, 0.0], [sgn * 0.76, 9.83, 0.0], 0.045, 0.045, segs=8, cap=True)

    # Separate rotating DrivePinionGear node centered at [PIN_X, Y_GEAR, 0]
    node_transforms["DrivePinionGear"] = {"translation": [PIN_X, Y_GEAR, 0.0]}
    pin_steel = get_b("DrivePinionGear", "steel_dark")
    pin_brass = get_b("DrivePinionGear", "brass_clip")
    pin_bolt = get_b("DrivePinionGear", "bolt_galv")
    pin_steel.add_cylinder_between([0.0, -0.08, 0.0], [0.0, 0.08, 0.0], PIN_R, PIN_R, segs=16, cap=True)
    for i in range(12):
        # Half-pitch phase offset (+0.5) so pinion valleys interleave with ring-gear teeth at t=0
        a = (i + 0.5) * 2 * math.pi / 12
        rot_p = np.array([[math.cos(a), 0, -math.sin(a)], [0, 1, 0], [math.sin(a), 0, math.cos(a)]])
        pin_brass.add_box([(PIN_R + 0.03) * math.cos(a), 0.0, (PIN_R + 0.03) * math.sin(a)], [0.08, 0.145, 0.055], rot=rot_p)
    pin_bolt.add_cylinder_between([0.0, -0.50, 0.0], [0.0, 0.20, 0.0], 0.055, 0.055, segs=10, cap=True)
    sr_motor.add_cylinder_between([0.55, 7.74, -0.35], [0.55, 7.74, 0.35], 0.24, 0.24, segs=12, cap=True)

    # 48-Tooth Rotating Ring Gear + Spokes on EquatorialRotatingBand
    eb_steel = get_b("EquatorialRotatingBand", "steel_dark")
    eb_brass = get_b("EquatorialRotatingBand", "brass_clip")
    gear_rim = [[R_GEAR * math.cos(i * 2 * math.pi / 48), Y_GEAR, R_GEAR * math.sin(i * 2 * math.pi / 48)] for i in range(48)]
    eb_brass.add_tube_polyline(gear_rim, 0.065, segs=8, closed=True)
    for i in range(N_TEETH):
        a = i * 2 * math.pi / N_TEETH
        rot_t = np.array([[math.cos(a), 0, -math.sin(a)], [0, 1, 0], [math.sin(a), 0, math.cos(a)]])
        eb_brass.add_box([(R_GEAR + 0.065) * math.cos(a), Y_GEAR, (R_GEAR + 0.065) * math.sin(a)], [0.095, 0.14, 0.062], rot=rot_t)
    for i in range(8):
        a = i * 2 * math.pi / 8
        ca, sa = math.cos(a), math.sin(a)
        eb_steel.add_angle_beam_between([0.55 * ca, Y_GEAR, 0.55 * sa], [R_GEAR * ca, Y_GEAR, R_GEAR * sa], leg_w=0.085, thick=0.014)
        # T5-11: 8 rotating upper radial spoke trusses clearing srRoof (matches Web T3-03)
        p_hub = np.array([0.55 * ca, 10.22, 0.55 * sa])
        p_rim = np.array([(SPHERE_R + 0.40) * ca, SPHERE_CY + 0.95, (SPHERE_R + 0.40) * sa])
        p_king = np.array([0.55 * ca, 10.72, 0.55 * sa])
        p_mid = np.array([3.20 * ca, 10.40, 3.20 * sa])
        p_out = np.array([(SPHERE_R + 0.86) * ca, SPHERE_CY + 1.20, (SPHERE_R + 0.86) * sa])
        if is_1960s:
            # ADR-005: 腕は帯の裏に隠れるレールまで
            p_rim = p_out = np.array([(SPHERE_R + 0.42) * ca, SPHERE_CY + 0.42, (SPHERE_R + 0.42) * sa])
        eb_steel.add_angle_beam_between(p_hub, p_rim, leg_w=0.09, thick=0.014)
        eb_steel.add_angle_beam_between(p_king, p_mid, leg_w=0.07, thick=0.011)
        eb_steel.add_angle_beam_between(p_mid, p_out, leg_w=0.07, thick=0.011)

    # T5-11: Weatherproof sheet-metal enclosures (slip-ring drum/roof, ring-gear shroud + safety rim, shifted pinBox)
    sr_cov = get_b("SlipRingPowerFeed", "steel_painted")
    sr_yel = get_b("SlipRingPowerFeed", "safety_yellow")
    sr_cov.add_cylinder_between([0.0, 8.58, 0.0], [0.0, 9.92, 0.0], 0.88, 0.88, segs=24, cap=False)
    sr_cov.add_cylinder_between([0.0, 9.92, 0.0], [0.0, 10.09, 0.0], 0.94, 0.18, segs=24, cap=True)
    # Notched outer ring-gear guard shroud (open around +X pinion zone) + safety-yellow lower trim
    guard_angs = np.linspace(0.24, 2.0 * math.pi - 0.24, 36)
    guard_pts = [[(R_GEAR + 0.17) * math.cos(a), Y_GEAR + 0.015, (R_GEAR + 0.17) * math.sin(a)] for a in guard_angs]
    sr_cov.add_tube_polyline(guard_pts, 0.055, segs=6, closed=False)
    rim_y_pts = [[(R_GEAR + 0.175) * math.cos(a), Y_GEAR - 0.10, (R_GEAR + 0.175) * math.sin(a)] for a in np.linspace(0, 2 * math.pi, 40, endpoint=False)]
    sr_yel.add_tube_polyline(rim_y_pts, 0.018, segs=5, closed=True)
    sr_cov.add_box([PIN_X + 0.14, 8.68, 0.0], [0.50, 0.88, 0.58])
    sr_steel.add_box([PIN_X + 0.14, 9.14, 0.0], [0.56, 0.06, 0.64])

    # T5-11: 24 Flanged Guide-Roller Trolley Bogies (12 upper + 12 lower, 70 m/s wind-load mechanics)
    truss_brass = get_b("SupportTrussPedestal", "brass_clip")
    for sgn in (-1, 1):
        y_rol = SPHERE_CY + sgn * (0.42 if is_1960s else 1.24)
        r_rol = SPHERE_R + (0.28 if is_1960s else 0.80)
        for i in range(12):
            a = ((i + 0.5) * 2.0 * math.pi) / 12.0
            ca, sa = math.cos(a), math.sin(a)
            t_vec = np.array([-sa, 0.0, ca])
            n_vec = np.array([ca, 0.0, sa])
            p_base = np.array([r_rol * ca, y_rol, r_rol * sa])
            rot_r = np.array([[ca, 0, -sa], [0, 1, 0], [sa, 0, ca]])
            truss_steel.add_box(p_base - n_vec * 0.14, [0.24, 0.14, 0.22], rot=rot_r)
            p_whl = p_base + n_vec * 0.02
            truss_brass.add_cylinder_between(p_whl - t_vec * 0.045, p_whl + t_vec * 0.045, 0.092, 0.092, segs=10, cap=True)
            truss_steel.add_cylinder_between(p_whl - t_vec * 0.055, p_whl - t_vec * 0.042, 0.115, 0.115, segs=10, cap=True)
            truss_steel.add_cylinder_between(p_whl + t_vec * 0.042, p_whl + t_vec * 0.055, 0.115, 0.115, segs=10, cap=True)
            truss_rivet.add_cylinder_between(p_whl - np.array([0.0, 0.08, 0.0]), p_whl + np.array([0.0, 0.08, 0.0]), 0.052, 0.052, segs=8, cap=True)

    # =========================================================================
    # 2. SPHERE MAIN FRAME + TOP SPIRE / CROWN (1953 vs 1960s)
    # =========================================================================
    sp_steel = get_b("SphereMainFrame", "steel_painted")
    sp_dark = get_b("SphereMainFrame", "steel_dark")
    y_base = SPHERE_CY + SPHERE_R

    if not is_1960s:
        # --- 1953 ORIGINAL: Billowed light-metal shell + 36x17 neon grid + 16 stars + lattice mast (ADR-004) ---
        sp_shell = get_b("SphereMainFrame", "sphere_shell")
        add_billowed_shell(sp_shell, SPHERE_R - 0.10)

        # Fixed gusset plates + rivets (correct R_g column unpacking!)
        sp_rivet = get_b("SphereMainFrame", "bolt_galv")
        for lat_deg in (-50, -20, 20, 50):
            for mi in range(N_MERIDIANS):
                lon_deg = mi * (360.0 / N_MERIDIANS)
                pint = sphere_pt(SPHERE_R - 0.01, lat_deg, lon_deg)
                nrm = pint - np.array([0.0, SPHERE_CY, 0.0])
                nrm /= np.linalg.norm(nrm)
                R_g = basis_from_normal(nrm)
                u, v = R_g[:, 0], R_g[:, 1]
                sp_dark.add_box(pint, [0.24, 0.24, 0.020], rot=R_g)
                for du in (-0.075, 0.075):
                    for dv in (-0.075, 0.075):
                        sp_rivet.add_sphere(pint + u * du + v * dv + nrm * 0.014, 0.014, lat_s=4, lon_s=6)
                        counts["bolts"] += 1

        # T5-12: Synced 1953 7-color grid (Web globe.js latPalette & merTriplets) + shorter odd meridians
        lat_mat_names = [
            "neon_deep_red", "neon_red", "neon_yellow", "neon_blue", "neon_white",
            "neon_green",
            "neon_white", "neon_blue", "neon_yellow", "neon_red", "neon_deep_red",
        ]
        mer_triplets = [
            ("neon_blue", "neon_white", "neon_deep_blue"),
            ("neon_green", "neon_blue", "neon_white"),
        ]
        for m_idx in range(N_MERIDIANS):
            lon = m_idx * (360.0 / N_MERIDIANS)
            lat_lim = 80.0 if (m_idx % 2 == 0) else 70.0
            rib_pts = [sphere_pt(SPHERE_R, lat, lon) for lat in np.linspace(-lat_lim, lat_lim, 29)]
            sp_dark.add_tube_polyline(rib_pts, 0.050, segs=5, closed=False)
            seg_lats = np.linspace(-lat_lim, lat_lim, 25)
            triplet = mer_triplets[m_idx % len(mer_triplets)]
            for trk_i, dlon in enumerate((-0.34, 0.0, 0.34)):
                b_m_neon = get_b("SphereMainFrame", triplet[trk_i])
                tube_pts = [sphere_pt(SPHERE_R + 0.082, lat, lon + dlon) for lat in seg_lats]
                b_m_neon.add_tube_polyline(tube_pts, 0.012, segs=5, closed=False)
                for ii in range(len(tube_pts) - 1):
                    counts["neon_m"] += float(np.linalg.norm(tube_pts[ii + 1] - tube_pts[ii]))
            for k in range(2, len(seg_lats) - 2, 5):
                p_rib = sphere_pt(SPHERE_R, seg_lats[k], lon)
                n_out = p_rib - np.array([0.0, SPHERE_CY, 0.0])
                add_porcelain_insulator(hw_ceramic, hw_brass, p_rib, n_out, height=0.082)
                counts["insulators"] += 1

        for l_idx, lat in enumerate(LAT_DEGS):
            ring_pts = [sphere_pt(SPHERE_R, lat, lon) for lon in np.linspace(0, 360, 48, endpoint=False)]
            sp_dark.add_tube_polyline(ring_pts, 0.052, segs=6, closed=True)
            b_l_neon = get_b("SphereMainFrame", lat_mat_names[int(math.floor(l_idx * (len(lat_mat_names) - 1) / (len(LAT_DEGS) - 1) + 0.5))])
            for dlat in (-0.34, 0.0, 0.34):
                tube_pts = [sphere_pt(SPHERE_R + 0.112, lat + dlat, lon) for lon in np.linspace(0, 360, 60, endpoint=False)]
                b_l_neon.add_tube_polyline(tube_pts, 0.012, segs=5, closed=True)
                for ii in range(len(tube_pts)):
                    counts["neon_m"] += float(np.linalg.norm(tube_pts[(ii + 1) % len(tube_pts)] - tube_pts[ii]))

        # 16 Tilted 5-pointed Stars
        star_frame = get_b("StarMotifs", "steel_dark")
        star_neon_y = get_b("StarMotifs", "neon_yellow")
        star2d = make_star_2d(0.63)
        star_placements = [
            (-23.0,  65.0,   0.0), (-36.0,  96.0, -16.0), (-27.0, 117.0,  14.0), (-33.0, 178.0,  15.0),
            (-26.0, 205.0,  20.0), (-23.0, 245.0, -12.0), (-36.0, 276.0, -16.0), (-27.0, 297.0,  18.0),
            ( 35.0,  48.0, -15.0), ( 24.0,  72.0,  18.0), ( 34.0, 108.0,  16.0), ( 36.0, 168.0, -18.0),
            ( 34.0, 228.0, -14.0), ( 24.0, 256.0,  15.0), ( 35.0, 288.0,  18.0), ( 34.0, 348.0, -16.0),
        ]
        for lat_s, lon_c, tilt_deg in star_placements:
            ct, st_sin = math.cos(math.radians(tilt_deg)), math.sin(math.radians(tilt_deg))
            p_c = sphere_pt(SPHERE_R + 0.03, lat_s, lon_c)
            n_c = (p_c - np.array([0.0, SPHERE_CY, 0.0]))
            n_c /= np.linalg.norm(n_c)
            R_s = basis_from_normal(n_c)
            outlines = [[p_c + R_s @ np.array([(x * ct - y * st_sin) * sc, (x * st_sin + y * ct) * sc, 0.11]) for x, y in star2d]
                        for sc in (1.0, 0.76)]
            for pts_o in outlines:
                star_neon_y.add_tube_polyline(pts_o, 0.015, segs=6, closed=True)
                for ii in range(len(pts_o)):
                    counts["neon_m"] += float(np.linalg.norm(pts_o[(ii + 1) % len(pts_o)] - pts_o[ii]))
            pts_n = outlines[0]
            for k in range(0, 10, 2):
                p_base = pts_n[k] - n_c * 0.11
                star_frame.add_cylinder_between(p_base, pts_n[k], 0.008, 0.008, segs=4)

        # 小さな丸い灯（夜の写真の光の点と、昼の近接写真の丸いレンズを同じ物とみた推測）
        lamp_w = get_b("SphereMainFrame", "neon_white")
        for lat_l, lon_l in ((-14, 65), (-36, 35), (-46, 93), (-18, 125), (-40, 128), (-20, 5),
                             (-14, 245), (-36, 215), (-46, 273), (-18, 305), (-40, 308), (-20, 185),
                             (22, 25), (44, 85), (18, 130), (42, 190), (18, 275), (42, 318)):
            lamp_w.add_sphere(sphere_pt(SPHERE_R, lat_l, lon_l), 0.09, lat_s=6, lon_s=10)

        # 1953 Top lattice mast, flat lamp & rod (ADR-004)
        sp_spire_d = get_b("TopSpireBeacon", "steel_dark")
        sp_spire_w = get_b("TopSpireBeacon", "neon_white")
        y_mast, y_lamp, y_rod = y_base + 2.16, y_base + 2.42, y_base + 3.60
        sp_spire_d.add_cylinder_between([0, y_base - 0.14, 0], [0, y_base + 0.08, 0], 0.52, 0.46, segs=16, cap=True)

        def mast_corner(ci, f):
            half = 0.34 - 0.12 * f
            sx, sz = (1 if ci in (0, 3) else -1), (1 if ci < 2 else -1)
            return np.array([sx * half, y_base + 0.06 + (y_mast - y_base - 0.06) * f, sz * half])

        n_panel = 5
        for ci in range(4):
            cn = (ci + 1) % 4
            sp_spire_d.add_cylinder_between(mast_corner(ci, 0.0), mast_corner(ci, 1.0), 0.030, 0.026, segs=6, cap=True)
            for k in range(n_panel):
                f0, f1 = k / n_panel, (k + 1) / n_panel
                sp_spire_d.add_cylinder_between(mast_corner(ci, f1), mast_corner(cn, f1), 0.016, 0.016, segs=5)
                sp_spire_d.add_cylinder_between(mast_corner(ci, f0), mast_corner(cn, f1), 0.014, 0.014, segs=5)
                sp_spire_d.add_cylinder_between(mast_corner(cn, f0), mast_corner(ci, f1), 0.014, 0.014, segs=5)
        sp_spire_d.add_cylinder_between([0, y_mast - 0.02, 0], [0, y_mast + 0.05, 0], 0.34, 0.34, segs=16, cap=True)
        # 平たい灯（楕円の断面を円すい台でつなぐ）
        for k in range(8):
            a0, a1 = (-0.5 + k / 8.0) * math.pi, (-0.5 + (k + 1) / 8.0) * math.pi
            sp_spire_w.add_cylinder_between([0, y_lamp + 0.26 * math.sin(a0), 0], [0, y_lamp + 0.26 * math.sin(a1), 0],
                                            max(0.002, 0.55 * math.cos(a0)), max(0.002, 0.55 * math.cos(a1)), segs=24)
        sp_spire_d.add_cylinder_between([0, y_lamp + 0.20, 0], [0, y_rod, 0], 0.028, 0.008, segs=8, cap=True)

    else:
        # --- 1960s REMODELED (ADR-005): 白24条と暗い縞24条の山形の板、縦の管、2段の灯の頂部 ---
        sp_mint = get_b("SphereMainFrame", "neon_mint_white")
        sp_green = {
            True: (get_b("SphereMainFrame", "shell_teal_60s"), get_b("SphereFlasherAlt", "neon_teal_green")),
            False: (get_b("SphereMainFrame", "shell_brown_60s"), get_b("SphereFlasherAlt", "neon_yellow_green")),
        }
        sp_cream = get_b("SphereMainFrame", "shell_cream_60s")
        pitch = 360.0 / N_STRIPES_1960S
        lat_steps = np.linspace(-76.0, 76.0, 25)

        def pleat_r(frac, lat, off=0.0):
            """frac: 1ピッチ内の位置。0〜0.5が白い縞（山）、0.5〜1が暗い縞（谷）。globe1960s.js の pleatedPt と同じ"""
            f = frac % 1.0
            if f < 0.25:
                pl = f / 0.25 * 0.17
            elif f < 0.50:
                pl = (0.50 - f) / 0.25 * 0.17
            elif f < 0.75:
                pl = -(f - 0.50) / 0.25 * 0.15
            else:
                pl = -(1.0 - f) / 0.25 * 0.15
            return SPHERE_R + pl * math.cos(math.radians(lat)) + off

        def tube_spans(stagger):
            spans, lo, hi = [], 6.0, 6.0 + (6.0 if stagger else 12.0)
            while lo < 74.0:
                spans.append((lo + 0.42, min(hi, 75.0) - 0.42))
                lo, hi = hi, hi + 12.0
            return spans

        for si in range(N_STRIPES_1960S):
            lon0 = si * pitch
            b_dark_panel, b_dark_tube = sp_green[si % 2 == 0]
            for f0, b_panel, b_tube, n_face, off in ((0.0, sp_cream, sp_mint, 3, 0.045), (0.5, b_dark_panel, b_dark_tube, 1, 0.040)):
                fr = (f0, f0 + 0.25, f0 + 0.4999)
                verts_p, norms_p, tris_p = [], [], []
                for lat in lat_steps:
                    for f in fr:
                        p = sphere_pt(pleat_r(f, lat), lat, lon0 + f * pitch)
                        n = p - np.array([0, SPHERE_CY, 0])
                        verts_p.append(p)
                        norms_p.append(n / np.linalg.norm(n))
                # T5-01: Outward CCW winding matching +radial vertex normals (lon increases CW from +Y)
                for k in range(len(lat_steps) - 1):
                    r0, r1 = k * 3, (k + 1) * 3
                    tris_p.extend([(r0, r1 + 1, r0 + 1), (r0, r1, r1 + 1),
                                   (r0 + 1, r1 + 2, r0 + 2), (r0 + 1, r1 + 1, r1 + 2)])
                b_panel.add_mesh(verts_p, norms_p, tris_p)

                pad = 0.55 / pitch
                edges = (f0 + pad, f0 + 0.25, f0 + 0.50 - pad)
                for face in range(2):
                    for seg_i, (la0, la1) in enumerate(tube_spans(face == 1)):
                        n_t = max(1, min(n_face, int(math.floor(n_face * (math.cos(math.radians((la0 + la1) * 0.5)) + 0.22) + 0.5))))
                        for sgn in (1, -1):
                            for ti in range(n_t):
                                f = edges[face] + (edges[face + 1] - edges[face]) * ((ti + 0.5) / n_t)
                                lats = np.linspace(la0, la1, max(2, int(round((la1 - la0) / 4.0)) + 1)) * sgn
                                tpts = [sphere_pt(pleat_r(f, la, off), la, lon0 + f * pitch) for la in lats]
                                b_tube.add_tube_polyline(tpts, 0.017, segs=5, closed=False)
                                counts["neon_m"] += sum(float(np.linalg.norm(tpts[k + 1] - tpts[k])) for k in range(len(tpts) - 1))
                                if (ti + seg_i) % 2 == 0:
                                    la_m = sgn * (la0 + la1) * 0.5
                                    p_i = sphere_pt(pleat_r(f, la_m), la_m, lon0 + f * pitch)
                                    add_porcelain_insulator(hw_ceramic, hw_brass, p_i, p_i - np.array([0, SPHERE_CY, 0]), height=off)
                                    counts["insulators"] += 1

            # 板の継ぎ目の細い骨
            rib_pts = [sphere_pt(SPHERE_R + 0.024, lat, lon0) for lat in lat_steps]
            sp_dark.add_tube_polyline(rib_pts, 0.022, segs=5, closed=False)

        # 頂部: 下の段に白い灯10個、上の段に赤と電球色の灯10個
        cr_dark = get_b("TopSpireBeacon", "steel_dark")
        cr_frame = get_b("TopSpireBeacon", "steel_painted")
        cr_white = get_b("TopSpireBeacon", "neon_white")
        cr_red = get_b("TopSpireBeacon", "neon_red")
        cr_warm = get_b("TopSpireBeacon", "neon_warm_gold")
        cr_dark.add_cylinder_between([0, y_base - 0.12, 0], [0, y_base + 0.02, 0], 1.45, 1.35, segs=24, cap=True)
        cr_dark.add_cylinder_between([0, y_base - 0.10, 0], [0, y_base + 0.14, 0], 0.34, 0.26, segs=16, cap=True)
        y_low, y_high, r_low, r_high = y_base + 0.92, y_base + 1.88, 1.48, 1.14
        cr_frame.add_cylinder_between([0, y_base + 0.14, 0], [0, y_high + 0.16, 0], 0.075, 0.045, segs=12, cap=True)
        for r_ring, y_ring in ((r_low - 0.10, y_low + 0.14), (r_high - 0.06, y_high - 0.16)):
            cr_frame.add_tube_polyline([[r_ring * math.cos(a), y_ring, r_ring * math.sin(a)] for a in np.linspace(0, 2 * math.pi, 30, endpoint=False)], 0.020, segs=6, closed=True)
        for ci in range(10):
            ang = ci * 2 * math.pi / 10
            d = np.array([math.cos(ang), 0.0, math.sin(ang)])
            up = np.array([0.0, 1.0, 0.0])
            cr_frame.add_cylinder_between(up * (y_low + 0.30), d * (r_low - 0.10) + up * (y_low + 0.14), 0.018, 0.015, segs=6)
            cr_frame.add_cylinder_between(up * (y_high - 0.30), d * (r_high - 0.06) + up * (y_high - 0.16), 0.016, 0.013, segs=6)
            cr_frame.add_cylinder_between(d * (r_low - 0.06) + up * (y_low + 0.10), d * r_high + up * (y_high - 0.10), 0.034, 0.030, segs=8)
            cr_frame.add_cylinder_between(d * r_low + up * (y_low + 0.06), d * r_low + up * (y_low + 0.22), 0.15, 0.05, segs=12, cap=True)
            cr_white.add_sphere(d * r_low + up * y_low, 0.13)
            (cr_red if ci % 2 == 0 else cr_warm).add_sphere(d * r_high + up * y_high, 0.105)

        # 脚元の白い灯: 脚ごとに横並び3個と、少し上の1個
        for li in range(6):
            ang = li * 2 * math.pi / 6
            d = np.array([math.cos(ang), 0.0, math.sin(ang)])
            tv = np.array([-math.sin(ang), 0.0, math.cos(ang)])
            up = np.array([0.0, 1.0, 0.0])
            bar = d * 5.52 + up * 1.58
            cr_frame.add_cylinder_between(bar - tv * 0.48, bar + tv * 0.48, 0.035, 0.035, segs=8, cap=True)
            cr_frame.add_cylinder_between(bar, d * 5.16 + up * 1.50, 0.028, 0.028, segs=6)
            for k in (-1, 0, 1):
                cr_white.add_sphere(bar + tv * (k * 0.34) + up * 0.10, 0.10)
            cr_frame.add_cylinder_between(d * 4.74 + up * 2.22, d * 4.98 + up * 2.24, 0.022, 0.022, segs=6)
            cr_white.add_sphere(d * 5.04 + up * 2.24, 0.095)

    # =========================================================================
    # 3. EQUATORIAL ROTATING LETTER BAND (1953 Lattice vs 1960s White Drum + Angel)
    # =========================================================================
    eq_box = get_b("EquatorialRotatingBand", "letter_box")
    eq_face = get_b("EquatorialRotatingBand", "letter_face_red_60s" if is_1960s else "letter_face_1953")
    eq_neon_r = get_b("EquatorialRotatingBand", "neon_red")
    eq_cer = get_b("EquatorialRotatingBand", "porcelain")
    eq_brs = get_b("EquatorialRotatingBand", "brass_clip")
    eq_bt = get_b("EquatorialRotatingBand", "rubber_boot")
    eq_wr = get_b("EquatorialRotatingBand", "hv_wire")

    # Shared ADR-001 18-char layout: Front 森永ミルクキャラメル / Back 森永チョコレート
    layout_items_1953 = [
        ("森", 1.00, 1.00, 1.06,  0.00), ("永", 1.00, 1.00, 1.06,  0.00),
        ("ミ", 0.52, 0.52, 0.44,  0.88), ("ル", 0.52, 0.52, 0.44,  0.00), ("ク", 0.52, 0.52, 0.44, -0.88),
        ("キ", 1.02, 1.02, 1.04,  0.00), ("ャ", 0.84, 0.84, 0.86,  0.02),
        ("ラ", 0.96, 0.96, 1.04,  0.00), ("メ", 0.96, 0.96, 1.04,  0.00), ("ル", 0.96, 0.96, 1.04,  0.00),
        ("森", 1.00, 1.00, 1.06,  0.00), ("永", 1.00, 1.00, 1.06,  0.00),
        ("チ", 1.04, 1.04, 1.04,  0.00), ("ョ", 0.88, 0.88, 0.86,  0.02),
        ("コ", 1.02, 1.02, 1.04,  0.00), ("レ", 1.02, 1.02, 1.04,  0.00),
        ("ー", 0.84, 0.88, 0.92,  0.00), ("ト", 1.00, 1.00, 1.04,  0.00),
    ]

    if not is_1960s:
        # 1953 Open 3D Box-Lattice Ring + Cutout Channel Letters
        r_carrier = BAND_R - 0.34
        r_in_tr, r_out_tr = SPHERE_R + 0.57, BAND_R - 0.30
        for y_tr in (SPHERE_CY - 1.05, SPHERE_CY + 1.05):
            for r_c, dy_c in ((r_in_tr, -0.14), (r_in_tr, 0.14), (r_out_tr, -0.14), (r_out_tr, 0.14)):
                cpts = [[r_c * math.cos(a), y_tr + dy_c, r_c * math.sin(a)] for a in np.linspace(0, 2 * math.pi, 36, endpoint=False)]
                eb_steel.add_tube_polyline(cpts, 0.026, segs=5, closed=True)
        total_w = sum(it[1] for it in layout_items_1953)
        circ = 2 * math.pi * BAND_R
        slot_scale = (circ * 0.96) / total_w
        gap_rad = (circ * 0.04) / len(layout_items_1953) / BAND_R
        cur_theta = math.pi * 0.96
        for ch, adv_wt, gw_wt, h_sc, y_off in layout_items_1953:
            char_w = gw_wt * slot_scale * 0.90
            char_h = LETTER_H * h_sc
            d_theta = (adv_wt * slot_scale) / BAND_R + gap_rad
            th_c = cur_theta - d_theta * 0.5
            g = glyphs[ch]
            mirrored = {
                "shapes": [{"outer": [[-x, y] for x, y in reversed(sh["outer"])],
                            "holes": [[[-x, y] for x, y in reversed(h)] for h in sh["holes"]]} for sh in g["shapes"]],
                "neon_loops": [[[-x, y] for x, y in reversed(lp)] for lp in g.get("neon_loops", [])],
            }
            st = add_curved_channel_letter(eq_box, eq_face, eq_neon_r, eq_cer, eq_brs, eq_bt, eq_wr,
                                           mirrored, th_c, char_w, char_h, BAND_R, depth=0.22, y_offset=y_off)
            counts["insulators"] += st["insulators"]; counts["boots"] += st["boots"]; counts["neon_m"] += st["neon_m"]
            cur_theta -= d_theta
    else:
        # 1960s (ADR-005): 赤い地に白い文字の側と、白い地に赤い文字の側。地の管は縦向きで、文字ごとの板に分かれる
        eq_drum = {"white": get_b("EquatorialRotatingBand", "band_drum_white"), "red": get_b("EquatorialRotatingBand", "band_drum_red")}
        eq_gap = get_b("EquatorialRotatingBand", "band_gap_dark")
        eq_tube = {"white": get_b("EquatorialRotatingBand", "neon_white"), "red": get_b("EquatorialRotatingBand", "neon_rose_pink")}
        eq_angel = get_b("EquatorialRotatingBand", "angel_plaque")
        eq_face_w = get_b("EquatorialRotatingBand", "letter_face_white_60s")
        eq_neon_w = get_b("EquatorialRotatingBand", "neon_white")
        half_h = BAND_H_1960S * 0.5
        th_a = math.pi * 0.98
        sides = {"red": th_a, "white": th_a - math.pi}

        def th_of(kind, rel):
            return sides[kind] - math.radians(rel)

        def add_arc(b_arc, kind, rel0, rel1, r_arc, outward=True):
            n = max(1, int(math.ceil((rel1 - rel0) / 3.5)))
            vs, ns, ts = [], [], []
            for i in range(n + 1):
                th = th_of(kind, rel0 + (rel1 - rel0) * i / n)
                d = np.array([math.cos(th), 0.0, math.sin(th)])
                for y in (-half_h, half_h):
                    vs.append(d * r_arc + np.array([0.0, SPHERE_CY + y, 0.0]))
                    ns.append(d if outward else -d)
            for i in range(n):
                b0 = i * 2
                quad = [(b0, b0 + 2, b0 + 3), (b0, b0 + 3, b0 + 1)]
                ts.extend(quad if outward else [(a, c, b) for a, b, c in quad])
            b_arc.add_mesh(vs, ns, ts)

        plaque_half = math.degrees(ANGEL_W_1960S * 0.5 / BAND_R_1960S)
        r_ground = BAND_R_1960S + 0.046
        for kind, gaps, rel_start, rel_end in (
            ("red", CARAMEL_GAPS_1960S, 0.0, 180.0 + RED_OVERLAP_DEG_1960S),
            ("white", CHOCO_GAPS_1960S, RED_OVERLAP_DEG_1960S, 180.0),
        ):
            lit, cur = [], rel_start
            for rel, w in gaps:
                half = math.degrees(w * 0.5 / BAND_R_1960S)
                lit.append((cur, rel - half))
                add_arc(eq_gap, kind, rel - half, rel + half, BAND_R_1960S)
                cur = rel + half
            lit.append((cur, rel_end))
            add_arc(eb_steel, kind, rel_start, rel_end, BAND_R_1960S - 0.15, outward=False)
            for r0, r1 in lit:
                add_arc(eq_drum[kind], kind, r0, r1, BAND_R_1960S)
                n = max(1, int(math.radians(r1 - r0) * BAND_R_1960S / GROUND_PITCH_1960S))
                for i in range(n):
                    rel = r0 + (r1 - r0) * (i + 0.5) / n
                    if min(abs(rel), abs(rel - 180.0)) < plaque_half - 0.6:
                        continue
                    th = th_of(kind, rel)
                    d = np.array([math.cos(th), 0.0, math.sin(th)])
                    c = d * r_ground + np.array([0.0, SPHERE_CY, 0.0])
                    hv = np.array([0.0, half_h - 0.05, 0.0])
                    eq_tube[kind].add_cylinder_between(c - hv, c + hv, 0.019, 0.019, segs=6, cap=True)
                    counts["neon_m"] += 2.0 * (half_h - 0.05)
                    if i % 2 == 0:
                        for y in (-0.62, 0.62):
                            add_porcelain_insulator(eq_cer, eq_brs, d * BAND_R_1960S + np.array([0.0, SPHERE_CY + y, 0.0]), d, height=0.046)
                            counts["insulators"] += 1
            # 上下の縁の管。赤い側は赤、白い側は白
            for sgn in (-1, 1):
                rim = []
                for rel in np.linspace(rel_start + 0.5, rel_end - 0.5, 49):
                    th = th_of(kind, rel)
                    rim.append([(BAND_R_1960S + 0.05) * math.cos(th), SPHERE_CY + sgn * (half_h + 0.022), (BAND_R_1960S + 0.05) * math.sin(th)])
                eq_tube[kind].add_tube_polyline(rim, 0.022, segs=6, closed=False)
                counts["neon_m"] += math.radians(rel_end - rel_start) * (BAND_R_1960S + 0.05)

        # 帯を支えるレールと腕
        for sgn in (-1, 1):
            for r_rail, dy in ((SPHERE_R + 0.42, 0.42), (BAND_R_1960S - 0.20, half_h - 0.14)):
                eb_steel.add_tube_polyline([[r_rail * math.cos(a), SPHERE_CY + sgn * dy, r_rail * math.sin(a)] for a in np.linspace(0, 2 * math.pi, 64, endpoint=False)], 0.038, segs=6, closed=True)
            for i in range(24):
                a = i * 2 * math.pi / 24
                d = np.array([math.cos(a), 0.0, math.sin(a)])
                eb_steel.add_cylinder_between(d * (SPHERE_R + 0.42) + np.array([0.0, SPHERE_CY + sgn * 0.42, 0.0]),
                                              d * (BAND_R_1960S - 0.20) + np.array([0.0, SPHERE_CY + sgn * (half_h - 0.14), 0.0]), 0.034, 0.030, segs=6)

        # エンゼルの板2枚。帯の高さより大きく、上下にはみ出す
        for ang_a in (sides["red"], sides["white"]):
            n_a = np.array([math.cos(ang_a), 0.0, math.sin(ang_a)])
            c_a = n_a * (BAND_R_1960S + 0.33) + np.array([0.0, SPHERE_CY, 0.0])
            rot_a = np.array([[n_a[0], 0, -n_a[2]], [0, 1, 0], [n_a[2], 0, n_a[0]]])
            eb_steel.add_box(c_a - n_a * 0.06, [0.10, ANGEL_H_1960S, ANGEL_W_1960S], rot=rot_a)
            eq_drum["white"].add_box(c_a - n_a * 0.008, [0.012, ANGEL_H_1960S - 0.12, ANGEL_W_1960S - 0.12], rot=rot_a)
            eq_angel.add_disc_uv(c_a + n_a * 0.002, n_a, 1.20, segs=32)
            R_a = basis_from_normal(n_a)
            u_a, v_a = R_a[:, 0], R_a[:, 1]
            halo_pts = [c_a + n_a * 0.03 + (u_a * math.cos(t) + v_a * math.sin(t)) * 1.18 for t in np.linspace(0, 2 * math.pi, 36, endpoint=False)]
            eq_neon_r.add_tube_polyline(halo_pts, 0.022, segs=6, closed=True)
            counts["neon_m"] += 2.0 * math.pi * 1.18
            for su in (-0.72, 0.72):
                for sv in (-0.72, 0.72):
                    off = u_a * su + v_a * sv
                    eb_steel.add_cylinder_between(n_a * (BAND_R_1960S - 0.05) + np.array([0.0, SPHERE_CY, 0.0]) + off, c_a - n_a * 0.11 + off, 0.028, 0.028, segs=6, cap=True)

        for kind, letters, b_face60, b_neon60 in (
            ("red", CARAMEL_LETTERS_1960S, eq_face_w, eq_neon_w),
            ("white", CHOCO_LETTERS_1960S, eq_face, eq_neon_r),
        ):
            for ch, rel, width, h_sc, y_off in letters:
                g = glyphs[ch]
                gx = [pt[0] for sh in g["shapes"] for pt in sh["outer"]]
                gy = [pt[1] for sh in g["shapes"] for pt in sh["outer"]]
                span_y = 0.92 if ch == "ー" else (max(gy) - min(gy))
                mirrored = {
                    "shapes": [{"outer": [[-x, y] for x, y in reversed(sh["outer"])],
                                "holes": [[[-x, y] for x, y in reversed(h)] for h in sh["holes"]]} for sh in g["shapes"]],
                    "neon_loops": [[[-x, y] for x, y in reversed(lp)] for lp in g.get("neon_loops", [])],
                }
                st = add_curved_channel_letter(eq_box, b_face60, b_neon60, eq_cer, eq_brs, eq_bt, eq_wr,
                                               mirrored, th_of(kind, rel), width / (max(gx) - min(gx)), LETTER_H_1960S * h_sc / span_y,
                                               BAND_R_1960S + 0.255, depth=0.16, y_offset=y_off)
                counts["insulators"] += st["insulators"]; counts["boots"] += st["boots"]; counts["neon_m"] += st["neon_m"]

    # =========================================================================
    # 4. 2-ERA GINZA FUJIKOSHI BUILDING + ROOFTOP EQUIPMENT (M-25 / M-26)
    # =========================================================================
    bw_wall = get_b("FujikoshiBuilding", "bldg_wall")
    bw_white60 = get_b("FujikoshiBuilding", "bldg_white_60s")
    bw_alum60 = get_b("FujikoshiBuilding", "bldg_alum_60s")
    bw_stone = get_b("FujikoshiBuilding", "bldg_stone")
    bw_roof = get_b("FujikoshiBuilding", "bldg_roof")
    bw_sash = get_b("FujikoshiBuilding", "bldg_sash")
    bw_wdark = get_b("FujikoshiBuilding", "bldg_win_dark")
    bw_wlit = get_b("FujikoshiBuilding", "bldg_win_lit")
    bw_spand = get_b("FujikoshiBuilding", "bldg_spandrel")
    bw_fascia = get_b("FujikoshiBuilding", "bldg_fascia")
    bw_sdark = get_b("FujikoshiBuilding", "bldg_sign_dark")
    bw_sneon = get_b("FujikoshiBuilding", "bldg_sign_neon")
    bw_steel = get_b("FujikoshiBuilding", "steel_dark")

    BX, BZ = 2.0, -2.0
    BLDG_W, BLDG_D, BLDG_H = 18.0, 17.6, 27.6
    # T5-07: Rooftop waterproof membrane tiled 3x3 matching Web roofTex.repeat.set(3, 3)
    bw_roof.add_box([BX, -0.052, BZ], [BLDG_W - 0.72, 0.095, BLDG_D - 0.72], uv_scale=(3.0, 3.0))
    # T5-10: Non-overlapping rooftop parapet walls & coping stone (y = 0..1.24)
    p_mat = bw_white60 if is_1960s else bw_wall
    p_cop = bw_white60 if is_1960s else bw_stone
    p_thick = 0.36
    p_mat.add_box([BX, 0.55, BZ + BLDG_D * 0.5 - p_thick * 0.5], [BLDG_W, 1.10, p_thick])
    p_mat.add_box([BX, 0.55, BZ - BLDG_D * 0.5 + p_thick * 0.5], [BLDG_W, 1.10, p_thick])
    p_mat.add_box([BX + BLDG_W * 0.5 - p_thick * 0.5, 0.55, BZ], [p_thick, 1.10, BLDG_D - 2 * p_thick])
    p_mat.add_box([BX - BLDG_W * 0.5 + p_thick * 0.5, 0.55, BZ], [p_thick, 1.10, BLDG_D - 2 * p_thick])
    p_cop.add_box([BX, 1.17, BZ + BLDG_D * 0.5 - p_thick * 0.5], [BLDG_W + 0.08, 0.14, p_thick + 0.08])
    p_cop.add_box([BX, 1.17, BZ - BLDG_D * 0.5 + p_thick * 0.5], [BLDG_W + 0.08, 0.14, p_thick + 0.08])
    p_cop.add_box([BX + BLDG_W * 0.5 - p_thick * 0.5, 1.17, BZ], [p_thick + 0.08, 0.14, BLDG_D - 2 * p_thick])
    p_cop.add_box([BX - BLDG_W * 0.5 + p_thick * 0.5, 1.17, BZ], [p_thick + 0.08, 0.14, BLDG_D - 2 * p_thick])

    # T5-10: Exterior steel fire escape on left-rear elevation (-X)
    fx_esc, fz_esc = BX - BLDG_W * 0.5 - 0.55, BZ - 4.8
    for fl_e in range(7):
        ye = -21.8 + fl_e * 3.16
        bw_steel.add_box([fx_esc, ye, fz_esc], [1.05, 0.06, 2.80])
        bw_steel.add_box([fx_esc - 0.50, ye + 0.52, fz_esc], [0.04, 1.04, 2.80])
        if fl_e < 6:
            bw_steel.add_cylinder_between([fx_esc - 0.15, ye, fz_esc - 1.15], [fx_esc - 0.15, ye + 3.16, fz_esc + 1.15], 0.035, 0.035, segs=5)
            bw_steel.add_cylinder_between([fx_esc + 0.25, ye, fz_esc - 1.15], [fx_esc + 0.25, ye + 3.16, fz_esc + 1.15], 0.035, 0.035, segs=5)

    # Shared rooftop equipment (M-26): 4 roof drains, HVAC ducts, elevated water tank, penthouse steel door
    for dx, dz in ((-6.1, 5.9), (10.1, 5.9), (10.1, -9.9), (-6.1, -9.9)):
        bw_steel.add_box([dx, 0.02, dz], [0.36, 0.04, 0.36])
    bw_steel.add_box([6.75, 1.02, -5.98], [0.96, 1.98, 0.08])
    bw_alum60.add_box([6.75, 2.08, -5.80], [1.24, 0.08, 0.42])
    bw_alum60.add_box([7.90, 0.48, -4.60], [3.40, 0.44, 0.46])
    bw_alum60.add_box([9.38, 0.48, -3.50], [0.46, 0.44, 2.20])
    # Elevated water tank on braced steel legs
    txW, tzW = 4.20, -8.60
    for sx in (-0.72, 0.72):
        for sz in (-0.72, 0.72):
            bw_steel.add_cylinder_between([txW + sx, 0.0, tzW + sz], [txW + sx, 1.85, tzW + sz], 0.055, 0.055, segs=6, cap=True)
    bw_steel.add_box([txW, 1.88, tzW], [1.86, 0.12, 1.86])
    bw_white60.add_box([txW, 2.80, tzW], [1.68, 1.72, 1.68])

    # Shared parapet guardrail
    rx_p, rz_p = BLDG_W * 0.5 - 0.18, BLDG_D * 0.5 - 0.18
    perim_corners = [(BX - rx_p, BZ + rz_p), (BX + rx_p, BZ + rz_p), (BX + rx_p, BZ - rz_p), (BX - rx_p, BZ - rz_p)]
    for yr_h in (1.46, 1.76, 2.06):
        for ci in range(4):
            c0, c1 = perim_corners[ci], perim_corners[(ci + 1) % 4]
            bw_steel.add_cylinder_between([c0[0], yr_h, c0[1]], [c1[0], yr_h, c1[1]], 0.022, 0.022, segs=5)

    z0_f, x0_r = BZ + BLDG_D * 0.5, BX + BLDG_W * 0.5
    x0_l, z0_b = BX - BLDG_W * 0.5, BZ - BLDG_D * 0.5
    sx_sign, sz_sign = x0_r + 0.22, z0_f - 0.95
    # T5-07: Sign housing in untextured dark steel; vertical Kanji UV quad on +X street-facing front face only
    bw_spand.add_box([sx_sign, -10.45, sz_sign], [0.34, 23.6, 1.56])
    bw_sdark.add_quad_uv([sx_sign + 0.175, -10.45, sz_sign], [1.0, 0.0, 0.0], 1.52, 23.4)
    # T5-10: Semicircular arch cap + 16-segment top neon arch framing the corner sign
    bw_spand.add_cylinder_between([sx_sign - 0.17, 1.35, sz_sign], [sx_sign + 0.17, 1.35, sz_sign], 0.78, 0.78, segs=18, cap=True)
    bw_sneon.add_cylinder_between([sx_sign + 0.21, -22.2, sz_sign + 0.74], [sx_sign + 0.21, 1.35, sz_sign + 0.74], 0.032, 0.032, segs=6)
    bw_sneon.add_cylinder_between([sx_sign + 0.21, -22.2, sz_sign - 0.74], [sx_sign + 0.21, 1.35, sz_sign - 0.74], 0.032, 0.032, segs=6)
    arch_pts = [[sx_sign + 0.21, 1.35 + 0.74 * math.sin(a), sz_sign + 0.74 * math.cos(a)] for a in np.linspace(0.0, math.pi, 17)]
    bw_sneon.add_tube_polyline(arch_pts, 0.032, segs=6, closed=False)

    if not is_1960s:
        # 1953 8F dark Fujikoshi Building (T5-07 front-only Kanji fascia + T5-10 side/rear windows)
        bw_wall.add_box([BX, -13.85, BZ], [BLDG_W, BLDG_H - 0.10, BLDG_D])
        bw_stone.add_box([BX, -25.80, BZ], [BLDG_W + 0.16, 3.60, BLDG_D + 0.16])
        bw_white60.add_box([BX, -23.325, BZ], [BLDG_W + 0.28, 1.35, BLDG_D + 0.28])
        bw_fascia.add_quad_uv([BX, -23.325, z0_f + 0.145], [0.0, 0.0, 1.0], BLDG_W + 0.24, 1.32)
        bw_spand.add_box([BX, -11.45, z0_f + 0.06], [15.4, 22.1, 0.06])
        for fl in range(7):
            yc = -20.95 + fl * 3.16
            # Front (+Z) 3-bay windows
            for bi, xc in enumerate((BX - 5.05, BX, BX + 5.05)):
                wb = bw_wlit if ((fl + bi) % 3 != 1) else bw_wdark
                wb.add_box([xc, yc, z0_f + 0.14], [4.50, 2.24, 0.04])
                # Rear (-Z) 3-bay windows
                wb_r = bw_wlit if ((fl + bi + 1) % 3 != 0) else bw_wdark
                wb_r.add_box([xc, yc, z0_b - 0.06], [4.20, 2.00, 0.04])
            # Right (+X) & Left (-X) 2-bay ribbon windows
            for bi, zc in enumerate((BZ + 3.05, BZ - 2.65)):
                wb_s = bw_wlit if ((fl + bi) % 2 == 0) else bw_wdark
                wb_s.add_box([x0_r + 0.06, yc, zc], [0.04, 2.06, 4.40])
                wb_l = bw_wlit if ((fl + bi + 1) % 2 == 0) else bw_wdark
                wb_l.add_box([x0_l - 0.06, yc, zc], [0.04, 2.06, 4.40])
        bw_wall.add_box([8.20, 2.60, -7.20], [4.80, 5.20, 2.40])
        bw_stone.add_box([8.70, 3.40, -9.47], [3.60, 6.80, 2.06])
    else:
        # 1960-61 Rebuilt SRC 9F White Horizontal Precast Spandrel Fujikoshi Building
        bw_spand.add_box([BX, -13.85, BZ], [BLDG_W, BLDG_H - 0.10, BLDG_D])
        bw_stone.add_box([BX, -25.95, BZ], [BLDG_W + 0.16, 3.30, BLDG_D + 0.16])
        bw_white60.add_box([BX, -23.85, BZ], [BLDG_W + 0.28, 1.10, BLDG_D + 0.28])
        bw_fascia.add_quad_uv([BX, -23.85, z0_f + 0.145], [0.0, 0.0, 1.0], BLDG_W + 0.24, 1.08)
        # T5-12: Lowered 1F marquee (-24.42) clearing 2F spandrel (matches Web T3-13)
        bw_alum60.add_box([BX, -24.42, z0_f + 0.90], [16.8, 0.26, 1.70])
        for fl in range(8):
            y_fl = -22.20 + fl * 2.95
            bw_white60.add_box([BX, y_fl - 0.65, BZ], [BLDG_W + 0.26, 1.18, BLDG_D + 0.26])
            for bi in range(4):
                xc = BX - 6.0 + bi * 4.0
                wb = bw_wlit if ((fl * 3 + bi) % 4 != 2) else bw_wdark
                wb.add_box([xc, y_fl + 0.42, z0_f + 0.10], [3.70, 1.56, 0.06])
                bw_alum60.add_box([xc - 1.90, y_fl + 0.42, z0_f + 0.14], [0.08, 1.66, 0.14])
                # Rear (-Z) continuous ribbon windows
                wb_r = bw_wlit if ((fl * 2 + bi) % 4 != 1) else bw_wdark
                wb_r.add_box([xc, y_fl + 0.42, z0_b - 0.08], [3.70, 1.56, 0.06])
            # Side (+X, -X) continuous ribbon windows
            for bi in range(4):
                zc = BZ - 5.7 + bi * 3.8
                wb_s = bw_wlit if ((fl + bi) % 3 != 1) else bw_wdark
                wb_s.add_box([x0_r + 0.08, y_fl + 0.42, zc], [0.06, 1.56, 3.50])
                bw_alum60.add_box([x0_r + 0.12, y_fl + 0.42, zc - 1.80], [0.12, 1.66, 0.08])
                wb_l = bw_wlit if ((fl + bi + 1) % 3 != 1) else bw_wdark
                wb_l.add_box([x0_l - 0.08, y_fl + 0.42, zc], [0.06, 1.56, 3.50])
        bw_white60.add_box([8.20, 2.60, -7.20], [4.80, 5.20, 2.40])
        bw_white60.add_box([8.70, 3.40, -9.47], [3.60, 6.80, 2.06])

    return nodes, materials, embedded_textures, node_transforms, counts


def export_glb(nodes, materials, embedded_textures, node_transforms, out_path, era="1953"):
    """Write a spec-compliant binary glTF 2.0 (.glb) with embedded PNGs & dual animations."""
    bin_chunks = []
    buffer_views = []
    accessors = []

    def append_bytes(raw_bytes, target=None):
        offset = sum(len(c) for c in bin_chunks)
        pad = (4 - (offset % 4)) % 4
        if pad:
            bin_chunks.append(b"\x00" * pad)
            offset += pad
        bin_chunks.append(raw_bytes)
        bv = {"buffer": 0, "byteOffset": offset, "byteLength": len(raw_bytes)}
        if target is not None:
            bv["target"] = target
        bv_idx = len(buffer_views)
        buffer_views.append(bv)
        return bv_idx

    # T5-08: Collect only materials & textures actually referenced by non-empty geometry
    used_mat_set = set()
    for mat_dict in nodes.values():
        for mat_name, builder in mat_dict.items():
            if builder.pos:
                used_mat_set.add(mat_name)
    mat_names = [name for name in materials.keys() if name in used_mat_set]
    mat_idx_map = {name: i for i, name in enumerate(mat_names)}

    used_tex_set = set()
    for name in mat_names:
        m = materials[name]
        if "baseColorTexture" in m:
            used_tex_set.add(m["baseColorTexture"])
        if "emissiveTexture" in m:
            used_tex_set.add(m["emissiveTexture"])

    # Pack only referenced embedded PNG textures
    tex_name_to_idx = {}
    gltf_images = []
    gltf_textures = []
    gltf_samplers = [{"magFilter": 9729, "minFilter": 9987, "wrapS": 10497, "wrapT": 10497}] if used_tex_set else []
    for tname, png_bytes in embedded_textures.items():
        if tname not in used_tex_set:
            continue
        bv_img = append_bytes(png_bytes)
        img_idx = len(gltf_images)
        gltf_images.append({"name": tname, "mimeType": "image/png", "bufferView": bv_img})
        tex_idx = len(gltf_textures)
        gltf_textures.append({"sampler": 0, "source": img_idx})
        tex_name_to_idx[tname] = tex_idx
    gltf_materials = []
    for name in mat_names:
        m = materials[name]
        pbr = {
            "baseColorFactor": m["baseColor"],
            "metallicFactor": m["metallic"],
            "roughnessFactor": m["roughness"],
        }
        if "baseColorTexture" in m:
            pbr["baseColorTexture"] = {"index": tex_name_to_idx[m["baseColorTexture"]]}
        mat_obj = {"name": name, "pbrMetallicRoughness": pbr, "doubleSided": True}
        if any(c > 0.0 for c in m["emissive"]):
            mat_obj["emissiveFactor"] = m["emissive"]
        if "emissiveTexture" in m:
            mat_obj["emissiveTexture"] = {"index": tex_name_to_idx[m["emissiveTexture"]]}
        gltf_materials.append(mat_obj)

    gltf_meshes = []
    gltf_nodes = []
    node_name_to_idx = {}
    total_tris = 0
    total_verts = 0

    for node_name, mat_dict in nodes.items():
        primitives = []
        for mat_name, builder in mat_dict.items():
            res = builder.finalize()
            if res is None:
                continue
            pos, nrm, uv, idx = res
            total_verts += len(pos)
            total_tris += len(idx) // 3

            bv_pos = append_bytes(pos.tobytes(), target=34962)
            acc_pos = len(accessors)
            accessors.append({
                "bufferView": bv_pos, "componentType": 5126, "count": len(pos), "type": "VEC3",
                "min": pos.min(axis=0).tolist(), "max": pos.max(axis=0).tolist(),
            })
            bv_nrm = append_bytes(nrm.tobytes(), target=34962)
            acc_nrm = len(accessors)
            accessors.append({"bufferView": bv_nrm, "componentType": 5126, "count": len(nrm), "type": "VEC3"})

            attrs = {"POSITION": acc_pos, "NORMAL": acc_nrm}
            if uv is not None:
                bv_uv = append_bytes(uv.tobytes(), target=34962)
                acc_uv = len(accessors)
                accessors.append({"bufferView": bv_uv, "componentType": 5126, "count": len(uv), "type": "VEC2"})
                attrs["TEXCOORD_0"] = acc_uv

            bv_idx = append_bytes(idx.tobytes(), target=34963)
            acc_idx = len(accessors)
            accessors.append({"bufferView": bv_idx, "componentType": 5125, "count": len(idx), "type": "SCALAR"})

            primitives.append({"attributes": attrs, "indices": acc_idx, "material": mat_idx_map[mat_name]})

        if not primitives:
            continue
        mesh_idx = len(gltf_meshes)
        gltf_meshes.append({"name": node_name + "_Mesh", "primitives": primitives})
        node_idx = len(gltf_nodes)
        node_obj = {"name": node_name, "mesh": mesh_idx}
        if node_name in node_transforms:
            node_obj.update(node_transforms[node_name])
        gltf_nodes.append(node_obj)
        node_name_to_idx[node_name] = node_idx

    animations = []

    # Animation 0: 32s Equatorial Band Rotation (-2pi) + 48:12 Counter-Rotating Pinion (+8pi)
    rot_channels = []
    rot_samplers = []
    if "EquatorialRotatingBand" in node_name_to_idx:
        n_kf = 9
        times = np.linspace(0.0, 32.0, n_kf, dtype=np.float32)
        quats = np.array([[0.0, math.sin(-math.pi * (t / 32.0)), 0.0, math.cos(-math.pi * (t / 32.0))] for t in times], dtype=np.float32)
        acc_t = len(accessors)
        accessors.append({"bufferView": append_bytes(times.tobytes()), "componentType": 5126, "count": n_kf, "type": "SCALAR",
                          "min": [float(times.min())], "max": [float(times.max())]})
        acc_q = len(accessors)
        accessors.append({"bufferView": append_bytes(quats.tobytes()), "componentType": 5126, "count": n_kf, "type": "VEC4"})
        s_idx = len(rot_samplers)
        rot_samplers.append({"input": acc_t, "interpolation": "LINEAR", "output": acc_q})
        rot_channels.append({"sampler": s_idx, "target": {"node": node_name_to_idx["EquatorialRotatingBand"], "path": "rotation"}})

    if "DrivePinionGear" in node_name_to_idx:
        n_kf_p = 33  # 4 revolutions (+8pi), step = pi/4 to avoid quaternion shortest-arc flip
        times_p = np.linspace(0.0, 32.0, n_kf_p, dtype=np.float32)
        quats_p = np.array([[0.0, math.sin(4.0 * math.pi * (t / 32.0)), 0.0, math.cos(4.0 * math.pi * (t / 32.0))] for t in times_p], dtype=np.float32)
        acc_tp = len(accessors)
        accessors.append({"bufferView": append_bytes(times_p.tobytes()), "componentType": 5126, "count": n_kf_p, "type": "SCALAR",
                          "min": [float(times_p.min())], "max": [float(times_p.max())]})
        acc_qp = len(accessors)
        accessors.append({"bufferView": append_bytes(quats_p.tobytes()), "componentType": 5126, "count": n_kf_p, "type": "VEC4"})
        s_idx_p = len(rot_samplers)
        rot_samplers.append({"input": acc_tp, "interpolation": "LINEAR", "output": acc_qp})
        rot_channels.append({"sampler": s_idx_p, "target": {"node": node_name_to_idx["DrivePinionGear"], "path": "rotation"}})

    if rot_channels:
        animations.append({"name": "EquatorialBandAndPinionRotation", "channels": rot_channels, "samplers": rot_samplers})

    # Animation 1: 12s Cam-Drum Neon Flasher Pulse (STEP scale visibility toggle)
    flash_target = "SphereFlasherAlt" if era == "1960s" else "StarMotifs"
    if flash_target in node_name_to_idx:
        f_times = np.array([0.0, 3.5, 7.0, 9.5, 12.0], dtype=np.float32)
        # T5-09: Use exact zero scale [0,0,0] for STEP off keyframes to eliminate glowing-dot artifact at (0,0,0)
        if era == "1960s":
            # Phase 1-2 off, Phase 3-4 lit (dark stripes: teal green / yellow green)
            f_scales = np.array([[0.0, 0.0, 0.0], [0.0, 0.0, 0.0], [1.0, 1.0, 1.0], [1.0, 1.0, 1.0], [0.0, 0.0, 0.0]], dtype=np.float32)
        else:
            # 1953 stars pulse across 12s cam cycle
            f_scales = np.array([[1.0, 1.0, 1.0], [0.0, 0.0, 0.0], [1.0, 1.0, 1.0], [0.0, 0.0, 0.0], [1.0, 1.0, 1.0]], dtype=np.float32)
        acc_ft = len(accessors)
        accessors.append({"bufferView": append_bytes(f_times.tobytes()), "componentType": 5126, "count": len(f_times), "type": "SCALAR",
                          "min": [float(f_times.min())], "max": [float(f_times.max())]})
        acc_fs = len(accessors)
        accessors.append({"bufferView": append_bytes(f_scales.tobytes()), "componentType": 5126, "count": len(f_scales), "type": "VEC3"})
        animations.append({
            "name": "NeonFlasherCycle12s",
            "channels": [{"sampler": 0, "target": {"node": node_name_to_idx[flash_target], "path": "scale"}}],
            "samplers": [{"input": acc_ft, "interpolation": "STEP", "output": acc_fs}],
        })

    bin_data = b"".join(bin_chunks)
    pad_bin = (4 - (len(bin_data) % 4)) % 4
    if pad_bin:
        bin_data += b"\x00" * pad_bin

    gltf = {
        "asset": {"version": "2.0", "generator": f"Morinaga Ginza Globe Neon ({era}) Procedural Builder"},
        "scene": 0,
        "scenes": [{"name": f"MorinagaGinzaGlobeNeon_{era}", "nodes": list(range(len(gltf_nodes)))}],
        "nodes": gltf_nodes,
        "meshes": gltf_meshes,
        "materials": gltf_materials,
        "textures": gltf_textures,
        "images": gltf_images,
        "samplers": gltf_samplers,
        "buffers": [{"byteLength": len(bin_data)}],
        "bufferViews": buffer_views,
        "accessors": accessors,
        "animations": animations,
    }

    json_bytes = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    pad_json = (4 - (len(json_bytes) % 4)) % 4
    if pad_json:
        json_bytes += b" " * pad_json

    total_len = 12 + 8 + len(json_bytes) + 8 + len(bin_data)
    with open(out_path, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, total_len))
        f.write(struct.pack("<I4s", len(json_bytes), b"JSON"))
        f.write(json_bytes)
        f.write(struct.pack("<I4s", len(bin_data), b"BIN\x00"))
        f.write(bin_data)

    return total_verts, total_tris, os.path.getsize(out_path)


def render_verification_preview(nodes, materials, png_path, era="1953", node_transforms=None):
    """Render 3 verification views with matplotlib for geometry QA."""
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    fig, axes = plt.subplots(1, 3, figsize=(15, 5.5), facecolor="#0a0d16")
    views = [
        (f"Front (+Z) [{era}]", 0.0, 8.0),
        (f"Rear (-Z) [{era}]", 180.0, 8.0),
        (f"3/4 Ginza Angle [{era}]", 38.0, 18.0),
    ]
    samples = []
    node_transforms = node_transforms or {}
    for node_name, mat_dict in nodes.items():
        tx = np.array(node_transforms.get(node_name, {}).get("translation", [0.0, 0.0, 0.0]), dtype=np.float32)
        for mat_name, builder in mat_dict.items():
            res = builder.finalize()
            if res is None:
                continue
            pos = res[0] + tx
            stride = max(1, len(pos) // 16000)
            p_sub = pos[::stride]
            m = materials[mat_name]
            is_neon = any(c > 0.3 for c in m["emissive"])
            col = m["emissive"] if is_neon else m["baseColor"][:3]
            samples.append((p_sub, col, 1.4 if is_neon else 0.5, 0.9 if is_neon else 0.45))

    # T5-06: Depth-sorted painter's order & expanded frustum covering full 27.6m Fujikoshi Building + globe
    for ax, (title, az_deg, el_deg) in zip(axes, views):
        ax.set_facecolor("#0a0d16")
        az, el = math.radians(az_deg), math.radians(el_deg)
        ca, sa = math.cos(az), math.sin(az)
        ce, se = math.cos(el), math.sin(el)
        xs, ys, depths, cols, szs = [], [], [], [], []
        for p_sub, col, sz, al in samples:
            x = p_sub[:, 0] * ca + p_sub[:, 2] * sa
            z = -p_sub[:, 0] * sa + p_sub[:, 2] * ca
            y = p_sub[:, 1] * ce - z * se
            depth = p_sub[:, 1] * se + z * ce
            xs.append(x)
            ys.append(y)
            depths.append(depth)
            rgba = np.empty((len(p_sub), 4), dtype=np.float32)
            rgba[:, :3] = col
            rgba[:, 3] = al
            cols.append(rgba)
            szs.append(np.full(len(p_sub), sz, dtype=np.float32))
        if xs:
            all_x = np.concatenate(xs)
            all_y = np.concatenate(ys)
            all_d = np.concatenate(depths)
            all_c = np.vstack(cols)
            all_s = np.concatenate(szs)
            order = np.argsort(all_d)
            ax.scatter(all_x[order], all_y[order], s=all_s[order], c=all_c[order], linewidths=0)
        ax.set_aspect("equal")
        ax.set_xlim(-16.0, 18.0)
        ax.set_ylim(-29.0, 22.0)
        ax.set_title(title, color="#f0f4ff", fontsize=10, pad=8)
        ax.tick_params(colors="#64748b", labelsize=8)
        for sp in ax.spines.values():
            sp.set_color("#1e293b")
        ax.grid(True, color="#1e293b", linestyle="--", linewidth=0.5, alpha=0.5)

    plt.tight_layout()
    plt.savefig(png_path, dpi=140, facecolor="#0a0d16")
    plt.close(fig)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(
        description="Build the Ginza Morinaga Globe Neon (1953 / 1960s) + Fujikoshi Building binary glTF 2.0 (.glb)."
    )
    parser.add_argument(
        "--era",
        choices=["1953", "1960s"],
        default="1953",
        help="Historical era to generate: 1953 (Original) or 1960s (Remodeled) (default: 1953)",
    )
    parser.add_argument(
        "--glyphs",
        type=Path,
        default=REPO_ROOT / "data" / "glyph_paths.json",
        help="Path to glyph_paths.json (default: data/glyph_paths.json)",
    )
    parser.add_argument(
        "--out",
        type=Path,
        default=None,
        help="Output .glb path (default: dist/morinaga_ginza_globe_neon_<era>.glb)",
    )
    parser.add_argument(
        "--preview",
        type=Path,
        default=None,
        help="Optional PNG preview path (requires matplotlib)",
    )
    args = parser.parse_args()

    GLYPH_JSON_PATH = args.glyphs.resolve()
    out_path = args.out if args.out is not None else (REPO_ROOT / "dist" / f"morinaga_ginza_globe_neon_{args.era}.glb")
    out_path.parent.mkdir(parents=True, exist_ok=True)

    nodes, materials, embedded_textures, node_transforms, counts = build_scene(era=args.era)
    n_verts, n_tris, size_bytes = export_glb(nodes, materials, embedded_textures, node_transforms, str(out_path), era=args.era)
    print(
        f"[OK] Built {out_path} ({args.era}) | verts={n_verts:,} tris={n_tris:,} "
        f"size={size_bytes / (1024 * 1024):.2f} MB | tx={counts['transformers']} neon={counts['neon_m']:.0f} m"
    )
    if args.preview:
        args.preview.parent.mkdir(parents=True, exist_ok=True)
        render_verification_preview(nodes, materials, str(args.preview), era=args.era, node_transforms=node_transforms)
        print(f"[OK] Saved preview PNG -> {args.preview}")
