"""Extract the first Run 1 sample and prepare inputs for AmberTools."""
from pathlib import Path
import sys, csv, hashlib, shlex
import numpy as np
from mdtraj.formats import DTRTrajectoryFile
src=Path(sys.argv[1])
cache=src/'data/processed/replica_frames'
prefix='Full_replica1_10us'
for row in csv.DictReader((src/'docs/replicas/source-sha256.csv').open()):
    k=row['extracted_member']
    if k.startswith(prefix) and (not 'frame' in k or k.endswith(('000000000','000000003'))):
        assert hashlib.sha256((cache/k).read_bytes()).hexdigest()==row['sha256']
with DTRTrajectoryFile(str(cache/(prefix+'_trj')),mode='r') as t:
    t.seek(780)
    x,ps,box,ang=t.read(n_frames=1)
    assert abs(ps[0]-780001.56)<.1 and np.allclose(ang,90)
    box=box[0].astype(float)
    x=np.vstack([np.zeros((1,3)),x[0]])
def wrap(d): return d-box*np.rint(d/box)
def unit(v):return v/np.linalg.norm(v)
with (cache/(prefix+'-out.cms')).open() as fh:
    def table(name):
        next(l for l in fh if l.strip().startswith(name+'['))
        next(l for l in fh if ':::' in l)
        for line in fh:
            if ':::' in line:break
            yield line
    atoms={}
    for line in table('m_atom'):
        i=int(line.split(maxsplit=1)[0])
        if i>2819:break
        a=shlex.split(line)
        atoms[i]=(int(a[5]),a[11].strip(),a[12].strip(),int(a[14]))
    bonds={}
    for line in table('m_bond'):
        i,j,k=map(int,line.split()[1:4])
        if i<2754 and j<2754:bonds[tuple(sorted([i,j]))]=k
ca=[i for i,(r,a,n,z) in atoms.items() if n=='CA']
assert len(ca)==166
p=np.vstack([np.zeros(3),np.cumsum(wrap(np.diff(x[ca],axis=0)),axis=0)])
p-=p[1:].mean(axis=0)
np.testing.assert_allclose(p[1:],np.load(src/'docs/replicas/backbones.npz')['ca_angstrom'][0,2],atol=1e-6)
center=x[ca[11]]-p[11]
xyz=wrap(x-center)
for i,(r,a,n,z) in atoms.items():
    if i<2754 and r<=166:xyz[i]=p[r-1]+wrap(x[i]-x[ca[r-1]])
# Capped thioether: methylate the two cut peptide ends in the charge model.
ids=[80,81,82,84,85,86,87,88,89,90,91,1440,1441,1442,1443,1444]+[i for i,(r,a,n,z) in atoms.items() if a=='O5Y']
el={1:'H',6:'C',7:'N',8:'O',9:'F',16:'S'}
elems=[el[atoms[i][3]] for i in ids]
pos=list(xyz[ids])
links=[(ids.index(i)+1,ids.index(j)+1,k) for (i,j),k in bonds.items() if i in ids and j in ids]
for end,anchor,guide in [(80,81,82),(91,90,1444)]:
    d=unit(xyz[anchor]-xyz[end]);e=unit(np.cross(d,xyz[guide]-xyz[anchor]))
    for angle in (0,2*np.pi/3,4*np.pi/3):
        pos.append(xyz[end]+1.09*(-d/3+np.sqrt(8)/3*(e*np.cos(angle)+np.cross(d,e)*np.sin(angle))))
        links.append((ids.index(end)+1,len(pos),1));elems.append('H')
with open('cap.sdf','w') as f:
    print('Cys12_sotorasib\n  VoGro  3D\n',file=f)
    print(f'{len(pos):3}{len(links):3}  0  0  0  0  0  0  0  0999 V2000',file=f)
    for v,e in zip(pos,elems):print(''.join(f'{a:10.4f}' for a in v)+f' {e:<3} 0  0  0  0  0  0  0  0  0  0  0  0',file=f)
    for i,j,k in links:print(f'{i:3}{j:3}{k:3}  0  0  0  0',file=f)
    print('M  END\n$$$$',file=f)
print('Capped system',len(pos),len(links),len(ids))
assert len(ids)==88
def pdb(i,n,a,r,v):
    return f"ATOM  {i:5d} {(' '+n):4} {a:>3} A{r:4d}    "+''.join(f'{z:8.3f}' for z in v)+'  1.00  0.00'
with open('protein.pdb','w') as f:
    heavy=sorted((i for i,(r,a,n,z) in atoms.items() if r<=166 and z>1 and i<=2753),key=lambda i:atoms[i][0])
    assert len(heavy)==1325
    for i in heavy:
        r,a,n,z=atoms[i]
        if a=='HIS':a='HID'
        print(pdb(i,n,a,r,xyz[i]),file=f)
    # Original aldehyde is replaced by a standard charged carboxylate.
    print(pdb(1312,'OXT','HID',166,xyz[1304]+1.25*unit(xyz[2628]-xyz[1304])),file=f)
    print('TER\nEND',file=f)
with open('gdp.pdb','w') as f:
    for i in range(1313,1341):print(pdb(i,atoms[i][2],'GDP',1,xyz[i]),file=f)
    print('TER\nEND',file=f)
# 2 virtual charge sites after solute in DTR, not present in the full-system atom list.
assert [atoms[i][3] for i in range(2754,2820)]==[19]*37+[17]*29
wat=xyz[2822:].reshape(-1,3,3)
wat[:,1:]=wat[:,:1]+wrap(wat[:,1:]-wat[:,:1])
assert np.max(abs(np.linalg.norm(wat[:,1:]-wat[:,:1],axis=2)-.9572))<.005
np.savez('inputs.npz',box=box,mg=xyz[1312],crystal=np.concatenate([xyz[1345:1349,None,:],xyz[2634:2642].reshape(4,2,3)],axis=1),water=wat,ions=xyz[2756:2822],cap=np.array(pos),ids=ids)
