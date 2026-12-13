"""Make a portable HTML explorer. Embed every tenth saved OpenMM frame."""
from pathlib import Path
import base64
import json
import subprocess
import numpy as np

from simulate import network
from openmm import unit as u

data = json.loads(Path("data.json").read_text())
system = network(np.array(data["runs"][0]["frames"][0])/10,data["bonds"])
force = system.getForce(0)
springs=[]
for i in range(force.getNumBonds()):
    a,b,r,k = force.getBondParameters(i)
    springs.append([a,b,r.value_in_unit(u.nanometer),k.value_in_unit(u.kilojoules_per_mole/u.nanometer**2)])
assert len(springs)==2945
Path("springs.json").write_text(json.dumps(springs,separators=(",",":")))
runs = []
for seed in (1201,1202,1203):
    with np.load(f"results/seed-{seed}.npz") as traj:
        x = traj["coords_A"][::10]
        times = traj["time_ps"][::10]
        assert x.shape==(201,208,3) and times[-1]==1000
        assert np.abs(x).max()<32
    scores = np.loadtxt(f"results/seed-{seed}.csv",skiprows=1,delimiter=",")[::10,4:]
    coords = base64.b64encode(np.rint(x*1000).astype('<i2').tobytes()).decode()
    runs.append(dict(seed=seed, times=times.tolist(), rmsd=scores.tolist(), packed=coords))
Path("models.json").write_text(json.dumps(runs,separators=(",",":")))
subprocess.run(["npm","exec","--","esbuild","app.js","--bundle","--minify","--outfile=app.min.js"],check=True)
license = Path("node_modules/three/LICENSE").read_text()
code = Path("app.min.js").read_text().replace("</script","<\\/script")
icon = "data:image/svg+xml;base64," + base64.b64encode(Path("../../favicon.svg").read_bytes()).decode()
Path("../../explore.html").write_text(Path("page.html").read_text().replace("/*COMPARISON_CSS*/",Path("comparison.css").read_text()).replace("/*ICON*/",icon).replace("/*THREE*/",license).replace("/*APP*/",code))
