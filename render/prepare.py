"""Prepare the 12 primary KRAS backbone snapshots from the first Full run.

Inputs are the checked v1.0.0 analysis cache and PDB 6OIM. Write only derived
coordinates used for rendering, in the working directory.
"""

import csv
import hashlib
import shlex
import sys
from pathlib import Path

import numpy as np
from mdtraj.formats import DTRTrajectoryFile

repo = Path(sys.argv[1])
pdb = Path(sys.argv[2]).read_text().splitlines()
src = repo / "docs/replicas"
cache = repo / "data/processed/replica_frames"
prefix = "Full_replica1_10us"
atoms = ["N", "CA", "C", "O"]
residues = list(range(2, 167))

# Require matching DTR fragments and topology before reading the raw coordinates.
with (src / "source-sha256.csv").open() as source:
    for row in csv.DictReader(source):
        if row["extracted_member"].startswith(prefix):
            member = cache / row["extracted_member"]
            assert hashlib.sha256(member.read_bytes()).hexdigest() == row["sha256"], (
                member
            )

indices, names = {}, {}
with (cache / (prefix + "-out.cms")).open() as fh:
    next(line for line in fh if line.strip().startswith("m_atom["))
    fields = ["index"]
    for line in fh:
        if ":::" in line:
            break
        if not line.strip().startswith("#"):
            fields.append(line.strip())
    for line in fh:
        if ":::" in line:
            break
        if not any(" " + atom + " " in line for atom in atoms):
            continue
        d = dict(zip(fields, shlex.split(line)))
        r = int(d["i_m_residue_number"])
        atom = d["s_m_pdb_atom_name"].strip()
        if d["s_m_chain_name"].strip() == "A" and r in residues and atom in atoms:
            assert d["index"] == d["i_des_fullsystem_id"] and (r, atom) not in indices
            indices[r, atom] = int(d["index"]) - 1
            names[r] = d["s_m_pdb_residue_name"].strip()
assert len(indices) == len(atoms) * len(residues) and names[12] == "CYS"
pick = [[indices[r, atom] for atom in atoms] for r in residues]
ref = np.load(src / "backbones.npz", allow_pickle=False)
with (src / "replica-matches.csv").open() as source:
    frames = [
        int(row["frame"])
        for row in csv.DictReader(source)
        if (row["fit"], row["grid"], row["replica"]) == ("all", "primary", "1")
    ]
assert frames == list(range(780, 9361, 780))


def rigid_fit(X, Y):
    u, _, vt = np.linalg.svd(X.T @ Y)
    u[:, -1] *= np.sign(np.linalg.det(u @ vt))
    return u @ vt


def minimum_image(dx, box):
    return dx - box * np.rint(dx / box)


snapshots, times = [], []
with DTRTrajectoryFile(str(cache / (prefix + "_trj")), mode="r") as trj:
    for frame in frames:
        trj.seek(frame)
        xyz, ps, box, angles = trj.read(n_frames=1)
        assert np.allclose(angles, 90)
        raw = xyz[0][pick].astype(float)
        ca = raw[:, 1]
        steps = minimum_image(np.diff(ca, axis=0), box[0])
        trace = np.vstack([np.zeros(3), np.cumsum(steps, axis=0)])
        trace -= trace.mean(axis=0)
        coords = trace[:, None, :] + minimum_image(raw - ca[:, None, :], box[0])
        j = frame // 260 - 1
        np.testing.assert_allclose(trace, ref["ca_angstrom"][0, j], rtol=0, atol=1e-6)
        np.testing.assert_allclose(ps[0] / 1e6, ref["time_us"][0, j], rtol=0, atol=1e-8)
        assert np.all(np.linalg.norm(coords[:-1, 2] - coords[1:, 0], axis=-1) < 1.6)
        snapshots.append(coords @ rigid_fit(trace, ref["ca_angstrom"][0, 2]))
        times.append(ps[0] / 1e6)

# Use the crystal structure only for the viewing orientation and ribbon assignments.
ca_ref = {
    int(l[22:26]): np.array([float(l[k : k + 8]) for k in (30, 38, 46)])
    for l in pdb
    if l.startswith("ATOM")
    and l[12:16].strip() == "CA"
    and l[21] == "A"
    and l[16] in " A"
}
pairs = sorted(set(residues) & set(ca_ref))
X = snapshots[0][np.array(pairs) - 2, 1]
Y = np.array([ca_ref[r] for r in pairs])
rotation = rigid_fit(X - X.mean(axis=0), Y - Y.mean(axis=0))
xyz = np.array(snapshots) @ rotation
z = np.mean([ca_ref[r] for r in range(25, 41)], axis=0) - np.mean(
    list(ca_ref.values()), axis=0
)
z /= np.linalg.norm(z)
x = np.cross([0, 0, 1], z)
x /= np.linalg.norm(x)
y = np.cross(z, x)
ribbon = [l for l in pdb if l.startswith(("SHEET", "HELIX"))]
for i, r in enumerate(residues):
    for j, a in enumerate(atoms):
        point = "".join(f"{v:8.3f}" for v in xyz[0, i, j])
        ribbon.append(
            f"ATOM  {i * 4 + j + 1:5d} {(' ' + a):4} {names[r]:>3} A{r:4d}    {point}  1.00  0.00          {a[0]:>2}  "
        )
Path("ribbon.pdb").write_text("\n".join(ribbon + ["TER", "END", ""]))
np.savez(
    "motion.npz", xyz=xyz.reshape(12, -1, 3), view=np.array([x, y, z]).T, times=times
)
print("Verified all 12 x 165 C-alpha coordinates and time stamps against the archive.")
print("Time in microseconds:", np.round(times, 5))
