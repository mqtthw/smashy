#!/usr/bin/env python3
"""Ultimate's move scripts: which effects a move plays, on which frame, on which bone (round 1423).

Usage (Python 3.13):
  python tools/ultimate-files/scripts.py <lua2cpp_<fighter>.nro> <ef_<fighter>.eff> <ef_common.eff> <model.nusktb> <script>...
    e.g. ... effect_attacks4 effect_attackhi4 effect_attacklw4     prints each script's timeline as JSON

Matthew: "the smash attacks should include their effects such as pikachus f smash because the effects can be critical
visual cues". Ultimate's move scripts (ACMD) are compiled into each fighter's module, prebuilt:/nro/release/
lua2cpp_<fighter>.nro (arc.py pulls it out; it stays in the work folder). A script is registered under the hash of its
name (sv_set_function_hash(agent, function, hash40("effect_attacks4"))); its body is straight-line code that builds
each call's arguments as lib::L2CValue (a number, or a hash40 for names), pushes them on the Lua stack and calls
app::sv_animcmd::<command>: frame(n) waits for frame n, EFFECT/EFFECT_FOLLOW(name, bone, x, y, z, rot x, y, z, scale,
...) starts an effect, EFFECT_OFF_KIND(name, ...) stops one, LAST_EFFECT_SET_RATE/ALPHA/COLOR change the last one.
Some calls go through small shared helpers that end by jumping to the command; those are followed.

The module's imports (its PLT, through the dynamic symbol table) name the game's functions. Names in the code are
hash40 values (length << 32 | crc32), so they're matched against the effect names in the fighter's and the common
effect files (their EFFN tables) and the fighter's bone names. This reads the code as a straight line: branches the
script takes only in some cases (is_excute, a costume) are read as if taken, so a few calls may be listed that the
game skips. Numbers it can't follow (computed at run time, e.g. get_value_float) come out as null.
"""
import json
import os
import re
import struct
import sys
import zlib


def hash40(s):
    return (len(s) << 32) | zlib.crc32(s.encode())


def sx(v, bits):
    return v - (1 << bits) if v & (1 << (bits - 1)) else v


