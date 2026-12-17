# VoGro Labs

VoGro Labs is the scientific wing of [VoGro](https://vogro.org/), an app that connects volunteers.

[**KRAS in motion**](https://vogrolabs.com) asks [when a KRAS pocket will reopen](https://vogrolabs.com/research/reopenings/). The site builds the comparison from archived alert decisions. Each bar uses the same scale. One wild-type trajectory accounts for the net increase of 11 correct alerts and 13 false alarms.

- [Original 30 µs study](https://vogrolabs.com/research/reopenings/original/) — overlapping windows from three wild-type simulations by [T. F. Guclu](https://zenodo.org/records/24536911). The original downloads remain at their previous addresses.
- [6 µs test](reopenings/KRAS-v2-continuation.zip) — four KRAS–RAF1 continuations by [Xiao et al.](https://zenodo.org/records/13989093). The homepage shows KRAS from the wild-type run at 507 ns. [Rendering instructions](render/README.md) describe the image.
- [Exploratory history analysis](reopenings/KRAS-history-analysis.zip) — reuses those continuations and includes GDP runs from [Zhouyq](https://zenodo.org/records/20280013). The thresholds were chosen after inspecting outcomes. All three source datasets are licensed under CC BY 4.0.

[Research](https://vogrolabs.com/research/) lists the other projects, including the separate three-drug comparison. The simulator replays the sotorasib-bound pilot.

[Read the analysis](https://github.com/harshilshahxyz/kras-g12c-dynamics/blob/v1.0.0/docs/replicas/README.md) · [Browse the research code](https://github.com/harshilshahxyz/kras-g12c-dynamics) · [View the archived release on Zenodo](https://doi.org/10.5281/zenodo.25122331)

## Simulate KRAS in 3D

[Open the explorer](https://vogrolabs.com/explore.html) to replay a new [10 ps all-atom pilot](render/explorer/atomistic/), generate a local spring simulation or explore 60 published snapshots. The new model holds the drug in place by design and describes small fluctuations. It does not contribute to the published counts. [Methods and rebuild instructions](render/explorer/README.md) identify the fixed inputs and limitations.

[Download both models and their full trajectories on Zenodo](https://doi.org/10.5281/zenodo.25131667) · [Simulator code](render/explorer/)

## SimpleFold2 comparison

[Explore the pilot](https://vogrolabs.com/simplefold2/). Five SimpleFold2-850M predictions are compared with 60 MD snapshots from the same KRAS–sotorasib study. The static viewer displays aligned alpha-carbon traces only. The five study CSVs, methods and geometry checks are on that page. The frozen results in `simplefold2/` are separate from both the linked Zenodo releases and the dynamically updated research reports. Publication verifies the traces against the reported switch distances. The site does not run inference or distribute model weights.

## Comparing the snapshots

The [interactive figure](https://vogrolabs.com/research/structures/#sotorasib-results) shows the nearest match for each of the 60 snapshots. For 47 snapshots, at least one switch selected a different neighbor than the whole protein did. Across all five runs the counts stayed at or below the median for 5,950 other pairs of segments matched by length.

The annotated binding-site illustration shows sotorasib and both switches in [C. Mohr’s crystal structure, PDB 6OIM](https://www.rcsb.org/structure/6OIM). The animation and interactive comparison use the simulation data credited below.

## What moves

In the Run 1 video, the blue ribbon marks Switch I, residues 25–40. The separate video under Methods shows the first of the five runs. We aligned 12 snapshots of the protein backbone, from 0.78 to 9.35 microseconds, so that movement within KRAS is visible in a fixed view. The time slider follows simulation time. Playback reverses at the end.

Only the 12 sampled positions come directly from the simulation. We interpolated the backbone coordinates for the frames in between. These transitions illustrate the differences between snapshots. They cannot establish the path or speed of a molecular event.

The coordinates come from Tatu Pantsar’s [KRAS(G12C)–AMG 510 simulation data, v1.0.2](https://doi.org/10.5281/zenodo.3711537), available under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See the [original study](https://doi.org/10.1038/s41598-020-68950-y). C. Mohr’s [PDB 6OIM](https://www.rcsb.org/structure/6OIM) provided the viewing orientation and fixed helix and sheet annotations. The [original still](kras-6oim.png) shows that crystal structure.

[Rendering method and code](render/) · [Animation (MP4)](kras-run-1.mp4)

## How the research reaches the website

[Research](https://vogrolabs.com/research/) and [Data tables](https://vogrolabs.com/research/tables/) are built from the public `main` branch of [harshilshahxyz/kras-g12c-dynamics](https://github.com/harshilshahxyz/kras-g12c-dynamics). Every report links to the exact revision used. The Zenodo link identifies the frozen v1.0.0 release.

The [publishing workflow](https://github.com/vogro-hq/vogro-hq.github.io/actions/workflows/publish.yml) runs on pushes to this site's `main` branch. At 13 and 43 minutes past the hour it checks the research repository against [the published revision](https://vogrolabs.com/research/revision.txt). It skips unchanged research. A manual run rebuilds the entire site. GitHub [may delay scheduled runs or disable them after 60 days of repository inactivity](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule).

| In the research repository | On the site |
| --- | --- |
| `README.md` | Project overview and introduction to the research index |
| `docs/**/*.md` | Automatically listed reports with section links, figures and methods |
| `docs/**/*.csv`, `data/manifest.csv` | Searchable tables and the original downloads |
| `docs/replicas/replicas.csv` and `replica-matches.csv` | Structure counts, control comparisons and interactive results |
| `data/README.md`, `CITATION.cff`, `LICENSE` | Sources, citation metadata and licensing |
| Published PNG, JPEG, WebP, GIF, PDF and NPZ files under `docs/` | Figures and supporting downloads |

The build reads committed reports and results. It runs no research code. A change to an analysis script becomes a new result when the regenerated tables, figures and interpretation are committed to the research repository. The archived Run 1 video and its poster remain tied to the v1.0.0 snapshots. The build rejects broken publication links and inconsistent frame counts before deployment. No raw trajectories or local caches are uploaded.

## Local build

A clean checkout of the research repository supplies the inputs. With Python 3.11, the following commands build into an empty directory and serve the result locally.

```sh
python -m pip install -r publishing/requirements.txt
python -m unittest discover -s publishing
python -m publishing.build /path/to/kras-g12c-dynamics --out _site
python -m http.server --directory _site --bind 127.0.0.1
```

The source `index.html` is a template. GitHub Pages publishes only the output directory.
