"""Assemble a pilot OpenMM system from Amber protein/GDP, a GAFF2 adduct and TIP3P."""
from pathlib import Path
import numpy as np, openmm as mm
from openmm import app,unit as u
d=np.load('inputs.npz')
box=d['box']/10
top=app.Topology()
system=mm.System()
nb=mm.NonbondedForce()
nb.setNonbondedMethod(nb.PME); nb.setCutoffDistance(1.0);nb.setEwaldErrorTolerance(.0005)
nb.setUseDispersionCorrection(True)
bnd=mm.HarmonicBondForce();ang=mm.HarmonicAngleForce();tor=mm.PeriodicTorsionForce()
for force in (nb,bnd,ang,tor,mm.CMMotionRemover()):system.addForce(force)
coords=[];edges=[];atoms=[]
def particle(res,name,element,v,m,params):
    a=top.addAtom(name,element,res)
    assert system.addParticle(m)==a.index==nb.addParticle(*params)
    coords.append(v);atoms.append(a)
    return a.index
def connect(i,j):
    top.addBond(atoms[i],atoms[j]);edges.append((i,j))
def ff(s,k):return next(f for f in s.getForces() if isinstance(f,k))
def load(name):
    t=app.AmberPrmtopFile(name+'.top').topology
    s=app.AmberPrmtopFile(name+'.top').createSystem(constraints=app.HBonds,removeCMMotion=False)
    x=np.array(app.AmberInpcrdFile(name+'.rst').positions.value_in_unit(u.angstroms))
    return t,s,x
def terms(t,s,mapping,kind):
    def take(pair):
        if not all(i in mapping for i in pair):return False
        cross=sg in [mapping[i] for i in pair]
        if kind=='pep':return not cross
        if kind=='cap':return cross or any(i>=16 for i in pair)
        return True
    for a,b in t.bonds():
        if take([a.index,b.index]):connect(mapping[a.index],mapping[b.index])
    for i in range(s.getNumConstraints()):
        j,k,r=s.getConstraintParameters(i)
        if take([j,k]):system.addConstraint(mapping[j],mapping[k],r)
    for typ,dest,k,n in [(mm.HarmonicBondForce,bnd,'Bond',2),(mm.HarmonicAngleForce,ang,'Angle',3),(mm.PeriodicTorsionForce,tor,'Torsion',4)]:
        f=ff(s,typ)
        for j in range(getattr(f,'getNum'+k+'s')()):
            params=getattr(f,'get'+k+'Parameters')(j)
            if take(params[:n]):getattr(dest,'add'+k)(*[mapping[i] for i in params[:n]],*params[n:])
pep,ps,px=load('protein');cap,cs,cx=load('cap');gdp,gs,gx=load('gdp')
assert len(cx)==94
assert [a.element.atomic_number for a in cap.atoms()]==[{'H':1,'C':6,'N':7,'O':8,'F':9,'S':16}[l.split()[3]] for l in Path('cap.sdf').read_text().splitlines()[4:98]]
# Check complete bond graph after charge assignment, including the drug–sulfur bond.
assert {tuple(sorted((a.index,b.index))) for a,b in cap.bonds()}=={tuple(sorted((int(l[:3])-1,int(l[3:6])-1))) for l in Path('cap.sdf').read_text().splitlines()[98:196]}
pnb=ff(ps,mm.NonbondedForce);cnb=ff(cs,mm.NonbondedForce);gnb=ff(gs,mm.NonbondedForce)
chains=top.addChain('A');pmap={};cmap={};gmap={}
ci={'N':3,'CA':4,'C':5,'O':6,'CB':7,'SG':8,'H':11,'HA':12,'HB2':13,'HB3':14}
# Keep ff14SB peptide charges, GAFF2/AM1-BCC on the side chain and ligand.
for r in pep.residues():
    res=top.addResidue(r.name,chains,str(r.index+1))
    for a in r.atoms():
        i=a.index
        if r.index==11 and a.name=='HG':continue
        params=pnb.getParticleParameters(i);vec=px[i]
        if r.index==11 and a.name in ('CB','SG','HB2','HB3'):
            params=cnb.getParticleParameters(ci[a.name]);vec=d['cap'][ci[a.name]]
        j=particle(res,a.name,a.element,vec,ps.getParticleMass(i),params)
        pmap[i]=j
        if r.index==11:cmap[ci[a.name]]=j
