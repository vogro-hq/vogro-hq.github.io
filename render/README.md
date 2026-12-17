# Homepage snapshot

The image shows residues 1–166 of wild-type KRAS from the KRAS–RAF1 simulation by [Xiao et al.](https://doi.org/10.5281/zenodo.13989093) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). Switch II (58–72) is blue. The rendering omits RAF1, nucleotide and solvent. At 507 ns the pocket met the onset criteria for the first correctly forecast reopening in the wild-type continuation. Time is relative to the first saved frame, 100 ps after production began.

With the dependencies in `render/requirements.txt`, run `python render/forecast.py /path/to/WT.prmtop /path/to/WT-0-1.nc` from the repository root. The script reads frame 70 (zero-based) of the second segment, checks its timestamp, reconstructs the backbone across periodic boundaries and renders `kras-switch.png` with PyMOL.

# Rendering the KRAS animation

We use the 12 primary snapshots from the first full-length run of [Tatu Pantsar’s dataset](https://doi.org/10.5281/zenodo.3711537) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). The analysis release identifies these frames at indices 780, 1560 and so on through 9360. The animation contains no newly simulated trajectory.

1. `prepare.py` checks SHA-256 digests of the cached fragments, reads the N, Cα, C and O atoms of chain A, residues 2–166, and reassembles the backbone across periodic boundaries. All 1,980 Cα positions and 12 timestamps are checked against the archived analysis after centering and before alignment.
2. A least-squares fit aligns each snapshot to the first using all 165 Cα atoms. The view uses a single rotation into the reference orientation of [PDB 6OIM](https://www.rcsb.org/structure/6OIM). Helix and sheet annotations are held fixed for visual continuity.
3. `render.py` interpolates the aligned 3D positions, easing at each sample. PyMOL renders 265 frames from one camera. Every 24th frame corresponds to a sampled structure. Intermediate frames are illustrative and have no independent physical interpretation.
4. `encode.py` writes a 22-second silent H.264 loop at 24 frames per second. The return trip plays the existing frames in reverse. The poster is frame zero.

## Reproduction

The website runs without Python. These steps are only for rebuilding its media. The original render used Python 3.11 on Apple Silicon. PyMOL wheel availability varies with platform.

The [v1.0.0 analysis](https://github.com/harshilshahxyz/kras-g12c-dynamics/tree/v1.0.0/docs/replicas) describes how to populate `data/processed/replica_frames` with `python -m scripts.replica_frames`. The input directory below is that analysis checkout, with the cache populated. The second input is the PDB-format [6OIM reference](https://files.rcsb.org/download/6OIM.pdb). From the website repository root, the commands write to a separate build directory.

```sh
python -m pip install -r render/requirements.txt
mkdir -p build
cd build
python ../render/prepare.py /path/to/kras-g12c-dynamics /path/to/6OIM.pdb
python ../render/render.py 960 0 265 1
python ../render/encode.py
```

The outputs are `kras-run-1.png` and `kras-run-1.mp4`. Only the two rendered files belong at the site root. The cache and intermediate coordinates stay local.

## Interactive comparison

The interactive figure on the structures page uses the primary snapshots from the latest committed tables. The command `python render/matches.py /path/to/kras-g12c-dynamics` converts the two checked-out CSV tables into the small local file `matches.js`. It checks the five totals against the original summary and preserves the three closest matches for each snapshot. Indices refer only to other snapshots within the same run.
