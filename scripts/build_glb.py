#!/usr/bin/env python3
"""
High-precision procedural glTF 2.0 (.glb) generator for the 1953 Ginza Morinaga Globe Neon
(銀座・森永地球儀ネオン 1953年通常期仕様 / 地球儀本体＋下部トラス架台).

Specs grounded in 1954 IEEJ journal (坂上達夫「ネオンサインの現況」) & historical photos:
- Sphere diameter: 12.0 m (R = 6.0 m), center at y = 10.2 m
- Equatorial letter height: 2.4 m (approx. 8 shaku), rotating band R = 6.75 m
- 7 neon colors: Deep Red, Red, Blue, Deep Blue, White, Yellow, Green
- Hyper-detail hardware: porcelain insulators, hex bolts, electrode boots, HV wiring, transformer boxes
- Embedded glTF 2.0 keyframe animation for 360-degree equatorial band rotation
"""

import json
import math
import os
import argparse
import struct
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
GLYPH_JSON_PATH = REPO_ROOT / 'data' / 'glyph_paths.json'
import numpy as np
from shapely.geometry import Polygon, Point
from shapely.ops import triangulate

# GLYPH_JSON dynamically resolved via GLYPH_JSON_PATH

# --- Geometry constants (1:1 meters) ---
SPHERE_R = 5.455  # 直径36尺 = 10.91 m (森永公式パンフレット原典)
SPHERE_CY = 9.15  # 球体下端 y=3.695 m, 上端 y=14.605 m (塔高49尺=14.85 m準拠)
BAND_R = 6.85  # 実物写真実測 BAND_D/SPHERE_D = 1.256 (5.455 * 1.256)
LETTER_H = 2.75
N_MERIDIANS = 36
LAT_DEGS = [-80, -70, -60, -50, -40, -30, -20, -10, 0, 10, 20, 30, 40, 50, 60, 70, 80]
EQ_RING_DEGS = [-11.5, 11.5]


class MeshBuilder:
    """Accumulates triangles with per-vertex positions and normals for a single material primitive."""
    def __init__(self, material_name):
        self.material_name = material_name
        self.pos = []
        self.nrm = []
        self.idx = []
        self.vcount = 0

    def add_mesh(self, verts, norms, tris):
        base = self.vcount
        self.pos.append(np.asarray(verts, dtype=np.float32))
        self.nrm.append(np.asarray(norms, dtype=np.float32))
        self.idx.append(np.asarray(tris, dtype=np.uint32) + base)
        self.vcount += len(verts)

    def add_box(self, center, size, rot=None):
        """Add an oriented box centered at `center` with dimensions (sx, sy, sz)."""
        hx, hy, hz = size[0] * 0.5, size[1] * 0.5, size[2] * 0.5
        # 6 faces, 4 verts each = 24 verts, 12 tris
        faces = [
            ([0, 0, 1], [(-hx, -hy, hz), (hx, -hy, hz), (hx, hy, hz), (-hx, hy, hz)]),
            ([0, 0, -1], [(hx, -hy, -hz), (-hx, -hy, -hz), (-hx, hy, -hz), (hx, hy, -hz)]),
            ([1, 0, 0], [(hx, -hy, hz), (hx, -hy, -hz), (hx, hy, -hz), (hx, hy, hz)]),
            ([-1, 0, 0], [(-hx, -hy, -hz), (-hx, -hy, hz), (-hx, hy, hz), (-hx, hy, -hz)]),
            ([0, 1, 0], [(-hx, hy, hz), (hx, hy, hz), (hx, hy, -hz), (-hx, hy, -hz)]),
            ([0, -1, 0], [(-hx, -hy, -hz), (hx, -hy, -hz), (hx, -hy, hz), (-hx, -hy, hz)]),
        ]
        verts = []
        norms = []
        tris = []
        for fi, (n, quad) in enumerate(faces):
            b = fi * 4
            for v in quad:
                verts.append(v)
                norms.append(n)
            tris.extend([(b, b + 1, b + 2), (b, b + 2, b + 3)])
        v = np.array(verts, dtype=np.float32)
        n = np.array(norms, dtype=np.float32)
        if rot is not None:
            R = np.asarray(rot, dtype=np.float32)
            v = v @ R.T
            n = n @ R.T
        v += np.asarray(center, dtype=np.float32)
        self.add_mesh(v, n, tris)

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
            c0_idx = len(verts)
            c1_idx = c0_idx + 1
            extra_v = []
            extra_n = []
            # bottom cap
            bc = len(verts)
            extra_v.append(p0.astype(np.float32))
            extra_n.append((-axis).astype(np.float32))
            for i in range(segs):
                extra_v.append(v0[i].astype(np.float32))
                extra_n.append((-axis).astype(np.float32))
            for i in range(segs):
                ni = (i + 1) % segs
                tris.append((bc, bc + 1 + ni, bc + 1 + i))
            # top cap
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
        # Flange 1 along +u, Flange 2 along +v
        self.add_box(mid + u * (leg_w * 0.5 - thick * 0.5), [leg_w, length, thick], rot=R)
        self.add_box(mid + v * (leg_w * 0.5 - thick * 0.5), [thick, length, leg_w], rot=R)

    def add_tube_polyline(self, pts, radius, segs=6, closed=False):
        """Sweep a circular cross-section along a 3D polyline."""
        pts = np.asarray(pts, dtype=np.float64)
        n = len(pts)
        if n < 2:
            return
        if closed:
            pts_ext = np.vstack([pts, pts[0:1]])
        else:
            pts_ext = pts
        m = len(pts_ext)
        angles = np.linspace(0, 2 * math.pi, segs, endpoint=False)
        ca = np.cos(angles)
        sa = np.sin(angles)

        all_v = []
        all_n = []
        prev_u = None
        for i in range(m):
            if i == 0:
                t = pts_ext[1] - pts_ext[0]
            elif i == m - 1:
                t = pts_ext[-1] - pts_ext[-2]
            else:
                t1 = pts_ext[i] - pts_ext[i - 1]
                t2 = pts_ext[i + 1] - pts_ext[i]
                l1, l2 = np.linalg.norm(t1), np.linalg.norm(t2)
                t = (t1 / max(l1, 1e-8)) + (t2 / max(l2, 1e-8))
            tl = np.linalg.norm(t)
            if tl < 1e-8:
                t = np.array([0.0, 1.0, 0.0])
            else:
                t /= tl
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
            r0 = i * segs
            r1 = (i + 1) * segs
            for j in range(segs):
                nj = (j + 1) % segs
                tris.append((r0 + j, r0 + nj, r1 + nj))
                tris.append((r0 + j, r1 + nj, r1 + j))
        self.add_mesh(verts, norms, tris)

    def add_sphere(self, center, radius, lat_s=10, lon_s=16):
        verts = []
        norms = []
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
                a = i * lon_s + j
                b = i * lon_s + nj
                c = (i + 1) * lon_s + nj
                d = (i + 1) * lon_s + j
                tris.append((a, b, c))
                tris.append((a, c, d))
        self.add_mesh(verts, norms, tris)

    def finalize(self):
        if not self.pos:
            return None
        return (
            np.vstack(self.pos).astype(np.float32),
            np.vstack(self.nrm).astype(np.float32),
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


def add_porcelain_insulator(b_ceramic, b_metal, p_base, normal_dir, height=0.065):
    """Ultra-close-up 3-shed fluted porcelain insulator (波状ひだ付き磁器碍子) + welded stay + binding wire."""
    n = np.asarray(normal_dir, dtype=np.float64)
    n /= np.linalg.norm(n)
    p0 = np.asarray(p_base, dtype=np.float64)
    # Welded steel stay & base flange
    b_metal.add_cylinder_between(p0, p0 + n * (height * 0.16), 0.020, 0.014, segs=6, cap=True)
    # 3-shed fluted porcelain ceramic skirts
    for f0, f1, r0, r1 in ((0.16, 0.36, 0.012, 0.018), (0.36, 0.56, 0.011, 0.018), (0.56, 0.78, 0.011, 0.016)):
        b_ceramic.add_cylinder_between(p0 + n * (height * f0), p0 + n * (height * f1), r0, r1, segs=6, cap=True)
    # Top brass U-saddle + binding wire collar gripping the glass tube
    b_metal.add_cylinder_between(p0 + n * (height * 0.78), p0 + n * (height * 1.06), 0.012, 0.010, segs=6, cap=True)


def add_hex_bolt(b_bolt, p_base, normal_dir, radius=0.016, height=0.016):
    """6-sided hex bolt head + washer."""
    n = np.asarray(normal_dir, dtype=np.float64)
    n /= np.linalg.norm(n)
    p0 = np.asarray(p_base, dtype=np.float64)
    b_bolt.add_cylinder_between(p0, p0 + n * (height * 0.25), radius * 1.3, radius * 1.3, segs=6, cap=True)
    b_bolt.add_cylinder_between(p0 + n * (height * 0.25), p0 + n * height, radius, radius, segs=6, cap=True)


def add_electrode_boot(b_boot, b_wire, p_tube, normal_dir, tangent_dir, frame_anchor):
    """Paired 90-degree double-back electrode boots (電極ブーツ対) + U-loop HV GTO jumper cable."""
    n = np.asarray(normal_dir, dtype=np.float64)
    n /= np.linalg.norm(n)
    t = np.asarray(tangent_dir, dtype=np.float64)
    t = t - np.dot(t, n) * n
    tl = np.linalg.norm(t)
    t = t / tl if tl > 1e-8 else np.array([1.0, 0.0, 0.0])
    p_tube = np.asarray(p_tube, dtype=np.float64)
    # Paired left/right 90-degree electrode sleeves at glass segment break
    p_a1 = p_tube - t * 0.022
    p_a2 = p_a1 - n * 0.052
    p_b1 = p_tube + t * 0.022
    p_b2 = p_b1 - n * 0.052
    b_boot.add_cylinder_between(p_tube - t * 0.048, p_a1, 0.017, 0.019, segs=6, cap=True)
    b_boot.add_cylinder_between(p_a1, p_a2, 0.018, 0.014, segs=6, cap=True)
    b_boot.add_cylinder_between(p_tube + t * 0.048, p_b1, 0.017, 0.019, segs=6, cap=True)
    b_boot.add_cylinder_between(p_b1, p_b2, 0.018, 0.014, segs=6, cap=True)
    # Smoked/blackened glass electrode dead-end collars (陰極暗部・黒化帯)
    b_wire.add_cylinder_between(p_tube - t * 0.082, p_tube - t * 0.048, 0.016, 0.0165, segs=6, cap=True)
    b_wire.add_cylinder_between(p_tube + t * 0.048, p_tube + t * 0.082, 0.0165, 0.016, segs=6, cap=True)
    # Curved HV GTO jumper U-loop bridging the paired electrodes + lead into steel frame
    j_mid = (p_a2 + p_b2) * 0.5 - n * 0.024
    b_wire.add_tube_polyline([p_a2, j_mid, p_b2], 0.0065, segs=5, closed=False)
    b_wire.add_tube_polyline([j_mid, (j_mid + frame_anchor) * 0.5, frame_anchor], 0.006, segs=5, closed=False)


def triangulate_polygon_with_holes(outer, holes):
    """Triangulate a 2D polygon (with optional holes) using Shapely Delaunay + interior check."""
    poly = Polygon(outer, holes)
    if not poly.is_valid:
        poly = poly.buffer(0)
    if poly.is_empty:
        return [], []
    tris_raw = triangulate(poly)
    verts_map = {}
    verts = []
    tris = []
    for t in tris_raw:
        if t.area < 1e-7:
            continue
        rp = t.representative_point()
        if not poly.contains(rp):
            continue
        coords = list(t.exterior.coords)[:3]
        # Ensure CCW
        x0, y0 = coords[0]
        x1, y1 = coords[1]
        x2, y2 = coords[2]
        cross = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0)
        if cross < 0:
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


def cyl_map(u_rad, y_val, r_val):
    """Map cylindrical (angle rad, y, radius) to 3D Cartesian."""
    return np.array([r_val * math.cos(u_rad), y_val, r_val * math.sin(u_rad)], dtype=np.float64)


