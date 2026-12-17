"""Exercise report discovery, safe rendering and changed scientific inputs."""

import tempfile
import unittest
from pathlib import Path

from bs4 import BeautifulSoup

from publishing.build import publish_comparison, render_report, route, validate
from render.matches import summarize


class PublicationTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.tmp = Path(temp.name)

    def test_simplefold2_comparison(self):
        chart = publish_comparison(self.tmp)
        self.assertEqual(chart[-1]["region"], "joint")
        doc = BeautifulSoup((self.tmp / "simplefold2/index.html").read_text(), "html.parser")
        self.assertEqual(len(doc.select("#query option")), 6)
        self.assertEqual(len(doc.select("tr[data-id]")), 6)
        for link in doc.select("a[download]"):
            self.assertTrue((self.tmp / link["href"].lstrip("/")).is_file())

    def test_header_drift_is_caught(self):
        (self.tmp / "index.html").write_text(
            '<title>Study</title><header>Old menu</header><h1>Study</h1>'
        )
        with self.assertRaisesRegex(ValueError, "inconsistent site header"):
            validate(self.tmp, check_header=True)

    def test_new_report(self):
        md = self.tmp / "paper.md"
        key = "docs/next/README.md"
        md.write_text("""# Follow-up

## New results

[Data](../analysis.md#results)

![A picture](pic.png)

<script>alert(1)</script>

<details>
<summary>Method</summary>

A new observation.

</details>
""")
        mapping = {
            key: route(key),
            "docs/analysis.md": "/research/analysis/",
            "docs/next/pic.png": "/research/files/docs/next/pic.png",
        }
        result = render_report(key, md, mapping, "abc")
        self.assertEqual(result["url"], "/research/next/")
        self.assertEqual(result["toc"], [("new-results", "New results")])
        doc = BeautifulSoup(str(result["body"]), "html.parser")
        self.assertIsNone(doc.script)
        self.assertEqual(doc.a["href"], "/research/analysis/#results")
        self.assertEqual(doc.img["src"], mapping["docs/next/pic.png"])
        self.assertEqual(doc.summary.text, "Method")
        self.assertIn("A new observation", doc.details.text)

    def test_missing_target_is_caught(self):
        (self.tmp / "index.html").write_text(
            '<title>Study</title><h1>Study</h1><a href="#unknown">Missing</a>'
        )
        with self.assertRaisesRegex(ValueError, "Broken link"):
            validate(self.tmp)

    def test_structure_counts_change_with_the_data_and_rejects_disagreement(self):
        data = self.tmp / "docs/replicas"
        data.mkdir(parents=True)
        frames = "fit,grid,replica,frame,time_us,whole_frame,i_frame,ii_frame\n"
        stats = "fit,grid,replica,either_changed,control_median_either,control_pairs\n"
        for grid in ("primary", "early", "middle"):
            frames += f"all,{grid},1,1,0.10,2,2,2\nall,{grid},1,2,0.20,3,3,3\nall,{grid},1,3,0.30,1,1,1\n"
            stats += f"all,{grid},1,0,1,15\n"
        (data / "replicas.csv").write_text(stats)
        (data / "replica-matches.csv").write_text(frames)
        self.assertEqual(summarize(self.tmp)["changed"], 0)
        (data / "replica-matches.csv").write_text(
            frames.replace("0.10,2,2,2", "0.10,2,2,3", 1)
        )
        with self.assertRaisesRegex(ValueError, "disagree"):
            summarize(self.tmp)
        (data / "replicas.csv").write_text(stats.replace("primary,1,0", "primary,1,1"))
        self.assertEqual(summarize(self.tmp)["changed"], 1)
