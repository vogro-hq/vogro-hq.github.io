import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

from bs4 import BeautifulSoup

from publishing.build import ENGINE
from publishing.reopenings import publish_reopenings


class ForecastPageTest(unittest.TestCase):
    def test_held_out_results(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            publish_reopenings(root, ENGINE)
            html = (root / "research/reopenings/index.html").read_text()
            page = BeautifulSoup(html, "html.parser")
            controls = page.select("#chooser button")
            self.assertEqual(len(controls), 4)
            for i, button in enumerate(controls):
                chart = page.find("figure", id=button["aria-controls"])
                self.assertEqual(chart.has_attr("hidden"), i != 0)
                self.assertEqual(button["aria-pressed"], "false" if i else "true")
                self.assertEqual(len(chart.select(".row")), 3)
            self.assertEqual([s.text for s in page.select("#pooled strong")],
                             ["21.83%", "6.23%", "0.56%"])
            self.assertEqual([s.text for s in page.select(".best td")], ["0.010200", "0.010883"])
            self.assertEqual(len(page.select(".marks i")), 86)
            links = page.select("a[download]")
            self.assertEqual(len(links), 3)
            for link in links:
                self.assertTrue((root / link["href"].lstrip("/")).is_file())