sg=cmap[8]
terms(pep,ps,pmap,'pep')
lig=top.addResidue('SOT',chains,'303')
for i in range(16,88):
    a=list(cap.atoms())[i]
    cmap[i]=particle(lig,a.name,a.element,d['cap'][i],cs.getParticleMass(i),cnb.getParticleParameters(i))
terms(cap,cs,cmap,'cap')
def charge(i):return nb.getParticleParameters(i)[0].value_in_unit(u.elementary_charge)
q=sum(charge(j) for j in cmap.values())
print('Uncorrected adduct charge',q)
assert abs(q)<.5
for i in [7,8,13,14]+list(range(16,88)):
    j=cmap[i];_,s,e=nb.getParticleParameters(j)
    nb.setParticleParameters(j,charge(j)-q/76,s,e)
res=top.addResidue('GDP',chains,'302')
for a in gdp.atoms():
    i=a.index;gmap[i]=particle(res,a.name,a.element,gx[i],gs.getParticleMass(i),gnb.getParticleParameters(i))
terms(gdp,gs,gmap,'gdp')
# Generate water and ion parameters from the bundled OpenMM amber14/tip3p.xml.
wt=app.Topology();ch=wt.addChain()
for name,z in [('MG',12),('K',19),('CL',17)]:
    wt.addAtom(name,app.Element.getByAtomicNumber(z),wt.addResidue(name,ch))
wr=wt.addResidue('HOH',ch)
o=wt.addAtom('O',app.element.oxygen,wr)
for name in ('H1','H2'):wt.addBond(o,wt.addAtom(name,app.element.hydrogen,wr))
ws=app.ForceField('amber14/tip3p.xml').createSystem(wt,rigidWater=True)
wnb=ff(ws,mm.NonbondedForce)
params=[(a.name,a.element,ws.getParticleMass(i),wnb.getParticleParameters(i)) for i,a in enumerate(wt.atoms())]
def solvent(r,i,v):
    name,elem,m,prm=params[i]
    return particle(r,name,elem,v,m,prm)
mg=solvent(top.addResidue('MG',chains,'301'),0,d['mg'])
nsolute=len(coords)
assert abs(sum(map(charge,range(nsolute)))+8)<.0001
ch=top.addChain('B')
for i,v in enumerate(d['ions']):
    k=1 if i<37 else 2
    solvent(top.addResidue(params[k][0],ch),k,v)
ch=top.addChain('W')
assert ws.getNumConstraints()==3
lengths=[ws.getConstraintParameters(i) for i in range(3)]
for w in np.concatenate([d['crystal'],d['water']]):
    r=top.addResidue('HOH',ch);start=len(coords)
    for i in range(3):solvent(r,3+i,w[i])
    connect(start,start+1);connect(start,start+2)
    for i,j,L in lengths:system.addConstraint(start+i-3,start+j-3,L)
assert abs(sum(map(charge,range(nsolute+66))))<.0001
assert len(set(tuple(sorted(e)) for e in edges))==len(edges)
assert tuple(sorted([sg,cmap[16]])) in [tuple(sorted(e)) for e in edges]
nb.createExceptionsFromBonds(edges,1/1.2,.5)
vectors=tuple(mm.Vec3(*row) for row in np.diag(box))
system.setDefaultPeriodicBoxVectors(*vectors);top.setPeriodicBoxVectors(vectors)
coords=np.array(coords)/10
distances=np.array([np.linalg.norm(coords[i]-coords[j]) for i,j in edges])
print('Bond range nm',distances.min(),distances.max())
assert distances.max()<.21 and distances.min()>.07
print('Particles',len(coords),'solute',nsolute,'edges',len(edges),'constraints',system.getNumConstraints())
with open('initial.pdb','w') as out:app.PDBFile.writeFile(top,coords*u.nanometer,out)
np.savez('start.npz',coords=coords,box=box,sg=sg,lig=cmap[16],mg=mg,solute=nsolute,heavy=[i for i,a in enumerate(atoms[:mg+1]) if a.element.atomic_number!=1],ca=[i for i,a in enumerate(atoms) if a.name=='CA' and a.residue.index<166],bonds=edges)
Path('system.xml').write_text(mm.XmlSerializer.serialize(system))
