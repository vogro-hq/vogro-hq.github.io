"""Check saved trajectories, OpenMM tables, spring counts and initial positions."""
import json
from pathlib import Path

import numpy as np
from simulate import network, regions

root = Path(__file__).parent
data = json.loads((root/"data.json").read_text())
ref = np.array(data["runs"][0]["frames"][0])
ref -= ref[:165].mean(axis=0)
system = network(ref/10,data["bonds"])
assert system.getNumParticles()==208 and system.getForce(0).getNumBonds()==2945
distinct=[]
for seed in (1201,1202,1203):
    results = root/"results"
    f = np.load(results/f"seed-{seed}.npz",allow_pickle=False)
    x = f["coords_A"].astype(float)
    assert x.shape==(2001,208,3) and np.isfinite(x).all()
    assert f["seed"]==seed and f["temperature_K"]==300
    np.testing.assert_allclose(x[0],ref,atol=2e-6)
    np.testing.assert_allclose(f["time_ps"],np.arange(2001)*.5)
    table = np.loadtxt(results/f"seed-{seed}.csv",delimiter=",",skiprows=1)
    assert table.shape==(2001,7) and np.isfinite(table).all()
    np.testing.assert_allclose(f["time_ps"],table[:,0])
    np.testing.assert_allclose(x[:,:165].mean(axis=1),0,atol=2e-6)
    for j,r in enumerate(regions):
        rmsd = np.sqrt(((x[:,r]-ref[r])**2).sum(axis=2).mean(axis=1))
        np.testing.assert_allclose(rmsd,table[:,4+j],atol=2e-6)
    y = x[401:,:165]
    rmsf = np.sqrt(((y-y.mean(axis=0))**2).sum(axis=2).mean(axis=0))
    check = np.loadtxt(results/f"fluctuations-{seed}.csv",delimiter=",",skiprows=1)
    np.testing.assert_allclose(rmsf,check[:,1],atol=2e-6)
    link = np.linalg.norm(x[:,166]-x[:,167],axis=1)
    assert abs(table[401:,1].mean()-300)<15 and np.abs(link-link[0]).max()<.35
    assert all(not np.allclose(x[1],other) for other in distinct)
    distinct.append(x[1])
    print(seed,"OK",round(table[401:,1].mean(),2),"K, mean RMSF in angstroms",
          [float(round(rmsf[r].mean(),3)) for r in regions])
