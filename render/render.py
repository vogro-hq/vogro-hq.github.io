"""Render KRAS ribbons in a fixed camera. Run in the directory created by prepare.py."""

import sys
from pathlib import Path
from time import monotonic

import numpy as np
from pymol import cmd

data = np.load("motion.npz")
frames = data["xyz"]
out = Path("frames")
out.mkdir(exist_ok=True)
size, start, end, stride = map(int, sys.argv[1:5])
interval = 24
cmd.read_pdbstr(Path("ribbon.pdb").read_text(), "kras_model")
cmd.hide("everything")
cmd.show("cartoon", "kras_model")
cmd.bg_color("white")
for name, val in {
    "orthoscopic": 1,
    "ray_opaque_background": 1,
    "opaque_background": 1,
    "ray_shadows": 1,
    "antialias": 1,
    "specular": 0.16,
    "ambient": 0.5,
    "direct": 0.44,
    "reflect": 0.42,
    "shininess": 36,
    "ray_trace_mode": 1,
    "ray_trace_gain": 0.045,
    "ray_trace_disco_factor": 1,
    "ray_trace_slope_factor": 0.6,
    "ray_trace_fog": 0,
    "depth_cue": 0,
    "two_sided_lighting": 1,
    "cartoon_fancy_helices": 0,
    "cartoon_flat_sheets": 1,
    "cartoon_sampling": 18,
    "cartoon_smooth_loops": 0,
    "cartoon_loop_radius": 0.32,
    "cartoon_oval_quality": 24,
    "cartoon_oval_width": 0.28,
    "cartoon_oval_length": 1.34,
    "cartoon_rect_width": 0.30,
    "cartoon_rect_length": 1.23,
    "cartoon_highlight_color": -1,
    "cartoon_discrete_colors": 1,
    "cartoon_side_chain_helper": 0,
    "max_threads": 3,
}.items():
    cmd.set(name, val)
ink = np.array([16, 29, 50]) / 255
cmd.set_color("edge", ink.tolist())
cmd.set_color("newsink", (0.55 + ink * 0.9).tolist())
cmd.set_color("bodyline", (0.2 + ink).tolist())
cmd.set_color("focus", (np.array([37, 72, 226]) / 255).tolist())
cmd.color("newsink", "kras_model")
cmd.color("bodyline", "kras_model and not ss h+s")
cmd.color("focus", "kras_model and resi 25-40")
cmd.set("ray_trace_color", "edge")
assert cmd.count_atoms("kras_model") == 660
assert cmd.count_atoms("kras_model and resi 25-40") == 64
np.testing.assert_allclose(cmd.get_coords("kras_model"), frames[0], atol=0.00051)
v = list(cmd.get_view(quiet=1))
v[:9] = data["view"].flatten()
v[9:12] = [0, 0, -165]
v[12:15] = [0, 0, 0]
v[15:17] = [120, 215]
cmd.set_view(v)
cmd.turn("y", 37)
cmd.turn("x", -9)
cmd.turn("z", 8)
cmd.zoom("kras_model and name CA", buffer=8.2, complete=0)
camera = list(cmd.get_view(quiet=1))
camera[9] += 2.25
camera[10] += 1.05
t0 = monotonic()
for j in range(start, end, stride):
    # Each integer multiple of 24 exactly reproduces one aligned snapshot.
    k = min(j // interval, 10)
    t = j / interval - k
    u = t - 0.8 * np.sin(2 * np.pi * t) / (2 * np.pi)
    coords = frames[k] * (1 - u) + frames[k + 1] * u
    cmd.load_coords(coords, "kras_model", 1)
    cmd.set_view(camera)
    cmd.png(str(out / f"{j:04d}.png"), size, size, dpi=144, ray=1, quiet=1)
    if (j - start) % (stride * 12) == 0:
        print(j, round(monotonic() - t0, 2), flush=True)
