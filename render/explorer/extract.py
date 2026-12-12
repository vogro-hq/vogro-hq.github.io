"""Prepare a compact, aligned subset of the v1.0.0 Full trajectories."""
import csv
import hashlib
import json
import shlex
import sys
from pathlib import Path

import numpy as np
from mdtraj.formats import DTRTrajectoryFile

root = Path(sys.argv[1])
doc = root / "docs/replicas"
cache = root / "data/processed/replica_frames"
with (doc / "source-sha256.csv").open() as source:
    for row in csv.DictReader(source):
        member = cache / row["extracted_member"]
        if hashlib.sha256(member.read_bytes()).hexdigest() != row["sha256"]:
            raise ValueError(f"Unexpected input {member}")
archive = np.load(doc / "backbones.npz", allow_pickle=False)
with (doc / "replica-matches.csv").open() as file:
    rows = [r for r in csv.DictReader(file) if (r["fit"], r["grid"]) == ("all", "primary")]


def mapping(cms):
    with cms.open() as f:
        next(l for l in f if l.strip().startswith("m_atom["))
        keys = ["index"]
        for line in f:
            if ":::" in line:
                break
            if not line.strip().startswith("#"):
                keys.append(line.strip())
        sites, drug, names = {}, [], []
        for line in f:
            if ":::" in line:
                break
            if '"A"' not in line:
                continue
            a = dict(zip(keys, shlex.split(line)))
            if a["s_m_chain_name"] != "A" or int(a["i_m_atomic_number"]) == 1:
                continue
            assert a["index"] == a["i_des_fullsystem_id"]
            i, r = int(a["index"]), int(a["i_m_residue_number"])
            name = a["s_m_pdb_atom_name"].strip()
            if r == 303 and a["s_m_pdb_residue_name"].strip() == "O5Y":
                drug.append(i)
            if (name == "CA" and 2 <= r <= 166) or (r == 12 and name in ("CB","SG")):
                sites[r, name] = i
                if name == "CA":
                    names.append(a["s_m_pdb_residue_name"].strip())
        assert len(drug) == 41 and names[10] == "CYS" and len(names) == 165
        ids = [sites[r,"CA"] for r in range(2,167)] + [sites[12,"CB"],sites[12,"SG"]] + drug
        next(l for l in f if l.strip().startswith("m_bond["))
        next(l for l in f if ":::" in l)
        bonds = []
        for line in f:
            if ":::" in line:
                break
            a,b = map(int,line.split()[1:3])
            if a in ids and b in ids:
                bonds.append(sorted([ids.index(a),ids.index(b)]))
    assert [10,165] in bonds and [165,166] in bonds and [166,167] in bonds
    seen = {10}
    for _ in ids:
        for a,b in bonds:
            if seen.intersection([a,b]):
                seen.update([a,b])
    assert len(seen) == 44
    return np.array(ids)-1, sorted(bonds), names


def fit(x,y):
    u,_,vt = np.linalg.svd(x.T @ y)
    u[:,-1] *= np.sign(np.linalg.det(u @ vt))
    return u @ vt


def wrap(d, length):
    return d-length*np.rint(d/length)


data = {"runs":[]}
ref = archive["ca_angstrom"][0,2]
for run in range(5):
    prefix = f"Full_replica{run+1}_10us"
    ids,bonds,names = mapping(cache / (prefix+"-out.cms"))
    assert data.setdefault("bonds",bonds)==bonds
    assert data.setdefault("names",names)==names
    frames, times = [], []
    table = [r for r in rows if int(r["replica"])==run+1]
    assert [int(r["frame"]) for r in table] == list(range(780,9361,780))
    with DTRTrajectoryFile(str(cache / (prefix+"_trj")),mode="r") as trj:
        for row in table:
            frame = int(row["frame"])
            trj.seek(frame)
            xyz,ps,box,angles = trj.read(n_frames=1)
            assert np.allclose(angles,90)
            raw = xyz[0,ids].astype(float)
            ca = np.vstack([np.zeros(3),np.cumsum(wrap(np.diff(raw[:165],axis=0),box[0]),axis=0)])
            ca -= ca.mean(axis=0)
            j = frame//260-1
            np.testing.assert_allclose(ca,archive["ca_angstrom"][run,j],atol=1e-6,rtol=0)
            np.testing.assert_allclose(ps[0]/1e6,archive["time_us"][run,j],atol=1e-8,rtol=0)
            assert abs(float(row["time_us"])-ps[0]/1e6)<1e-6
            x = np.vstack([ca, ca[10]+wrap(raw[165:]-raw[10],box[0])])
            lengths = [np.linalg.norm(x[i]-x[j]) for i,j in bonds]
            assert min(lengths)>1.05 and max(lengths)<2.05
            frames.append(x @ fit(ca,ref))
            times.append(float(row["time_us"]))
    # Recompute the regional scores after one whole-chain fit per pair.
    winners,scores = [],[]
    for index,x in enumerate(frames):
        diffs = np.array([y[:165] @ fit(y[:165],x[:165])-x[:165] for y in frames])
        rmsd = np.array([np.sqrt(np.mean(np.sum(d*d,axis=2),axis=1))
                         for d in (diffs,diffs[:,23:39],diffs[:,56:71])])
        rmsd[:,index]=np.inf
        match = rmsd.argmin(axis=1)
        assert [int(table[index][key]) for key in ("whole_frame","i_frame","ii_frame")] == ((match+1)*780).tolist()
        winners.append(match.tolist())
        scores.append(rmsd.min(axis=1).round(5).tolist())
    data["runs"].append(dict(times=times, matches=winners, rmsd=scores, frames=np.round(frames,4).tolist()))
assert sum(len(set(m))>1 for run in data["runs"] for m in run["matches"]) == 47
Path("data.json").write_text(json.dumps(data,separators=(",",":")))
print("Verified 60 timestamps, 9,900 alpha carbons and all 180 nearest matches.")