def add_curved_channel_letter(b_box, b_face, b_neon, b_ceramic, b_metal, b_boot, b_wire,
                              glyph, theta_center, char_w, char_h, r_front, depth=0.26, y_offset=0.0):
    """Build a FLAT polygonal tangent-plane channel letter (彰国社屋上写真準拠の平坦箱文字＋明色縁取り)."""
    r_back = r_front - depth
    r_neon = r_front + 0.042
    cy = SPHERE_CY + y_offset
    stats = {"insulators": 0, "boots": 0, "neon_m": 0.0}
    n_out = np.array([math.cos(theta_center), 0.0, math.sin(theta_center)], dtype=np.float64)
    t_right = np.array([-math.sin(theta_center), 0.0, math.cos(theta_center)], dtype=np.float64)

    def plane_pt(x_norm, y_norm, r_val):
        return n_out * r_val + t_right * (x_norm * char_w) + np.array([0.0, cy + y_norm * char_h, 0.0])

    for sh in glyph["shapes"]:
        outer = sh["outer"]
        holes = sh["holes"]
        verts2d, tris2d = triangulate_polygon_with_holes(outer, holes)
        if verts2d and tris2d:
            vf, nf = [], []
            vb, nb = [], []
            for x, y in verts2d:
                vf.append(plane_pt(x, y, r_front))
                nf.append(n_out.tolist())
                vb.append(plane_pt(x, y, r_back))
                nb.append((-n_out).tolist())
            tris_f = [(a, c, b) for a, b, c in tris2d]
            tris_b = [(a, b, c) for a, b, c in tris2d]
            b_face.add_mesh(vf, nf, tris_f)
            b_box.add_mesh(vb, nb, tris_b)

        # Flat side return walls + crisp white front outline rim lip (彰国社写真準拠)
        for ring_idx, ring in enumerate([outer] + holes):
            n_r = len(ring)
            sv, sn, st = [], [], []
            rim_pts = []
            for i in range(n_r):
                x0, y0 = ring[i]
                x1, y1 = ring[(i + 1) % n_r]
                p0f = plane_pt(x0, y0, r_front + 0.062)
                p1f = plane_pt(x1, y1, r_front + 0.062)
                p0b = plane_pt(x0, y0, r_back)
                p1b = plane_pt(x1, y1, r_back)
                rim_pts.append(p0f)

                edge = p1f - p0f
                side_n = np.cross(edge, n_out)
                sl = np.linalg.norm(side_n)
                side_n = side_n / sl if sl > 1e-8 else n_out
                if ring_idx > 0:
                    side_n = -side_n

                base = len(sv)
                sv.extend([p0f, p1f, p1b, p0b])
                sn.extend([side_n] * 4)
                st.extend([(base, base + 1, base + 2), (base, base + 2, base + 3)])
            b_box.add_mesh(sv, sn, st)
            b_box.add_tube_polyline(rim_pts, 0.020, segs=4, closed=True)

    # Multi-row parallel fill neon tubes recessed cleanly inside flat channel letter face
    for lp in glyph.get("neon_loops", []):
        if len(lp) < 3:
            continue
        neon_pts = [plane_pt(x, y, r_neon) for x, y in lp]
        b_neon.add_tube_polyline(neon_pts, 0.015, segs=6, closed=True)
        accum = 0.0
        for i in range(len(neon_pts)):
            pA = neon_pts[i]
            pB = neon_pts[(i + 1) % len(neon_pts)]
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


def make_star_2d(r_outer, r_inner=None):
    if r_inner is None:
        r_inner = r_outer * 0.382
    pts = []
    for i in range(10):
        ang = math.pi / 2 + i * math.pi / 5
        r = r_outer if i % 2 == 0 else r_inner
        pts.append((r * math.cos(ang), r * math.sin(ang)))
    return pts


