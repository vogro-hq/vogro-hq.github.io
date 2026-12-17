"""Publish the KRAS studies from the archived measurements and alert decisions."""

import csv
import shutil
from io import TextIOWrapper
from pathlib import Path
from zipfile import ZipFile


def comparison_rows(dest):
    """Check the paired event counts and the claims made beside the chart."""
    with (dest / "primary_decisions.csv").open() as f:
        decisions = [r for r in csv.DictReader(f) if r["send"] == "1"]
    with (dest / "primary.csv").open() as f:
        per_run = {(r["policy"], r["run"]): (int(r["hits"]), int(r["false"]))
                   for r in csv.DictReader(f)}
    runs = {"WT", "G12V", "G13D", "Q61R"}
    rows, events = [], []
    for policy, label in (("v1", "Original rule"), ("v2", "Revised rule")):
        alerts = [r for r in decisions if r["policy"] == policy]
        for r in alerts:
            hit = bool(r["lead_ns"] and 1 <= float(r["lead_ns"]) <= 9)
            if r["outcome"] != ("hit" if hit else "false"):
                raise ValueError("Inconsistent warning time")
        hits = [(r["run"], r["next_onset_ns"]) for r in alerts if r["outcome"] == "hit"]
        if len(hits) != len(set(hits)):
            raise ValueError("Duplicate reopening")
        events.append(set(hits))
        for run in runs:
            n = sum(name == run for name, _ in hits)
            if per_run[policy, run] != (n, sum(r["run"] == run for r in alerts) - n):
                raise ValueError("Alert counts disagree with the per-run data")
        rows.append(dict(label=label, alerts=len(alerts), hits=len(hits), false=len(alerts)-len(hits)))

    original, revised = events
    if ([(r["hits"], r["false"]) for r in rows] != [(23, 17), (34, 30)]
            or len(revised - original) != 13 or len(original - revised) != 2
            or any(name != "WT" for name, _ in original ^ revised)
            or any(per_run["v1", r] != per_run["v2", r] for r in runs - {"WT"})):
        raise ValueError("Review the paired forecast comparison")

    with ZipFile(dest / "KRAS-history-analysis.zip") as archive:
        with TextIOWrapper(archive.open("results/protected_ledger.csv")) as f:
            ledger = list(csv.DictReader(f))
    for group, expected in (("RAF", [(34, 30), (34, 25)]), ("GDP", [(26, 39), (23, 30)])):
        subset = [r for r in ledger if r["group"] == group]
        counts = [tuple(sum(r[key] == "1" and r["hit"] == flag for r in subset)
                        for flag in ("1", "0")) for key in ("v2", "tighter")]
        if counts != expected:
            raise ValueError("Review the exploratory history analysis")
    return rows


def publish_reopenings(output, engine):
    source = Path(__file__).resolve().parents[1] / "reopenings"
    dest = output / "research" / "reopenings"
    dest.mkdir(parents=True, exist_ok=True)
    archive = "KRAS-reopening-test.zip"
    for name in (archive, "page.css", "page.js", "forecast.css",
                 "KRAS-v2-continuation.zip", "KRAS-history-analysis.zip"):
        shutil.copyfile(source / name, dest / name)
    with ZipFile(dest / archive) as bundle:
        for name in ("results.csv", "one_alert.csv"):
            (dest / name).write_bytes(bundle.read(name))

    with ZipFile(dest / "KRAS-v2-continuation.zip") as bundle:
        for name in ("primary.csv", "primary_decisions.csv", "offsets.csv"):
            (dest / name).write_bytes(bundle.read("results/" + name))

    with (dest / "results.csv").open() as f:
        scores = [r for r in csv.DictReader(f) if r["lookback_ns"] == "10" and r["rule"] == "confirmed"]
    with (dest / "one_alert.csv").open() as f:
        alerts = [int(r["lead_ns"] or 0) for r in csv.DictReader(f)
                  if r["run"].startswith("hmr_rep")]
    if (len(alerts), alerts.count(0), alerts.count(1)) != (86, 55, 15):
        raise ValueError("Check the one-alert analysis against the article")

    groups = (("reopening", "Recent opening"), ("spike_only", "Isolated spikes"),
              ("fresh", "Quiet period"))
    panels = []
    for key, title in (("pooled", "All runs"), ("hmr_rep1", "Run 1"),
                       ("hmr_rep2", "Run 2"), ("hmr_rep3", "Run 3")):
        data = {r["history"]: r for r in scores if r["schedule"] == "rolling" and r["run"] == key}
        bars = []
        for group, label in groups:
            row = data[group]
            n, k = int(row["origins"]), int(row["positive_origins"])
            rate = k / n
            if not 0 <= rate <= .30 or abs(rate - float(row["observed_rate"])) > 1e-7:
                raise ValueError("Check opening frequencies and the shared 30% chart scale")
            bars.append(dict(label=label, count=f"{k:,} of {n:,}", pct=f"{100*rate:.2f}%",
                             width=round(100 * rate / .30, 3)))
        panels.append(dict(key=key, title=title, bars=bars))

    overall = {r["schedule"]: r for r in scores if r["run"] == "pooled" and r["history"] == "all"}
    errors = {model: [format(float(overall[s]["brier_" + model]), ".6f")
                      for s in ("rolling", "disjoint")] for model in ("global", "six", "group")}
    if [b["count"] for b in panels[0]["bars"][::2]] != ["62 of 284", "125 of 22,245"]:
        raise ValueError("Review the pooled opening frequencies")
    original = dest / "original"
    original.mkdir(exist_ok=True)
    template = engine.get_template("reopenings/original.html")
    (original / "index.html").write_text(template.render(panels=panels, errors=errors))

    rows = comparison_rows(dest)
    template = engine.get_template("reopenings/index.html")
    (dest / "index.html").write_text(template.render(
        comparison=rows, scale=max(r["alerts"] for r in rows)))
