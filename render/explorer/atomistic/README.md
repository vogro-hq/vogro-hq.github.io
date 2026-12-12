# KRAS G12C in explicit water | All-atom pilot

[Open the viewer](https://vogrolabs.com/explore.html) · [Measurements](pilot.csv) · [Displayed coordinates](../pilot.json)

This is an early relaxation test of a rebuilt system. [Version 1.1.0](https://doi.org/10.5281/zenodo.25131667) includes the complete PDB and DCD files in render/explorer/atomistic/. The [spring model release](https://doi.org/10.5281/zenodo.25130736) predates this pilot. Its DOI covers the spring model and the earlier comparison viewer only.

## What played

One unrestrained 10 ps segment of OpenMM dynamics, recorded every 0.1 ps for 101 frames including the start. Playback loops back to frame zero. There is no interpolation. Users with reduced motion enabled can start playback manually. The viewer loads the saved coordinates directly. The browser's separate interactive simulator uses an elastic network.

| Component | Count |
| --- | ---: |
| KRAS G12C residues | 166 |
| Protein atoms | 2,629 |
| Covalent sotorasib atoms | 72 |
| GDP atoms | 40 |
| Magnesium ions | 1 |
| Potassium and chloride ions | 37 and 29 |
| TIP3P water molecules | 10,255 |
| Total atoms | 33,573 |

The viewer displays a subset. Its JSON download contains 1,400 positions per frame, including solute heavy atoms and four water oxygens. The default representation shows a ribbon for residues 2–166, Cys12, drug, nucleotide, magnesium and water oxygens. Protein sticks show additional heavy atoms. The site's pilot.json encodes coordinates as signed 16-bit little-endian integers in 0.001 Å units, frame then site then xyz, in the Base64 packed field. Site metadata uses zero-based source indices and one-based topology residue numbers. The switch and backbone RMSDs compare each frame with the first saved frame after one least-squares fit over alpha carbons 2–166. Time zero in the chart follows the setup period.

## Model and assumptions

We selected frame 780 (about 0.78 μs) of Full replica 1 from [Tatu Pantsar’s data, v1.0.2](https://doi.org/10.5281/zenodo.3711537) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See the [original study](https://doi.org/10.1038/s41598-020-68950-y). We verified the required input hashes and matched the 165 centered alpha carbons to [Shah’s reference archive](https://doi.org/10.5281/zenodo.25122331). The source CMS contains invalid or zeroed force constants. We rebuilt the interactions, so this is a distinct pilot with no continuity of velocities, energies or simulation time with the published run.

- The starting coordinates retain protein heavy atoms, the inhibitor, GDP, Mg²⁺, solvent and monovalent ions from the source box. The two original virtual sites were discarded. AmberTools rebuilt protein and GDP hydrogens. A standard charged carboxylate replaces the terminal C–H at His166, with OXT placed along the terminal H direction. Histidines 27 and 166 use HID, and 94 and 95 use HIE.
- The protein uses Amber ff14SB. For the neutral Cys12 adduct we capped the modified residue with acetyl and N-methylamide groups, used GAFF2 and AM1-BCC, then removed the caps. Terms that involve the sulfur or drug come from this model. The other protein bonded terms use ff14SB. CB, HB2, HB3, SG and drug sites retain the GAFF2 nonbonded parameters with the 0.021299 e charge residual subtracted uniformly across those 76 sites. We built Amber 1–4 scaling and exclusions from the final bond graph. The drug remains attached by construction. Several GAFF2 parameters use analogy or default assignments. This custom interface needs independent force-field validation.
- GDP carries charge −3 with the [Meagher, Redman and Carlson phosphate parameters](https://personalpages.manchester.ac.uk/staff/Richard.Bryce/amber/index.html) from the [HTMD mirror](https://github.com/Acellera/htmd/tree/c5f7abf7e1d5dc72724b41fe33bed7a644a52e83/htmd/share/builder/amberfiles/cofactors). OpenMM's amber14/tip3p.xml supplies TIP3P and ion terms. The neutral periodic cube has side 6.981902 nm. We used PME, a 1 nm direct-space cutoff and a long-range dispersion correction.
- We minimized with solute heavy-atom position restraints for up to 350 iterations. With 1 fs steps, the thermostat targets were 100 K for 0.5 ps, 200 K for 0.5 ps and 300 K for 3 ps. Restraint strength was 1,000 kJ mol⁻¹ nm⁻² for 2 ps, then 250 for 1 ps and zero for 1 ps. Recording used 2 fs steps at fixed volume, a LangevinMiddle integrator at 300 K and 2 ps⁻¹ friction, rigid water and constrained bonds to hydrogen. CPU platform, six threads, integrator seed 12041 and velocity seed 12042.

## Checks and limits

Mean kinetic temperature was 300.06 K across the 101 saved frames. The Cys12 sulfur–drug carbon distance ranged from 1.76 to 1.95 Å. Six oxygen atoms remained within 2.6 Å of Mg²⁺ at each saved time, contributed by Ser17, GDP and four waters. These are short-run geometry checks with correlated frames. They do not establish equilibration, kinetics, transition frequencies, affinity or efficacy. Independent parameter checks and substantially longer replicate trajectories would be needed for a dynamics study. Fixed topology cannot describe covalent reaction chemistry.

## Reproduction

Use a fresh working directory containing the scripts in this directory and a copy of the viewer’s data.json. Python 3.11, NumPy 2.4.6, OpenMM 8.6.1 and MDTraj 1.11.1.post2 were used. Install AmberTools 24.8 in a separate conda-forge prefix named amber in that working directory. The research checkout needs its [replica cache](https://github.com/harshilshahxyz/kras-g12c-dynamics/tree/v1.0.0/docs/replicas). The scripts write outputs in the working directory. Keep a separate copy of any prior results.

```sh
python fetch_gdp.py
python prepare.py /path/to/kras-g12c-dynamics
bash runprep.sh
amber/bin/tleap -f protein.in
python build.py
python run.py CPU
python export.py
```

Numerical trajectories need not be bitwise identical across machines. The build verifies the charge, cap connectivity and bond lengths. The exporter checks for finite states, trajectory shape, geometry and the six oxygen neighbors observed in this particular pilot. A divergent rerun that fails a check needs inspection. To rebuild the offline viewer use the [parent instructions](../README.md) with the exported pilot.json.