def build_scene():
    with open(GLYPH_JSON_PATH, "r", encoding="utf-8") as f:
        glyphs = json.load(f)

    # Materials dictionary (PBR metallic-roughness + emissive for 7 neon colors)
    materials = {
        "steel_dark":      {"baseColor": [0.22, 0.24, 0.27, 1.0], "metallic": 0.26, "roughness": 0.78, "emissive": [0.0, 0.0, 0.0]},
        "steel_painted":   {"baseColor": [0.62, 0.65, 0.68, 1.0], "metallic": 0.18, "roughness": 0.76, "emissive": [0.0, 0.0, 0.0]},
        "letter_box":      {"baseColor": [0.62, 0.64, 0.65, 1.0], "metallic": 0.14, "roughness": 0.78, "emissive": [0.0, 0.0, 0.0]},
        "letter_face":     {"baseColor": [0.18, 0.03, 0.03, 1.0], "metallic": 0.10, "roughness": 0.68, "emissive": [0.22, 0.02, 0.01]},
        "sphere_shell":    {"baseColor": [0.28, 0.31, 0.35, 1.0], "metallic": 0.18, "roughness": 0.86, "emissive": [0.0, 0.0, 0.0]},
        "concrete_pier":   {"baseColor": [0.41, 0.42, 0.43, 1.0], "metallic": 0.00, "roughness": 0.98, "emissive": [0.0, 0.0, 0.0]},
        "bldg_wall":       {"baseColor": [0.46, 0.44, 0.40, 1.0], "metallic": 0.00, "roughness": 0.92, "emissive": [0.0, 0.0, 0.0]},
        "bldg_stone":      {"baseColor": [0.22, 0.23, 0.24, 1.0], "metallic": 0.05, "roughness": 0.85, "emissive": [0.0, 0.0, 0.0]},
        "bldg_roof":       {"baseColor": [0.30, 0.31, 0.32, 1.0], "metallic": 0.00, "roughness": 0.96, "emissive": [0.0, 0.0, 0.0]},
        "bldg_sash":       {"baseColor": [0.14, 0.15, 0.17, 1.0], "metallic": 0.35, "roughness": 0.65, "emissive": [0.0, 0.0, 0.0]},
        "bldg_win_dark":   {"baseColor": [0.06, 0.08, 0.11, 1.0], "metallic": 0.10, "roughness": 0.25, "emissive": [0.02, 0.03, 0.04]},
        "bldg_win_lit":    {"baseColor": [0.95, 0.86, 0.66, 1.0], "metallic": 0.00, "roughness": 0.25, "emissive": [0.68, 0.56, 0.34]},
        "bldg_sign":       {"baseColor": [0.18, 0.19, 0.21, 1.0], "metallic": 0.15, "roughness": 0.78, "emissive": [0.0, 0.0, 0.0]},
        "bldg_sidewalk":   {"baseColor": [0.25, 0.26, 0.27, 1.0], "metallic": 0.00, "roughness": 0.96, "emissive": [0.0, 0.0, 0.0]},
        "bldg_spandrel":   {"baseColor": [0.13, 0.15, 0.18, 1.0], "metallic": 0.12, "roughness": 0.45, "emissive": [0.0, 0.0, 0.0]},
        "bldg_fascia":     {"baseColor": [0.84, 0.82, 0.77, 1.0], "metallic": 0.02, "roughness": 0.55, "emissive": [0.16, 0.15, 0.12]},
        "bldg_sign_dark":  {"baseColor": [0.18, 0.20, 0.24, 1.0], "metallic": 0.10, "roughness": 0.65, "emissive": [0.0, 0.0, 0.0]},
        "bldg_sign_neon":  {"baseColor": [1.00, 0.98, 0.92, 1.0], "metallic": 0.00, "roughness": 0.15, "emissive": [0.95, 0.92, 0.82]},
        "transformer_box": {"baseColor": [0.28, 0.33, 0.36, 1.0], "metallic": 0.65, "roughness": 0.55, "emissive": [0.0, 0.0, 0.0]},
        "bolt_galv":       {"baseColor": [0.76, 0.78, 0.80, 1.0], "metallic": 0.88, "roughness": 0.30, "emissive": [0.0, 0.0, 0.0]},
        "porcelain":       {"baseColor": [0.95, 0.94, 0.91, 1.0], "metallic": 0.02, "roughness": 0.16, "emissive": [0.0, 0.0, 0.0]},
        "brass_clip":      {"baseColor": [0.78, 0.62, 0.28, 1.0], "metallic": 0.85, "roughness": 0.32, "emissive": [0.0, 0.0, 0.0]},
        "copper_ring":     {"baseColor": [0.88, 0.52, 0.26, 1.0], "metallic": 0.92, "roughness": 0.24, "emissive": [0.0, 0.0, 0.0]},
        "motor_body":      {"baseColor": [0.18, 0.30, 0.28, 1.0], "metallic": 0.62, "roughness": 0.45, "emissive": [0.0, 0.0, 0.0]},
        "rubber_boot":     {"baseColor": [0.07, 0.07, 0.08, 1.0], "metallic": 0.05, "roughness": 0.78, "emissive": [0.0, 0.0, 0.0]},
        "hv_wire":         {"baseColor": [0.10, 0.10, 0.12, 1.0], "metallic": 0.10, "roughness": 0.68, "emissive": [0.0, 0.0, 0.0]},
        # 7 authentic 1953 neon colors (濃赤, 赤, 青, 濃青, 白, 黄, 緑)
        "neon_deep_red":   {"baseColor": [1.0, 0.05, 0.02, 1.0], "metallic": 0.0, "roughness": 0.15, "emissive": [1.0, 0.04, 0.01]},
        "neon_red":        {"baseColor": [1.0, 0.10, 0.04, 1.0], "metallic": 0.0, "roughness": 0.15, "emissive": [1.0, 0.08, 0.03]},
        "neon_blue":       {"baseColor": [0.22, 0.72, 1.0, 1.0], "metallic": 0.0, "roughness": 0.15, "emissive": [0.18, 0.68, 1.0]},
        "neon_deep_blue":  {"baseColor": [0.12, 0.32, 1.0, 1.0], "metallic": 0.0, "roughness": 0.15, "emissive": [0.08, 0.28, 1.0]},
        "neon_white":      {"baseColor": [1.0, 0.98, 0.92, 1.0], "metallic": 0.0, "roughness": 0.15, "emissive": [1.0, 0.96, 0.88]},
        "neon_yellow":     {"baseColor": [1.0, 0.86, 0.18, 1.0], "metallic": 0.0, "roughness": 0.15, "emissive": [1.0, 0.82, 0.12]},
        "neon_green":      {"baseColor": [0.16, 1.0, 0.42, 1.0], "metallic": 0.0, "roughness": 0.15, "emissive": [0.12, 0.95, 0.35]},
    }

    # Node -> {mat_name: MeshBuilder}
    nodes = {
        "FujikoshiBuilding": {},
        "SupportTrussPedestal": {},
        "SphereMainFrame": {},
        "StarMotifs": {},
        "TopSpireBeacon": {},
        "EquatorialRotatingBand": {},
        "SlipRingPowerFeed": {},
        "MaintenanceAndPower250Tx": {},
        "Hardware_Insulators_Bolts_Wiring": {},
    }

    def get_b(node_name, mat_name):
        d = nodes[node_name]
        if mat_name not in d:
            d[mat_name] = MeshBuilder(mat_name)
        return d[mat_name]

    hw_ceramic = get_b("Hardware_Insulators_Bolts_Wiring", "porcelain")
    hw_brass = get_b("Hardware_Insulators_Bolts_Wiring", "brass_clip")
    hw_bolt = get_b("Hardware_Insulators_Bolts_Wiring", "bolt_galv")
    hw_boot = get_b("Hardware_Insulators_Bolts_Wiring", "rubber_boot")
    hw_wire = get_b("Hardware_Insulators_Bolts_Wiring", "hv_wire")

    counts = {"insulators": 0, "bolts": 0, "boots": 0, "transformers": 0, "neon_m": 0.0}

    # =========================================================================
    # 1. SUPPORT TRUSS PEDESTAL (y = 0.0 to 4.75 m)
    # =========================================================================
    truss_steel = get_b("SupportTrussPedestal", "steel_dark")
    truss_light = get_b("SupportTrussPedestal", "steel_painted")
    truss_tx = get_b("SupportTrussPedestal", "transformer_box")

    # Primary-photo verified HEXAGONAL 6-LEGGED SPLAYED TRUSS + TAPERED CONCRETE PIERS (彰国社『建築写真文庫75』完全準拠)
    truss_conc = get_b("SupportTrussPedestal", "concrete_pier")
    n_legs = 6
    y_tiers = [0.95, 2.75, 4.65]
    r_tiers = [5.35, 4.43, 3.51]  # meets lat -50 deg on R=5.455m sphere

    tier_pts = []
    for y, r in zip(y_tiers, r_tiers):
        pts = []
        for i in range(n_legs):
            ang = i * 2 * math.pi / n_legs  # vertex at +X / +Z-aligned 60-deg hexagon
            pts.append(np.array([r * math.cos(ang), y, r * math.sin(ang)]))
        tier_pts.append(pts)

    # 6 Tapered concrete foundation piers + slender built-up lattice splayed legs
    for i in range(n_legs):
        p_bot = tier_pts[0][i]
        p_mid = tier_pts[1][i]
        p_top = tier_pts[2][i]
        ang = i * 2 * math.pi / n_legs
        rot_y = np.array([
            [math.cos(ang), 0, -math.sin(ang)],
            [0, 1, 0],
            [math.sin(ang), 0, math.cos(ang)]
        ])
        # Concrete plinth pad + tapered frustum pier (台形コンクリート基礎台)
        truss_conc.add_box([p_bot[0], 0.08, p_bot[2]], [1.26, 0.16, 1.26], rot=rot_y)
        truss_conc.add_cylinder_between([p_bot[0], 0.16, p_bot[2]], [p_bot[0], 0.92, p_bot[2]], 0.56, 0.34, segs=4, cap=True)
        truss_steel.add_box([p_bot[0], 0.94, p_bot[2]], [0.66, 0.05, 0.66], rot=rot_y)
        for dx, dz in ((-0.24, -0.24), (0.24, -0.24), (-0.24, 0.24), (0.24, 0.24)):
            off = rot_y @ np.array([dx, 0.97, dz])
            add_hex_bolt(hw_bolt, [p_bot[0] + off[0], off[1], p_bot[2] + off[2]], [0, 1, 0], radius=0.025, height=0.036)
            counts["bolts"] += 1

        # Slender built-up 2-chord laced leg strut (twin chords + diagonal lacing, matching Image 3)
        tan_dir = np.array([-math.sin(ang), 0.0, math.cos(ang)])
        leg_dir = p_top - p_bot
        leg_dir /= np.linalg.norm(leg_dir)
        v_leg = np.cross(leg_dir, tan_dir)
        v_leg /= np.linalg.norm(v_leg)
        cA0, cA1 = p_bot + tan_dir * 0.13, p_top + tan_dir * 0.10
        cB0, cB1 = p_bot - tan_dir * 0.13, p_top - tan_dir * 0.10
        cC0, cC1 = p_bot - v_leg * 0.16, p_top - v_leg * 0.12
        for q0, q1 in ((cA0, cA1), (cB0, cB1), (cC0, cC1)):
            truss_steel.add_angle_beam_between(q0, q1, leg_w=0.095, thick=0.014)
        for b in range(9):
            fb = b / 9.0
            fn = (b + 1) / 9.0
            pa0, pb0, pc0 = cA0 * (1 - fb) + cA1 * fb, cB0 * (1 - fb) + cB1 * fb, cC0 * (1 - fb) + cC1 * fb
            pa1, pb1, pc1 = cA0 * (1 - fn) + cA1 * fn, cB0 * (1 - fn) + cB1 * fn, cC0 * (1 - fn) + cC1 * fn
            truss_steel.add_cylinder_between(pa0, pb0, 0.018, 0.018, segs=5)
            truss_steel.add_cylinder_between(pa0, pb1 if b % 2 == 0 else pc1, 0.016, 0.016, segs=5)
            truss_steel.add_cylinder_between(pb0, pc1 if b % 2 == 0 else pa1, 0.016, 0.016, segs=5)

        # Gusset plates + bolts at mid & top tier nodes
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

    # Horizontal hexagonal ring girders at mid (y=2.75) & upper (y=4.65) + K/V-bracing matching Image 3
    for t in (1, 2):
        for i in range(n_legs):
            ni = (i + 1) % n_legs
            pa, pb = tier_pts[t][i], tier_pts[t][ni]
            truss_steel.add_angle_beam_between(pa, pb, leg_w=0.13, thick=0.018)
            if t == 1:
                # Double-chord mid ring girder + K/V braces up to upper tier and down to leg knees
                pa_d, pb_d = pa - np.array([0.0, 0.28, 0.0]), pb - np.array([0.0, 0.28, 0.0])
                truss_steel.add_angle_beam_between(pa_d, pb_d, leg_w=0.09, thick=0.013)
                p_mid_span = 0.5 * (pa + pb)
                p_top_a, p_top_b = tier_pts[2][i], tier_pts[2][ni]
                p_bot_a, p_bot_b = tier_pts[0][i], tier_pts[0][ni]
                # Upper V-braces from mid-span to upper leg joints + lower inverted-V knee braces
                truss_steel.add_angle_beam_between(p_mid_span, p_top_a, leg_w=0.085, thick=0.013)
                truss_steel.add_angle_beam_between(p_mid_span, p_top_b, leg_w=0.085, thick=0.013)
                truss_steel.add_angle_beam_between(p_mid_span - np.array([0.0, 0.28, 0.0]), p_bot_a * 0.45 + pa * 0.55, leg_w=0.080, thick=0.012)
                truss_steel.add_angle_beam_between(p_mid_span - np.array([0.0, 0.28, 0.0]), p_bot_b * 0.45 + pb * 0.55, leg_w=0.080, thick=0.012)

    # Upper circular cradle ring meeting sphere at lat -50 deg (y=4.97, r=3.51)
    y_cradle = SPHERE_CY - SPHERE_R * math.sin(math.radians(50))
    r_cradle = SPHERE_R * math.cos(math.radians(50))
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

    # Internal central drive mast starting inside sphere (y=3.75 to 14.605 m) — completely open below sphere like Image 3!
    truss_steel.add_cylinder_between([0, 3.75, 0], [0, SPHERE_CY + SPHERE_R, 0], 0.17, 0.14, segs=12, cap=True)
    for i in range(n_legs):
        truss_steel.add_angle_beam_between([0, 4.65, 0], tier_pts[2][i], leg_w=0.11, thick=0.015)

    # =========================================================================
    # 1A-2. MAINTENANCE ACCESS (3-TIER CATWALKS, SAFETY-CAGED LADDERS, ROLLING LADDER)
    #       & EXACTLY 250 DISTRIBUTED 15kV NEON TRANSFORMERS + CONTROL CABINETS + CONDUITS
    # =========================================================================
    m_steel = get_b("MaintenanceAndPower250Tx", "steel_dark")
    m_light = get_b("MaintenanceAndPower250Tx", "steel_painted")
    m_tx = get_b("MaintenanceAndPower250Tx", "transformer_box")
    m_cer = get_b("MaintenanceAndPower250Tx", "porcelain")
    m_copper = get_b("MaintenanceAndPower250Tx", "copper_ring")
    m_brass = get_b("MaintenanceAndPower250Tx", "brass_clip")

    def add_annular_catwalk(y_deck, r_in, r_out, n_segs, n_posts, inner_rail=False):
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

    def add_caged_ladder(x, z, yaw_rad, y_start, y_end, cage_start_y):
        t_vec = np.array([-math.sin(yaw_rad), 0.0, math.cos(yaw_rad)])
        n_out = np.array([math.cos(yaw_rad), 0.0, math.sin(yaw_rad)])
        for s in (-0.20, 0.20):
            m_light.add_cylinder_between(np.array([x, y_start, z]) + t_vec * s, np.array([x, y_end, z]) + t_vec * s, 0.022, 0.022, segs=5)
        for ry in np.arange(y_start + 0.30, y_end - 0.05, 0.30):
            m_light.add_cylinder_between(np.array([x, ry, z]) - t_vec * 0.20, np.array([x, ry, z]) + t_vec * 0.20, 0.013, 0.013, segs=5)
        cc = np.array([x, 0.0, z]) + n_out * 0.34
        hoop_ys = list(np.arange(max(y_start + 0.4, cage_start_y), y_end + 0.05, 0.85))
        for cy in hoop_ys:
            hpts = []
            for k in range(11):
                ang = -math.pi * 0.72 + (k / 10.0) * math.pi * 1.44
                p = np.array([cc[0], cy, cc[2]]) + n_out * (math.cos(ang) * 0.36) + t_vec * (math.sin(ang) * 0.36)
                hpts.append(p)
            m_light.add_tube_polyline(hpts, 0.013, segs=5, closed=False)
        if len(hoop_ys) >= 2:
            y0, y1 = hoop_ys[0], hoop_ys[-1]
            for ang_deg in (-95, -48, 0, 48, 95):
                ang = math.radians(ang_deg)
                pb = np.array([cc[0], y0, cc[2]]) + n_out * (math.cos(ang) * 0.36) + t_vec * (math.sin(ang) * 0.36)
                pt = pb.copy(); pt[1] = y1
                m_light.add_cylinder_between(pb, pt, 0.011, 0.011, segs=5)

    # 3-tier maintenance catwalks (lower deck, interior equatorial catwalk, north polar deck)
    add_annular_catwalk(2.75, 2.15, 3.45, 36, 16, inner_rail=False)
    add_annular_catwalk(7.90, 3.75, 4.65, 40, 20, inner_rail=True)
    for i in range(8):
        a = i * 2 * math.pi / 8
        ca, sa = math.cos(a), math.sin(a)
        m_steel.add_angle_beam_between([1.05 * ca, 7.90, 1.05 * sa], [4.70 * ca, 7.90, 4.70 * sa], leg_w=0.11, thick=0.015)
        m_steel.add_angle_beam_between([0.22 * ca, 6.65, 0.22 * sa], [3.80 * ca, 7.90, 3.80 * sa], leg_w=0.09, thick=0.013)
    add_annular_catwalk(14.00, 0.45, 1.35, 18, 10, inner_rail=False)

    # Safety-caged vertical ladders
    lad_ang = math.radians(15)
    add_caged_ladder(3.55 * math.cos(lad_ang), 3.55 * math.sin(lad_ang), lad_ang, 0.0, 4.75, 2.20)
    mast_ang = math.radians(195)
    add_caged_ladder(0.42 * math.cos(mast_ang), 0.42 * math.sin(mast_ang), mast_ang, 2.75, 14.00, 3.55)

    # Exterior Spherical Rolling Inspection Ladder (回転梯子)
    roll_lon = math.radians(-24)
    r_tan = np.array([-math.sin(roll_lon), 0.0, math.cos(roll_lon)])
    r_rad = np.array([math.cos(roll_lon), 0.0, math.sin(roll_lon)])
    roll_r = SPHERE_R + 0.26
    rail_l, rail_r, guard_l, guard_r = [], [], [], []
    for lat in range(-58, 69, 3):
        phi = math.radians(lat)
        cp, sp = math.cos(phi), math.sin(phi)
        base = np.array([roll_r * cp * r_rad[0], SPHERE_CY + roll_r * sp, roll_r * cp * r_rad[2]])
        out_n = np.array([cp * r_rad[0], sp, cp * r_rad[2]])
        rail_l.append(base - r_tan * 0.21)
        rail_r.append(base + r_tan * 0.21)
        guard_l.append(base - r_tan * 0.21 + out_n * 0.28)
        guard_r.append(base + r_tan * 0.21 + out_n * 0.28)
        m_light.add_cylinder_between(base - r_tan * 0.21, base + r_tan * 0.21, 0.013, 0.013, segs=5)
    m_light.add_tube_polyline(rail_l, 0.022, segs=5)
    m_light.add_tube_polyline(rail_r, 0.022, segs=5)
    m_brass.add_tube_polyline(guard_l, 0.016, segs=5)
    m_brass.add_tube_polyline(guard_r, 0.016, segs=5)
    for end_lat in (-58, 68):
        phi = math.radians(end_lat)
        cp, sp = math.cos(phi), math.sin(phi)
        pc = np.array([(SPHERE_R + 0.14) * cp * r_rad[0], SPHERE_CY + (SPHERE_R + 0.14) * sp, (SPHERE_R + 0.14) * cp * r_rad[2]])
        for s in (-0.24, 0.24):
            wp = pc + r_tan * s
            m_brass.add_cylinder_between(wp - r_tan * 0.04, wp + r_tan * 0.04, 0.095, 0.095, segs=10, cap=True)

    # 8 Inner Transformer Rack Frames + Conduit Risers
    for i in range(8):
        a = i * 2 * math.pi / 8
        rx, rz = 2.15 * math.cos(a), 2.15 * math.sin(a)
        tv = np.array([-math.sin(a), 0.0, math.cos(a)])
        for s in (-0.52, 0.52):
            m_steel.add_cylinder_between(np.array([rx, 2.35, rz]) + tv * s, np.array([rx, 3.40, rz]) + tv * s, 0.026, 0.026, segs=5)
        for sy in (2.52, 2.98):
            m_steel.add_cylinder_between(np.array([rx, sy, rz]) - tv * 0.54, np.array([rx, sy, rz]) + tv * 0.54, 0.022, 0.022, segs=5)
        m_light.add_tube_polyline([[rx, 3.35, rz], [0.36 * math.cos(a), 4.65, 0.36 * math.sin(a)], [0.26 * math.cos(a), 9.20, 0.26 * math.sin(a)]], 0.024, segs=5)

    # Main 50kW Distribution Board & Louvered Mechanical Flasher Cabinet on Lower Deck
    for cab_ang_deg, cw, ch, cd, louvers in [(-65, 1.15, 1.55, 0.48, False), (-115, 1.25, 1.40, 0.55, True)]:
        ca = math.radians(cab_ang_deg)
        cx, cz = 3.18 * math.cos(ca), 3.18 * math.sin(ca)
        yaw = -ca + math.pi / 2
        rot_c = np.array([[math.cos(yaw), 0, math.sin(yaw)], [0, 1, 0], [-math.sin(yaw), 0, math.cos(yaw)]])
        m_tx.add_box([cx, 2.35 + ch * 0.5, cz], [cw, ch, cd], rot=rot_c)
        m_steel.add_box([cx, 2.35 + ch + 0.035, cz], [cw + 0.08, 0.07, cd + 0.10], rot=rot_c)
        if louvers:
            for sx in (-1, 1):
                for ly in np.arange(-0.35, 0.36, 0.10):
                    off = rot_c @ np.array([sx * (cw * 0.5 + 0.015), ly, 0.0])
                    m_steel.add_box([cx + off[0], 2.35 + ch * 0.5 + off[1], cz + off[2]], [0.03, 0.035, cd * 0.62], rot=rot_c)

    # Primary Steel Conduit Rings + 32 Waterproof Pull Boxes + Copper Grounding Conductor
    for y_c, r_c, n_bx in [
        (2.55, 2.48, 8),
        (9.15, 5.32, 12),
        (SPHERE_CY + SPHERE_R * math.sin(math.radians(35)), SPHERE_R * math.cos(math.radians(35)) - 0.38, 4),
        (SPHERE_CY - SPHERE_R * math.sin(math.radians(35)), SPHERE_R * math.cos(math.radians(35)) - 0.38, 4),
        (15.18, 1.58, 4),
    ]:
        cpts = [[r_c * math.cos(i * 2 * math.pi / 28), y_c, r_c * math.sin(i * 2 * math.pi / 28)] for i in range(28)]
        m_light.add_tube_polyline(cpts, 0.022, segs=5, closed=True)
        for b in range(n_bx):
            ba = b * 2 * math.pi / n_bx
            rot_b = np.array([[math.cos(ba), 0, -math.sin(ba)], [0, 1, 0], [math.sin(ba), 0, math.cos(ba)]])
            m_tx.add_box([r_c * math.cos(ba), y_c, r_c * math.sin(ba)], [0.18, 0.16, 0.12], rot=rot_b)
    m_copper.add_cylinder_between([0.22, 0.0, 0.0], [0.20, SPHERE_CY + SPHERE_R + 2.8, 0.0], 0.014, 0.014, segs=6)

    # EXACTLY 250 Distributed 15kV 200V 50Hz Magnetic Potted Neon Transformers + 500 Porcelain Bushings
    def add_tx_unit(pos, ang_rad):
        rot_y = np.array([[math.cos(ang_rad), 0, -math.sin(ang_rad)], [0, 1, 0], [math.sin(ang_rad), 0, math.cos(ang_rad)]])
        m_tx.add_box(pos, [0.125, 0.125, 0.28], rot=rot_y)
        tv = np.array([-math.sin(ang_rad), 0.0, math.cos(ang_rad)])
        for bz in (-0.075, 0.075):
            bp0 = np.array(pos) + tv * bz + np.array([0.0, 0.06, 0.0])
            bp1 = bp0 + np.array([0.0, 0.075, 0.0])
            m_cer.add_cylinder_between(bp0, bp1, 0.020, 0.015, segs=6, cap=True)
        counts["transformers"] += 1

    # Zone A: 64 units (lower truss)
    for i in range(8):
        a = i * 2 * math.pi / 8
        tv = np.array([-math.sin(a), 0.0, math.cos(a)])
        for ty in (2.62, 3.08):
            for s in (-0.39, -0.13, 0.13, 0.39):
                add_tx_unit(np.array([2.15 * math.cos(a), ty, 2.15 * math.sin(a)]) + tv * s, a)
    # Zone B: 96 units (equatorial interior ring)
    for i in range(24):
        a = i * 2 * math.pi / 24
        tv = np.array([-math.sin(a), 0.0, math.cos(a)])
        for ty in (9.26, 9.64):
            for s in (-0.17, 0.17):
                add_tx_unit(np.array([5.42 * math.cos(a), ty, 5.42 * math.sin(a)]) + tv * s, a)
    # Zone C: 72 units (±35 deg mid-latitude racks)
    for sgn in (-1, 1):
        lr = math.radians(sgn * 35)
        rr = SPHERE_R * math.cos(lr) - 0.32
        yr = SPHERE_CY + SPHERE_R * math.sin(lr)
        for i in range(12):
            a = i * 2 * math.pi / 12
            tv = np.array([-math.sin(a), 0.0, math.cos(a)])
            for s in (-0.30, 0.0, 0.30):
                add_tx_unit(np.array([rr * math.cos(a), yr, rr * math.sin(a)]) + tv * s, a)
    # Zone D: 18 units (north polar crown rack)
    for i in range(6):
        a = i * 2 * math.pi / 6
        tv = np.array([-math.sin(a), 0.0, math.cos(a)])
        for s in (-0.26, 0.0, 0.26):
            add_tx_unit(np.array([1.68 * math.cos(a), 15.10, 1.68 * math.sin(a)]) + tv * s, a)

    # =========================================================================
    # 1B. CENTRAL-AXIS SLIP-RING ROTATING POWER-FEED & DRIVE MOTOR (y = 9.0–11.1 m)
    # =========================================================================
    sr_steel = get_b("SlipRingPowerFeed", "steel_dark")
    sr_copper = get_b("SlipRingPowerFeed", "copper_ring")
    sr_cer = get_b("SlipRingPowerFeed", "porcelain")
    sr_motor = get_b("SlipRingPowerFeed", "motor_body")
    sr_brass = get_b("SlipRingPowerFeed", "brass_clip")
    sr_wire = get_b("SlipRingPowerFeed", "hv_wire")

    # Heavy steel motor & gear platform at y = 9.15 m
    sr_steel.add_cylinder_between([0, 8.00, 0], [0, 8.15, 0], 1.10, 1.10, segs=16, cap=True)
    # Electric drive motor + worm-gear reducer box + vertical pinion shaft
    sr_motor.add_cylinder_between([0.55, 9.22, -0.35], [0.55, 9.22, 0.35], 0.26, 0.26, segs=12, cap=True)
    sr_steel.add_box([0.55, 9.48, 0.48], [0.38, 0.42, 0.32])
    sr_brass.add_cylinder_between([0.55, 8.15, 0.48], [0.55, 8.80, 0.48], 0.11, 0.11, segs=12, cap=True)
    # Main driven spur ring gear at y = 9.55 m
    sr_brass.add_cylinder_between([0, 9.46, 0], [0, 9.64, 0], 0.62, 0.62, segs=24, cap=True)

    # 6 Stacked Copper/Brass Slip-Ring Collector Rings separated by White Porcelain Insulator Discs (y = 9.75–10.75 m)
    for ri in range(6):
        yr = 9.80 + ri * 0.17
        sr_cer.add_cylinder_between([0, yr - 0.06, 0], [0, yr - 0.02, 0], 0.48, 0.48, segs=20, cap=True)
        sr_copper.add_cylinder_between([0, yr - 0.02, 0], [0, yr + 0.06, 0], 0.43, 0.43, segs=20, cap=True)
        # 2 Stationary carbon brush holder arms pressing onto each collector ring
        for sgn in (-1, 1):
            sr_steel.add_box([sgn * 0.60, yr + 0.02, 0.0], [0.28, 0.055, 0.08])
            sr_brass.add_box([sgn * 0.47, yr + 0.02, 0.0], [0.09, 0.065, 0.07])
    sr_cer.add_cylinder_between([0, 9.71, 0], [0, 9.77, 0], 0.48, 0.48, segs=20, cap=True)

    # Stationary brush-holder twin vertical support columns + HV busbar risers
    for sgn in (-1, 1):
        sr_steel.add_cylinder_between([sgn * 0.76, 9.18, 0.0], [sgn * 0.76, 10.88, 0.0], 0.045, 0.045, segs=8, cap=True)
        sr_wire.add_tube_polyline([[sgn * 0.76, 9.18, 0.0], [sgn * 0.30, 7.2, 0.0], [sgn * 0.24, 4.75, 0.0]], 0.026, segs=6)

    # =========================================================================
    # 1C. ROTATING 48-TOOTH RING GEAR, MESHING PINION, UPPER SPOKE TRUSS
    #     & 24 FLANGED GUIDE-ROLLER BOGIES (Item #3)
    # =========================================================================
    eb_steel = get_b("EquatorialRotatingBand", "steel_dark")
    eb_brass = get_b("EquatorialRotatingBand", "brass_clip")
    sr_bolt = get_b("SlipRingPowerFeed", "bolt_galv")

    R_GEAR, Y_GEAR, N_TEETH = 1.38, 8.50, 48
    gear_rim = [[R_GEAR * math.cos(i * 2 * math.pi / 48), Y_GEAR, R_GEAR * math.sin(i * 2 * math.pi / 48)] for i in range(48)]
    eb_brass.add_tube_polyline(gear_rim, 0.065, segs=8, closed=True)
    for i in range(N_TEETH):
        a = i * 2 * math.pi / N_TEETH
        rot_t = np.array([[math.cos(a), 0, -math.sin(a)], [0, 1, 0], [math.sin(a), 0, math.cos(a)]])
        eb_brass.add_box([(R_GEAR + 0.065) * math.cos(a), Y_GEAR, (R_GEAR + 0.065) * math.sin(a)], [0.095, 0.14, 0.062], rot=rot_t)
    for i in range(8):
        a = i * 2 * math.pi / 8
        eb_steel.add_angle_beam_between([0.55 * math.cos(a), Y_GEAR, 0.55 * math.sin(a)], [R_GEAR * math.cos(a), Y_GEAR, R_GEAR * math.sin(a)], leg_w=0.085, thick=0.014)

    # Stationary Meshing Drive Pinion (12 teeth) + Pedestal & Auxiliary Motor
    PIN_X, PIN_R = R_GEAR + 0.31, 0.21
    sr_steel.add_cylinder_between([PIN_X, Y_GEAR - 0.08, 0.0], [PIN_X, Y_GEAR + 0.08, 0.0], PIN_R, PIN_R, segs=16, cap=True)
    for i in range(12):
        a = i * 2 * math.pi / 12
        rot_p = np.array([[math.cos(a), 0, -math.sin(a)], [0, 1, 0], [math.sin(a), 0, math.cos(a)]])
        sr_brass.add_box([PIN_X + (PIN_R + 0.03) * math.cos(a), Y_GEAR, (PIN_R + 0.03) * math.sin(a)], [0.08, 0.145, 0.055], rot=rot_p)
    sr_bolt.add_cylinder_between([PIN_X, 8.00, 0.0], [PIN_X, 8.70, 0.0], 0.055, 0.055, segs=10, cap=True)
    sr_steel.add_angle_beam_between([1.05, 9.10, 0.0], [PIN_X + 0.35, 9.10, 0.0], leg_w=0.12, thick=0.018)
    sr_motor.add_cylinder_between([PIN_X, 8.54, 0.0], [PIN_X, 9.02, 0.0], 0.18, 0.18, segs=12, cap=True)

    # 8 Upper Radial Spoke Trusses (y = 10.95–11.55 m, clearing catwalk headroom!)
    for i in range(8):
        a = i * 2 * math.pi / 8
        ca, sa = math.cos(a), math.sin(a)
        eb_steel.add_angle_beam_between([0.55 * ca, 9.90, 0.55 * sa], [5.85 * ca, 10.10, 5.85 * sa], leg_w=0.09, thick=0.014)
        eb_steel.add_angle_beam_between([0.55 * ca, 10.45, 0.55 * sa], [3.20 * ca, 10.00, 3.20 * sa], leg_w=0.07, thick=0.011)
        eb_steel.add_angle_beam_between([3.45 * ca, 11.05, 3.45 * sa], [6.32 * ca, 10.35, 6.32 * sa], leg_w=0.07, thick=0.011)

    # 24 Flanged Guide-Roller Trolley Bogies (12 upper + 12 lower at ±11.5 deg)
    for sgn in (-1, 1):
        y_rol = SPHERE_CY + sgn * 1.24
        r_rol = 6.26
        for i in range(12):
            a = (i + 0.5) * 2 * math.pi / 12
            ca, sa = math.cos(a), math.sin(a)
            tv = np.array([-sa, 0.0, ca])
            nv = np.array([ca, 0.0, sa])
            pb = np.array([r_rol * ca, y_rol, r_rol * sa])
            rot_y = np.array([[ca, 0, -sa], [0, 1, 0], [sa, 0, ca]])
            sr_steel.add_box(pb - nv * 0.14, [0.24, 0.14, 0.22], rot=rot_y)
            pw = pb + nv * 0.02
            sr_brass.add_cylinder_between(pw - tv * 0.045, pw + tv * 0.045, 0.092, 0.092, segs=10, cap=True)
            sr_steel.add_cylinder_between(pw - tv * 0.055, pw - tv * 0.042, 0.115, 0.115, segs=10, cap=True)
            sr_steel.add_cylinder_between(pw + tv * 0.042, pw + tv * 0.055, 0.115, 0.115, segs=10, cap=True)
            sr_bolt.add_cylinder_between(pw + np.array([0, -0.08, 0]), pw + np.array([0, 0.08, 0]), 0.052, 0.052, segs=8, cap=True)

    # =========================================================================
    # 1D. SHOWA RIVETED GUSSET PLATES & 48 FORGED TURNBUCKLES (Item #4)
    # =========================================================================
    truss_rivet = get_b("SupportTrussPedestal", "bolt_galv")
    sp_gusset = get_b("SphereMainFrame", "steel_dark")
    sp_rivet = get_b("SphereMainFrame", "bolt_galv")

    for t in range(1, 2):
        for i in range(n_legs):
            ni = (i + 1) % n_legs
            pa, pb = np.array(tier_pts[t][i]), np.array(tier_pts[t + 1][ni])
            pc, pd = np.array(tier_pts[t][ni]), np.array(tier_pts[t + 1][i])
            a_leg = i * 2 * math.pi / n_legs
            n_out = np.array([math.cos(a_leg), 0.0, math.sin(a_leg)])
            t_out = np.array([-math.sin(a_leg), 0.0, math.cos(a_leg)])
            pn = np.array(tier_pts[t + 1][i])
            for dr in (-0.11, 0.0, 0.11):
                for dy in (-0.09, 0.09):
                    truss_rivet.add_sphere(pn + t_out * dr + n_out * 0.022 + np.array([0.0, dy, 0.0]), 0.014, lat_s=4, lon_s=6)
                    truss_rivet.add_sphere(pn + t_out * dr - n_out * 0.022 + np.array([0.0, dy, 0.0]), 0.014, lat_s=4, lon_s=6)
                    counts["bolts"] += 2
            for q0, q1, frac in [(pa, pb, 0.30), (pc, pd, 0.70)]:
                pm = q0 * (1.0 - frac) + q1 * frac
                dvec = q1 - q0
                dvec = dvec / (np.linalg.norm(dvec) + 1e-9)
                perp = np.array([-dvec[2], 0.0, dvec[0]])
                perp = perp / (np.linalg.norm(perp) + 1e-9)
                tb0 = pm - dvec * 0.14
                tb1 = pm + dvec * 0.14
                for s in (-0.024, 0.024):
                    truss_rivet.add_cylinder_between(tb0 + perp * s, tb1 + perp * s, 0.014, 0.014, segs=6, cap=True)
                truss_steel.add_cylinder_between(tb0 - dvec * 0.03, tb0 + dvec * 0.025, 0.034, 0.034, segs=8, cap=True)
                truss_steel.add_cylinder_between(tb1 - dvec * 0.025, tb1 + dvec * 0.03, 0.034, 0.034, segs=8, cap=True)

    for lat_deg in (-45, -15, 15, 45):
        for mi in range(N_MERIDIANS):
            lon_deg = mi * 15
            pint = sphere_pt(SPHERE_R - 0.01, lat_deg, lon_deg)
            nrm = pint - np.array([0.0, SPHERE_CY, 0.0])
            nrm = nrm / (np.linalg.norm(nrm) + 1e-9)
            u, v, _ = basis_from_normal(nrm)
            rot_g = np.column_stack([u, v, nrm])
            sp_gusset.add_box(pint, [0.24, 0.24, 0.020], rot=rot_g)
            for du in (-0.075, 0.075):
                for dv in (-0.075, 0.075):
                    sp_rivet.add_sphere(pint + u * du + v * dv + nrm * 0.014, 0.014, lat_s=4, lon_s=6)
                    counts["bolts"] += 1

    # =========================================================================
    # 2. SPHERE MAIN FRAME + 7-COLOR NEON TUBES + INSULATORS/BOOTS/BOLTS
    # =========================================================================
    sp_steel = get_b("SphereMainFrame", "steel_painted")
    sp_dark = get_b("SphereMainFrame", "steel_dark")
    # Glossy metallic paneled sphere shell + circular inspection hatches (彰国社屋上写真確定仕様)
    sp_shell = get_b("SphereMainFrame", "sphere_shell")
    sp_shell.add_sphere([0.0, SPHERE_CY, 0.0], SPHERE_R - 0.055, lat_s=28, lon_s=48)
    for h_lat, h_lon in ((-22.0, 22.0), (-22.0, 142.0), (-22.0, 262.0), (24.0, 82.0), (24.0, 202.0), (24.0, 322.0)):
        ph = sphere_pt(SPHERE_R - 0.035, h_lat, h_lon)
        nh = ph - np.array([0.0, SPHERE_CY, 0.0])
        nh /= np.linalg.norm(nh)
        sp_dark.add_cylinder_between(ph - nh * 0.04, ph + nh * 0.035, 0.24, 0.24, segs=16, cap=True)
        sp_steel.add_cylinder_between(ph + nh * 0.035, ph + nh * 0.055, 0.19, 0.19, segs=16, cap=True)

    # Photo-matched default palette: crisp white globe grid + yellow stars + red equatorial letters
    meridian_colors = ["neon_white", "neon_white", "neon_white", "neon_white"]
    lat_colors = ["neon_white"] * 10

    # 24 Meridian steel ribs + 3 PARALLEL white neon tubes per meridian (authentic ~3,000m multi-tube spec)
    mer_triplets = [
        ("neon_white", "neon_white", "neon_white"),
        ("neon_white", "neon_white", "neon_white"),
    ]
    for m_idx in range(N_MERIDIANS):
        lon = m_idx * (360.0 / N_MERIDIANS)
        lat_lim = 80.0 if (m_idx % 2 == 0) else 70.0
        rib_pts = [sphere_pt(SPHERE_R, lat, lon) for lat in np.linspace(-lat_lim, lat_lim, 33)]
        sp_steel.add_tube_polyline(rib_pts, 0.036, segs=5, closed=False)
        triplet = mer_triplets[m_idx % len(mer_triplets)]

        seg_lats = np.linspace(-lat_lim, lat_lim, 29)
        for trk_i, (dlon, mat_k) in enumerate(zip((-0.34, 0.0, 0.34), triplet)):
            b_neon = get_b("SphereMainFrame", mat_k)
            tube_pts = [sphere_pt(SPHERE_R + 0.068, lat, lon + dlon) for lat in seg_lats]
            b_neon.add_tube_polyline(tube_pts, 0.014, segs=5, closed=False)
            for ii in range(len(tube_pts) - 1):
                counts["neon_m"] += float(np.linalg.norm(tube_pts[ii + 1] - tube_pts[ii]))
            if trk_i in (0, 2) and (m_idx % 2 == 0):
                for end_idx, tang_sign in ((0, -1.0), (-1, 1.0)):
                    p_end = tube_pts[end_idx]
                    p_adj = tube_pts[end_idx + (1 if end_idx == 0 else -1)]
                    n_out = p_end - np.array([0.0, SPHERE_CY, 0.0])
                    tang = (p_end - p_adj) * tang_sign
                    add_electrode_boot(hw_boot, hw_wire, p_end, n_out, tang, sphere_pt(SPHERE_R, seg_lats[end_idx], lon))
                    counts["boots"] += 1
        for k in range(2, len(seg_lats) - 2, 5):
            p_l = sphere_pt(SPHERE_R, seg_lats[k], lon - 0.34)
            p_r = sphere_pt(SPHERE_R, seg_lats[k], lon + 0.34)
            sp_dark.add_cylinder_between(p_l, p_r, 0.010, 0.010, segs=5)
            for dlon in (-0.34, 0.0, 0.34):
                p_rib = sphere_pt(SPHERE_R, seg_lats[k], lon + dlon)
                n_out = p_rib - np.array([0.0, SPHERE_CY, 0.0])
                add_porcelain_insulator(hw_ceramic, hw_brass, p_rib, n_out, height=0.068)
                counts["insulators"] += 1
        wire_pts = [sphere_pt(SPHERE_R - 0.045, lat, lon) for lat in seg_lats[::4]]
        hw_wire.add_tube_polyline(wire_pts, 0.008, segs=4, closed=False)

    # 10 Latitude rings + 2 equatorial structural rings + latitude neon tubes
    for l_idx, lat in enumerate(LAT_DEGS):
        ring_pts = [sphere_pt(SPHERE_R, lat, lon) for lon in np.linspace(0, 360, 48, endpoint=False)]
        sp_steel.add_tube_polyline(ring_pts, 0.040, segs=6, closed=True)

        # 3 parallel color-coded latitude neon tubes per ring (authentic multi-color wave flasher)
        lat_triplet = [
            lat_colors[l_idx % len(lat_colors)],
            lat_colors[(l_idx + 2) % len(lat_colors)],
            lat_colors[(l_idx + 4) % len(lat_colors)],
        ]
        for dlat, mat_k in zip((-0.34, 0.0, 0.34), lat_triplet):
            b_neon = get_b("SphereMainFrame", mat_k)
            tube_pts = [sphere_pt(SPHERE_R + 0.098, lat + dlat, lon) for lon in np.linspace(0, 360, 60, endpoint=False)]
            b_neon.add_tube_polyline(tube_pts, 0.014, segs=5, closed=True)
            for ii in range(len(tube_pts)):
                counts["neon_m"] += float(np.linalg.norm(tube_pts[(ii + 1) % len(tube_pts)] - tube_pts[ii]))

        # Gusset plates + hex bolts at meridian intersections + insulators
        step_ins = 3 if abs(lat) >= 60 else 2
        step_mer = 2 if abs(lat) >= 75 else 1
        for m_idx in range(0, N_MERIDIANS, step_mer):
            lon = m_idx * (360.0 / N_MERIDIANS)
            p_node = sphere_pt(SPHERE_R, lat, lon)
            n_out = p_node - np.array([0.0, SPHERE_CY, 0.0])
            n_out /= np.linalg.norm(n_out)
            R_n = basis_from_normal(n_out)
            sp_dark.add_box(p_node, [0.12, 0.12, 0.024], rot=R_n)
            if m_idx % 2 == 0:
                for sgn in (-0.04, 0.04):
                    bp = p_node + R_n @ np.array([sgn, sgn, 0.014])
                    add_hex_bolt(hw_bolt, bp, n_out, radius=0.012, height=0.014)
                    counts["bolts"] += 1
            if m_idx % step_ins == 0:
                p_ins = sphere_pt(SPHERE_R, lat, lon + 5.0)
                n_ins = p_ins - np.array([0.0, SPHERE_CY, 0.0])
                add_porcelain_insulator(hw_ceramic, hw_brass, p_ins, n_ins, height=0.095)
                counts["insulators"] += 1
            if m_idx % 9 == 0:
                p_bt = sphere_pt(SPHERE_R + 0.095, lat, lon + 3.0)
                p_bt2 = sphere_pt(SPHERE_R + 0.095, lat, lon + 5.0)
                n_bt = p_bt - np.array([0.0, SPHERE_CY, 0.0])
                add_electrode_boot(hw_boot, hw_wire, p_bt, n_bt, p_bt2 - p_bt, sphere_pt(SPHERE_R, lat, lon + 3.0))
                counts["boots"] += 1

    # Structural equatorial rings at ±11.5 deg + internal spider spokes
    for lat in EQ_RING_DEGS:
        ring_pts = [sphere_pt(SPHERE_R, lat, lon) for lon in np.linspace(0, 360, 48, endpoint=False)]
        sp_dark.add_tube_polyline(ring_pts, 0.065, segs=8, closed=True)
        for i in range(8):
            lon = i * 45.0
            p_in = np.array([0.0, SPHERE_CY + SPHERE_R * math.sin(math.radians(lat)), 0.0])
            sp_dark.add_cylinder_between(p_in, sphere_pt(SPHERE_R, lat, lon), 0.055, 0.055, segs=6)

    # Open structural polar crown rings (south & north) with 12 radial spokes + bolted center hub (photo-matched)
    for sign in (-1, 1):
        y_pole = SPHERE_CY + sign * SPHERE_R * math.sin(math.radians(75))
        r_pole = SPHERE_R * math.cos(math.radians(75))
        p_ring = [[r_pole * math.cos(a), y_pole, r_pole * math.sin(a)] for a in np.linspace(0, 2 * math.pi, 36, endpoint=False)]
        sp_dark.add_tube_polyline(p_ring, 0.068, segs=8, closed=True)
        # Central bolted hub collar around mast
        sp_dark.add_cylinder_between([0, y_pole - 0.12, 0], [0, y_pole + 0.12, 0], 0.42, 0.42, segs=16, cap=True)
        for i in range(12):
            ang = i * 2 * math.pi / 12
            sp_dark.add_cylinder_between([0.38 * math.cos(ang), y_pole, 0.38 * math.sin(ang)],
                                         [r_pole * math.cos(ang), y_pole, r_pole * math.sin(ang)], 0.042, 0.042, segs=6)
            add_hex_bolt(hw_bolt, [0.34 * math.cos(ang), y_pole + 0.12 * sign, 0.34 * math.sin(ang)], [0, sign, 0], radius=0.018, height=0.022)
            counts["bolts"] += 1

    # =========================================================================
    # =========================================================================
    # 3. LIGHTWEIGHT SINGLE-TUBE TILTED 5-POINTED STAR MOTIFS (彰国社屋上写真準拠)
    # =========================================================================
    star_frame = get_b("StarMotifs", "steel_dark")
    star_neon_y = get_b("StarMotifs", "neon_yellow")
    star2d_lg = make_star_2d(0.46)
    star2d_sm = make_star_2d(0.29)
    star_placements = [
        # (lat_deg, lon_deg, tilt_deg, is_large) — straddling grid bays with natural tilt as in Image 3 & 4
        (-34.0,  18.0,  16.0, True),  (-38.0,  29.0, -14.0, False),
        (-33.0,  78.0, -18.0, True),  (-36.0, 138.0,  15.0, True),
        (-34.0, 198.0,  20.0, True),  (-39.0, 209.0, -12.0, False),
        (-35.0, 258.0, -16.0, True),  (-33.0, 318.0,  18.0, True),
        ( 35.0,  48.0, -15.0, True),  ( 38.0,  59.0,  18.0, False),
        ( 34.0, 108.0,  16.0, True),  ( 36.0, 168.0, -18.0, True),
        ( 34.0, 228.0, -14.0, True),  ( 38.0, 239.0,  15.0, False),
        ( 35.0, 288.0,  18.0, True),  ( 34.0, 348.0, -16.0, True),
    ]
    for lat_s, lon_c, tilt_deg, is_lg in star_placements:
        s2d = star2d_lg if is_lg else star2d_sm
        ct, st_sin = math.cos(math.radians(tilt_deg)), math.sin(math.radians(tilt_deg))
        p_c = sphere_pt(SPHERE_R + 0.03, lat_s, lon_c)
        n_c = p_c - np.array([0.0, SPHERE_CY, 0.0])
        n_c /= np.linalg.norm(n_c)
        R_s = basis_from_normal(n_c)
        pts_n = []
        for x, y in s2d:
            xr, yr = x * ct - y * st_sin, x * st_sin + y * ct
            pts_n.append(p_c + R_s @ np.array([xr, yr, 0.085]))
        star_neon_y.add_tube_polyline(pts_n, 0.015, segs=6, closed=True)
        for ii in range(len(pts_n)):
            counts["neon_m"] += float(np.linalg.norm(pts_n[(ii + 1) % len(pts_n)] - pts_n[ii]))
        for k in range(0, 10, 2):
            p_base = pts_n[k] - n_c * 0.085
            star_frame.add_cylinder_between(p_base, pts_n[k], 0.008, 0.008, segs=4)
            add_porcelain_insulator(hw_ceramic, hw_brass, p_base, n_c, height=0.055)
            counts["insulators"] += 1
        add_electrode_boot(hw_boot, hw_wire, pts_n[0], n_c, pts_n[1] - pts_n[0], pts_n[0] - n_c * 0.085)
        counts["boots"] += 1

    # =========================================================================
    # 4. TOP MAST & RADIANT BEACON ORB (公式写真準拠: 短マスト＋赤橙ハレーション光球)
    # =========================================================================
    sp_spire_d = get_b("TopSpireBeacon", "steel_dark")
    sp_spire_w = get_b("TopSpireBeacon", "neon_white")
    sp_spire_r = get_b("TopSpireBeacon", "neon_red")

    y_base = SPHERE_CY + SPHERE_R  # 16.2 m
    # Compact dark structural mast & bolted base flange
    sp_spire_d.add_cylinder_between([0, y_base - 0.14, 0], [0, y_base + 0.14, 0], 0.50, 0.44, segs=16, cap=True)
    sp_spire_d.add_cylinder_between([0, y_base + 0.14, 0], [0, y_base + 1.85, 0], 0.22, 0.15, segs=14, cap=True)
    sp_spire_d.add_cylinder_between([0, y_base + 1.78, 0], [0, y_base + 1.92, 0], 0.28, 0.28, segs=14, cap=True)
    for i in range(12):
        ang = i * 2 * math.pi / 12
        add_hex_bolt(hw_bolt, [0.40 * math.cos(ang), y_base + 0.14, 0.40 * math.sin(ang)], [0, 1, 0], radius=0.018, height=0.022)
        counts["bolts"] += 1
    # Radiant top beacon orb (white-hot center + concentric red-orange neon cage rings)
    y_orb = y_base + 2.28
    sp_spire_w.add_sphere([0, y_orb, 0], 0.26, lat_s=12, lon_s=18)
    for hi in range(6):
        ang = hi * math.pi / 6.0
        ring_pts = [
            np.array([0.46 * math.sin(t) * math.cos(ang), y_orb + 0.46 * math.cos(t), 0.46 * math.sin(t) * math.sin(ang)])
            for t in np.linspace(0, 2 * math.pi, 24, endpoint=False)
        ]
        sp_spire_r.add_tube_polyline(ring_pts, 0.016, segs=6, closed=True)
        counts["neon_m"] += 2.0 * math.pi * 0.46
    sp_spire_d.add_cylinder_between([0, y_orb + 0.44, 0], [0, y_orb + 0.92, 0], 0.020, 0.005, segs=8, cap=True)

    # =========================================================================
    # 5. EQUATORIAL ROTATING LETTER BAND (ANIMATED 360° ROTATION)
    # =========================================================================
    eq_steel = get_b("EquatorialRotatingBand", "steel_dark")
    eq_box = get_b("EquatorialRotatingBand", "letter_box")
    eq_face = get_b("EquatorialRotatingBand", "letter_face")
    eq_neon_w = get_b("EquatorialRotatingBand", "neon_white")
    eq_neon_y = get_b("EquatorialRotatingBand", "neon_yellow")
    eq_neon_r = get_b("EquatorialRotatingBand", "neon_red")
    eq_cer = get_b("EquatorialRotatingBand", "porcelain")
    eq_brs = get_b("EquatorialRotatingBand", "brass_clip")
    eq_bt = get_b("EquatorialRotatingBand", "rubber_boot")
    eq_wr = get_b("EquatorialRotatingBand", "hv_wire")
    eq_blt = get_b("EquatorialRotatingBand", "bolt_galv")

    # Recessed rear carrier rails cleanly hidden behind channel letters (no bars cluttering letter gaps)
    r_carrier = BAND_R - 0.34
    y_rail_top = SPHERE_CY + 0.68
    y_rail_bot = SPHERE_CY - 0.68
    y_track_top = SPHERE_CY + SPHERE_R * math.sin(math.radians(11.5))
    y_track_bot = SPHERE_CY - SPHERE_R * math.sin(math.radians(11.5))
    for yr in (y_rail_top, y_rail_bot):
        rpts = [[r_carrier * math.cos(a), yr, r_carrier * math.sin(a)]
                for a in np.linspace(0, 2 * math.pi, 64, endpoint=False)]
        eq_steel.add_tube_polyline(rpts, 0.048, segs=8, closed=True)
    # 4 Rotating radial power-feed conduits extending from central slip-ring rotor hub to rotating letter band
    for i in range(4):
        ang = i * math.pi * 0.5 + math.pi * 0.25
        ca, sa = math.cos(ang), math.sin(ang)
        eq_wr.add_tube_polyline([
            [0.44 * ca, SPHERE_CY + 0.08, 0.44 * sa],
            [3.20 * ca, SPHERE_CY + 0.08, 3.20 * sa],
            [(BAND_R - 0.34) * ca, SPHERE_CY + 0.68, (BAND_R - 0.34) * sa],
        ], 0.026, segs=6)
        eq_steel.add_cylinder_between([0.44 * ca, SPHERE_CY - 0.12, 0.44 * sa], [(BAND_R - 0.34) * ca, SPHERE_CY - 0.68, (BAND_R - 0.34) * sa], 0.045, 0.040, segs=6)

    # Inner rotating roller guide tracks (dark steel only — no glowing red top/bottom neon borders per photo)
    for yt in (y_track_top, y_track_bot):
        tpts = [[(SPHERE_R + 0.08) * math.cos(a), yt, (SPHERE_R + 0.08) * math.sin(a)]
                for a in np.linspace(0, 2 * math.pi, 64, endpoint=False)]
        eq_steel.add_tube_polyline(tpts, 0.042, segs=8, closed=True)
    # Upper & lower 3D box-lattice rotating ring trusses behind flat channel letters (彰国社4枚目写真完全準拠)
    r_in_tr = BAND_R - 0.95
    r_out_tr = BAND_R - 0.30
    n_seg_tr = 36
    for y_tr in (SPHERE_CY - 1.05, SPHERE_CY + 1.05):
        for r_c, dy_c in ((r_in_tr, -0.14), (r_in_tr, 0.14), (r_out_tr, -0.14), (r_out_tr, 0.14)):
            cpts = [[r_c * math.cos(a), y_tr + dy_c, r_c * math.sin(a)]
                    for a in np.linspace(0, 2 * math.pi, n_seg_tr, endpoint=False)]
            eq_steel.add_tube_polyline(cpts, 0.026, segs=5, closed=True)
        for i in range(n_seg_tr):
            a0 = i * 2 * math.pi / n_seg_tr
            a1 = ((i + 1) % n_seg_tr) * 2 * math.pi / n_seg_tr
            ca0, sa0, ca1, sa1 = math.cos(a0), math.sin(a0), math.cos(a1), math.sin(a1)
            # Radial cross-frames + Warren diagonal lacing
            eq_steel.add_cylinder_between([r_in_tr * ca0, y_tr - 0.14, r_in_tr * sa0], [r_out_tr * ca0, y_tr - 0.14, r_out_tr * sa0], 0.018, 0.018, segs=4)
            eq_steel.add_cylinder_between([r_in_tr * ca0, y_tr + 0.14, r_in_tr * sa0], [r_out_tr * ca0, y_tr + 0.14, r_out_tr * sa0], 0.018, 0.018, segs=4)
            eq_steel.add_cylinder_between([r_out_tr * ca0, y_tr - 0.14, r_out_tr * sa0], [r_out_tr * ca0, y_tr + 0.14, r_out_tr * sa0], 0.018, 0.018, segs=4)
            eq_steel.add_cylinder_between([r_out_tr * ca0, y_tr - 0.14, r_out_tr * sa0], [r_out_tr * ca1, y_tr + 0.14, r_out_tr * sa1], 0.016, 0.016, segs=4)
            eq_steel.add_cylinder_between([r_in_tr * ca0, y_tr + 0.14, r_in_tr * sa0], [r_out_tr * ca1, y_tr + 0.14, r_out_tr * sa1], 0.016, 0.016, segs=4)
    for i in range(n_seg_tr):
        ang = i * 2 * math.pi / n_seg_tr
        ca, sa = math.cos(ang), math.sin(ang)
        eq_steel.add_cylinder_between([r_out_tr * ca, SPHERE_CY - 1.05, r_out_tr * sa],
                                      [r_out_tr * ca, SPHERE_CY + 1.05, r_out_tr * sa], 0.022, 0.022, segs=5)

    for i in range(16):
        ang = i * 2 * math.pi / 16
        ca, sa = math.cos(ang), math.sin(ang)
        # Angled cantilever arms from inner roller bogies to recessed rear carrier rails
        for yt, yr in ((y_track_top, y_rail_top), (y_track_bot, y_rail_bot)):
            p_in = np.array([(SPHERE_R + 0.08) * ca, yt, (SPHERE_R + 0.08) * sa])
            p_out = np.array([r_carrier * ca, yr, r_carrier * sa])
            eq_steel.add_cylinder_between(p_in, p_out, 0.040, 0.036, segs=6)
            # Twin-wheel guide roller bogie riding on ±11.5° track
            eq_steel.add_cylinder_between(
                np.array([(SPHERE_R + 0.08) * ca, yt - 0.075, (SPHERE_R + 0.08) * sa]),
                np.array([(SPHERE_R + 0.08) * ca, yt + 0.075, (SPHERE_R + 0.08) * sa]),
                0.085, 0.085, segs=10, cap=True
            )
            add_hex_bolt(eq_blt, np.array([r_carrier * ca, yr + 0.05, r_carrier * sa]), [0, 1, 0], radius=0.017, height=0.02)
            counts["bolts"] += 1

    # Place authentic Showa text around 360° circumference (~42.41 m)
    # Front 180°: 森永ミルクキャラメル (10 chars) + divider star
    # Back 180°:  森永チョコレート (8 chars) + divider star
    # Authentic 1953/1959 Showa lettering rhythm: tall 森永, diagonal stair-stepped ミルク, bold wide キャラメル & チョコレート
    layout_items = [
        # (char, advance_wt, glyph_w_wt, height_scale, y_offset_m, neon_builder)
        # 実物写真実測：BAND_R=6.85m, ミルクは階段状に水平重なり配置（幅を潰さず自然比率W/H≈0.82〜1.0を維持）
        ("森", 1.00, 1.00, 1.06,  0.00, eq_neon_r),
        ("永", 1.00, 1.00, 1.06,  0.00, eq_neon_r),
        ("ミ", 0.44, 0.56, 0.44,  0.72, eq_neon_r),
        ("ル", 0.44, 0.56, 0.44,  0.00, eq_neon_r),
        ("ク", 0.44, 0.56, 0.44, -0.72, eq_neon_r),
        ("キ", 1.02, 1.02, 1.04,  0.00, eq_neon_r),
        ("ャ", 0.84, 0.84, 0.86,  0.02, eq_neon_r),
        ("ラ", 0.96, 0.96, 1.04,  0.00, eq_neon_r),
        ("メ", 0.96, 0.96, 1.04,  0.00, eq_neon_r),
        ("ル", 0.96, 0.96, 1.04,  0.00, eq_neon_r),
        ("森", 1.00, 1.00, 1.06,  0.00, eq_neon_r),
        ("永", 1.00, 1.00, 1.06,  0.00, eq_neon_r),
        ("ミ", 0.44, 0.56, 0.44,  0.72, eq_neon_r),
        ("ル", 0.44, 0.56, 0.44,  0.00, eq_neon_r),
        ("ク", 0.44, 0.56, 0.44, -0.72, eq_neon_r),
        ("チ", 0.96, 0.96, 1.04,  0.00, eq_neon_r),
        ("ョ", 0.84, 0.84, 0.86,  0.02, eq_neon_r),
        ("コ", 0.94, 0.94, 1.04,  0.00, eq_neon_r),
        ("レ", 0.94, 0.94, 1.04,  0.00, eq_neon_r),
        ("ー", 0.78, 0.82, 0.92,  0.00, eq_neon_r),
        ("ト", 0.92, 0.92, 1.04,  0.00, eq_neon_r),
    ]
    total_w = sum(it[1] for it in layout_items)
    circ = 2 * math.pi * BAND_R
    slot_scale = (circ * 0.97) / total_w
    gap_rad = (circ * 0.03) / len(layout_items) / BAND_R

    cur_theta = math.pi * 0.96
    for ch, adv_wt, gw_wt, h_sc, y_off, nb in layout_items:
        char_w = gw_wt * slot_scale * 0.93
        char_h = LETTER_H * h_sc
        d_theta = (adv_wt * slot_scale) / BAND_R + gap_rad
        th_c = cur_theta - d_theta * 0.5
        if ch == "★":
            s_pts = make_star_2d(0.62)
            p_c = cyl_map(th_c, SPHERE_CY, BAND_R)
            n_c = np.array([math.cos(th_c), 0.0, math.sin(th_c)])
            R_s = basis_from_normal(n_c)
            pts_f = [p_c + R_s @ np.array([x, y, 0.0]) for x, y in s_pts]
            pts_n = [p_c + R_s @ np.array([x, y, 0.055]) for x, y in s_pts]
            eq_steel.add_tube_polyline(pts_f, 0.032, segs=6, closed=True)
            nb.add_tube_polyline(pts_n, 0.020, segs=6, closed=True)
        else:
            g = glyphs[ch]
            mirrored = {
                "shapes": [
                    {
                        "outer": [[-x, y] for x, y in reversed(sh["outer"])],
                        "holes": [[[-x, y] for x, y in reversed(h)] for h in sh["holes"]],
                    }
                    for sh in g["shapes"]
                ],
                "neon_loops": [[[-x, y] for x, y in reversed(lp)] for lp in g.get("neon_loops", [])],
            }
            st = add_curved_channel_letter(
                eq_box, eq_face, nb, eq_cer, eq_brs, eq_bt, eq_wr,
                mirrored, th_c, char_w, char_h, BAND_R, depth=0.22, y_offset=y_off
            )
            counts["insulators"] += st["insulators"]
            counts["boots"] += st["boots"]
            counts["neon_m"] += st["neon_m"]
            # Hidden rear mounting post + L-brackets directly behind character center
            ca_c, sa_c = math.cos(th_c), math.sin(th_c)
            eq_steel.add_cylinder_between([r_carrier * ca_c, y_rail_bot, r_carrier * sa_c],
                                          [r_carrier * ca_c, y_rail_top, r_carrier * sa_c], 0.028, 0.028, segs=6)
            for yr_b in (y_rail_bot, y_rail_top):
                eq_steel.add_cylinder_between([r_carrier * ca_c, yr_b, r_carrier * sa_c],
                                              [(BAND_R - 0.21) * ca_c, yr_b, (BAND_R - 0.21) * sa_c], 0.024, 0.024, segs=6)
        cur_theta -= d_theta


    # =========================================================================
    # 6. GINZA FUJIKOSHI BUILDING (銀座不二越ビル — 一次資料準拠・干渉解消＆Zファイティング根絶版)
    # ビル中心を (+2.0, -2.0) に配置し、地球儀・6本脚架台を晴海通り角寄りに載せ、右奥塔屋との干渉を完全解消
    # =========================================================================
    bw_wall = get_b("FujikoshiBuilding", "bldg_wall")
    bw_stone = get_b("FujikoshiBuilding", "bldg_stone")
    bw_roof = get_b("FujikoshiBuilding", "bldg_roof")
    bw_sash = get_b("FujikoshiBuilding", "bldg_sash")
    bw_wdark = get_b("FujikoshiBuilding", "bldg_win_dark")
    bw_wlit = get_b("FujikoshiBuilding", "bldg_win_lit")
    bw_spand = get_b("FujikoshiBuilding", "bldg_spandrel")
    bw_fascia = get_b("FujikoshiBuilding", "bldg_fascia")
    bw_sdark = get_b("FujikoshiBuilding", "bldg_sign_dark")
    bw_sneon = get_b("FujikoshiBuilding", "bldg_sign_neon")
    bw_walk = get_b("FujikoshiBuilding", "bldg_sidewalk")
    bw_steel = get_b("FujikoshiBuilding", "steel_dark")

    BX, BZ = 2.0, -2.0
    BLDG_W, BLDG_D, BLDG_H = 18.0, 17.6, 27.6
    # Core mass stops at y = -0.10 so waterproof roof slab (y = -0.10..-0.005) has zero coplanarity
    bw_wall.add_box([BX, -13.85, BZ], [BLDG_W, BLDG_H - 0.10, BLDG_D])
    bw_roof.add_box([BX, -0.052, BZ], [BLDG_W - 0.72, 0.095, BLDG_D - 0.72])
    # 1F dark granite plinth (y = -27.6..-24.0) & 1F white marble fascia (y = -24.0..-22.65)
    bw_stone.add_box([BX, -25.80, BZ], [BLDG_W + 0.16, 3.60, BLDG_D + 0.16])
    bw_fascia.add_box([BX, -23.325, BZ], [BLDG_W + 0.28, 1.35, BLDG_D + 0.28])
    bw_walk.add_box([BX, -BLDG_H - 0.25, BZ], [30.0, 0.50, 28.0])

    # Non-overlapping parapet walls (y = 0..1.10) + coping (y = 1.10..1.24) + drip cornice (y = -0.30..-0.14)
    par_t = 0.36
    bw_wall.add_box([BX, 0.55, BZ + BLDG_D * 0.5 - par_t * 0.5], [BLDG_W, 1.10, par_t])
    bw_wall.add_box([BX, 0.55, BZ - BLDG_D * 0.5 + par_t * 0.5], [BLDG_W, 1.10, par_t])
    bw_wall.add_box([BX + BLDG_W * 0.5 - par_t * 0.5, 0.55, BZ], [par_t, 1.10, BLDG_D - 2 * par_t - 0.02])
    bw_wall.add_box([BX - BLDG_W * 0.5 + par_t * 0.5, 0.55, BZ], [par_t, 1.10, BLDG_D - 2 * par_t - 0.02])
    bw_wall.add_box([BX, 1.17, BZ], [BLDG_W + 0.26, 0.14, BLDG_D + 0.26])
    bw_wall.add_box([BX, -0.22, BZ], [BLDG_W + 0.20, 0.16, BLDG_D + 0.20])

    # 3-bar tubular rooftop parapet safety guardrail
    rx_p, rz_p = BLDG_W * 0.5 - 0.18, BLDG_D * 0.5 - 0.18
    perim_corners = [(BX - rx_p, BZ + rz_p), (BX + rx_p, BZ + rz_p), (BX + rx_p, BZ - rz_p), (BX - rx_p, BZ - rz_p)]
    for yr_h in (1.46, 1.76, 2.06):
        for ci in range(4):
            c0, c1 = perim_corners[ci], perim_corners[(ci + 1) % 4]
            bw_steel.add_cylinder_between([c0[0], yr_h, c0[1]], [c1[0], yr_h, c1[1]], 0.022, 0.022, segs=5)
    for ci in range(4):
        c0, c1 = perim_corners[ci], perim_corners[(ci + 1) % 4]
        for k in range(11):
            u = k / 10.0
            px = c0[0] * (1 - u) + c1[0] * u
            pz = c0[1] * (1 - u) + c1[1] * u
            bw_steel.add_cylinder_between([px, 1.24, pz], [px, 2.08, pz], 0.022, 0.022, segs=5)

    # FRONT (+Z, Harumi-dori): 3-bay dark modernist curtain-wall glazing (cleanly offset layers)
    z0_f = BZ + BLDG_D * 0.5
    front_bay_x = [BX - 5.05, BX, BX + 5.05]
    front_bay_w = 4.50
    bw_spand.add_box([BX, -11.45, z0_f + 0.06], [15.4, 22.1, 0.06])
    for px_off in (-8.30, -2.52, 2.52, 8.30):
        pw = 1.40 if abs(px_off) > 5.0 else 0.52
        bw_wall.add_box([BX + px_off, -11.45, z0_f + 0.15], [pw, 22.1, 0.22])

    front_lit = {
        (0, 0), (0, 1), (0, 2), (1, 1), (2, 0), (2, 1),
        (3, 0), (3, 1), (3, 2), (4, 0), (4, 1), (4, 2),
        (5, 1), (5, 2), (6, 0),
    }
    for fl in range(7):
        yc = -20.95 + fl * 3.16
        wh = 2.24
        for bi, xc in enumerate(front_bay_x):
            wb = bw_wlit if (fl, bi) in front_lit else bw_wdark
            wb.add_box([xc, yc, z0_f + 0.14], [front_bay_w, wh, 0.04])
            for mx in (-front_bay_w * 0.5, -front_bay_w * 0.25, 0.0, front_bay_w * 0.25, front_bay_w * 0.5):
                bw_sash.add_box([xc + mx, yc, z0_f + 0.21], [0.055, wh, 0.06])
            for my in (-wh * 0.5, -wh * 0.22, wh * 0.24, wh * 0.5):
                bw_sash.add_box([xc, yc + my, z0_f + 0.21], [front_bay_w, 0.055, 0.06])

    # RIGHT (+X, Suzuran-dori): Solid tiled wall + 2 columns of recessed 6-pane ribbon windows
    x0_r = BX + BLDG_W * 0.5
    side_bay_z = [BZ + 3.05, BZ - 2.65]
    side_bay_w = 4.40
    side_lit = {
        (0, 0), (0, 1), (1, 0), (1, 1), (2, 1), (3, 0), (3, 1),
        (4, 0), (4, 1), (5, 0), (5, 1), (6, 1),
    }
    for fl in range(7):
        yc = -20.95 + fl * 3.16
        wh = 1.36
        for bi, zc in enumerate(side_bay_z):
            bw_sash.add_box([x0_r + 0.05, yc, zc], [0.06, wh + 0.14, side_bay_w + 0.14])
            bw_wall.add_box([x0_r + 0.14, yc - wh * 0.5 - 0.12, zc], [0.22, 0.10, side_bay_w + 0.24])
            wb = bw_wlit if (fl, bi) in side_lit else bw_wdark
            wb.add_box([x0_r + 0.12, yc, zc], [0.04, wh, side_bay_w])
            for k in range(1, 6):
                mz = -side_bay_w * 0.5 + side_bay_w * (k / 6.0)
                bw_sash.add_box([x0_r + 0.18, yc, zc + mz], [0.05, wh, 0.045])
            bw_sash.add_box([x0_r + 0.18, yc + 0.22, zc], [0.05, 0.045, side_bay_w])
        wb_st = bw_wlit if (fl % 2 == 0) else bw_wdark
        bw_sash.add_box([x0_r + 0.05, yc, BZ - 6.45], [0.06, 0.88, 0.88])
        wb_st.add_box([x0_r + 0.12, yc, BZ - 6.45], [0.04, 0.72, 0.72])

    # REAR (-Z) & LEFT (-X): Tiled masonry with recessed ribbon windows
    z0_b = BZ - BLDG_D * 0.5
    x0_l = BX - BLDG_W * 0.5
    for fl in range(7):
        yc = -20.95 + fl * 3.16
        wh = 1.45
        for bi in range(4):
            xc = BX - 6.15 + bi * 4.10
            bw_sash.add_box([xc, yc, z0_b - 0.05], [3.30, wh + 0.14, 0.06])
            wb = bw_wlit if ((fl + bi) % 3 == 0) else bw_wdark
            wb.add_box([xc, yc, z0_b - 0.12], [3.16, wh, 0.04])
        for bi, zc in enumerate(side_bay_z):
            bw_sash.add_box([x0_l - 0.05, yc, zc], [0.06, wh + 0.14, 4.40])
            wb = bw_wlit if ((fl + bi) % 2 == 0) else bw_wdark
            wb.add_box([x0_l - 0.12, yc, zc], [0.04, wh, 4.26])

    # 1F Storefront glazing & cantilevered entrance canopy (cleanly proud of 1F stone plinth at z0_f + 0.08)
    for xc in front_bay_x:
        bw_wlit.add_box([xc, -25.80, z0_f + 0.14], [4.20, 3.00, 0.04])
        bw_sash.add_box([xc, -25.80, z0_f + 0.20], [0.08, 3.00, 0.05])
    bw_stone.add_box([BX, -24.12, z0_f + 0.78], [12.8, 0.24, 1.40])

    # TWO-TIERED STEPPED ROOFTOP PENTHOUSE (rear-right: r_min = 8.49m, 100% clear of globe & rotating neon!)
    # Lower penthouse: x in [5.8, 10.6], z in [-8.4, -6.0], y in [0..5.2]
    bw_wall.add_box([8.20, 2.60, -7.20], [4.80, 5.20, 2.40])
    bw_wall.add_box([8.20, 5.29, -7.20], [5.08, 0.18, 2.68])
    bw_wdark.add_box([8.20, 4.05, -5.94], [3.60, 0.68, 0.08])
    bw_wdark.add_box([10.66, 4.05, -7.20], [0.08, 0.68, 0.95])
    # Upper elevator machine-room tower: x in [6.9, 10.5], z in [-10.5, -8.44], y in [0..6.8] (non-overlapping!)
    bw_stone.add_box([8.70, 3.40, -9.47], [3.60, 6.80, 2.06])
    bw_wall.add_box([8.70, 6.89, -9.47], [3.84, 0.18, 2.30])

    # EXTERIOR STEEL FIRE-ESCAPE STAIRCASE (rear-right +X edge)
    for fl in range(8):
        yf = -22.55 + fl * 3.16
        bw_steel.add_box([x0_r + 0.68, yf, BZ - 6.85], [1.30, 0.12, 2.30])
        bw_steel.add_cylinder_between([x0_r + 1.28, yf, BZ - 7.90], [x0_r + 1.28, yf + 1.05, BZ - 7.90], 0.025, 0.025, segs=5)
        bw_steel.add_cylinder_between([x0_r + 1.28, yf, BZ - 5.80], [x0_r + 1.28, yf + 1.05, BZ - 5.80], 0.025, 0.025, segs=5)
        bw_steel.add_cylinder_between([x0_r + 1.28, yf + 1.05, BZ - 7.90], [x0_r + 1.28, yf + 1.05, BZ - 5.80], 0.022, 0.022, segs=5)
        if fl < 7:
            bw_steel.add_cylinder_between([x0_r + 0.98, yf, BZ - 5.90], [x0_r + 0.98, yf + 3.16, BZ - 7.75], 0.045, 0.045, segs=5)
            bw_steel.add_cylinder_between([x0_r + 0.38, yf, BZ - 5.90], [x0_r + 0.38, yf + 3.16, BZ - 7.75], 0.045, 0.045, segs=5)

    # ICONIC CORNER ARCH-TOPPED VERTICAL SIGN (山一證券) + WHITE NEON BORDER
    sx_sign = x0_r + 0.22
    sz_sign = z0_f - 0.95
    bw_sdark.add_box([sx_sign, -10.45, sz_sign], [0.34, 23.6, 1.56])
    bw_sdark.add_cylinder_between([sx_sign - 0.17, 1.35, sz_sign], [sx_sign + 0.17, 1.35, sz_sign], 0.78, 0.78, segs=18, cap=True)
    bw_sneon.add_cylinder_between([sx_sign + 0.21, -22.2, sz_sign + 0.74], [sx_sign + 0.21, 1.35, sz_sign + 0.74], 0.032, 0.032, segs=6)
    bw_sneon.add_cylinder_between([sx_sign + 0.21, -22.2, sz_sign - 0.74], [sx_sign + 0.21, 1.35, sz_sign - 0.74], 0.032, 0.032, segs=6)
    for k in range(14):
        a0 = math.pi * (k / 14.0)
        a1 = math.pi * ((k + 1) / 14.0)
        bw_sneon.add_cylinder_between(
            [sx_sign + 0.21, 1.35 + 0.74 * math.sin(a0), sz_sign + 0.74 * math.cos(a0)],
            [sx_sign + 0.21, 1.35 + 0.74 * math.sin(a1), sz_sign + 0.74 * math.cos(a1)],
            0.032, 0.032, segs=6
        )


    return nodes, materials, counts


