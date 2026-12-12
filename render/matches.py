"""Build the interactive figure's local data from the v1.0.0 analysis tables."""

import csv
import json
import sys
from pathlib import Path

source = Path(sys.argv[1]) / "docs/replicas"


def primary(name):
    with (source / name).open() as stream:
        return [
            r
            for r in csv.DictReader(stream)
            if r["fit"] == "all" and r["grid"] == "primary"
        ]


rows = primary("replica-matches.csv")
assert len(rows) == 60
runs = []
for summary in primary("replicas.csv"):
    run = [r for r in rows if r["replica"] == summary["replica"]]
    assert len(run) == 12
    ids = [r["frame"] for r in run]
    times = [float(r["time_us"]) for r in run]
    assert times == sorted(times)
    # Each entry identifies neighbours by zero-based index within this run.
    matches = [
        [ids.index(r[col]) for col in ("whole_frame", "i_frame", "ii_frame")]
        for r in run
    ]
    assert not any(i in neighbours for i, neighbours in enumerate(matches))
    assert sum(len(set(m)) != 1 for m in matches) == int(summary["either_changed"])
    assert int(summary["control_pairs"]) == 5950
    runs.append(
        {
            "times": times,
            "matches": matches,
            "control": float(summary["control_median_either"]),
        }
    )
assert len(runs) == 5
assert sum(len(set(m)) != 1 for run in runs for m in run["matches"]) == 47
out = Path(__file__).resolve().parent.parent / "matches.js"
out.write_text(
    "// Run-local indices in the order whole protein, Switch I, Switch II. See render/matches.py.\nconst runs = [\n"
    + ",\n".join("  " + json.dumps(r) for r in runs)
    + "\n];\n"
)
