# KRAS in motion | Simulation methods

Open `explore.html` at the site root in a WebGL 2 browser. It contains the models and measurements, so you can use it offline. No trajectory is sent to a server.

The default view automatically replays the [all-atom pilot](atomistic/README.md) unless reduced motion is enabled. [Download v1.1.0 with all four trajectories](https://doi.org/10.5281/zenodo.25131667). The instructions below cover the original elastic network and the published samples. To rebuild the current viewer, keep the committed pilot.json beside data.json.

Choose Switch I (25–40), Switch II (58–72) or sotorasib to center and magnify the region. Drag or use the arrow keys to rotate, use + or − to zoom, and reset to return to the whole protein. The globe toggles the translucent outline. Each frame uses the same 165 Cα sites to draw an approximate envelope from a Gaussian density field. This visual aid cannot measure solvent accessibility or pocket volume.

## Compare drugs

Open the [comparison](https://vogrolabs.com/explore.html?compare=1) or select **Compare drugs**. All three panels share orientation, zoom and sample index. On a small screen choose a drug to view it while retaining all three distance readouts. Rows 1/A/A through 5/E/E group independent simulations by position in the source lists. Sample times can differ. Only the original sotorasib viewer offers the pilot and spring simulation.

The [three-inhibitor study](https://github.com/harshilshahxyz/kras-g12c-dynamics/tree/06eacee6d020c73e78aa443bff4a43047e953105/studies/three-inhibitors) specifies the inputs, selection and calculations. To regenerate `comparison.json`, follow its collection instructions and use that study’s Python dependencies. Run `python compare.py /path/to/kras-g12c-dynamics` here, optionally adding a second path to a cache containing `runs/`. Then run `python pack.py` in the viewer environment. The committed comparison file suffices to repack the viewer.

The generator verifies file hashes, recorded times and all 180 minimum heavy-atom distances before saving display data. It aligns 133 non-switch Cα positions to the first original published sotorasib sample. The rendered ribbon uses a reduced cubic spline through residues 2–165. Inhibitor and Lys16 shapes use smoothed 1 Å voxels within 1.65 Å of a heavy atom. These approximate shapes cannot be used to measure atom distances. The CSV preserves the original analysis values. We omit source trajectories, raw coordinates and topologies from this comparison.

Source simulations by [Tatu Pantsar](https://doi.org/10.5281/zenodo.3711537) (sotorasib, CC BY 4.0) and Renne Leini and Tatu Pantsar ([divarasib](https://doi.org/10.5281/zenodo.8332412), [olomorasib](https://doi.org/10.5281/zenodo.8332200)). See the [source inventory](https://github.com/harshilshahxyz/kras-g12c-dynamics/blob/main/data/README.md) for reuse information. The Zenodo simulation kit below predates this comparison.

## Citation and reuse

Shah, H. (2026). *KRAS in motion – All-atom and elastic-network simulations of sotorasib-bound KRAS G12C* (1.1.0) [Software]. Zenodo. [10.5281/zenodo.25131667](https://doi.org/10.5281/zenodo.25131667)

For the original spring release alone, cite the first version.

Shah, H. (2026). *KRAS in motion – Interactive elastic-network simulations of sotorasib-bound KRAS G12C* (1.0.0) [Software]. Zenodo. [10.5281/zenodo.25130736](https://doi.org/10.5281/zenodo.25130736)

Harshil Shah’s original simulator code is available under the [MIT License](LICENSE). Original simulation outputs and documentation are available under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Third-party materials retain their original licenses. Please credit the data sources listed below.

## Three ways to explore

- **Spring model** plays three precomputed OpenMM trajectories. Select 1, 2 or 3. Play or scrub through the run and compare the displacement of each switch with the whole protein.
- **+ Simulate** creates a 100 ps trajectory on the device using the same spring network. Pick a temperature and seed, then start. The star returns to that custom run. Save its coordinates and measurements before generating another run or closing the page. To compare different temperatures with the same noise sequence, reuse the same browser seed.
- **Published runs** shows 12 frames per run from five simulations by Tatu Pantsar. Use a region row to jump to that region's closest match. For example, Run 1 snapshot 3 picks snapshot 7 overall, 10 for Switch I and 2 for Switch II. These are structural similarities and say nothing about the temporal order of a transition.

## What changed in the new runs?

Mean per-residue root-mean-square fluctuation (RMSF) in ångströms over model times 200.5–1,000 ps follows. All three runs use the same starting shape and spring network.

| OpenMM seed | Mean kinetic temperature | Residues 2–166 | Switch I, 25–40 | Switch II, 58–72 |
| --- | ---: | ---: | ---: | ---: |
| 1201 | 300.67 K | 0.446 | 0.543 | 0.651 |
| 1202 | 299.56 K | 0.447 | 0.543 | 0.671 |
| 1203 | 299.99 K | 0.445 | 0.540 | 0.650 |

In this particular network Switch II fluctuated more than Switch I across all three seeds. Spring connectivity depends on the starting geometry. The runs only test sensitivity to thermal noise within one model. They do not establish a general property of KRAS or a drug effect. The 200 ps initial exclusion is an analysis choice, with no claim of convergence.

The live chart reports a different quantity, RMSD from the initial shape at each displayed time. For the table above we instead measured each site's RMS displacement around its own time-averaged position after alignment, then averaged over sites. The published mode shows RMSD to each region's best match among 11 alternatives, using one global fit for each pair.

## Model definition

The starting structure is the first primary snapshot of Full replica 1, frame 780 at 0.7800016 μs. Coordinates are aligned, rounded to 0.0001 Å and centered. Each protein alpha carbon has effective mass 110 Da. Cys12 CB and SG and 41 sotorasib heavy sites have effective mass 16 Da apiece. The 208 sites are connected by 2,945 springs. Each spring contributes ½ k (r − r₀)² where r₀ is the starting separation. The first applicable rule below wins.

| Pair | Initial cutoff | k in kJ mol⁻¹ nm⁻² |
| --- | ---: | ---: |
| Explicit bonds from Cys12 CA through the side chain and drug, including internal drug bonds | All bonded pairs | 100,000 |
| Consecutive alpha carbons | 1.2 nm | 40,000 |
| Other alpha-carbon pairs | 1.2 nm | 500 |
| Two sites outside the alpha-carbon trace | 0.65 nm | 5,000 |
| Alpha carbon and any other site | 0.80 nm | 250 |

These are illustrative effective masses, stiffnesses and cutoffs chosen for this prototype. No fit to the study outcomes or an experimental timescale was performed. The model has no explicit solvent, GDP, magnesium, long-range electrostatics, excluded volume or atomistic treatment of chemistry. It cannot simulate dissociation, ligand affinity, state populations, real transition rates or therapeutic effects. The bound geometry and the Cys12 link are imposed. See the [review of elastic network models](https://pmc.ncbi.nlm.nih.gov/articles/PMC6274762/).

The three precomputed trajectories use OpenMM's Reference platform, a LangevinMiddle integrator at 300 K with friction 5 ps⁻¹, a 4 fs step, center-of-mass velocity removal each step and 250,000 steps each. Initial velocity seeds are the reported seeds plus 10,000. Model time is internal to the integrator. Each run saves the start and every 125th step. The viewer uses every tenth saved frame, packed at 0.001 Å precision, with chart values from the uncompressed calculation. Playback shows individual samples.

The separate browser implementation uses the same spring list exported from OpenMM. It runs 25,000 BAOAB steps at 275, 300 or 325 K with 4 fs steps, 5 ps⁻¹ friction, center-of-mass velocity removal and seeded Gaussian noise. It checks the mean kinetic temperature after the first 20 ps and saves every 0.5 ps. It uses a polar decomposition for least-squares alignment. Matching seed numbers across engines do not imply matching noise sequences.

## Files and reproduction

Run from this directory in Python 3.11. The supplied data.json is enough to simulate. The full saved trajectories and CSV files are under results in the downloadable kit. A site checkout can regenerate the results.

```sh
python3.11 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python simulate.py --seeds 4101 4102 --ps 500 --kelvin 300 --out trial
```

To regenerate the three defaults and rebuild the standalone HTML with Node and npm installed, run the following. The default simulation writes the three named outputs again. With existing kit results, skip the first command to preserve them.

```sh
python simulate.py
python verify.py
npm ci
python pack.py
```

- `results/seed-*.npz` contains aligned coordinates in Å (2,001 × 208 × 3), model times in ps, seed, temperature, step and friction. Indices 0–164 follow residues 2–166, 165 and 166 are Cys12 CB and SG, and 167–207 are sotorasib heavy sites in CMS order. JSON coordinate downloads use the same ordering.
- `results/seed-*.csv` contains time, kinetic temperature, energies and three RMSDs. `fluctuations-*.csv` contains alpha-carbon RMSF. Browser exports cover displayed frames.
- `data.json` holds the 60 selected structures, times, zero-based match indices, RMSDs and display bonds. To re-extract it, install mdtraj==1.11.1.post2 and run `python extract.py /path/to/kras-g12c-dynamics` with the [verified replica cache](https://github.com/harshilshahxyz/kras-g12c-dynamics/tree/v1.0.0/docs/replicas) populated. The extractor checks fragment hashes, archive coordinates and times, connectivity, distances, and all 180 nearest-match identities. The published snapshot display stays pinned to these data.
- `verify.py` checks all full trajectories against their tables, the initial structure, spring count, temperatures and attachment distances. Passing numerical checks does not validate the physical model against experiments.

## Attribution

Tatu Pantsar, [KRAS(G12C)–AMG 510 simulation data, v1.0.2](https://doi.org/10.5281/zenodo.3711537), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Frames were selected, unwrapped, subsetted, aligned and rounded. One selected structure supplied spring rest lengths for new coarse-grained dynamics. See the [original paper](https://doi.org/10.1038/s41598-020-68950-y). Sampling and matches come from [Harshil Shah's analysis](https://doi.org/10.5281/zenodo.25122331). The ribbon uses simplified, fixed secondary structure intervals from [C. Mohr, PDB 6OIM](https://www.rcsb.org/structure/6OIM). Three.js is distributed under the MIT license embedded in explore.html.
