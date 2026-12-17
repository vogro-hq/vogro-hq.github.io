"""Render the first correctly forecast WT reopening of the continuation.
Xiao et al., https://doi.org/10.5281/zenodo.13989093 (CC BY 4.0).
Run with WT.prmtop and WT-0-1.nc as arguments. Requires render/requirements.txt.
"""

import sys
import mdtraj as md
import numpy as np
from pymol import cmd

top = md.load_prmtop(sys.argv[1])
with md.formats.NetCDFTrajectoryFile(sys.argv[2]) as nc:
    nc.seek(70)
    xyz, t, boxes, angles = nc.read(n_frames=1)
assert t[0] == 507100 and np.allclose(angles, 90)
# The topology has a leading glycine at index 0. Show only the KRAS backbone.
atoms = [
    a
    for a in top.atoms
    if 1 <= a.residue.index <= 166 and a.name in ("N", "CA", "C", "O")
]
assert len(atoms) == 664 and top.residue(1).name == "MET"
coords = xyz[0, [a.index for a in atoms]].astype(float)
d = np.diff(coords, axis=0)
coords = np.vstack(
    (np.zeros(3), np.cumsum(d - boxes[0] * np.rint(d / boxes[0]), axis=0))
)
ca = coords[1::4]
assert np.all(
    (np.linalg.norm(np.diff(ca, axis=0), axis=1) > 2.7)
    & (np.linalg.norm(np.diff(ca, axis=0), axis=1) < 4.4)
)
# Orient Switch II toward the viewer.
coords -= ca.mean(0)
z = ca[57:72].mean(0)
z /= np.linalg.norm(z)
x = np.cross(ca[57] - ca[71], z)
x /= np.linalg.norm(x)
coords = coords @ np.stack([x, np.cross(z, x), z]).T
pdb = "".join(
    f"ATOM  {i:5} {(' ' + a.name):4} {a.residue.name} A{a.residue.index:4}    {u:8.3f}{v:8.3f}{w:8.3f}  1.00  0.00          {a.element.symbol:>2}\n"
    for i, (a, (u, v, w)) in enumerate(zip(atoms, coords), 1)
)
cmd.read_pdbstr(pdb, "kras")
cmd.dss()
cmd.hide("everything")
cmd.show("cartoon")
cmd.bg_color("white")
for key, val in dict(
    orthoscopic=1,
    ray_opaque_background=1,
    antialias=2,
    specular=0.18,
    ambient=0.52,
    direct=0.46,
    reflect=0.4,
    depth_cue=0,
    cartoon_discrete_colors=1,
    cartoon_oval_length=1.3,
    cartoon_loop_radius=0.32,
    cartoon_flat_sheets=1,
    cartoon_sampling=20,
    cartoon_oval_quality=26,
    ray_trace_mode=1,
    ray_trace_gain=0.05,
    ray_trace_fog=0,
    max_threads=4,
).items():
    cmd.set(key, val)
for name, color in [
    ("ink", [0.05, 0.1, 0.19]),
    ("silver", [0.73, 0.8, 0.91]),
    ("cobalt", [0.14, 0.28, 0.98]),
    ("slate", [0.28, 0.39, 0.57]),
]:
    cmd.set_color(name, color)
cmd.set("ray_trace_color", "ink")
cmd.color("silver", "kras")
cmd.color("slate", "kras and not ss h+s")
cmd.color("cobalt", "kras and resi 58-72")
cmd.turn("z", -30)
cmd.turn("x", -12)
cmd.turn("y", 12)
cmd.zoom("all", 2, complete=1)
cmd.png("kras-switch.png", width=1400, height=1400, ray=1, quiet=1)
