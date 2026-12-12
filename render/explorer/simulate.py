"""New, seeded elastic-network dynamics from one sotorasib-bound KRAS structure."""
import argparse
import csv
import json
from pathlib import Path

import numpy as np
import openmm as mm
from openmm import unit as u

dt = 0.004  # ps
stride = 125  # one frame every 0.5 ps
regions = [slice(0,165), slice(23,39), slice(56,71)]
labels = ["whole", "switch_i", "switch_ii"]


def network(x, bonds):
    # Bead masses in daltons. The same effective mass for each non-CA site.
    system = mm.System()
    springs = mm.HarmonicBondForce()
    for i in range(len(x)):
        system.addParticle(110 if i < 165 else 16)
    pairs = set(map(tuple, bonds))
    for i,j in zip(*np.triu_indices(len(x),1)):
        d = np.linalg.norm(x[i]-x[j])
        if (i,j) in pairs:
            k = 100000
        elif j < 165:
            if d > 1.2:
                continue
            k = 40000 if i+1 == j else 500
        elif i >= 165:
            if d > 0.65:
                continue
            k = 5000
        else:
            if d > 0.80:
                continue
            k = 250
        springs.addBond(int(i),int(j),d,k)
    system.addForce(springs)
    system.addForce(mm.CMMotionRemover(1))
    return system


def align(x, reference):
    x = x-x[:165].mean(axis=0)
    a,_,b = np.linalg.svd(x[:165].T @ reference[:165])
    a[:,-1] *= np.sign(np.linalg.det(a @ b))
    return x @ (a @ b)


def simulate(output, seed, duration, temperature, x, bonds):
    system = network(x,bonds)
    thermostat = mm.LangevinMiddleIntegrator(temperature, 5.0, dt)
    thermostat.setRandomNumberSeed(seed)
    ctx = mm.Context(system,thermostat,mm.Platform.getPlatformByName("Reference"))
    ctx.setPositions(x)
    ctx.setVelocitiesToTemperature(temperature, seed+10000)
    print(f"Seed {seed}, {system.getNumParticles()} beads, {system.getForce(0).getNumBonds()} springs",flush=True)
    frames, rows = [],[]
    for sample in range(2*duration+1):
        if sample:
            thermostat.step(stride)
        state = ctx.getState(getPositions=True,getEnergy=True)
        y = state.getPositions(asNumpy=True).value_in_unit(u.nanometer)
        coords = 10*align(y,x)
        kinetic = state.getKineticEnergy().value_in_unit(u.kilojoules_per_mole)
        potential = state.getPotentialEnergy().value_in_unit(u.kilojoules_per_mole)
        temp = 2*kinetic/((3*len(x)-3)*0.008314462618)
        if not np.isfinite(coords).all() or not np.isfinite(temp+potential):
            raise ValueError("Nonfinite state")
        frames.append(coords)
        rmsd = [np.sqrt(np.mean(np.sum((coords[r]-10*x[r])**2,axis=1))) for r in regions]
        rows.append([sample*dt*stride,temp,kinetic,potential,*rmsd])
    xyz = np.array(frames)
    retained = xyz[len(xyz)//5+1:]
    rmsf = np.sqrt(np.mean(np.sum((retained-retained.mean(axis=0))**2,axis=-1),axis=0))
    tmean = np.mean(rows[len(xyz)//5+1:],axis=0)[1]
    assert abs(tmean-temperature)<0.05*temperature
    link = np.linalg.norm(xyz[:,166]-xyz[:,167],axis=1)
    assert np.max(np.abs(link-link[0]))<0.35
    steps = np.linalg.norm(np.diff(xyz[:,:165],axis=1),axis=2)
    assert steps.min()>2.5 and steps.max()<5.1
    print(f"Mean kinetic T {tmean:.2f} K, Cys link {link.min():.2f}–{link.max():.2f} Å, region mean RMSF (Å)",[round(rmsf[r].mean(),3) for r in regions],flush=True)
    np.savez_compressed(output/f"seed-{seed}.npz",coords_A=xyz.astype('f4'),time_ps=np.array(rows)[:,0],
                        seed=seed,temperature_K=temperature,step_ps=dt,friction_per_ps=5.0)
    with (output/f"seed-{seed}.csv").open("w",newline="") as f:
        writer = csv.writer(f)
        writer.writerow(["model_time_ps","kinetic_temperature_K","kinetic_kJ_mol","potential_kJ_mol"]+[l+"_rmsd_A" for l in labels])
        writer.writerows(np.round(rows,6))
    with (output/f"fluctuations-{seed}.csv").open("w",newline="") as f:
        writer = csv.writer(f)
        writer.writerow(["residue","rmsf_A"])
        writer.writerows(zip(range(2,167),rmsf[:165].round(6)))


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--seeds",type=int,nargs="+",default=[1201,1202,1203])
    p.add_argument("--ps",type=int,default=1000)
    p.add_argument("--kelvin",type=float,default=300.)
    p.add_argument("--out",type=Path,default=Path("results"))
    args = p.parse_args()
    if args.ps<50 or not 50<=args.kelvin<=400 or not all(0<s<2**31-10000 for s in args.seeds):
        p.error("Use at least 50 model ps, 50–400 K and positive 31-bit seeds below 2147473648.")
    args.out.mkdir(exist_ok=True,parents=True)
    data = json.loads(Path(__file__).with_name("data.json").read_text())
    x = np.array(data["runs"][0]["frames"][0])/10
    x -= x[:165].mean(axis=0)
    for seed in args.seeds:
        simulate(args.out,seed,args.ps,args.kelvin,x,data["bonds"])
