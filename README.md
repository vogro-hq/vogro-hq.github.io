# VoGro Labs

VoGro Labs is the scientific wing of [VoGro](https://vogro.org/), an app that connects volunteers.

[**KRAS in motion**](https://vogrolabs.com) introduces our comparison of 60 snapshots from five simulations of KRAS G12C bound to sotorasib.

[Read the analysis](https://github.com/harshilshahxyz/kras-g12c-dynamics/blob/v1.0.0/docs/replicas/README.md) · [Browse the research code](https://github.com/harshilshahxyz/kras-g12c-dynamics) · [View the archived release on Zenodo](https://doi.org/10.5281/zenodo.25122331)

## What moves

The blue ribbon marks Switch I, residues 25–40. The animation shows the first of the five runs. We aligned 12 snapshots of the protein backbone, from 0.78 to 9.35 microseconds, so that movement within KRAS is visible in a fixed view. The time slider follows simulation time. Playback reverses at the end.

Only the 12 sampled positions come directly from the simulation. We interpolated the backbone coordinates for the frames in between. These transitions illustrate the differences between snapshots. They cannot establish the path or speed of a molecular event.

The coordinates come from Tatu Pantsar’s [KRAS(G12C)–AMG 510 simulation data, v1.0.2](https://doi.org/10.5281/zenodo.3711537), available under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See the [original study](https://doi.org/10.1038/s41598-020-68950-y). C. Mohr’s [PDB 6OIM](https://www.rcsb.org/structure/6OIM) provided the viewing orientation and fixed helix and sheet annotations. The [original still](kras-6oim.png) shows that crystal structure.

[Rendering method and code](render/) · [Animation (MP4)](kras-run-1.mp4)

GitHub Pages serves the static site from the root of the `main` branch. The homepage also opens locally from `index.html` with no build step.
