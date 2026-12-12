"""Audit saved positions and export a display subset of the new explicit-solvent pilot."""
import json,base64,csv
from pathlib import Path
import numpy as np
from openmm.app import PDBFile
s=np.load('start.npz')
data=np.load('frames.npz')
x=data['positions_nm'].astype(float)*10
t=data['metrics']
atoms=list(PDBFile('initial.pdb').topology.atoms())
box=s['box']*10
assert len(atoms)==33573 and x.shape[1:]==(33573,3)
assert len(x)==101 and np.isfinite(x).all() and np.isfinite(t).all()
np.testing.assert_allclose(t[:,0],4+.1*np.arange(len(x)),atol=1e-7)
def dist(a,b):
    d=x[:,a]-x[:,b]
    return np.linalg.norm(d-box*np.rint(d/box),axis=-1)
heavy=s['heavy'];ca=s['ca'][1:]
mg=int(s['mg']);sg=int(s['sg']);lig=int(s['lig'])
assert len(ca)==165
drug=[i for i in heavy if atoms[i].residue.name=='SOT']
gdp=[i for i in heavy if atoms[i].residue.name=='GDP']
assert len(drug)==41 and len(gdp)==28 and drug[0]==lig
waters=list(range(mg+67,mg+79,3))
oxy=[a.index for a in atoms if a.element.symbol=='O']
coord=dist([mg],oxy)
near=np.where(coord[0]<2.6)[0]
partners=np.array(oxy)[near].tolist()
assert np.all((coord<2.6)==(coord[0]<2.6))
print('O neighbors at 2.6 A',[(i,atoms[i].name,atoms[i].residue.name) for i in partners])
print('Coordination numbers',np.unique((coord<2.6).sum(axis=1),return_counts=True))
assert len(partners)==6 and set(waters).issubset(partners)
link=dist(sg,lig)
assert link.min()>1.55 and link.max()<2.1
np.testing.assert_allclose(link,t[:,3],atol=1e-5)
assert np.max(abs(np.diff(x[:,ca],axis=1)))<5
bonds=s['bonds'];lengths=dist(bonds[:,0],bonds[:,1])
assert lengths.min()>.7 and lengths.max()<2.4
print('All bond distances',lengths.min(),lengths.max(),'link',link.min(),link.max())
print('Temperature',t[:,2].min(),t[:,2].mean(),t[:,2].max())
selected=list(ca)+[sg-3,sg]+drug+gdp+[mg]+waters
assert atoms[sg-3].name=='CB'
selected+=sorted(set(heavy)-set(selected))
assert len(selected)==len(set(selected))==1400
lookup={a:i for i,a in enumerate(selected)}
pairs=[sorted([lookup[a],lookup[b]]) for a,b in bonds if a in lookup and b in lookup]
previous=json.loads(Path('data.json').read_text())
# CMS records the Cys12 link in both directions. Compare undirected edges.
assert {tuple(p) for p in pairs if max(p)<208}==set(map(tuple,previous['bonds']))
aligned=[]
ref=x[0,ca]-x[0,ca].mean(axis=0)
for frame in x:
    p=frame[selected]-frame[ca].mean(axis=0)
    u,_,vt=np.linalg.svd(p[:165].T@ref)
    assert np.linalg.det(u@vt)>0
    aligned.append(p@u@vt)
aligned=np.array(aligned)
assert np.max(abs(aligned))<32.76
rmsd=np.stack([np.sqrt(np.mean(np.sum((aligned[:,r]-aligned[0,r])**2,axis=-1),axis=-1)) for r in (slice(165),slice(23,39),slice(56,71))],axis=-1)
print('RMSD range',rmsd.max(0))
time=np.round(t[:,0]-4,3)
time[0]=0.0
with open('pilot.csv','w') as f:
    w=csv.writer(f,lineterminator='\n')
    w.writerow(['elapsed_ps','potential_kJ_mol','kinetic_K','Cys12_S_C_A','Mg_oxygen_count_within_2.6_A','CA_rmsd_A','switchI_rmsd_A','switchII_rmsd_A'])
    w.writerows(np.column_stack((time,t[:,1:],(coord<2.6).sum(axis=1),rmsd)).round(6))
out=dict(times=time.tolist(),rmsd=rmsd.round(6).tolist(),count=len(selected),atomistic=True,seed=12041,
         sites=[(i,atoms[i].residue.name,atoms[i].residue.index+1,atoms[i].name,atoms[i].element.symbol) for i in map(int,selected)],
         bonds=np.array(pairs).tolist(),link=link.round(5).tolist(),coord=(coord<2.6).sum(axis=1).tolist(),
         packed=base64.b64encode(np.rint(aligned*1000).astype('<i2').tobytes()).decode())
Path('pilot.json').write_text(json.dumps(out,separators=(',',':')))
