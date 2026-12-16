"""Publish the held-out KRAS study from its self-contained analysis archive."""

import csv
import shutil
from pathlib import Path
from zipfile import ZipFile


def publish_reopenings(output, engine):
    source = Path(__file__).resolve().parents[1] / "reopenings"
    dest = output / "research" / "reopenings"
    dest.mkdir(parents=True, exist_ok=True)
    archive = "KRAS-reopening-test.zip"
    for name in (archive, "page.css", "page.js"):
        shutil.copyfile(source / name, dest / name)
    with ZipFile(dest / archive) as bundle:
        for name in ("results.csv", "one_alert.csv"):
            (dest / name).write_bytes(bundle.read(name))

    with (dest / "results.csv").open() as f:
        scores = list(csv.DictReader(f))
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
    template = engine.get_template("reopenings/index.html")
    (dest / "index.html").write_text(template.render(panels=panels, errors=errors))
