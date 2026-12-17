#!/usr/bin/env python3
"""The small 3D models effects are drawn on (round 1424): balls, rings, arcs, discs.

Some effect pieces don't draw flat pictures: each particle is one of these models, wrapped in the piece's texture.
They sit in the effect file's G3PR section: a list of ids (G3NT), then a Switch model package (FRES, version 0.9)
whose models are in the same order. An emitter names its model by id (u32 at +0x8C8 of its data; +0x8C4 is 0x1B
when it uses one, 0x13 when it doesn't).

  models(b) -> {id: (positions Nx3, uvs Nx2, triangles Mx3, vertex colors Nx4)}
"""
import struct

import numpy as np

FORMATS = {0x1805: ("<f4", 3), 0x1201: ("<u2", 2), 0x1205: ("<f2", 2), 0x1202: ("<i2", 2), 0x0B01: ("u1", 4),
           0x0901: ("u1", 2)}  # 0x0901 (two 8-bit numbers): the star and band shapes' texture spots (round 1427)


def uses_model(b, emitter_data):
    """The model id an emitter's particles are drawn on, or None."""
    if struct.unpack_from("<I", b, emitter_data + 0x8C4)[0] & 0x08 == 0:
        return None
    return struct.unpack_from("<I", b, emitter_data + 0x8C8)[0]


def models(b):
    g = b.find(b"G3PR", b.find(b"VFXB"))
    if g < 0:
        return {}
    ids, q = [], g + 0x40
    while True:
        tid, nxt, _n = struct.unpack_from("<QII", b, q)
        ids.append(tid & 0xFFFFFFFF)
        if nxt == 0:
            break
        q += nxt
    F = b.find(b"FRES    ", g)
    u64 = lambda o: struct.unpack_from("<Q", b, F + o)[0]  # noqa: E731
    count = struct.unpack_from("<H", b, F + 0xDC)[0]
    data = F + struct.unpack_from("<Q", b, F + u64(0xB0) + 8)[0]  # the buffers' start
    out = {}
    for k in range(min(count, len(ids))):
        m = u64(0x28) + 0x78 * k
        vtx = u64(m + 0x20)
        n_attr = b[F + vtx + 0x4C]
        n_vert = struct.unpack_from("<I", b, F + vtx + 0x50)[0]
        base = data + struct.unpack_from("<I", b, F + vtx + 0x48)[0]
        stride = struct.unpack_from("<I", b, F + u64(vtx + 0x38))[0]
        raw = np.frombuffer(b, np.uint8, n_vert * stride, base).reshape(n_vert, stride)
        pos = uv = col = None
        for a in range(n_attr):
            name_at, fmt, off, _buf = struct.unpack_from("<QIHH", b, F + u64(vtx + 0x8) + 0x10 * a)
            name = b[F + name_at + 2:F + name_at + 2 + struct.unpack_from("<H", b, F + name_at)[0]]
            if fmt not in FORMATS or name not in (b"_p0", b"_u0", b"_c0"):
                continue
            dt, n = FORMATS[fmt]
            size = np.dtype(dt).itemsize * n
            vals = raw[:, off:off + size].copy().view(dt).reshape(n_vert, n).astype(np.float32)
            if dt == "u1":
                vals /= 255
            elif dt == "<u2":
                vals /= 65535
            elif dt == "<i2":
                vals /= 32767
            if name == b"_c0":
                col = vals
            elif name == b"_p0":
                pos = vals
            else:
                uv = vals
        shp = u64(m + 0x28)
        mesh = u64(shp + 0x18)
        face_at, prim, ifmt, n_idx = struct.unpack_from("<IIII", b, F + mesh + 0x20)
        ib = data + face_at
        idx = np.frombuffer(b, "<u2" if ifmt == 1 else "<u4", n_idx, ib).astype(np.int64)
        if pos is None or prim != 3:
            continue
        out[ids[k]] = (pos, uv if uv is not None else np.zeros((n_vert, 2), np.float32), idx[: n_idx - n_idx % 3].reshape(-1, 3),
                       col if col is not None else np.ones((n_vert, 4), np.float32))
    return out