def export_glb(nodes, materials, out_path):
    """Write a spec-compliant binary glTF 2.0 (.glb) with PBR materials & Y-rotation animation."""
    mat_names = list(materials.keys())
    mat_idx_map = {name: i for i, name in enumerate(mat_names)}

    gltf_materials = []
    for name in mat_names:
        m = materials[name]
        mat_obj = {
            "name": name,
            "pbrMetallicRoughness": {
                "baseColorFactor": m["baseColor"],
                "metallicFactor": m["metallic"],
                "roughnessFactor": m["roughness"],
            },
            "doubleSided": True,
        }
        if any(c > 0.0 for c in m["emissive"]):
            mat_obj["emissiveFactor"] = m["emissive"]
        gltf_materials.append(mat_obj)

    bin_chunks = []
    buffer_views = []
    accessors = []

    def append_bytes(raw_bytes, target=None):
        # 4-byte align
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

    gltf_meshes = []
    gltf_nodes = []
    eq_node_index = None
    total_tris = 0
    total_verts = 0

    for node_name, mat_dict in nodes.items():
        primitives = []
        for mat_name, builder in mat_dict.items():
            res = builder.finalize()
            if res is None:
                continue
            pos, nrm, idx = res
            total_verts += len(pos)
            total_tris += len(idx) // 3

            bv_pos = append_bytes(pos.tobytes(), target=34962)
            acc_pos = len(accessors)
            accessors.append({
                "bufferView": bv_pos,
                "componentType": 5126,
                "count": len(pos),
                "type": "VEC3",
                "min": pos.min(axis=0).tolist(),
                "max": pos.max(axis=0).tolist(),
            })

            bv_nrm = append_bytes(nrm.tobytes(), target=34962)
            acc_nrm = len(accessors)
            accessors.append({
                "bufferView": bv_nrm,
                "componentType": 5126,
                "count": len(nrm),
                "type": "VEC3",
            })

            bv_idx = append_bytes(idx.tobytes(), target=34963)
            acc_idx = len(accessors)
            accessors.append({
                "bufferView": bv_idx,
                "componentType": 5125,
                "count": len(idx),
                "type": "SCALAR",
            })

            primitives.append({
                "attributes": {"POSITION": acc_pos, "NORMAL": acc_nrm},
                "indices": acc_idx,
                "material": mat_idx_map[mat_name],
            })

        mesh_idx = len(gltf_meshes)
        gltf_meshes.append({"name": node_name + "_Mesh", "primitives": primitives})
        node_idx = len(gltf_nodes)
        gltf_nodes.append({"name": node_name, "mesh": mesh_idx})
        if node_name == "EquatorialRotatingBand":
            eq_node_index = node_idx

    # Add glTF 2.0 360-degree rotation animation (24-second full revolution) on EquatorialRotatingBand
    animations = []
    if eq_node_index is not None:
        n_kf = 9
        times = np.linspace(0.0, 24.0, n_kf, dtype=np.float32)
        quats = []
        for t in times:
            ang = -2.0 * math.pi * (t / 24.0)
            quats.append([0.0, math.sin(ang * 0.5), 0.0, math.cos(ang * 0.5)])
        quats = np.array(quats, dtype=np.float32)

        bv_t = append_bytes(times.tobytes())
        acc_t = len(accessors)
        accessors.append({
            "bufferView": bv_t,
            "componentType": 5126,
            "count": n_kf,
            "type": "SCALAR",
            "min": [float(times.min())],
            "max": [float(times.max())],
        })
        bv_q = append_bytes(quats.tobytes())
        acc_q = len(accessors)
        accessors.append({
            "bufferView": bv_q,
            "componentType": 5126,
            "count": n_kf,
            "type": "VEC4",
        })
        animations.append({
            "name": "EquatorialBandRotation",
            "channels": [{"sampler": 0, "target": {"node": eq_node_index, "path": "rotation"}}],
            "samplers": [{"input": acc_t, "interpolation": "LINEAR", "output": acc_q}],
        })

    bin_data = b"".join(bin_chunks)
    pad_bin = (4 - (len(bin_data) % 4)) % 4
    if pad_bin:
        bin_data += b"\x00" * pad_bin

    gltf = {
        "asset": {
            "version": "2.0",
            "generator": "Morinaga Ginza Globe Neon 1953 Procedural Builder",
        },
        "scene": 0,
        "scenes": [{"name": "MorinagaGinzaGlobeNeon1953", "nodes": list(range(len(gltf_nodes)))}],
        "nodes": gltf_nodes,
        "meshes": gltf_meshes,
        "materials": gltf_materials,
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


def render_verification_preview(nodes, materials, png_path):
    """Render 3 orthographic/perspective verification views with matplotlib for geometry QA."""
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    fig, axes = plt.subplots(1, 3, figsize=(15, 5.5), facecolor="#0a0d16")
    views = [
        ("Front Elevation (+Z: 森永ミルクキャラメル)", 0.0, 8.0),
        ("Rear Elevation (-Z: 森永チョコレート)", 180.0, 8.0),
        ("3/4 Upward (Ginza 4-chome Angle)", 38.0, 18.0),
    ]
    # Sample vertices by material for fast crisp silhouette & color verification
    samples = []
    for node_name, mat_dict in nodes.items():
        for mat_name, builder in mat_dict.items():
            res = builder.finalize()
            if res is None:
                continue
            pos = res[0]
            stride = max(1, len(pos) // 18000)
            p_sub = pos[::stride]
            m = materials[mat_name]
            is_neon = any(c > 0.3 for c in m["emissive"])
            col = m["emissive"] if is_neon else m["baseColor"][:3]
            samples.append((p_sub, col, 1.4 if is_neon else 0.5, 0.9 if is_neon else 0.45))

    for ax, (title, az_deg, el_deg) in zip(axes, views):
        ax.set_facecolor("#0a0d16")
        az = math.radians(az_deg)
        el = math.radians(el_deg)
        ca, sa = math.cos(az), math.sin(az)
        ce, se = math.cos(el), math.sin(el)
        for p_sub, col, sz, al in samples:
            x = p_sub[:, 0] * ca + p_sub[:, 2] * sa
            z = -p_sub[:, 0] * sa + p_sub[:, 2] * ca
            y = p_sub[:, 1] * ce - z * se
            ax.scatter(x, y, s=sz, c=[col], alpha=al, linewidths=0)
        ax.set_aspect("equal")
        ax.set_xlim(-8.5, 8.5)
        ax.set_ylim(-0.5, 20.5)
        ax.set_title(title, color="#f0f4ff", fontsize=10, pad=8)
        ax.tick_params(colors="#64748b", labelsize=8)
        for sp in ax.spines.values():
            sp.set_color("#1e293b")
        ax.grid(True, color="#1e293b", linestyle="--", linewidth=0.5, alpha=0.5)

    plt.tight_layout()
    plt.savefig(png_path, dpi=150, facecolor="#0a0d16")
    plt.close(fig)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(
        description="Build the 1953 Ginza Morinaga Globe Neon + Fujikoshi Building binary glTF 2.0 (.glb)."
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
        default=REPO_ROOT / "dist" / "morinaga_ginza_globe_neon_1953.glb",
        help="Output .glb path (default: dist/morinaga_ginza_globe_neon_1953.glb)",
    )
    parser.add_argument(
        "--preview",
        type=Path,
        default=None,
        help="Optional PNG preview path (requires matplotlib)",
    )
    args = parser.parse_args()

    GLYPH_JSON_PATH = args.glyphs.resolve()
    args.out.parent.mkdir(parents=True, exist_ok=True)

    nodes, materials, counts = build_scene()
    export_glb(nodes, materials, str(args.out))
    if args.preview:
        args.preview.parent.mkdir(parents=True, exist_ok=True)
        render_preview(nodes, str(args.preview))
