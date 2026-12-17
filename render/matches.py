"""Validate the public replica tables and derive the structural comparison."""

import csv
import json
import math
import sys
from pathlib import Path


def summarize(source):
    def table(name):
        with (source / "docs/replicas" / name).open(
            encoding="utf-8-sig", newline=""
        ) as handle:
            return [r for r in csv.DictReader(handle) if r["fit"] == "all"]

    frame_rows = table("replica-matches.csv")
    summaries = table("replicas.csv")
    totals = {}
    runs = []
    for grid in ("primary", "early", "middle"):
        actual = [r for r in frame_rows if r["grid"] == grid]
        expected = [r for r in summaries if r["grid"] == grid]
        ids = [int(r["replica"]) for r in expected]
        if (
            not ids
            or ids != list(range(1, len(ids) + 1))
            or set(ids) != {int(r["replica"]) for r in actual}
        ):
            raise ValueError(f"Incomplete or unordered run summaries for {grid}")
        totals[grid] = 0
        for summary in expected:
            run = [r for r in actual if r["replica"] == summary["replica"]]
            frames = [r["frame"] for r in run]
            times = [float(r["time_us"]) for r in run]
            if (
                len(frames) < 2
                or len(set(frames)) != len(frames)
                or times != sorted(set(times))
                or not all(map(math.isfinite, times))
            ):
                raise ValueError("Expected distinct, ordered snapshots")
            matches = [
                [frames.index(r[key]) for key in ("whole_frame", "i_frame", "ii_frame")]
                for r in run
            ]
            if any(i in m for i, m in enumerate(matches)):
                raise ValueError("A frame cannot be its own neighbor")
            changed = sum(len(set(m)) > 1 for m in matches)
            if changed != int(summary["either_changed"]):
                raise ValueError(
                    f"Frame data disagree with {grid} run {summary['replica']}"
                )
            totals[grid] += changed
            if grid == "primary":
                control = float(summary["control_median_either"])
                if not 0 <= control <= len(frames):
                    raise ValueError("Invalid control median")
                runs.append(
                    {
                        "times": times,
                        "matches": matches,
                        "control": control,
                        "changes": changed,
                        "pairs": int(summary["control_pairs"]),
                    }
                )
    n = len(runs[0]["times"])
    if any(len(row["times"]) != n or row["pairs"] != runs[0]["pairs"] for row in runs):
        raise ValueError(
            "Primary comparisons require consistent sampling and control counts"
        )
    if any(
        sum(x["grid"] == grid for x in frame_rows) != n * len(runs) for grid in totals
    ):
        raise ValueError("The sampling grids have different sizes")
    return {
        "runs": runs,
        "n": n,
        "total": n * len(runs),
        "changed": totals["primary"],
        "early": totals["early"],
        "middle": totals["middle"],
        "below": sum(r["changes"] < r["control"] for r in runs),
        "equal": sum(r["changes"] == r["control"] for r in runs),
        "pairs": f"{runs[0]['pairs']:,}",
    }


def write_data(summary, path):
    path.write_text(
        "const runs = " + json.dumps(summary["runs"], allow_nan=False) + ";\n"
    )


if __name__ == "__main__":
    write_data(
        summarize(Path(sys.argv[1])),
        Path(sys.argv[2]) if len(sys.argv) > 2 else Path("matches.js"),
    )
