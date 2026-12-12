"""Short explicit-water NVT pilot, 300 K target. Report ps and nm."""
import time, sys
from pathlib import Path
import numpy as np
import openmm as mm
from openmm import unit as u
t0=time.time()
d=np.load('start.npz')
system=mm.XmlSerializer.deserialize(Path('system.xml').read_text())
x=d['coords']
keep=mm.CustomExternalForce('0.5*restraint*periodicdistance(x,y,z,x0,y0,z0)^2')
keep.addGlobalParameter('restraint',1000.)
for name in ['x0','y0','z0']:keep.addPerParticleParameter(name)
for i in d['heavy']:keep.addParticle(int(i),x[i])
system.addForce(keep)
integrator=mm.LangevinMiddleIntegrator(300,2,.001)
integrator.setConstraintTolerance(1e-5)
integrator.setRandomNumberSeed(12041)
platform=mm.Platform.getPlatformByName(sys.argv[1])
props={'Threads':'6'} if sys.argv[1]=='CPU' else {'Precision':'mixed'}
ctx=mm.Context(system,integrator,platform,props)
ctx.setPositions(x)
dof=len(x)*3-system.getNumConstraints()-3
def record(label):
    s=ctx.getState(getPositions=True,getEnergy=True)
    xyz=s.getPositions(asNumpy=True).value_in_unit(u.nanometer)
    temp=2*s.getKineticEnergy().value_in_unit(u.kilojoules_per_mole)/(dof*.008314462618)
    energy=s.getPotentialEnergy().value_in_unit(u.kilojoules_per_mole)
    length=np.linalg.norm(xyz[d['sg']]-xyz[d['lig']])*10
    print(label,round(time.time()-t0,2),round(energy,3),round(temp,2),round(length,4),flush=True)
    assert np.isfinite(energy+temp) and np.isfinite(xyz).all()
    return xyz.copy(),[s.getTime().value_in_unit(u.picosecond),energy,temp,length]
record('start')
mm.LocalEnergyMinimizer.minimize(ctx,30.,350)
pos,stats=record('min')
np.save('min.npy',pos)
ctx.setVelocitiesToTemperature(80,12042)
for j,(k,T,steps) in enumerate([(1000,100,500),(1000,200,500),(1000,300,1000),(250,300,1000),(0,300,1000)]):
    ctx.setParameter('restraint',k)
    integrator.setTemperature(T)
    integrator.step(steps)
    _,q=record('warm'+str(j))
    assert q[2]<500 and 1.5<q[-1]<2.2
integrator.setStepSize(.002)
state=ctx.getState(getPositions=True,getVelocities=True,getParameters=True)
Path('warm.xml').write_text(mm.XmlSerializer.serialize(state))
frames=[];metrics=[]
for j in range(101):
    if j:integrator.step(50)
    pos,q=record('free'+str(j));assert 240<q[2]<370 and 1.5<q[-1]<2.2
    frames.append(pos.astype('f4'));metrics.append(q)
    if j in (10,25,50,100):
        np.savez('frames.npz',positions_nm=frames,metrics=metrics)
Path('end.xml').write_text(mm.XmlSerializer.serialize(ctx.getState(getPositions=True,getVelocities=True,getParameters=True)))