def load(path):
    """The module's bytes (laid out as in memory) and its PLT stubs' addresses -> imported symbol names."""
    b = open(path, "rb").read()
    mod = struct.unpack_from("<I", b, 4)[0]
    assert b[mod:mod + 4] == b"MOD0"
    o = mod + struct.unpack_from("<i", b, mod + 4)[0]
    d = {}
    while True:
        tag, val = struct.unpack_from("<qQ", b, o)
        o += 16
        if tag == 0:
            break
        d[tag] = val
    symtab, strtab = d[6], d[5]

    def name(i):
        st = struct.unpack_from("<I", b, symtab + i * 24)[0]
        return b[strtab + st:b.index(b"\0", strtab + st)].decode()

    got = {}
    for k in range(d.get(2, 0) // 24):
        off, info, _ = struct.unpack_from("<QQq", b, d[23] + k * 24)
        got[off] = name(info >> 32)
    plt = {}
    for a in range(0, len(b) - 8, 4):  # adrp x16, page; ldr x17, [x16, #off]
        w, w2 = struct.unpack_from("<II", b, a)
        if (w & 0x9F00001F) == 0x90000010 and (w2 & 0xFFC003FF) == 0xF9400211:
            page = (a & ~0xFFF) + (sx((((w >> 5) & 0x7FFFF) << 2) | ((w >> 29) & 3), 21) << 12)
            g = page + ((w2 >> 10) & 0xFFF) * 8
            if g in got:
                plt[a] = got[g]
    return b, plt


def vfp(i8):
    bits = (((i8 >> 7) & 1) << 31) | ((((i8 >> 6) & 1) ^ 1) << 30) | ((0x1F if (i8 >> 6) & 1 else 0) << 25) | ((i8 & 0x3F) << 19)
    return struct.unpack("<f", struct.pack("<I", bits))[0]


def bitmask(sf, n, immr, imms):
    length = ((n << 6) | (~imms & 0x3F)).bit_length() - 1
    esize = 1 << length
    s, r = imms & (esize - 1), immr & (esize - 1)
    e = (1 << (s + 1)) - 1
    e = ((e >> r) | (e << (esize - r))) & ((1 << esize) - 1)
    v = 0
    for i in range(0, 64 if sf else 32, esize):
        v |= e << i
    return v


# Round 1520: a fighter's objects can register scripts under the same names as the fighter's own moves, in the same
# module. Steve's fire and lava (lua2cpp_pickel.nro) do: his own game_attackhi4 and effect_attacklw4 are registered
# first, the fire's and the lava's after (the lava's game_attacklw4 comes before his own, which is empty). For these
# modules the first registration is kept; elsewhere the last, as before.
FIRST_WINS = ("lua2cpp_pickel.nro",)


class Module:
    def __init__(self, path, names):
        self.first_wins = os.path.basename(path) in FIRST_WINS
        self.b, self.plt = load(path)
        self.names = {hash40(n): n for n in names}
        self.text_end = min(self.plt) if self.plt else len(self.b)

    def w(self, a):
        return struct.unpack_from("<I", self.b, a)[0]

    def target(self, a):
        return a + sx(self.w(a) & 0x3FFFFFF, 26) * 4

    def scripts(self, wanted):
        """Each wanted script name -> its body's address (the registered function wraps it: its first call into the
        module is the body)."""
        want = {hash40(n): n for n in wanted}
        setter = {a for a, n in self.plt.items() if "sv_set_function_hash" in n}
        found = {}
        for a in range(0, self.text_end, 4):
            if (self.w(a) & 0xFC000000) != 0x94000000 or self.target(a) not in setter:
                continue
            x = {}
            for c in range(a - 48, a, 4):
                ww = self.w(c)
                if (ww & 0x7F800000) == 0x52800000:
                    x[ww & 31] = ((ww >> 5) & 0xFFFF) << (((ww >> 21) & 3) * 16)
                elif (ww & 0x7F800000) == 0x72800000 and isinstance(x.get(ww & 31), int):
                    sh = ((ww >> 21) & 3) * 16
                    x[ww & 31] = (x[ww & 31] & ~(0xFFFF << sh)) | (((ww >> 5) & 0xFFFF) << sh)
                elif (ww & 0x9F000000) == 0x90000000:
                    x[ww & 31] = (c & ~0xFFF) + (sx((((ww >> 5) & 0x7FFFF) << 2) | ((ww >> 29) & 3), 21) << 12)
                elif (ww & 0xFF800000) == 0x91000000 and isinstance(x.get((ww >> 5) & 31), int):
                    x[ww & 31] = x[(ww >> 5) & 31] + ((ww >> 10) & 0xFFF)
            if x.get(2) in want and isinstance(x.get(1), int):
                f = x[1]
                body = next((self.target(c) for c in range(f, f + 0x60, 4)
                             if (self.w(c) & 0xFC000000) == 0x94000000 and self.target(c) not in self.plt), f)
                if not (self.first_wins and want[x[2]] in found):
                    found[want[x[2]]] = body
        return found

    def helper(self, t):
        """A short helper that ends by jumping to a command: that command's name, else None. Round 1492: or one whose
        first call into the game is sv_module_access::effect (how the trail commands, AFTER_IMAGE4_ON_arg29 etc., are
        built: the command's number, then its arguments, on the Lua stack): "module"."""
        for i in range(400):
            a = t + i * 4
            ww = self.w(a)
            if ww == 0xD65F03C0:
                return None
            if (ww & 0xFC000000) == 0x14000000:
                n = self.plt.get(self.target(a), "")
                return n if "sv_animcmd" in n else None
            if (ww & 0xFC000000) == 0x94000000:
                n = self.plt.get(self.target(a), "")
                if "sv_module_access6effect" in n:
                    return "module"
                if "sv_animcmd" in n or "sv_module_access" in n:
                    return None
        return None

    def run(self, start, x=None, f=None, mem=None, vals=None, depth=0, limit=40000, once=False, take=()):
        """The commands the code from `start` calls, in order: (name, [arguments]) and ("frame", [n]). Conditional jumps
        fall through, except those at the addresses in `take` (round 1521: Steve's forward smash picks its numbers by
        his sword's material with such jumps), which jump."""
        x = dict(x or {31: ("sp", 0)})
        f = dict(f or {})
        mem = {} if mem is None else mem
        vals = {} if vals is None else vals
        stack, out = [], []
        a = start

        def reg(r, zr=False):
            return (0 if zr else x.get(31)) if r == 31 else x.get(r)

        def addr(v, imm):
            if isinstance(v, tuple):
                return (v[0], v[1] + imm)
            return v + imm if isinstance(v, int) else None

        def cmd(name, args):
            short = re.sub(r".*sv_animcmd\d+([A-Za-z_0-9]+?)EP9lua_State.*", r"\1", name)
            out.append((short, args))

        for _ in range(limit):
            w = self.w(a)
            sf = w >> 31
            rd, rn = w & 31, (w >> 5) & 31
            if w == 0xD65F03C0:
                break
            if (w & 0x7F800000) == 0x52800000:  # movz
                x[rd] = ((w >> 5) & 0xFFFF) << (((w >> 21) & 3) * 16)
            elif (w & 0x7F800000) == 0x72800000:  # movk
                if isinstance(x.get(rd), int):
                    sh = ((w >> 21) & 3) * 16
                    x[rd] = (x[rd] & ~(0xFFFF << sh)) | (((w >> 5) & 0xFFFF) << sh)
            elif (w & 0x7F800000) == 0x12800000:  # movn
                x[rd] = ~(((w >> 5) & 0xFFFF) << (((w >> 21) & 3) * 16)) & (0xFFFFFFFFFFFFFFFF if sf else 0xFFFFFFFF)
            elif (w & 0x7F8003E0) == 0x320003E0:  # orr rd, zr, #pattern
                x[rd] = bitmask(sf, (w >> 22) & 1, (w >> 16) & 0x3F, (w >> 10) & 0x3F)
            elif (w & 0x9F000000) == 0x90000000:  # adrp
                x[rd] = (a & ~0xFFF) + (sx((((w >> 5) & 0x7FFFF) << 2) | ((w >> 29) & 3), 21) << 12)
            elif (w & 0x3F000000) == 0x11000000:  # add/sub immediate (sp included)
                imm = ((w >> 10) & 0xFFF) << (12 if (w >> 22) & 1 else 0)
                x[rd] = addr(reg(rn), -imm if (w >> 30) & 1 else imm)
            elif (w & 0x7FE0FFE0) == 0x2A0003E0:  # mov reg
                x[rd] = reg((w >> 16) & 31, zr=True)
            elif (w & 0xFFE01FE0) == 0x1E201000:  # fmov s, #imm
                f[rd] = vfp((w >> 13) & 0xFF)
            elif (w & 0xFFFFFC00) == 0x1E270000:  # fmov s, w
                v = reg(rn, zr=True)
                f[rd] = struct.unpack("<f", struct.pack("<I", v & 0xFFFFFFFF))[0] if isinstance(v, int) else None
            elif (w & 0xFFE0FC00) == 0x1E204000:  # fmov s, s
                f[rd] = f.get(rn)
            elif (w & 0xBFE0FC00) == 0x0EA01C00 and (w >> 16) & 31 == rn:  # mov v, v (orr; round 1492: a number kept in s8-s15 across calls)
                f[rd] = f.get(rn)
            elif (w & 0xFFC00000) == 0xBD400000:  # ldr s, [x, #imm]
                p = addr(reg(rn), ((w >> 10) & 0xFFF) * 4)
                f[rd] = struct.unpack_from("<f", self.b, p)[0] if isinstance(p, int) and p < len(self.b) else None
            elif (w & 0xFF000000) == 0x1C000000:  # ldr s, literal
                f[rd] = struct.unpack_from("<f", self.b, a + sx((w >> 5) & 0x7FFFF, 19) * 4)[0]
            elif (w & 0xFFC00000) == 0xF9000000:  # str x, [x, #imm]
                p = addr(reg(rn), ((w >> 10) & 0xFFF) * 8)
                if p is not None:
                    mem[p] = reg(rd, zr=True)
            elif (w & 0xFFC00000) == 0xF9400000:  # ldr x, [x, #imm]
                p = addr(reg(rn), ((w >> 10) & 0xFFF) * 8)
                x[rd] = mem.get(p) if isinstance(p, tuple) else None
            elif (w & 0xFE400000) in (0xA8000000, 0xA9000000):  # stp x, x (post-index, offset, pre-index)
                kind = (w >> 23) & 3  # 1 post, 2 offset, 3 pre
                imm = sx((w >> 15) & 0x7F, 7) * 8
                base = reg(rn)
                p = base if kind == 1 else addr(base, imm)
                if p is not None:
                    mem[p] = reg(rd, zr=True)
                    mem[addr(p, 8)] = reg((w >> 10) & 31, zr=True)
                if kind != 2:
                    x[rn] = addr(base, imm)
            elif (w & 0xFE400000) in (0xA8400000, 0xA9400000):  # ldp x, x (post-index, offset, pre-index)
                kind = (w >> 23) & 3
                imm = sx((w >> 15) & 0x7F, 7) * 8
                base = reg(rn)
                p = base if kind == 1 else addr(base, imm)
                x[rd] = mem.get(p) if isinstance(p, tuple) else None
                x[(w >> 10) & 31] = mem.get(addr(p, 8)) if isinstance(p, tuple) else None
                if kind != 2:
                    x[rn] = addr(base, imm)
            elif a in take and ((w & 0xFF000010) == 0x54000000 or (w & 0x7E000000) in (0x34000000, 0x36000000)):
                # b.cond, cbz/cbnz, tbz/tbnz: jump (round 1521)
                imm = sx((w >> 5) & 0x7FFFF, 19) if (w & 0x7E000000) != 0x36000000 else sx((w >> 5) & 0x3FFF, 14)
                a += imm * 4
                continue
            elif (w & 0xFC000000) in (0x94000000, 0x14000000):  # bl, b
                t = self.target(a)
                name = self.plt.get(t)
                if (w & 0xFC000000) == 0x14000000:
                    if name and "sv_animcmd" in name:
                        cmd(name, list(stack))
                        break
                    if not name:
                        a = t  # a jump inside the script: follow it
                        continue
                if name is None:
                    h = self.helper(t) if depth < 2 else None
                    if h:
                        out += self.run(t, x, f, mem, vals, depth + 1, 600, once=h == "module")
                elif "L2CValueC1Ef" in name:
                    vals[x.get(0)] = round(f[0], 4) if f.get(0) is not None else None
                elif "L2CValueC1EN3phx6Hash40" in name:
                    v = x.get(1)
                    vals[x.get(0)] = self.names.get(v, hex(v)) if isinstance(v, int) else None
                elif re.search(r"L2CValueC1E[ijlm]$", name):
                    v = x.get(1)
                    vals[x.get(0)] = sx(v & 0xFFFFFFFF, 32) if isinstance(v, int) else None
                elif "L2CValueC1Eb" in name:
                    v = x.get(1)
                    vals[x.get(0)] = bool(v & 1) if isinstance(v, int) else None
                elif "clear_lua_stack" in name:
                    stack = []
                elif "push_lua_stack" in name:
                    stack.append(vals.get(x.get(1)))
                elif "as_number" in name:
                    v = vals.get(x.get(0))
                    f[0] = v if isinstance(v, (int, float)) and not isinstance(v, bool) else None
                    a += 4
                    continue
                elif "sv_module_access6effect" in name:  # round 1492: ["MODULE_EFFECT", command number, arguments...]
                    out.append(("MODULE_EFFECT", list(stack)))
                    if once:
                        break
                elif "sv_animcmd" in name:
                    if re.search(r"sv_animcmd\d+(frame|wait)E", name):
                        out.append((re.search(r"(frame|wait)E", name).group(1), [f.get(0)]))
                    elif "is_excute" not in name:
                        cmd(name, list(stack))
                for r in range(19):
                    x.pop(r, None)
                for r in range(8):
                    f.pop(r, None)
            a += 4
        return out


def timeline(calls):
    """The calls as frames: [{"frame": n, "do": [[command, args...], ...]}, ...] (frame 1 until the first wait)."""
    out, now = [], {"frame": 1, "do": []}
    for name, args in calls:
        if name == "frame":
            if now["do"]:
                out.append(now)
            now = {"frame": args[0], "do": []}
        elif name == "wait":
            if now["do"]:
                out.append(now)
            now = {"frame": (now["frame"] or 0) + (args[0] or 0), "do": []}
        else:
            now["do"].append([name] + args)
    if now["do"]:
        out.append(now)
    return out


# Round 1521: Steve's craft tools. His forward smash's scripts (game_attacks4, effect_attacks4) test which material his
# sword is with WorkModule::get_int64 (work id 62112) == a number, and pick numbers, speed and effects by the answer.
# Which number is which material: the effect script's answer names it (each test leads to pickel_atks4_slash_<material>;
# wood is the last, untested case there), and the game script's tests use the same numbers (wood's, 19736, is the
# last one there; no tool at all is the punch).
STEVE_MATERIALS = {19756: "diamond", 19752: "gold", 19744: "iron", 19740: "stone", 19736: "wood"}


def material_jumps(mod, body, material, ids=STEVE_MATERIALS):
    """The conditional jumps in a script that, for a sword of `material` (None: no tool, Steve's punch), the game takes:
    every material test (a tbz after L2CValue == a number in `ids`) asking about another material. A test falls through
    when it's true (tbz jumps on false). Pass it to Module.run as take."""
    take, a = set(), body
    while a < body + 0x8000:
        w = mod.w(a)
        if w == 0xD65F03C0:  # ret: the script's end
            break
        if (w & 0x7E000000) == 0x36000000:
            k = None
            for b in range(a - 0x60, a, 4):
                v = mod.w(b)
                if (v & 0xFFE0001F) == 0x52800008:  # movz w8, #k
                    k = (v >> 5) & 0xFFFF
            if k in ids and ids[k] != material:
                take.add(a)
        a += 4
    return take


def effect_names(path):
    b = open(path, "rb").read(0x80000)
    return {m.decode().lower() for m in re.findall(rb"[A-Z][A-Z0-9_]{3,}", b[:b.find(b"VFXB")])}


def main():
    nro, eff, common, skel, *wanted = sys.argv[1:]
    import ssbh_data_py as s
    names = effect_names(eff) | effect_names(common) | {"top"}
    names |= {b.name.lower() for b in s.skel_data.read_skel(skel).bones}
    m = Module(nro, names)
    bodies = m.scripts(wanted)
    print(json.dumps({n: timeline(m.run(bodies[n])) if n in bodies else None for n in wanted}))


if __name__ == "__main__":
    main()