def rot3(rx, ry, rz):
    """Turned by x, then y, then z (radians), for row vectors."""
    out = np.eye(3)
    for a, (j, k) in zip((rx, ry, rz), [(1, 2), (2, 0), (0, 1)]):
        c, s = np.cos(a), np.sin(a)
        m = np.eye(3)
        m[j, j], m[j, k], m[k, j], m[k, k] = c, s, -s, c
        out = out @ m
    return out


def draw(layer, add, mesh, colored, uv_scale, to_screen, uv_shift=(0.0, 0.0), wrap=1):
    """Paint `mesh` (positions already placed, Nx3 in model units) into `layer` (HxWx4 premultiplied floats).
    `colored`: the piece's texture with its colors (premultiplied RGBA floats); `to_screen(p)` -> Nx2 pixels and depth.
    Triangles far to near; `add`: added light instead of drawn over."""
    pos, uv, tris, col = mesh
    xy, depth = to_screen(pos)
    uvs = uv * np.asarray(uv_scale, np.float32) + np.asarray(uv_shift, np.float32)
    th, tw = colored.shape[:2]
    H, W = layer.shape[:2]
    order = np.argsort(-depth[tris].mean(axis=1)) if not add else range(len(tris))
    for t in order:
        a, b, c = tris[t]
        p = xy[[a, b, c]]
        x0, y0 = np.floor(p.min(0)).astype(int)
        x1, y1 = np.ceil(p.max(0)).astype(int) + 1
        x0, y0, x1, y1 = max(0, x0), max(0, y0), min(W, x1), min(H, y1)
        if x1 <= x0 or y1 <= y0:
            continue
        gx, gy = np.meshgrid(np.arange(x0, x1) + 0.5, np.arange(y0, y1) + 0.5)
        d = (p[1, 1] - p[2, 1]) * (p[0, 0] - p[2, 0]) + (p[2, 0] - p[1, 0]) * (p[0, 1] - p[2, 1])
        if abs(d) < 1e-9:
            continue
        l0 = ((p[1, 1] - p[2, 1]) * (gx - p[2, 0]) + (p[2, 0] - p[1, 0]) * (gy - p[2, 1])) / d
        l1 = ((p[2, 1] - p[0, 1]) * (gx - p[2, 0]) + (p[0, 0] - p[2, 0]) * (gy - p[2, 1])) / d
        l2 = 1 - l0 - l1
        inside = (l0 >= 0) & (l1 >= 0) & (l2 >= 0)
        if not inside.any():
            continue
        u = l0 * uvs[a, 0] + l1 * uvs[b, 0] + l2 * uvs[c, 0]
        v = l0 * uvs[a, 1] + l1 * uvs[b, 1] + l2 * uvs[c, 1]
        if wrap == 2:  # clamp: nothing past the picture's edge
            inside &= (u >= 0) & (u <= 1) & (v >= 0) & (v <= 1)
        elif wrap == 0:  # mirror
            u, v = 1 - np.abs(u % 2 - 1), 1 - np.abs(v % 2 - 1)
        else:
            u, v = u % 1.0, v % 1.0
        px = colored[np.clip((v * th).astype(int), 0, th - 1), np.clip((u * tw).astype(int), 0, tw - 1)]
        vc = l0[..., None] * col[a] + l1[..., None] * col[b] + l2[..., None] * col[c]  # the model's own color and fade
        px = px * np.concatenate([vc[..., :3] * vc[..., 3:4], vc[..., 3:4]], -1) * inside[..., None]
        dst = layer[y0:y1, x0:x1]
        if add:
            dst[..., :3] += px[..., :3]
            dst[..., 3] = np.maximum(dst[..., 3], px[..., 3])
        else:
            dst[..., :3] = px[..., :3] + dst[..., :3] * (1 - px[..., 3:4])
            dst[..., 3] = px[..., 3] + dst[..., 3] * (1 - px[..., 3])
