"""Rebuild the display-only shapes and verify them against the three-inhibitor study."""
import base64
import csv
import hashlib
import json
import os
from pathlib import Path
import sys

import numpy as np
from scipy.interpolate import make_lsq_spline
from scipy.spatial import cKDTree
from scipy.spatial.distance import cdist

here = Path(__file__).resolve().parent
root = Path(sys.argv[1]).resolve()
study = root / 'studies/three-inhibitors'
sys.path.insert(0, str(study))
from readframes import drugs, frames

os.chdir(Path(sys.argv[2]).resolve() if len(sys.argv) > 2 else study)


def read(path):
    with path.open() as f:
        return list(csv.DictReader(f))


for row in read(study / 'results/inputs.csv'):
    if row['path'].startswith('runs/'):
        if hashlib.sha256(Path(row['path']).read_bytes()).hexdigest() != row['sha256']:
            raise ValueError(row['path'])

measurements = {(r['drug'], r['run'], int(r['anchor'])): r
                for r in read(root / 'docs/three-inhibitors/lys16-distances.csv')}
assert len(measurements) == 180
# Common orientation only. Exclude both switches from the rigid fit.
ref = np.array(json.loads((here / 'data.json').read_text())['runs'][0]['frames'][0])
core = np.r_[0:23,39:56,71:164]
target = ref[core] - ref[core].mean(axis=0)
center = np.rint(ref[167:].mean(axis=0))
size = 36
grid = np.indices((size,) * 3).reshape(3, -1).T[:, ::-1] - size / 2 + center


def encode(array):
    return base64.b64encode(np.asarray(array, '<u2').tobytes()).decode()


def shape(points):
    # Sparse runs of occupied 1 Å voxels, no atom IDs, topology or original sites.
    occupied = cKDTree(points).query(grid, distance_upper_bound=1.65)[0] <= 1.65
    assert occupied.any()
    assert np.max(np.abs(points - center)) < size / 2 - 3
    return encode(np.flatnonzero(np.diff(np.r_[False, occupied, False])))


def display(ca, drug, lys):
    x = ca[core].mean(axis=0)
    u, _, vt = np.linalg.svd((ca[core] - x).T @ target)
    u[:, -1] *= np.sign(np.linalg.det(u @ vt))
    rotation = u @ vt

    def align(points):
        return (points - x) @ rotation + ref[core].mean(axis=0)

    # A reduced cubic curve for rendering ribbons, sampled in tenths of an Å.
    t = np.arange(len(ca), dtype=float)
    knots = np.r_[[0.] * 3, np.linspace(0, t[-1], 111), [t[-1]] * 3]
    curve = make_lsq_spline(t, align(ca), knots)(t)
    return dict(trace=encode(np.rint(curve * 10).astype('<i2').view('<u2')),
                ligand=shape(align(drug)), lys=shape(align(lys)))


out = dict(size=size, center=center.tolist(), drugs=[])
for name, (_, _, runs) in drugs.items():
    series = []
    for run in runs:
        info, ca, heavy, _, _, ligand, residues = frames(name, run)
        snapshots = []
        for i, item in enumerate(info):
            if item['lag']:
                continue
            row = measurements[name, run, item['anchor']]
            assert item['anchor'] == len(snapshots) + 1
            lys = heavy[i, residues == 14]  # 2-based residue numbering
            assert len(lys) == 9
            distance = cdist(lys, ligand[i]).min()
            assert abs(distance - float(row['min_distance_A'])) < 1e-5
            assert abs(item['time_ns'] - float(row['time_ns'])) < 1e-4
            snapshots.append(dict(ns=float(row['time_ns']), distance=float(row['min_distance_A']),
                                  **display(ca[i], ligand[i], lys)))
        assert len(snapshots) == 12
        series.append(dict(run=run, samples=snapshots))
    hits = sum(s['distance'] <= 4 for r in series for s in r['samples'])
    assert hits == dict(sotorasib=60, divarasib=59, olomorasib=1)[name]
    print(name, hits, 'of 60 within 4 Å')
    out['drugs'].append(dict(name=name.capitalize(), runs=series))

(here / 'comparison.json').write_text(json.dumps(out, separators=(',', ':')))
